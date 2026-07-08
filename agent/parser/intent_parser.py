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
