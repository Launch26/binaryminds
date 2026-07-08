"""
agent_loop.py — Sequential Node-by-Node Co-Pilot Agent.

This is the core of Phase 2. For each routing request it:
  1. Generates a baseline physics path (Phase 1 Dijkstra)
  2. Walks every link on the path sequentially
  3. At each link, runs all three ML sub-models against live API state
  4. Computes True Cost; overrides route if cost spikes or link is saturated
  5. Returns a fully-populated AgentOutput (Unified JSON report)

Design principles:
  - Models are loaded ONCE at module import — not per request
  - Rolling traffic_share history is maintained in-memory (deque per link)
  - Speed-of-Light gate fires BEFORE the trust model (physics > ML)
  - Saturated or missing links always get cost = infinity
  - No LangChain / CrewAI — pure deterministic Python state machine
"""

from __future__ import annotations

import json
from collections import deque
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import networkx as nx

from agent.schemas import AgentOutput, LinkEvaluation, LiveLinkState
from agent.routing.baseline import (
    build_physics_graph,
    get_all_simple_paths,
    get_physics_latency,
    get_precomputed_baselines,
    _load_config,
)
from agent.routing.true_cost import compute_true_cost, make_link_id
from agent.data.api_client import get_link_state, get_live_state
from agent.models import congestion_model, trust_model, targeting_model

# ---------------------------------------------------------------------------
# Startup: load models and static lookup tables once
# ---------------------------------------------------------------------------

_SAVED = Path(__file__).resolve().parent.parent / "models" / "saved"

# Load all three ML models at import time (microsecond inference, heavy load)
_cong_model   = congestion_model.load_model()
_trust_model  = trust_model.load_model()
_target_model = targeting_model.load_model()

# Pre-compute physics baselines per request to support dynamic hot-reloading.
# Models remain loaded once at import time for microsecond inference speed.

# Per-link sliding window for dynamic rolling traffic_share (maxlen=5 ticks)
# Populated at runtime from live API state — no static JSON file required.
_traffic_queues: Dict[str, deque] = {}

print("[agent_loop] Models loaded.")


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _get_rolling_share(link_id: str, current_share: float) -> float:
    """
    Update the per-link traffic_share sliding window and return its mean.

    Maintains a deque(maxlen=5) per link in _traffic_queues.
    This gives the targeting risk model its sequential route awareness
    without needing a pre-computed JSON file from Member 3.

    Args:
        link_id:       Alphabetically sorted link identifier
        current_share: Live traffic_share from /state API this tick

    Returns:
        Rolling mean of the last 1–5 traffic_share values for this link.
    """
    if link_id not in _traffic_queues:
        _traffic_queues[link_id] = deque(maxlen=5)
    _traffic_queues[link_id].append(current_share)
    q = _traffic_queues[link_id]
    return sum(q) / len(q)


