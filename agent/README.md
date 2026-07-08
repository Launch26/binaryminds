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

---

# Systems Operational Verification Protocol

## Interactive Debugging and Testing Guide with your AI Assistant

This document contains instructions to test, analyze, and debug your unified Phase 2 React / Python application stack. It outlines how to execute local verification checks and how to use me (your integrated AI assistant) to resolve tracebacks or algorithmic drift during development.

### 1. System Dependency Setup & Verification

Before running integration tests, verify your environment is initialized correctly:

```bash
# Verify Local Ollama instance is active and has Llama3 pulled
ollama list

# If Llama3 is absent, pull the 8B parameter model
ollama pull llama3

# Confirm Python virtual environment contains necessary ML and async dependencies
pip list | grep -E "pandas|numpy|httpx|pydantic|instructor|scikit-learn"
```

### 2. Integrated Execution Flow (Step-by-Step Test Sequence)

To verify that your modules communicate without data corruption, execute testing in this sequential hierarchy:

`[Level 1: Math & Memory] ──► [Level 2: NLP Parser] ──► [Level 3: ML Pipeline] ──► [Level 4: Live Poller]`

#### Level 1: Geometric & Scaled Memory Verification

Run the python integration script compiled in `test_system_integration.py` to confirm that coordinate scaling transformations ($Z=0$), clockwise perimeter angular placement equations, and atomic data storage caches do not contain mixed-unit overlap anomalies.

```bash
python -m agent.test_system_integration
```

#### Level 2: NLP Parser Boundary Check

Run Member 1's custom test client to verify that Llama 3 parses conversational commands, normalizes case variations, strips out structural language prepositions, and raises expected ValueErrors for invalid destination mappings.

```bash
python -m parser.test_parser
```

#### Level 3: Offline Feature Validation

Test that Member 2's feature vectors feed smoothly into Member 3's inference engines:

```bash
python -m agent.data.test_etl
```

### 3. How to Debug System Errors Using Me

When developing Phase 2, you may encounter system integration issues. Here is how you can paste error logs, tracebacks, or visual behavior descriptions to me so I can help you solve them:

#### Scenario A: Local Ollama / Instructor Schema Validation Errors

If you get a Pydantic ValidationError when running the NLP input console, copy the raw terminal exception output and ask me:

> "I ran my NLP Parser test file and Instructor raised a validation exception on output intent mapping. Here is the traceback: `[PASTE TRACEBACK]`. Why did the LLM output break the schema contract, and how can we harden our SYSTEM_PROMPT to fix it?"

#### Scenario B: Dynamic Rerouting or Dijkstra Weight Deviations

If you observe that your pathfinder is selecting sub-optimal pathways or routing through dead/saturated links, print your state payloads and ask me:

> "My routing agent computed a path that ignores active congestion penalties or fails to detour around a spoofed link. Here is the active link state from Zustand starGridStore.ts: `[PASTE JSON]` and here is the computed path ledger: `[PASTE PATH]`. Help me debug why the routing cost function is miscalculating."

#### Scenario C: Three.js Rendering Glitches & Clipping

If your planets do not align with your grid, or if towers and connectors look misplaced, share your camera coordinates and ask me:

> "My planetary meshes are rendering, but the procedural towers are not locked onto the planet's outer boundary, or the background coordinate grid is missing. Here are my ThreeJS canvas properties and scaling functions: `[PASTE JSX CODE]`. Explain why the visual units are misaligned and how to correct the camera's perspective field of view."

### 4. Phase 2 Demonstration Checklist

Use this checklist during your simulated rehearsals to ensure that your integrated system meets the Phase 2 grading criteria:

- [ ] **State Resilience**: Manually kill a node or saturate a link in the Chaos Panel. The pathfinder must dynamically recalculate the path and redraw the thinned R3F vector laser filaments in under 20 milliseconds.
- [ ] **ML Inference Accuracy**: Select an active link. The Multi-Model Sidebar must display raw telemetry metrics alongside live predictions showing Trust Score percentages and Jamming likelihoods.
- [ ] **Co-Pilot Evaluation Auditing**: The Output Ledger Card must display a readable, natural language string explaining exactly why the algorithm selected a detour over the physical shortest path under adversarial threat conditions.
- [ ] **Zero-Latency State Polling**: Verify that background polling operations do not block the thread or stutter the 3D orbit camera animations.

