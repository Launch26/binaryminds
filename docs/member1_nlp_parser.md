# Member 1 — NLP Parser & Config Validator
## Role: The Gateway
### BinaryMinds · Phase 2

---

## Responsibility

You own the system's **entry point**. Every routing request starts as a raw, unstructured sentence typed by a user. Your module converts that sentence into a validated, structured routing intent that the rest of the pipeline can process.

No other module handles user input. If your parser fails or misidentifies a planet, the entire routing chain is wrong from the start.

---

## Deliverables

| File | Purpose |
|------|---------|
| `agent/parser/intent_parser.py` | LLM-based extraction of origin, destination, payload |
| `agent/parser/config_validator.py` | Validates extracted planet names against universe config |
| `agent/parser/__init__.py` | Exports `parse_and_validate(text: str) -> ParsedIntent` |

---

## Tech Stack

| Tool | Version | Why |
|------|---------|-----|
| **Ollama** | Latest | Runs Llama 3 locally — no API cost, no external dependency, full data privacy |
| **Llama 3 (8B)** | via Ollama | Lightweight enough for sub-second parsing, strong enough for intent extraction |
| **Instructor** | `>=1.0` | Forces the LLM to output a strict JSON structure matching a Pydantic schema |
| **Pydantic** | `>=2.0` | Schema definition and validation |
| **Python** | 3.11+ | Language |

---

## Setup

### Install Ollama

Download from [https://ollama.com](https://ollama.com) and install.

```bash
# Pull the model (one-time, ~4.7 GB download)
ollama pull llama3

# Confirm it works
ollama run llama3 "Extract origin and destination from: send data from Aegis to Caelum"
```

### Install Python dependencies

```bash
cd binaryminds/agent
pip install ollama instructor pydantic
```

---

## Data Flow

```
User Input (raw string)
        │
        ▼
  intent_parser.py
  ├── Sends text to Ollama (Llama 3) with system prompt
  ├── Instructor enforces ParsedIntent schema on LLM output
  └── Returns: { origin_id, destination_id, payload }
        │
        ▼
  config_validator.py
  ├── Loads valid planet list from challenge/universe-config.json
  ├── Normalizes extracted planet names to TitleCase
  ├── Checks origin_id and destination_id are valid planets
  └── Raises ValidationError with a helpful message if invalid
        │
        ▼
  ParsedIntent  →  Member 4 (routing agent)
```

---

## Implementation Guide

### `agent/parser/intent_parser.py`

```python
import instructor
import ollama
from pydantic import BaseModel
from agent.schemas import ParsedIntent

# Valid planet names — loaded from config_validator, but also known here for the prompt
PLANET_LIST = ["Aegis", "Boreas", "Dawn", "Elysium", "Fenix", "Caelum"]

SYSTEM_PROMPT = """You are a routing intent extractor for the Zeta-26 interplanetary network.
Extract three fields from the user's message:
- origin_id: the source planet (must be formatted as TitleCase, e.g., 'Aegis', 'Caelum', etc.)
- destination_id: the destination planet (must be formatted as TitleCase)
- payload: the message or data to be transmitted. You MUST strip away all conversational prepositions, instructions, and noise (such as 'send from', 'route to', 'immediately', 'transmit', etc.) so that you extract ONLY the pure data/message payload.

If origin or destination cannot be determined, set them to null.
Return ONLY valid JSON matching the schema. Do not add explanations."""

def parse_intent(raw_text: str) -> ParsedIntent:
    """
    Parse unstructured natural-language text into a structured routing intent.
    Uses a local Ollama LLM with Instructor to enforce the Pydantic schema.
    """
    client = instructor.from_provider("ollama/llama3")
    
    result = client.chat.completions.create(
        model="llama3",
        response_model=ParsedIntent,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": raw_text},
        ],
    )
    return result
```

### `agent/parser/config_validator.py`

```python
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
```

### `agent/parser/__init__.py`

```python
from pathlib import Path
from agent.parser.intent_parser import parse_intent
from agent.parser.config_validator import validate_intent
from agent.schemas import ParsedIntent
from agent import config

def parse_and_validate(raw_text: str) -> ParsedIntent:
    """
    Full pipeline: raw user text → validated ParsedIntent.
    Entry point for Member 4's agent loop.
    """
    intent = parse_intent(raw_text)
    intent = validate_intent(intent, config.UNIVERSE_CFG)
    return intent
```

---

## Testing Your Module Independently

Create `agent/parser/test_parser.py`:

```python
from agent.parser import parse_and_validate

TEST_CASES = [
    "Send the navigation package from Aegis to Caelum immediately",
    "Route emergency data from Boreas to Fenix as fast as possible",
    "Transmit core logs from Dawn to Elysium, payload: SYSTEM_REPORT_7",
    "caelum needs the update from aegis",                # lowercase test
    "Get the data from Earth to Mars",                   # invalid planets — should raise
]

for text in TEST_CASES:
    print(f"\nInput : {text}")
    try:
        result = parse_and_validate(text)
        print(f"Output: origin={result.origin_id}, dest={result.destination_id}, payload={result.payload!r}")
    except ValueError as e:
        print(f"Error : {e}")
```

```bash
# Run from binaryminds/agent/
python -m parser.test_parser
```

---

## Interface Contract (for integration with Member 4)

Your module exports a single clean function:

```python
from agent.parser import parse_and_validate

# Input:  raw string
# Output: ParsedIntent(origin_id="Aegis", destination_id="Caelum", payload="HELLO")
# Raises: ValueError if planet names are invalid or LLM cannot parse intent
intent = parse_and_validate("Send HELLO from Aegis to Caelum")
```

Member 4 calls this at the top of the agent loop. Your output is a `ParsedIntent` Pydantic model — do not return raw dicts.

---

## Edge Cases to Handle

| Input | Expected Behaviour |
|-------|--------------------|
| Planet names in lowercase (`"aegis"`) | LLM should normalize / Config validator TitleCases — test this |
| Invalid planet name (`"Earth"`) | `validate_intent` raises `ValueError` |
| Same origin and destination | Raise `ValueError` |
| No payload detectable | Set `payload = ""` (empty string, not null) |
| Ambiguous message (no clear planets) | LLM returns `null` → raise `ValueError` |
| Very long payloads | Should still extract correctly — stress test |

---

## Commit Checklist

- [x] `intent_parser.py` — Ollama + Instructor extraction working
- [x] `intent_parser.py` — Hardened SYSTEM_PROMPT stripping conversational noise and enforcing TitleCase naming rules
- [x] `config_validator.py` — planet name validation against `universe-config.json`
- [x] `config_validator.py` — robust null/empty input checks raising ValueErrors
- [x] `config_validator.py` — secure case-insensitive normalization (TitleCase mapping) on origin/destination values
- [x] `__init__.py` — clean `parse_and_validate()` export
- [x] Test file covering at least 5 cases including failure cases
- [x] Works with mock call `parse_and_validate("Send data from Aegis to Caelum")`
