# 🧠 BinaryMinds — Multi-Model Routing Agent

The **Multi-Model Routing Agent** (Member 4 implementation) is the cognitive decision-making layer of the interplanetary packet routing network **Zeta-26**.  
It performs real-time telemetry extraction, runs predictive ML inferences for link parameters, validates speed-of-light physical constraints, and formats structured routing plans conforming to the Council's specifications.

> ⚠️ **Shell**: All commands below are written for **Git Bash on Windows**.  
> Do **not** use PowerShell or CMD for these commands.

---

## 📁 Project Structure

```
agent/
├── main.py                  # Agent CLI entry point (REPL & single query)
├── config.py                # Environment configurations (telemetry endpoint, fallback values)
├── schemas.py               # Pydantic data schemas for council audits
├── requirements.txt         # Python dependencies (XGBoost, scikit-learn, etc.)
│
├── routing/
│   ├── __init__.py          # Routing exports
│   ├── agent_loop.py        # Sequential node-by-node routing loop
│   ├── baseline.py          # Physics-based Dijkstra graph & Yen's alternative paths
│   ├── true_cost.py         # Enforces link formatting and computes the True Cost formula
│   ├── output_formatter.py  # Formats JSON output adhering to council schemas
│   └── test_agent_standalone.py # Standalone integration tests
│
├── models/                  # ML Predictive Models
│   ├── saved/               # Trained models (.json or .joblib binaries)
│   ├── congestion_model.py  # XGBoost Congestion model wrapper
│   ├── trust_model.py       # XGBoost Telemetry Trust model wrapper
│   ├── targeting_model.py   # XGBoost Targeting Risk model wrapper
│   ├── trainer.py           # Training script for the models
│   ├── csv_loader.py        # Feature csv parser and loader
│   └── evaluate.py          # Validation script for ML predictions
│
├── data/                    # Live Telemetry and Features
│   ├── api_client.py        # Pulls live status updates from `/api/simulation/state`
│   ├── features.py          # Prepares data vectors for ML predictions
│   ├── etl.py               # Shape checks and ETL logic
│   ├── test_api.py          # API mock test
│   └── test_etl.py          # ETL test
│
└── parser/                  # Natural Language Intent Parsing
    ├── config_validator.py  # Validates runtime universe configuration
    ├── intent_parser.py     # Parses query text for origin, destination, and payload
    └── test_parser.py       # Parser test
```

---

## ⚙️ Environment Setup (Git Bash on Windows)

### Prerequisites

| Tool | Version | Check |
|------|---------|-------|
| Python | **3.12** | `py -3.12 --version` |
| Git Bash | any | comes with Git for Windows |

---

### 🐍 Virtual Environment Setup

```bash
# 1. Navigate to the agent directory
cd agent

# 2. Create the virtual environment
py -3.12 -m venv venv

# 3. Activate the environment
source venv/Scripts/activate

# 4. Install all machine learning and utility dependencies
pip install -r requirements.txt
```

---

## ▶️ Running the Agent

Ensure that your virtual environment is **active** (indicated by `(venv)` in the prompt) and the FastAPI backend server is running (`http://localhost:8000`).

### 1. Interactive REPL Mode
Starts a command shell to continuously process routing requests:
```bash
python -m agent.main
```

### 2. Single-Query Dispatch Mode
Runs a single query parsing origin/destination and outputs the JSON response:
```bash
python -m agent.main --query "Route a high-priority packet from Aegis to Caelum saying 'HELLO WORLD'"
```

### 3. Isolated Mock Mode (For offline testing)
Allows testing pathfinding and ML reasoning offline without requesting live state from the API server:
```bash
python -m agent.main --mock
# Or with a single query
python -m agent.main --query "Route from Aegis to Caelum" --mock
```

---

## 🧪 Verification & Testing

### 1. Running Automated Tests (`pytest`)
Executes all unit tests in the agent folder:
```bash
# From the root directory (BinaryMinds/)
python -m pytest agent/ -v
```

### 2. Standalone Integration Tests
Validates Dijkstra baseline calculation, Yen's alternative rerouting on severs, and the Speed-of-Light physical violation trust override:
```bash
# From the root directory (BinaryMinds/)
python -m agent.routing.test_agent_standalone
```

---

## 🛡️ Key Routing Rules (DO NOT violate)

- **Speed-of-Light Trust Gate**: If any link self-reports a latency faster than physics allows (`self_reported < (base_phys - 1e-5)`), it is flagged as a telemetry spoofing attempt, and the trust score is instantly overridden to `0.0`.
- **True Cost calculation**:
  $$\text{True Cost} = \text{latency} + \frac{c_1}{\text{trust} + \epsilon} + c_2 \cdot \text{targeting\_risk}$$
  Where $c_1 = 1000.0, c_2 = 500.0, \epsilon = 10^{-5}$
- **Alphabetical Link IDs**: All links must have alphabetically sorted node names (e.g. `Aegis-Dawn` instead of `Dawn-Aegis`) to correctly match ML training datasets and backend state cache keys.
- **Dynamic Hot-Reloading**: Universe configuration metadata and physical distances are reloaded from `universe-config.json` dynamically per-query to support hot-swapping configurations at runtime.