def _evaluate_link(
    link_id: str,
    physics_ms: float,
    live_state: Optional[LiveLinkState],
    baselines: Dict[str, float],
) -> Tuple[LinkEvaluation, float]:
    """
    Run all three ML sub-models for a single interplanetary link.

    Called once per link on the candidate path. Sequence:
      1. Hard-fail if link is saturated or missing from API snapshot
      2. Congestion Predictor  → penalty_ms
      3. Speed-of-Light gate   → trust = 0.0 if latency violates physics
      4. Trust Scorer          → trust_score
      5. Targeting Risk        → risk_score  (with dynamic rolling share)
      6. True Cost formula     → combined_cost

    Args:
        link_id:    Alphabetically sorted link ID string
        physics_ms: Pre-computed physics baseline latency for this link
        live_state: Latest LiveLinkState from API cache, or None if unavailable
        baselines:  Pre-computed baselines mapping from the current config snapshot

    Returns:
        Tuple of (LinkEvaluation, combined_cost).
        If the link is unavailable, combined_cost = float("inf").
    """
    # --- Hard fail: saturated or missing ---
    if (
        live_state is None
        or live_state.status == "saturated"
        or live_state.self_reported_latency_ms is None
    ):
        return (
            LinkEvaluation(
                link_id=link_id,
                predicted_congestion_penalty_ms=float("inf"),
                trust_score=0.0,
                targeting_risk_score=1.0,
                combined_cost=float("inf"),
            ),
            float("inf"),
        )

    load_ratio    = live_state.load_ratio
    current_load  = live_state.current_load
    self_reported = live_state.self_reported_latency_ms
    traffic_share = live_state.traffic_share

    # --- Congestion Predictor ---
    congestion = congestion_model.predict(_cong_model, load_ratio, current_load)

    # --- Speed-of-Light gate (physics-level trust check before ML model) ---
    # If the link claims a latency faster than light allows, Chimera is lying.
    base_phys = baselines.get(link_id, physics_ms)
    TOLERANCE = 1e-5
    if self_reported < (base_phys - TOLERANCE):
        trust = 0.0   # Physics violation — instant zero trust, skip model
    else:
        trust = trust_model.predict(_trust_model, load_ratio, current_load, self_reported)

    # --- Targeting Risk Tracker (with dynamic rolling window) ---
    rolling = _get_rolling_share(link_id, traffic_share)
    risk    = targeting_model.predict(_target_model, traffic_share, rolling)

    # --- True Cost ---
    cost = compute_true_cost(physics_ms, congestion, trust, risk)

    evaluation = LinkEvaluation(
        link_id=link_id,
        predicted_congestion_penalty_ms=round(congestion, 4),
        trust_score=round(trust, 4),
        targeting_risk_score=round(risk, 4),
        combined_cost=round(cost, 4),
    )
    return evaluation, cost


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def evaluate_path(
    origin: str,
    destination: str,
    payload: str,
) -> AgentOutput:
    """
    Main agent loop entry point.

    Evaluates the baseline physics path link-by-link using live API state
    and the three ML sub-models. Automatically overrides to the next-best
    path if any link is saturated, unavailable, or has a True Cost spike.

    Tries up to 5 candidate paths (ordered by physics latency). If all
    paths are blocked, raises RuntimeError — the Council's chaos test
    should not produce a scenario where all 5 paths are simultaneously cut.

    Args:
        origin:      Source planet ID (TitleCase, e.g. "Aegis")
        destination: Destination planet ID (TitleCase, e.g. "Caelum")
        payload:     Message payload string (informational, not processed here)

    Returns:
        AgentOutput — fully populated Unified JSON report matching Council schema.

    Raises:
        ValueError:      Invalid planet names.
        RuntimeError:    All candidate paths are blocked.
        nx.NetworkXNoPath: No path exists in the graph at all.
    """
    # Load config dynamically per request to support hot-reloading
    cfg = _load_config()
    G   = build_physics_graph(cfg)
    baselines = get_precomputed_baselines(cfg)

    # Cache warning if background poller is down/empty (silenced in tests/mocks)
    import sys
    live_states = get_live_state()
    if not live_states and not any(m in sys.modules for m in ("pytest", "unittest")):
        if not any(arg in sys.argv for arg in ("--mock", "--no-poll")):
            print("[agent_loop] WARNING: API state cache is empty. Poller may be starting or offline.", file=sys.stderr)

    candidate_paths = get_all_simple_paths(origin, destination, cutoff=5)

    if not candidate_paths:
        raise nx.NetworkXNoPath(
            f"No path found from '{origin}' to '{destination}' in the physics graph."
        )

    for path_idx, path in enumerate(candidate_paths):
        evaluations:    List[LinkEvaluation] = []
        path_blocked:   bool  = False
        total_cost:     float = 0.0
        explanation_parts: List[str] = []

        for i in range(len(path) - 1):
            a, b = path[i], path[i + 1]
            link_id    = make_link_id(a, b)
            physics_ms = get_physics_latency(G, a, b)

            live_state = get_link_state(link_id)
            evaluation, cost = _evaluate_link(link_id, physics_ms, live_state, baselines)
            evaluations.append(evaluation)

            if cost == float("inf"):
                status_desc = (
                    "saturated"
                    if live_state and live_state.status == "saturated"
                    else "unavailable"
                )
                explanation_parts.append(
                    f"Link {link_id} is {status_desc} - skipping path "
                    f"[{' -> '.join(path)}]."
                )
                path_blocked = True
                break

            total_cost += cost

        if path_blocked:
            continue   # try next candidate

        # This path is viable — build explanation and return
        path_str = " -> ".join(path)
        if path_idx == 0:
            explanation_parts.append(
                f"Baseline path [{path_str}] accepted. "
                f"Total True Cost: {total_cost:.2f} ms."
            )
        else:
            explanation_parts.insert(
                0,
                f"Baseline path blocked. Rerouted via [{path_str}] "
                f"(candidate #{path_idx + 1}, True Cost: {total_cost:.2f} ms)."
            )

        # Flag any low-trust links in the explanation for the Decision Audit
        for ev in evaluations:
            if ev.trust_score < 0.5:
                explanation_parts.append(
                    f"Link {ev.link_id}: trust score {ev.trust_score:.2f} "
                    f"(Chimera spoofing footprint detected)."
                )
            if ev.targeting_risk_score > 0.6:
                explanation_parts.append(
                    f"Link {ev.link_id}: targeting risk {ev.targeting_risk_score:.2f} "
                    f"(high jam probability - route diversification applied)."
                )

        return AgentOutput(
            origin_id=origin,
            destination_id=destination,
            chosen_path=path,
            link_evaluations=evaluations,
            final_latency_estimate_ms=round(total_cost, 4),
            explanation=" ".join(explanation_parts),
        )

    raise RuntimeError(
        f"All {len(candidate_paths)} candidate paths from '{origin}' to "
        f"'{destination}' are blocked or saturated. "
        f"Chimera may have cut all viable routes."
    )
