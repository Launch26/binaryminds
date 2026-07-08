"""
output_formatter.py — Unified JSON Report Builder.

Serializes AgentOutput to the Council-mandated JSON schema.
This is intentionally thin — all business logic lives in agent_loop.py.

CRITICAL: The output schema is graded exactly. Missing or renamed fields
cause immediate disqualification. Do not modify field names.

Expected output shape:
{
  "origin_id": "Caelum",
  "destination_id": "Aegis",
  "chosen_path": ["Caelum", "Elysium", "Aegis"],
  "link_evaluations": [
    {
      "link_id": "Aegis-Elysium",          ← alphabetical always
      "predicted_congestion_penalty_ms": 12.4,
      "trust_score": 0.91,
      "targeting_risk_score": 0.18,
      "combined_cost": 44.2
    }
  ],
  "final_latency_estimate_ms": 88.7,
  "explanation": "..."
}
"""

import json
from agent.schemas import AgentOutput


def to_json(output: AgentOutput, indent: int = 2) -> str:
    """
    Serialize AgentOutput to the Council-required JSON string.

    Uses Pydantic's model_dump_json() to guarantee all field names
    match the schema exactly (no aliasing, no snake_case conversion).

    All link_id values must already be alphabetically sorted —
    that invariant is enforced upstream by make_link_id() in true_cost.py.
    """
    return output.model_dump_json(indent=indent)


def to_dict(output: AgentOutput) -> dict:
    """
    Return AgentOutput as a plain Python dict.
    Useful for embedding in larger response payloads or logging.
    """
    return output.model_dump()


def print_output(output: AgentOutput) -> None:
    """
    Pretty-print the final routing report to stdout.
    Used in interactive CLI mode and for demo verification.
    """
    separator = "=" * 62
    print(f"\n{separator}")
    print("  ZETA-26 ROUTING REPORT")
    print(separator)
    print(to_json(output))
    print(f"{separator}\n")
