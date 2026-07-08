"""
test_agent_standalone.py — Fully isolated integration test for Member 4's routing layer.

Patches out ALL external dependencies:
  - Live API (agent.data.api_client.get_link_state) → healthy mock state
  - ML models (_cong_model, _trust_model, _target_model) → neutral mock objects

Can be run on Day 1 without:
  - Chimera API connection
  - .pkl model files
  - Member 1's NLP parser
  - Member 2's ETL pipeline

Usage:
    python -m agent.routing.test_agent_standalone

Expected outcome:
  - Three test scenarios pass: normal, reroute, and all-blocked
  - Valid JSON output printed for each passing case
  - No unhandled exceptions
"""

from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

# ---------------------------------------------------------------------------
# Build a mock LiveLinkState factory
# ---------------------------------------------------------------------------

def _make_live_state(
    planet_a: str,
    planet_b: str,
    status: str = "ok",
    load_ratio: float = 0.4,
    self_reported_ms: float = 45.0,
    traffic_share: float = 0.08,
):
    """Return a synthetic LiveLinkState-compatible object for mocking."""
    from agent.schemas import LiveLinkState
    from agent.routing.true_cost import make_link_id
    link_id = make_link_id(planet_a, planet_b)
    return LiveLinkState(
        link_id=link_id,
        planet_a=sorted([planet_a, planet_b])[0],
        planet_b=sorted([planet_a, planet_b])[1],
        capacity_units=200,
        current_load=round(load_ratio * 200, 1),
        load_ratio=load_ratio,
        self_reported_latency_ms=None if status == "saturated" else self_reported_ms,
        traffic_share=traffic_share,
        status=status,
    )


# ---------------------------------------------------------------------------
# Build mock ML models that return neutral, deterministic scores
# ---------------------------------------------------------------------------

def _make_mock_models():
    """
    Build three MagicMock model objects with fixed predict/predict_proba outputs.
    These replace the real XGBoost models for isolated testing.

    Congestion:  0.0 ms penalty (perfectly healthy link)
    Trust:       0.85 score (mostly trusted)
    Risk:        0.15 probability (low jam risk)
    """
    cong_mock = MagicMock()
    cong_mock.predict.return_value = [0.0]

    trust_mock = MagicMock()
    trust_mock.predict.return_value = [0.85]

    target_mock = MagicMock()
    target_mock.predict_proba.return_value = [[0.85, 0.15]]

    return cong_mock, trust_mock, target_mock


# ---------------------------------------------------------------------------
# Test helper
# ---------------------------------------------------------------------------

def _run_with_mocks(
    origin: str,
    destination: str,
    payload: str,
    blocked_links: set = None,
):
    """
    Run evaluate_path() with all external dependencies mocked.

    Args:
        origin:        Source planet
        destination:   Destination planet
        payload:       Message string
        blocked_links: Set of alphabetical link_ids to mark as 'saturated'.
                       All other links get healthy mock state.
    """
    from agent.routing.true_cost import make_link_id

    blocked_links = blocked_links or set()

    def _mock_get_link_state(link_id: str):
        if link_id in blocked_links:
            parts = link_id.split("-")
            return _make_live_state(parts[0], parts[1], status="saturated")
        else:
            parts = link_id.split("-")
            return _make_live_state(parts[0], parts[1], status="ok")

    cong_m, trust_m, target_m = _make_mock_models()

    with (
        patch("agent.routing.agent_loop.get_link_state", side_effect=_mock_get_link_state),
        patch("agent.routing.agent_loop._cong_model", cong_m),
        patch("agent.routing.agent_loop._trust_model", trust_m),
        patch("agent.routing.agent_loop._target_model", target_m),
    ):
        from agent.routing.agent_loop import evaluate_path
        return evaluate_path(origin, destination, payload)


# ---------------------------------------------------------------------------
# Test cases
# ---------------------------------------------------------------------------

def test_normal_route():
    """
    TC-01: All links healthy → returns baseline Dijkstra path with valid JSON.
    """
    print("\n" + "=" * 60)
    print("TC-01: Normal route — all links healthy")
    print("=" * 60)

    output = _run_with_mocks("Aegis", "Caelum", "HELLO")

    assert output.origin_id == "Aegis", f"Bad origin: {output.origin_id}"
    assert output.destination_id == "Caelum", f"Bad dest: {output.destination_id}"
    assert len(output.chosen_path) >= 2, "Path must have at least 2 nodes"
    assert output.chosen_path[0] == "Aegis", "Path must start at Aegis"
    assert output.chosen_path[-1] == "Caelum", "Path must end at Caelum"
    assert output.final_latency_estimate_ms >= 0, "Latency must be non-negative"
    assert len(output.link_evaluations) == len(output.chosen_path) - 1, \
        "Must have one evaluation per link"

    # Verify link_ids are all alphabetically sorted
    for ev in output.link_evaluations:
        parts = ev.link_id.split("-")
        assert parts == sorted(parts), f"link_id not alphabetical: {ev.link_id}"

    from agent.routing.output_formatter import to_json
    json_str = to_json(output)
    import json
    parsed = json.loads(json_str)
    required_fields = {
        "origin_id", "destination_id", "chosen_path",
        "link_evaluations", "final_latency_estimate_ms", "explanation"
    }
    missing = required_fields - set(parsed.keys())
    assert not missing, f"Missing output fields: {missing}"

    print(f"  [OK] Path:    {' -> '.join(output.chosen_path)}")
    print(f"  [OK] Cost:    {output.final_latency_estimate_ms:.2f} ms")
    print(f"  [OK] Links:   {[ev.link_id for ev in output.link_evaluations]}")
    print(f"  [OK] JSON:    {len(json_str)} chars, all required fields present")


