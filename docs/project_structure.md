# Project Structure & Setup Guide
## BinaryMinds · Phase 2 · Zeta-26 Co-Pilot Agent

---

## Repository Layout

```
binaryminds/
│
├── backend/                            ← Phase 1 FastAPI backend (do not modify)
│   ├── main.py                         ← FastAPI app entry point
│   ├── requirements.txt                ← Python dependencies
│   ├── models/
│   │   ├── universe.py                 ← UniverseConfig, NodeModel, UniverseMetadata
│   │   ├── packet.py                   ← Packet, HopEntry, LatencyBreakdown
│   │   └── edge.py                     ← EdgeModel
│   ├── services/
│   │   ├── parser.py                   ← Config loader (cached singleton)
│   │   ├── dijkstra.py                 ← Graph builder + Dijkstra + tower routing
│   │   ├── latency.py                  ← Physics functions (void, atmosphere, fiber, tower)
│   │   ├── translator.py               ← Codex base-N encode/decode
│   │   └── packet.py                   ← Full delivery lifecycle orchestrator
│   ├── routers/
│   │   ├── universe.py                 ← GET /api/universe/init
│   │   ├── routing.py                  ← POST /api/route/find
│   │   ├── latency.py                  ← POST /api/latency/calculate
│   │   └── simulation.py               ← POST /api/simulation/send|kill|reset
│   └── tests/
│       ├── test_api.py
│       ├── test_dijkstra.py
│       ├── test_latency.py
│       ├── test_parser.py
│       ├── test_translator.py
│       └── test_universe_update.py
│
├── frontend/                           ← Phase 1 React frontend (do not modify)
│   ├── src/
│   │   ├── App.tsx
│   │   ├── components/
│   │   └── utils/
│   └── package.json
│
├── challenge/                          ← Phase 2 data package (read-only)
│   ├── DATASETS.md
│   ├── universe-config.json            ← Extended config with interplanetary_links
│   ├── link_traffic_history.csv        ← Congestion training data
│   ├── link_telemetry.csv              ← Trust training data
│   └── link_incident_history.csv       ← Targeting risk training data
│
├── agent/                              ← Phase 2 Co-Pilot Agent (build here)
│   ├── parser/                         ← Member 1
│   │   ├── __init__.py
│   │   ├── intent_parser.py            ← LLM + Pydantic NLP extraction
│   │   └── config_validator.py         ← Planet name validation
│   │
│   ├── data/                           ← Member 2
│   │   ├── __init__.py
│   │   ├── etl.py                      ← CSV loading + feature engineering
│   │   ├── features.py                 ← Feature vector construction per link
│   │   └── api_client.py               ← Async /state polling client
│   │
│   ├── models/                         ← Member 3
│   │   ├── __init__.py
│   │   ├── csv_loader.py               ← Member 3: direct CSV loading (no Member 2 dependency)
│   │   ├── congestion_model.py         ← Congestion predictor train + infer
│   │   ├── trust_model.py              ← Trust scorer train + infer
│   │   ├── targeting_model.py          ← Targeting risk tracker train + infer
│   │   ├── trainer.py                  ← Unified training entry point
│   │   └── saved/                      ← Serialized artifacts
│   │       ├── congestion.pkl
│   │       ├── trust.pkl
│   │       ├── targeting.pkl
│   │       ├── drift_map.json          ← Precomputed per-link drift (for Member 4)
│   │       └── rolling_share.json      ← Precomputed rolling share (for Member 4)
│   │
│   ├── routing/                        ← Member 4
│   │   ├── __init__.py
│   │   ├── baseline.py                 ← Phase 1 Dijkstra re-export wrapper
│   │   ├── agent_loop.py               ← Sequential node-by-node agent
│   │   ├── true_cost.py                ← True Cost formula
│   │   └── output_formatter.py         ← Unified JSON report builder
│   │
│   ├── schemas.py                      ← Shared Pydantic schemas (all members agree on this first)
│   ├── config.py                       ← Paths, constants, tunable C1/C2
│   ├── mock_data.py                    ← Dev-time stubs (remove before final demo)
│   ├── main.py                         ← Agent entry point (CLI + API mode)
│   └── requirements.txt                ← Phase 2 Python dependencies
│
├── docs/                               ← Documentation (this folder)
│   ├── overview.md
│   ├── project_structure.md            ← This file
│   ├── member1_nlp_parser.md
│   ├── member2_data_pipeline.md
│   ├── member3_ml_models.md
│   ├── member4_routing_agent.md
│   ├── api_reference.md
│   └── phase2_analysis.md
│
├── universe-config.json                ← Phase 1 config (backend uses this)
├── start.bat                           ← Phase 1 startup (backend + frontend)
└── README.md
```

