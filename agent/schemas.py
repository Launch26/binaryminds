from pydantic import BaseModel
from typing import List, Optional

class ParsedIntent(BaseModel):
    """Output of Member 1 NLP parser."""
    origin_id: str
    destination_id: str
    payload: str

class LiveLinkState(BaseModel):
    """Single link entry from /state API."""
    link_id: str
    planet_a: str
    planet_b: str
    capacity_units: int
    current_load: float
    load_ratio: float
    self_reported_latency_ms: Optional[float]   # null if saturated
    traffic_share: float
    status: str   # "ok" | "saturated"

class LinkEvaluation(BaseModel):
    """Per-link scores produced by the agent loop."""
    link_id: str
    predicted_congestion_penalty_ms: float
    trust_score: float
    targeting_risk_score: float
    combined_cost: float

class AgentOutput(BaseModel):
    """Mandatory output schema — matches Council specification exactly."""
    origin_id: str
    destination_id: str
    chosen_path: List[str]
    link_evaluations: List[LinkEvaluation]
    final_latency_estimate_ms: float
    explanation: str
