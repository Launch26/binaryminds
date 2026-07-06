# Member 4 — Physics Graph & Agent Routing Loop Architect
## Role: The System Integrator
### BinaryMinds · Phase 2

---

## Responsibility

You are the **core of Phase 2**. You integrate every other module into a single, coherent routing pipeline. Your responsibilities are:

1. Re-use and expose the Phase 1 physics baseline Dijkstra as a foundation.
2. Build the sequential node-by-node Co-Pilot Agent loop.
3. Implement the True Cost formula and route override logic.
4. Handle live link failures and chaos test rerouting.
5. Format and output the mandatory Unified JSON report.
6. Wire up the agent entry point (`main.py`).

---

## Deliverables

| File | Purpose |
|------|---------|
| `agent/routing/baseline.py` | Wraps Phase 1 Dijkstra — baseline physics path |
| `agent/routing/true_cost.py` | True Cost formula implementation |
| `agent/routing/agent_loop.py` | Sequential node-by-node Co-Pilot Agent |
| `agent/routing/output_formatter.py` | Builds and validates the Unified JSON output |
| `agent/routing/__init__.py` | Exports `run_agent(raw_text: str) -> AgentOutput` |
| `agent/main.py` | CLI entry point; starts API poller; handles user input |

---

## Tech Stack

| Tool | Version | Why |
|------|---------|-----|
| **NetworkX** | `>=3.0` | Graph construction, Dijkstra, path enumeration, alternative path finding |
| **Python** | 3.11+ | Core language |
| **Asyncio** | stdlib | Running the API poller concurrently with the routing loop |
| **Pydantic** | `>=2.0` | Validate and serialize the final output schema |
| **JSON** | stdlib | Output serialization |

---

## Setup

```bash
cd binaryminds/agent
pip install networkx pydantic
```

---

## Data Flow (Full Pipeline)

```
agent/main.py
│
├── Start asyncio background task: api_client.start_polling()
│
└── On user input:
    │
    ├── parser.parse_and_validate(raw_text)
    │       → ParsedIntent(origin, destination, payload)
    │
    ├── routing.baseline.get_baseline_path(origin, destination, config)
    │       → ["Aegis", "Elysium", "Caelum"]
    │
    └── routing.agent_loop.evaluate_path(baseline_path, ...)
            │
            For each consecutive pair (A, B) in the path:
            │
            ├── link_id = make_link_id(A, B)
            │
            ├── api_client.get_link_state(link_id)
            │       → LiveLinkState
            │
            ├── if NOT available → trigger route override
            │
            ├── congestion_model.predict(load_ratio, load_units)
            │       → congestion_penalty_ms
            │
            ├── trust_model.predict(latency_drift, self_reported_ms)
            │       → trust_score
            │
            ├── targeting_model.predict(traffic_share, rolling_share)
            │       → targeting_risk_score
            │
            ├── true_cost.compute(physics_ms, congestion, trust, risk)
            │       → combined_cost
            │
            └── Collect LinkEvaluation per link
                    → AgentOutput (JSON)
```

---

## Implementation Guide

### `agent/routing/baseline.py`

Re-uses the Phase 1 graph construction logic. This is a wrapper, not a rewrite.

