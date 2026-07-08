"""
baseline.py — Phase 1 Dijkstra wrapper for the Phase 2 Agent.

Reads challenge/universe-config.json which has the explicit
interplanetary_links array (with capacity_units) introduced in Phase 2.

The physics edge weight matches csv_loader.compute_physical_baselines:
    weight = T_atm_exit + T_void + T_atm_entry + 2 * T_tower  (ms)

This is intentionally simpler than the full Phase 1 hop (no crust/fiber)
because Member 3's congestion model was trained to predict the penalty
*above* this baseline — so we must use the same formula here.
"""

from __future__ import annotations

import json
import math
from functools import lru_cache
from typing import Any, Dict, List

import networkx as nx

from agent import config
from agent.routing.true_cost import make_link_id


# ---------------------------------------------------------------------------
# Config loader
# ---------------------------------------------------------------------------

def _load_config() -> Dict[str, Any]:
    """Load challenge/universe-config.json (Phase 2 extended config)."""
    with open(config.UNIVERSE_CFG, encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------------------
# Physics helpers  (mirror of csv_loader.compute_physical_baselines)
# ---------------------------------------------------------------------------

def _link_baseline_ms(node_a: dict, node_b: dict, meta: dict) -> float:
    """
    Compute the simplified physics baseline latency for one interplanetary link.

    Components:
        T_atm_exit  = atmosphere_thickness_a * refraction_a / c  (ms)
        T_void      = void_distance / c                          (ms)
        T_atm_entry = atmosphere_thickness_b * refraction_b / c  (ms)
        T_tower     = 2 * tower_processing_delay_ms              (ms)

    void_distance = center_to_center_km - r_a - atm_a - r_b - atm_b
    Clamped to 0 if planets are overlapping (shouldn't happen in Zeta-26).
    """
    c     = meta["speed_of_light_kms"]
    scale = meta["coordinate_scale_unit_km"]
    td    = meta["tower_processing_delay_ms"]

    dx = node_a["x"] - node_b["x"]
    dy = node_a["y"] - node_b["y"]
    center_dist = math.sqrt(dx**2 + dy**2) * scale

    void_dist = (
        center_dist
        - node_a["radius_km"] - node_a["atmosphere_thickness_km"]
        - node_b["radius_km"] - node_b["atmosphere_thickness_km"]
    )
    void_dist = max(void_dist, 0.0)

    t_atm_exit  = (node_a["atmosphere_thickness_km"] * node_a["refraction_index"] / c) * 1000.0
    t_void      = (void_dist / c) * 1000.0
    t_atm_entry = (node_b["atmosphere_thickness_km"] * node_b["refraction_index"] / c) * 1000.0
    t_tower     = 2.0 * td

    return t_atm_exit + t_void + t_atm_entry + t_tower


# ---------------------------------------------------------------------------
# Graph builder
# ---------------------------------------------------------------------------

def build_physics_graph(cfg: Dict[str, Any]) -> nx.Graph:
    """
    Build a NetworkX undirected graph weighted by physics baseline latency.

    Edges are added ONLY for links explicitly listed in cfg['interplanetary_links'].
    This is the Phase 2 behavior — Phase 1 computed edges dynamically from
    geometry; Phase 2 uses the Council-provided link topology.

    Edge attributes:
        weight        (float) — physics baseline ms  (used by Dijkstra)
        link_id       (str)   — alphabetically sorted planet pair
        capacity_units (int)  — maximum traffic capacity for this link
    """
    meta  = cfg["universe_metadata"]
    nodes = {n["id"]: n for n in cfg["nodes"]}

    G = nx.Graph()
    for node_id in nodes:
        G.add_node(node_id)

    for link in cfg["interplanetary_links"]:
        a_id = link["planet_a"]
        b_id = link["planet_b"]
        lid  = link["link_id"]   # already alphabetical in config
        cap  = link["capacity_units"]

        latency = _link_baseline_ms(nodes[a_id], nodes[b_id], meta)

        G.add_edge(
            a_id, b_id,
            weight=latency,
            link_id=lid,
            capacity_units=cap,
        )

    return G


# ---------------------------------------------------------------------------
# Public routing functions
# ---------------------------------------------------------------------------

def get_baseline_path(origin: str, destination: str) -> List[str]:
    """
    Return the shortest physics-latency path from origin to destination.

    Uses Dijkstra on the physics graph (edge weight = baseline ms).
    This is the starting point for the agent loop — it then evaluates
    each link on this path and overrides if True Cost is too high.

    Raises:
        nx.NetworkXNoPath: if no path exists between the two planets.
        ValueError: if origin or destination is not a valid planet.
    """
    cfg = _load_config()
    nodes = {n["id"] for n in cfg["nodes"]}

    if origin not in nodes:
        raise ValueError(f"Unknown origin planet: '{origin}'. Valid: {sorted(nodes)}")
    if destination not in nodes:
        raise ValueError(f"Unknown destination planet: '{destination}'. Valid: {sorted(nodes)}")
    if origin == destination:
        raise ValueError(f"Origin and destination must be different planets.")

    G = build_physics_graph(cfg)
    return nx.dijkstra_path(G, origin, destination, weight="weight")


def get_all_simple_paths(
    origin: str,
    destination: str,
    cutoff: int = 5,
) -> List[List[str]]:
    """
    Return up to `cutoff` simple paths from origin to destination,
    ordered by physics latency (shortest first).

    Used by the agent loop: if the baseline path is blocked/saturated,
    the loop tries paths[1], paths[2], ... until one is viable.

    Uses nx.shortest_simple_paths (lazy Yen's algorithm) — safe to call
    with cutoff=5 on a 6-node graph.
    """
    cfg = _load_config()
    G   = build_physics_graph(cfg)
    try:
        gen = nx.shortest_simple_paths(G, origin, destination, weight="weight")
        paths: List[List[str]] = []
        for path in gen:
            paths.append(path)
            if len(paths) >= cutoff:
                break
        return paths
    except (nx.NetworkXNoPath, nx.NodeNotFound):
        return []


def get_physics_latency(G: nx.Graph, planet_a: str, planet_b: str) -> float:
    """
    Look up the pre-computed physics baseline latency for an edge in ms.

    Args:
        G:        NetworkX graph built by build_physics_graph()
        planet_a: One endpoint planet ID
        planet_b: Other endpoint planet ID

    Returns:
        float — physics baseline latency in ms

    Raises:
        KeyError if the edge doesn't exist in the graph.
    """
    return float(G[planet_a][planet_b]["weight"])


def get_precomputed_baselines(cfg: Dict[str, Any]) -> Dict[str, float]:
    """
    Return a dict mapping link_id → physics baseline latency (ms).

    Used once at agent startup to populate the baseline lookup table
    for the Speed-of-Light trust gate in agent_loop.py.
    """
    meta  = cfg["universe_metadata"]
    nodes = {n["id"]: n for n in cfg["nodes"]}
    result: Dict[str, float] = {}

    for link in cfg["interplanetary_links"]:
        lid     = link["link_id"]
        a_id    = link["planet_a"]
        b_id    = link["planet_b"]
        result[lid] = _link_baseline_ms(nodes[a_id], nodes[b_id], meta)

    return result
