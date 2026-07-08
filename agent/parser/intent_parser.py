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

    # Build regex matching any of the active planet names
    planet_pattern = "|".join(re.escape(p) for p in planets)
    
    from_match = re.search(r'\bfrom\s+(' + planet_pattern + r')\b', raw_text, re.IGNORECASE)
    to_match = re.search(r'\bto\s+(' + planet_pattern + r')\b', raw_text, re.IGNORECASE)
    
    # Clean matches to title case to match planet list IDs
    origin = ""
    if from_match:
        matched_str = from_match.group(1).lower()
        for p in planets:
            if p.lower() == matched_str:
                origin = p
                break
                
    destination = ""
    if to_match:
        matched_str = to_match.group(1).lower()
        for p in planets:
            if p.lower() == matched_str:
                destination = p
                break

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

    return ParsedIntent(origin_id=origin, destination_id=destination, payload=payload)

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