```python
"""
Wraps Phase 1 Dijkstra for use in the Phase 2 agent.
Reads the Phase 2 universe-config.json from challenge/ which now includes
explicit interplanetary_links with capacity_units.
"""
import json
import math
import networkx as nx
from typing import List, Dict, Any
from agent import config

def _load_config() -> Dict[str, Any]:
    with open(config.UNIVERSE_CFG, encoding="utf-8") as f:
        return json.load(f)

def _void_distance_km(node_a: dict, node_b: dict, scale: float) -> float:
    """Euclidean distance in km between two planet centers (using coordinate scale)."""
    dx = (node_a["x"] - node_b["x"]) * scale
    dy = (node_a["y"] - node_b["y"]) * scale
    return math.sqrt(dx**2 + dy**2)

def _void_latency_ms(node_a: dict, node_b: dict, meta: dict) -> float:
    """Pure void travel latency in ms (Phase 1 physics — unchanged)."""
    scale = meta["coordinate_scale_unit_km"]
    c = meta["speed_of_light_kms"]
    center_dist = _void_distance_km(node_a, node_b, scale)
    void_dist = (
        center_dist
        - node_a["radius_km"] - node_a["atmosphere_thickness_km"]
        - node_b["radius_km"] - node_b["atmosphere_thickness_km"]
    )
    if void_dist <= 0 or void_dist > meta["max_void_hop_distance_km"]:
        return float("inf")
    return (void_dist / c) * 1000.0

def build_physics_graph(cfg: Dict[str, Any]) -> nx.Graph:
    """
    Build a NetworkX graph weighted by Phase 1 physics latency.
    Uses explicit interplanetary_links from Phase 2 config.
    """
    meta = cfg["universe_metadata"]
    nodes = {n["id"]: n for n in cfg["nodes"]}
    G = nx.Graph()

    for node_id in nodes:
        G.add_node(node_id)

    for link in cfg["interplanetary_links"]:
        a_id, b_id = link["planet_a"], link["planet_b"]
        latency = _void_latency_ms(nodes[a_id], nodes[b_id], meta)
        if latency < float("inf"):
            G.add_edge(a_id, b_id,
                       weight=latency,
                       link_id=link["link_id"],
                       capacity_units=link["capacity_units"])
    return G

def get_baseline_path(origin: str, destination: str) -> List[str]:
    """
    Compute the shortest physics path from origin to destination.
    Returns a list of planet IDs in traversal order.
    Raises nx.NetworkXNoPath if no path exists.
    """
    cfg = _load_config()
    G = build_physics_graph(cfg)
    return nx.dijkstra_path(G, origin, destination, weight="weight")

def get_all_simple_paths(origin: str, destination: str, cutoff: int = 5) -> List[List[str]]:
    """
    Return up to `cutoff` simple paths ordered by physics latency.
    Used by the agent loop when the primary path is blocked.
    """
    cfg = _load_config()
    G = build_physics_graph(cfg)
    paths = list(nx.shortest_simple_paths(G, origin, destination, weight="weight"))
    return paths[:cutoff]
```

---

### `agent/routing/true_cost.py`

```python
from agent import config

def make_link_id(planet_a: str, planet_b: str) -> str:
    """
    Always return link_id in alphabetical order.
    CRITICAL: Council grading scripts require this exact format.
    """
    return "-".join(sorted([planet_a, planet_b]))

def compute_true_cost(
    physics_latency_ms: float,
    congestion_penalty_ms: float,
    trust_score: float,
    targeting_risk_score: float,
) -> float:
    """
    True Cost formula:
      TC = Physics Latency
         + Congestion Penalty
         + (1 - Trust Score) × C1
         + Targeting Risk × C2

    C1 and C2 are tunable constants from config.py
    """
    return (
        physics_latency_ms
        + congestion_penalty_ms
        + (1.0 - trust_score) * config.C1
        + targeting_risk_score * config.C2
    )
```

---

### `agent/routing/agent_loop.py`

