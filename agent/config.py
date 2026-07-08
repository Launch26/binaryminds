import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from agent/.env
load_dotenv(Path(__file__).resolve().parent / ".env")

# Paths
ROOT          = Path(__file__).resolve().parent.parent
CHALLENGE_DIR = ROOT / "challenge"
MODELS_DIR    = Path(__file__).resolve().parent / "models" / "saved"

CSV_TRAFFIC   = CHALLENGE_DIR / "link_traffic_history.csv"
CSV_TELEMETRY = CHALLENGE_DIR / "link_telemetry.csv"
CSV_INCIDENTS = CHALLENGE_DIR / "link_incident_history.csv"
UNIVERSE_CFG  = CHALLENGE_DIR / "universe-config.json"

# Chimera Live API
API_BASE_URL  = "https://chimera.launch26.space"
API_KEY       = os.getenv("CHIMERA_API_KEY", "binaryminds-659db77009f390df")
POLL_INTERVAL = 10.0   # seconds

# True Cost formula weights
C1 = 50.0   # Trust penalty weight
C2 = 30.0   # Targeting risk weight

# Saturation threshold (from DATASETS.md)
SATURATION_LOAD_RATIO = 0.90