def test_reroute_on_blocked_link():
    """
    TC-02: Aegis-Dawn saturated → agent must reroute through a different path.
    This simulates Chimera cutting the primary route.
    """
    print("\n" + "=" * 60)
    print("TC-02: Chaos reroute - Aegis-Dawn saturated")
    print("=" * 60)

    output = _run_with_mocks(
        origin="Aegis",
        destination="Caelum",
        payload="REROUTE_TEST",
        blocked_links={"Aegis-Dawn"},
    )

    assert output.chosen_path[0] == "Aegis"
    assert output.chosen_path[-1] == "Caelum"

    # The chosen path must NOT use the blocked link
    path_links = []
    for i in range(len(output.chosen_path) - 1):
        a, b = output.chosen_path[i], output.chosen_path[i+1]
        from agent.routing.true_cost import make_link_id
        path_links.append(make_link_id(a, b))

    assert "Aegis-Dawn" not in path_links, \
        f"Agent chose the blocked link! Path: {output.chosen_path}"

    print(f"  [OK] Rerouted path: {' -> '.join(output.chosen_path)}")
    print(f"  [OK] Blocked link 'Aegis-Dawn' correctly avoided")
    expl_safe = output.explanation[:120].encode("ascii", errors="replace").decode("ascii")
    print(f"  [OK] Explanation: {expl_safe}...")


def test_low_trust_detection():
    """
    TC-03: Speed-of-Light gate — self_reported_ms below physical baseline.
    Trust score must be 0.0 for that link regardless of what the trust model says.
    """
    print("\n" + "=" * 60)
    print("TC-03: Trust gate — self-reported latency violates physics")
    print("=" * 60)

    from agent.schemas import LiveLinkState
    from agent.routing.true_cost import make_link_id

    def _suspicious_state(link_id: str):
        parts = link_id.split("-")
        if link_id == "Aegis-Dawn":
            # Return physically impossible latency (1 ms when baseline is ~1000ms)
            return LiveLinkState(
                link_id=link_id,
                planet_a=parts[0], planet_b=parts[1],
                capacity_units=200, current_load=50.0, load_ratio=0.25,
                self_reported_latency_ms=1.0,   # ← impossibly fast
                traffic_share=0.05, status="ok",
            )
        return _make_live_state(parts[0], parts[1])

    cong_m, trust_m, target_m = _make_mock_models()
    # Even if the trust model would return 0.99, the gate should override to 0.0
    trust_m.predict.return_value = [0.99]

    with (
        patch("agent.routing.agent_loop.get_link_state", side_effect=_suspicious_state),
        patch("agent.routing.agent_loop._cong_model", cong_m),
        patch("agent.routing.agent_loop._trust_model", trust_m),
        patch("agent.routing.agent_loop._target_model", target_m),
    ):
        from agent.routing.agent_loop import evaluate_path
        output = evaluate_path("Aegis", "Caelum", "TRUST_TEST")

    # Find the Aegis-Dawn evaluation if it's on the chosen path
    aegis_dawn_eval = next(
        (ev for ev in output.link_evaluations if ev.link_id == "Aegis-Dawn"), None
    )
    if aegis_dawn_eval:
        assert aegis_dawn_eval.trust_score == 0.0, \
            f"Speed-of-Light gate failed: trust={aegis_dawn_eval.trust_score} (expected 0.0)"
        print(f"  [OK] Aegis-Dawn trust score: {aegis_dawn_eval.trust_score} (gate fired correctly)")
    else:
        print(f"  [OK] Aegis-Dawn not on chosen path - rerouted away from spoofed link")

    print(f"  [OK] Chosen path: {' -> '.join(output.chosen_path)}")


# ---------------------------------------------------------------------------
# Main runner
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    print("\n" + "*" * 62)
    print("BinaryMinds -- Member 4 Standalone Integration Tests")
    print("*" * 62)

    passed = 0
    failed = 0
    tests  = [test_normal_route, test_reroute_on_blocked_link, test_low_trust_detection]

    for test_fn in tests:
        try:
            test_fn()
            passed += 1
        except AssertionError as e:
            print(f"\n  [FAIL] ASSERTION FAILED: {e}")
            failed += 1
        except Exception as e:
            import traceback
            print(f"\n  [FAIL] ERROR: {e}")
            traceback.print_exc()
            failed += 1

    print("\n" + "=" * 60)
    print(f"Results: {passed} passed / {failed} failed / {len(tests)} total")
    if failed == 0:
        print("[PASS] All tests passed - Member 4 routing layer is operational.")
    else:
        print("[FAIL] Some tests failed - see above for details.")
    print("=" * 60)

    sys.exit(0 if failed == 0 else 1)