```python
import json
import networkx as nx
from pathlib import Path
from typing import List, Tuple, Optional
from agent.schemas import LinkEvaluation, AgentOutput, LiveLinkState
from agent.routing.baseline import build_physics_graph, get_all_simple_paths, _load_config
from agent.routing.true_cost import make_link_id, compute_true_cost
from agent.data.api_client import get_link_state, is_link_available
from agent.models import congestion_model, trust_model, targeting_model

# Load Member 3's precomputed lookup maps (JSON files — no Member 2 import needed)
_SAVED = Path(__file__).resolve().parent.parent / "models" / "saved"

_drift_map: dict = {}
_rolling_share_map: dict = {}

def _load_lookup_maps() -> None:
    """Load drift and rolling share maps from Member 3's saved JSON files."""
    global _drift_map, _rolling_share_map
    drift_path   = _SAVED / "drift_map.json"
    rolling_path = _SAVED / "rolling_share.json"
    if drift_path.exists():
        with open(drift_path) as f:
            _drift_map = json.load(f)
    else:
        print("[agent_loop] WARNING: drift_map.json not found — using zeros (run trainer.py)")
    if rolling_path.exists():
        with open(rolling_path) as f:
            _rolling_share_map = json.load(f)
    else:
        print("[agent_loop] WARNING: rolling_share.json not found — using zeros (run trainer.py)")

# Load models and maps once at import time
_cong_model   = congestion_model.load_model()
_trust_model  = trust_model.load_model()
_target_model = targeting_model.load_model()
_load_lookup_maps()

def _get_physics_latency(G: nx.Graph, a: str, b: str) -> float:
    """Get Phase 1 physics edge weight between two adjacent nodes."""
    return G[a][b]["weight"]

def _evaluate_link(
    link_id: str,
    physics_ms: float,
    live_state: Optional[LiveLinkState],
) -> Tuple[LinkEvaluation, float]:
    """
    Run all three sub-models for a single link.
    Returns (LinkEvaluation, combined_cost).
    If the link is unavailable (saturated/null), returns cost = infinity.
    """
    if live_state is None or live_state.status == "saturated" or live_state.self_reported_latency_ms is None:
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

    # --- Congestion ---
    congestion = congestion_model.predict(
        _cong_model,
        live_state.load_ratio,
        live_state.current_load,
    )

    # --- Trust ---
    drift = _drift_map.get(link_id, 0.0)
    trust = trust_model.predict(
        _trust_model,
        drift,
        live_state.self_reported_latency_ms,
    )

    # --- Targeting Risk ---
    rolling = _rolling_share_map.get(link_id, live_state.traffic_share)
    risk = targeting_model.predict(
        _target_model,
        live_state.traffic_share,
        rolling,
    )

    cost = compute_true_cost(physics_ms, congestion, trust, risk)

    evaluation = LinkEvaluation(
        link_id=link_id,
        predicted_congestion_penalty_ms=round(congestion, 4),
        trust_score=round(trust, 4),
        targeting_risk_score=round(risk, 4),
        combined_cost=round(cost, 4),
    )
    return evaluation, cost

def evaluate_path(
    origin: str,
    destination: str,
    payload: str,
) -> AgentOutput:
    """
    Main agent loop entry point.
    Evaluates the baseline path link-by-link. Overrides to the next-best
    path if any link is unavailable or has a True Cost spike.
    """
    cfg = _load_config()
    G = build_physics_graph(cfg)

    # Get up to 5 candidate paths (ordered by physics latency)
    candidate_paths = get_all_simple_paths(origin, destination, cutoff=5)
    if not candidate_paths:
        raise ValueError(f"No path found from {origin} to {destination}")

    for path in candidate_paths:
        evaluations: List[LinkEvaluation] = []
        path_blocked = False
        total_physics_ms = 0.0
        total_cost = 0.0
        explanation_parts = []

        for i in range(len(path) - 1):
            a, b = path[i], path[i + 1]
            link_id = make_link_id(a, b)
            physics_ms = _get_physics_latency(G, a, b)
            total_physics_ms += physics_ms

            live_state = get_link_state(link_id)
            evaluation, cost = _evaluate_link(link_id, physics_ms, live_state)
            evaluations.append(evaluation)

            if cost == float("inf"):
                explanation_parts.append(
                    f"Link {link_id} is saturated/unavailable — trying next path."
                )
                path_blocked = True
                break

            total_cost += cost

        if not path_blocked:
            # This path is viable — return it
            if len(candidate_paths) > 1 and path != candidate_paths[0]:
                explanation_parts.insert(
                    0,
                    f"Baseline path blocked. Routed via {' → '.join(path)} "
                    f"(True Cost: {total_cost:.2f} ms)."
                )
            else:
                explanation_parts.append(
                    f"Baseline path {' → '.join(path)} accepted. "
                    f"Total True Cost: {total_cost:.2f} ms."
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
        f"All {len(candidate_paths)} candidate paths from {origin} to {destination} "
        f"are blocked or saturated."
    )
```

---

### `agent/routing/output_formatter.py`

```python
import json
from agent.schemas import AgentOutput

def to_json(output: AgentOutput, indent: int = 2) -> str:
    """
    Serialize AgentOutput to the Council-required JSON string.
    Ensures all link_id values are in alphabetical order (enforced upstream in make_link_id).
    """
    return output.model_dump_json(indent=indent)

def print_output(output: AgentOutput) -> None:
    """Pretty-print the final routing report to stdout."""
    print("\n" + "=" * 60)
    print("ROUTING REPORT")
    print("=" * 60)
    print(to_json(output))
    print("=" * 60 + "\n")
```

---

### `agent/main.py`

```python
"""
Zeta-26 Co-Pilot Agent — Entry Point
BinaryMinds · Phase 2 · Launch26

Usage:
    python -m agent.main
    python -m agent.main --query "Send HELLO from Aegis to Caelum"
"""
import asyncio
import argparse
from agent.parser import parse_and_validate
from agent.routing.agent_loop import evaluate_path
from agent.routing.output_formatter import print_output
from agent.data.api_client import start_polling

async def _run_agent(raw_text: str) -> None:
    """Full pipeline: parse → route → evaluate → print."""
    print(f"\n[Agent] Processing: {raw_text!r}")
    intent = parse_and_validate(raw_text)
    print(f"[Agent] Parsed: origin={intent.origin_id}, dest={intent.destination_id}")
    output = evaluate_path(intent.origin_id, intent.destination_id, intent.payload)
    print_output(output)

async def _interactive_loop() -> None:
    print("Zeta-26 Co-Pilot Agent — Ready")
    print("Type your routing request. Enter 'quit' to exit.\n")
    while True:
        try:
            raw = input("> ").strip()
        except (KeyboardInterrupt, EOFError):
            break
        if raw.lower() in ("quit", "exit", "q"):
            break
        if raw:
            await _run_agent(raw)

async def main() -> None:
    parser = argparse.ArgumentParser(description="Zeta-26 Routing Agent")
    parser.add_argument("--query", type=str, help="Single routing query (non-interactive mode)")
    args = parser.parse_args()

    # Start background API poller
    polling_task = asyncio.create_task(start_polling())

    # Give the poller 2 seconds to fetch the initial state before routing
    await asyncio.sleep(2.0)

    if args.query:
        await _run_agent(args.query)
    else:
        await _interactive_loop()

    polling_task.cancel()

if __name__ == "__main__":
    asyncio.run(main())
```

