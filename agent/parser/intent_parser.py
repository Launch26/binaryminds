import re
import json
import instructor
import ollama
from pathlib import Path
from pydantic import BaseModel
from agent.schemas import ParsedIntent
from agent import config

SYSTEM_PROMPT = """You are a routing intent extractor for the Zeta-26 interplanetary network.
Extract three fields from the user's message:
- origin_id: the source planet (must be formatted as TitleCase, e.g., 'Aegis', 'Caelum', etc.)
- destination_id: the destination planet (must be formatted as TitleCase)
- payload: the message or data to be transmitted. You MUST strip away all conversational prepositions, instructions, and noise (such as 'send from', 'route to', 'immediately', 'transmit', etc.) so that you extract ONLY the pure data/message payload.

If origin or destination cannot be determined, set them to null.
Return ONLY valid JSON matching the schema. Do not add explanations."""

def parse_intent_fallback(raw_text: str) -> ParsedIntent:
    """Regex-based fallback that matches planet names case-insensitively using current config."""
    try:
        with open(config.UNIVERSE_CFG, encoding="utf-8") as f:
            data = json.load(f)
            planets = [node["id"] for node in data.get("nodes", [])]
    except Exception:
        planets = ["Aegis", "Boreas", "Dawn", "Elysium", "Fenix", "Caelum"]

    # 1. Locate mentioned active planets in order of occurrence
    mentioned_planets = []
    for p in planets:
        matches = list(re.finditer(r'\b' + re.escape(p) + r'\b', raw_text, re.IGNORECASE))
        for m in matches:
            mentioned_planets.append((p, m.start()))
    
    # Sort by order of appearance in the query
    mentioned_planets.sort(key=lambda x: x[1])
    mentioned_planet_ids = [item[0] for item in mentioned_planets]

    # 2. Parse explicitly defined "from <Planet>"
    detected_origin = None
    from_match = re.search(r'\bfrom\s+([A-Za-z]+)\b', raw_text, re.IGNORECASE)
    if from_match:
        candidate = from_match.group(1).title()
        if candidate in planets:
            detected_origin = candidate

    # 3. Parse explicitly defined "to <Planet>"
    detected_destination = None
    to_match = re.search(r'\bto\s+([A-Za-z]+)\b', raw_text, re.IGNORECASE)
    if to_match:
        candidate = to_match.group(1).title()
        if candidate in planets:
            detected_destination = candidate

    # 4. Handle "Needs / Wants" syntax (e.g. "Caelum needs payload from Fenix")
    needs_match = re.search(r'\b([A-Za-z]+)\s+(?:needs|wants|requests|requires)\b', raw_text, re.IGNORECASE)
    if needs_match:
        candidate = needs_match.group(1).title()
        if candidate in planets:
            detected_destination = candidate

    # 5. Fallback heuristics for mentioned planets
    if not detected_origin and not detected_destination:
        if len(mentioned_planet_ids) >= 2:
            detected_origin = mentioned_planet_ids[0]
            detected_destination = mentioned_planet_ids[1]
        elif len(mentioned_planet_ids) == 1:
            detected_origin = mentioned_planet_ids[0]
    elif detected_origin and not detected_destination:
        remaining = [p for p in mentioned_planet_ids if p != detected_origin]
        if remaining:
            detected_destination = remaining[0]
    elif not detected_origin and detected_destination:
        remaining = [p for p in mentioned_planet_ids if p != detected_destination]
        if remaining:
            detected_origin = remaining[0]

    # Extract payload (look for quoted text first, then stating/saying phrases)
    payload = ""
    quotes_match = re.search(r'["\'](.*?)["\']', raw_text)
    if quotes_match:
        payload = quotes_match.group(1)
    else:
        payload_match = re.search(r'(?:stating|message|payload|saying)\s+(.+)$', raw_text, re.IGNORECASE)
        if payload_match:
            payload = payload_match.group(1).strip()
        else:
            payload = "ZETA_BEACON"

    return ParsedIntent(
        origin_id=detected_origin or "",
        destination_id=detected_destination or "",
        payload=payload
    )

def _is_ollama_online(host: str = "localhost", port: int = 11434, timeout: float = 0.5) -> bool:
    """Perform a fast socket-based connection check to see if Ollama port is open."""
    import socket
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except Exception:
        return False

def parse_intent(raw_text: str) -> ParsedIntent:
    """
    Parse unstructured natural-language text into a structured routing intent.
    Uses a local Ollama LLM with Instructor to enforce the Pydantic schema.
    Falls back to regex-based parsing if Ollama is unavailable or fails.
    """
    # Upfront socket check to prevent third-party connection warnings printed to stderr
    if not _is_ollama_online():
        return parse_intent_fallback(raw_text)

    try:
        client = instructor.from_provider("ollama/llama3")
        result = client.chat.completions.create(
            model="llama3",
            response_model=ParsedIntent,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": raw_text},
            ],
            timeout=3.0,
        )
        return result
    except Exception:
        return parse_intent_fallback(raw_text)