---

## Environment Setup

### Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Python | 3.11+ | Agent backend |
| Node.js | 18+ | Phase 1 frontend (unchanged) |
| Ollama | Latest | Local LLM for NLP parsing |
| Git | Any | Version control |

---

### Phase 2 Agent Setup

```bash
# 1. Navigate to the agent folder
cd binaryminds/agent

# 2. Create a virtual environment
python -m venv .venv

# 3. Activate it
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

# 4. Install dependencies
pip install -r requirements.txt
```

### `agent/requirements.txt` (to be created by Member 2)
```
httpx
pydantic>=2.0
instructor
ollama
pandas
polars
scikit-learn
xgboost
joblib
networkx
numpy
python-dotenv
```

---

### Ollama Setup (Member 1)

```bash
# Install Ollama from https://ollama.com
# Then pull the model:
ollama pull llama3

# Verify it runs:
ollama run llama3 "Hello"
```

---

### Train the ML Models (Member 3)

```bash
# From binaryminds/agent/
python -m models.trainer

# This reads CSVs from ../challenge/ and writes:
# models/saved/congestion.pkl
# models/saved/trust.pkl
# models/saved/targeting.pkl
```

---

### Run the Agent (Member 4)

```bash
# Interactive CLI mode
python agent/main.py

# Example input prompt:
# > Send the navigation package from Aegis to Caelum immediately

# Or run with a single query argument:
python agent/main.py --query "Route emergency data from Boreas to Fenix"
```

---

### Run Phase 1 Backend + Frontend (unchanged)

```bash
# From binaryminds/ root — double-click or run:
start.bat

# Or manually:
# Terminal 1 — backend
cd backend
.venv\Scripts\activate
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Terminal 2 — frontend
cd frontend
npm install
npm run dev
```

---

## Shared Schemas (`agent/schemas.py`)

All four members agree on and import from this single file to avoid integration conflicts:

```python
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
```

---

## Shared Config (`agent/config.py`)

```python
import os
from pathlib import Path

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
```

---

## Git Workflow

```bash
# Each member works on their own branch
git checkout -b feature/member1-nlp-parser
git checkout -b feature/member2-data-pipeline
git checkout -b feature/member3-ml-models
git checkout -b feature/member4-routing-agent

# Commit frequently with descriptive messages
git add agent/parser/intent_parser.py
git commit -m "feat(parser): add Ollama intent extraction with Pydantic schema"

# Merge into main when ready
git checkout main
git merge feature/member1-nlp-parser
```

---

## Integration Order

```
All four members start simultaneously on Day 1.

Member 1  →  writes schemas.py (team agrees first) → then NLP parser
Member 2  →  Task A: ETL pipeline  (no dependency)
             Task B: API client    (no dependency, separate branch)
Member 3  →  reads CSVs directly via csv_loader.py → trains models → saves .pkl + .json maps
Member 4  →  uses mock_data.py for all external dependencies → integrates real modules Day 3

Delivery checkpoints:
  End of Day 2: Member 3 → delivers models/saved/*.pkl + drift_map.json + rolling_share.json
  End of Day 2: Member 1 → delivers working parse_and_validate()
  End of Day 2: Member 2 → delivers api_client.py (ETL can still be in progress)
  Day 3:        Member 4 → full integration, end-to-end test, chaos test
```