---

## Running the Agent

```bash
# From binaryminds/ root:

# Step 1 — Train models (only needed once, or when CSVs change)
python -m agent.models.trainer

# Step 2 — Interactive mode
python -m agent.main

# Step 3 — Single query mode
python -m agent.main --query "Transmit emergency package from Dawn to Caelum"
```

---

## Chaos Test Behaviour

When a link is severed mid-route (Live Chaos Test trial):

1. `is_link_available(link_id)` returns `False`
2. The current path is flagged as `path_blocked = True`
3. The loop immediately tries the next candidate path from `get_all_simple_paths()`
4. The `explanation` field records the override reason
5. Output is produced without dropping the packet

This is fully deterministic — no retries, no timeouts, no packet loss.

---

## Mock Mode — Day 1 Development (before Member 2 & 3 are ready)

Member 4 can run and test the full agent loop immediately using mocks. Create `agent/routing/test_agent_standalone.py`:

```python
# agent/routing/test_agent_standalone.py
"""
Standalone agent test — mocks all external dependencies.
Run this on Day 1 without needing Member 2 or Member 3's code.
"""
from unittest.mock import patch, MagicMock
from agent.schemas import LiveLinkState

# Mock live API state — all links healthy
def _mock_link_state(link_id: str):
    return LiveLinkState(
        link_id=link_id,
        planet_a=link_id.split("-")[0],
        planet_b=link_id.split("-")[1],
        capacity_units=150,
        current_load=75.0,
        load_ratio=0.5,
        self_reported_latency_ms=42.0,
        traffic_share=0.083,
        status="ok",
    )

# Mock ML model objects that return fixed scores
class _MockModel:
    def predict(self, X): return [5.0]            # 5ms congestion
    def predict_proba(self, X): return [[0.7, 0.3]] # 30% jam risk

with (
    patch("agent.routing.agent_loop._cong_model",   _MockModel()),
    patch("agent.routing.agent_loop._trust_model",  _MockModel()),
    patch("agent.routing.agent_loop._target_model", _MockModel()),
    patch("agent.routing.agent_loop._drift_map",    {"Aegis-Elysium": 2.0, "Caelum-Elysium": 1.5}),
    patch("agent.routing.agent_loop._rolling_share_map", {"Aegis-Elysium": 0.08, "Caelum-Elysium": 0.06}),
    patch("agent.routing.agent_loop.get_link_state", _mock_link_state),
):
    from agent.routing.agent_loop import evaluate_path
    result = evaluate_path("Aegis", "Caelum", "TEST")
    print(result.model_dump_json(indent=2))
```

```bash
# Run from binaryminds/ root:
python -m agent.routing.test_agent_standalone
```

This should print a valid JSON output without any `.pkl` file or live API.

---

## Commit Checklist

- [ ] `baseline.py` — builds NetworkX graph from Phase 2 config; `get_baseline_path()` works
- [ ] `baseline.py` — `get_all_simple_paths()` returns ordered candidates
- [ ] `true_cost.py` — `make_link_id()` always returns alphabetically sorted string
- [ ] `true_cost.py` — `compute_true_cost()` formula matches spec
- [ ] `agent_loop.py` — evaluates each link sequentially, collects `LinkEvaluation` per link
- [ ] `agent_loop.py` — handles saturated/unavailable links with `cost = inf` and path override
- [ ] `agent_loop.py` — loads all three `.pkl` models at import time (not per request)
- [ ] `output_formatter.py` — output matches Council JSON schema exactly
- [ ] `main.py` — starts API poller as background task before first route
- [ ] End-to-end test: `python -m agent.main --query "Send HELLO from Aegis to Caelum"` produces valid JSON output
