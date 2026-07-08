"""
main.py — Zeta-26 Co-Pilot Agent Entry Point.

Starts the background Chimera API poller, then processes routing requests
using Member 1's NLP parser → Member 4's agent loop → JSON output.

Usage:
    # Single query mode (demo / grading)
    python -m agent.main --query "Send HELLO from Aegis to Caelum"

    # Interactive REPL mode
    python -m agent.main

    # Mock mode (no NLP, no live API needed — for integration testing)
    python -m agent.main --mock

Environment:
    CHIMERA_API_KEY  — overrides the default API key in config.py
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
from typing import Optional

from agent.routing.agent_loop import evaluate_path
from agent.routing.output_formatter import print_output, to_json
from agent.schemas import ParsedIntent


# ---------------------------------------------------------------------------
# NLP Parser integration (Member 1)
# Graceful fallback to mock if parser not yet integrated
# ---------------------------------------------------------------------------

def _parse_intent(query: str) -> ParsedIntent:
    """
    Attempt to parse raw user text via Member 1's NLP parser.
    Falls back to a mock ParsedIntent if the parser is not available or Ollama is offline.
    """
    try:
        from agent.parser import parse_and_validate
        return parse_and_validate(query)
    except Exception as e:
        print(f"[main] WARNING: NLP parser unavailable (Ollama offline/missing): {e}")
        print("[main] Falling back to regex-based mock intent parser.")
        print("[main] Expected format: 'Send <payload> from <Origin> to <Destination>'")
        return _mock_parse(query)


def _mock_parse(query: str) -> ParsedIntent:
    """
    Simple regex-free mock parser for testing without Ollama.
    Handles: 'Send <payload> from <Origin> to <Destination>'
    """
    import re
    m = re.search(
        r"send\s+(.+?)\s+from\s+(\w+)\s+to\s+(\w+)",
        query,
        re.IGNORECASE,
    )
    if m:
        return ParsedIntent(
            payload=m.group(1).strip(),
            origin_id=m.group(2).strip().title(),
            destination_id=m.group(3).strip().title(),
        )

    # Ultimate fallback for testing
    print(f"[main] Could not parse query - using Aegis -> Caelum demo route.")
    return ParsedIntent(origin_id="Aegis", destination_id="Caelum", payload=query)


# ---------------------------------------------------------------------------
# Background API poller
# ---------------------------------------------------------------------------

async def _run_poller() -> None:
    """Start the Chimera API polling loop in the background."""
    from agent.data.api_client import start_polling
    await start_polling()


def _start_background_poller() -> None:
    """
    Launch the API poller in a daemon asyncio event loop thread.
    The main thread stays synchronous for CLI interaction.
    """
    import threading

    def _thread():
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        loop.run_until_complete(_run_poller())

    t = threading.Thread(target=_thread, daemon=True, name="chimera-poller")
    t.start()
    print("[main] Chimera API poller started (background thread).")


# ---------------------------------------------------------------------------
# Core routing handler
# ---------------------------------------------------------------------------

def _route(origin: str, destination: str, payload: str, quiet: bool = False) -> str:
    """
    Run the agent loop for a single routing request and return the JSON string.

    Args:
        origin:      Source planet TitleCase string
        destination: Destination planet TitleCase string
        payload:     Message string (passed through to output)
        quiet:       If True, suppress the pretty-print banner

    Returns:
        JSON string of the AgentOutput report.
    """
    try:
        output = evaluate_path(origin, destination, payload)
        json_str = to_json(output)
        if not quiet:
            print_output(output)
        return json_str
    except Exception as e:
        error_payload = {
            "error": str(e),
            "origin_id": origin,
            "destination_id": destination,
        }
        print(f"[main] ERROR: {e}", file=sys.stderr)
        return json.dumps(error_payload, indent=2)


# ---------------------------------------------------------------------------
# CLI modes
# ---------------------------------------------------------------------------

def _run_single_query(query: str) -> None:
    """Single-shot mode: parse -> route -> print -> exit."""
    print(f"[main] Processing query: {query!r}")
    intent = _parse_intent(query)
    print(f"[main] Parsed -> origin={intent.origin_id}, "
          f"dest={intent.destination_id}, payload={intent.payload!r}")
    _route(intent.origin_id, intent.destination_id, intent.payload)


def _run_mock(origin: str = "Aegis", destination: str = "Caelum") -> None:
    """
    Mock mode: bypass NLP and live API, use static demo values.
    Useful for Member 4 integration testing before other members are ready.
    """
    print("[main] *** MOCK MODE - No live API, no NLP parser ***")
    from unittest.mock import patch, MagicMock
    from agent.schemas import LiveLinkState

    def _mock_state(link_id: str):
        return LiveLinkState(
            link_id=link_id,
            planet_a=link_id.split("-")[0],
            planet_b=link_id.split("-")[1],
            capacity_units=200,
            current_load=80.0,
            load_ratio=0.4,
            self_reported_latency_ms=45.0,
            traffic_share=0.08,
            status="ok",
        )

    with patch("agent.routing.agent_loop.get_link_state", side_effect=_mock_state):
        _route(origin, destination, "MOCK_PAYLOAD")


def _run_interactive() -> None:
    """REPL mode: continuous prompt, route each query, type 'exit' to quit."""
    print("[main] Interactive mode. Type 'exit' to quit.")
    print("[main] Format: Send <payload> from <Origin> to <Destination>")
    print("-" * 60)
    while True:
        try:
            query = input("zeta-26> ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\n[main] Exiting.")
            break
        if not query:
            continue
        if query.lower() in ("exit", "quit", "q"):
            print("[main] Goodbye.")
            break
        intent = _parse_intent(query)
        _route(intent.origin_id, intent.destination_id, intent.payload)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(
        prog="agent",
        description="Zeta-26 Co-Pilot Routing Agent — BinaryMinds Phase 2",
    )
    parser.add_argument(
        "--query", "-q",
        type=str,
        default=None,
        help="Single routing query (e.g. 'Send HELLO from Aegis to Caelum')",
    )
    parser.add_argument(
        "--mock",
        action="store_true",
        help="Run in mock mode (no live API, no NLP — for testing)",
    )
    parser.add_argument(
        "--origin",
        type=str,
        default="Aegis",
        help="Origin planet for mock mode (default: Aegis)",
    )
    parser.add_argument(
        "--destination",
        type=str,
        default="Caelum",
        help="Destination planet for mock mode (default: Caelum)",
    )
    parser.add_argument(
        "--no-poll",
        action="store_true",
        help="Skip starting the background API poller (useful for mock mode)",
    )
    args = parser.parse_args()

    # Start background Chimera API poller unless explicitly disabled or mock mode
    if not args.no_poll and not args.mock:
        _start_background_poller()
        print("[main] Waiting 2s for initial API poll...")
        time.sleep(2)

    if args.mock:
        _run_mock(origin=args.origin, destination=args.destination)
    elif args.query:
        _run_single_query(args.query)
    else:
        _run_interactive()


if __name__ == "__main__":
    main()
