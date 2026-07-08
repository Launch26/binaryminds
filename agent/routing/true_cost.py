"""
true_cost.py — True Cost formula and link_id utilities.

Pure functions — no side effects, no external dependencies.
These are the most critical utilities in the whole pipeline:
  - make_link_id() enforces alphabetical ordering (grading scripts are order-sensitive)
  - compute_true_cost() is the formula that drives all routing decisions
"""

from agent import config


def make_link_id(planet_a: str, planet_b: str) -> str:
    """
    Always return the link_id with planets sorted alphabetically.

    CRITICAL: The Council's grading scripts are case/order-sensitive.
    e.g. make_link_id("Elysium", "Aegis") → "Aegis-Elysium"  (NOT "Elysium-Aegis")

    Called at every point where a link_id string is constructed —
    never build link_ids by hand anywhere else.
    """
    return "-".join(sorted([planet_a, planet_b]))


def compute_true_cost(
    physics_latency_ms: float,
    congestion_penalty_ms: float,
    trust_score: float,
    targeting_risk_score: float,
) -> float:
    """
    True Cost formula (from Phase 2 spec):

        TC = Physics Latency
           + Congestion Penalty
           + (1 - Trust Score) × C1
           + Targeting Risk   × C2

    C1 and C2 are tunable constants loaded from config:
        C1 = 50.0  ms  (weight for trust distrust penalty)
        C2 = 30.0  ms  (weight for targeting risk penalty)

    Args:
        physics_latency_ms:    Void + atmosphere + tower baseline (ms)
        congestion_penalty_ms: Chimera's artificial throttle penalty (ms)
        trust_score:           0.0 = completely untrustworthy, 1.0 = fully trusted
        targeting_risk_score:  0.0 = safe, 1.0 = certain to be jammed

    Returns:
        Combined True Cost in ms. Higher = worse. inf = unavailable link.
    """
    return (
        physics_latency_ms
        + congestion_penalty_ms
        + (1.0 - trust_score) * config.C1
        + targeting_risk_score * config.C2
    )
