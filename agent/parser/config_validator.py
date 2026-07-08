import json
from pathlib import Path
from agent.schemas import ParsedIntent

def load_valid_planets(config_path: Path) -> set[str]:
    """Load the set of valid planet IDs from universe-config.json."""
    with open(config_path, encoding="utf-8") as f:
        data = json.load(f)
    return {node["id"] for node in data["nodes"]}

def validate_intent(intent: ParsedIntent, config_path: Path) -> ParsedIntent:
    """
    Validate that origin and destination are real planets in the universe config.
    Raises ValueError with a descriptive message on failure.
    Normalizes inputs to secure case-insensitive containment checks.
    """
    # 1. Upfront Null/Empty Check (Gating)
    if not intent.origin_id or not intent.origin_id.strip():
        raise ValueError("Origin planet identifier is null, empty, or missing.")
    if not intent.destination_id or not intent.destination_id.strip():
        raise ValueError("Destination planet identifier is null, empty, or missing.")

    valid = load_valid_planets(config_path)
    
    # 2. Case-Insensitive String Normalization
    norm_origin = intent.origin_id.strip().title()
    norm_destination = intent.destination_id.strip().title()
    
    if norm_origin not in valid:
        raise ValueError(
            f"Unknown origin planet: '{intent.origin_id}'. "
            f"Valid planets: {sorted(valid)}"
        )
    if norm_destination not in valid:
        raise ValueError(
            f"Unknown destination planet: '{intent.destination_id}'. "
            f"Valid planets: {sorted(valid)}"
        )
    if norm_origin == norm_destination:
        raise ValueError("Origin and destination must be different planets.")
    
    # 3. Explicitly overwrite intent properties with normalized strings
    intent.origin_id = norm_origin
    intent.destination_id = norm_destination
    
    return intent
