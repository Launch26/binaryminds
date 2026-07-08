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
