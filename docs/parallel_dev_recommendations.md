# Recommendations: Parallel Development Optimization
## BinaryMinds · Phase 2 · Independence Audit

---

## Problem: Current Coupling Points

The initial docs had three hidden dependency chains that would force members to wait on each other:

### Coupling 1 — Member 3 depends on Member 2's ETL functions

```python
# member3 trainer.py was importing:
from agent.data.features import build_congestion_features   # ← Member 2's code
from agent.data.features import build_trust_features
from agent.data.features import build_targeting_features
```

**Impact**: Member 3 cannot start training until Member 2 finishes the ETL pipeline.

### Coupling 2 — Member 4's agent loop imports Member 2's runtime maps

```python
# agent_loop.py was importing:
from agent.data.features import get_historical_drift_map    # ← Member 2's code
from agent.data.features import get_rolling_share_map       # ← Member 2's code
```

**Impact**: Member 4 cannot run the agent without Member 2 providing these functions.

### Coupling 3 — Member 4 loads Member 3's models by hardcoded path

The model loading was implicit — if Member 3 hasn't trained yet, Member 4 gets a FileNotFoundError and cannot test the agent loop at all.

---

## Solution: Precomputed Artifacts Pattern

The fix is to make each member **own their own artifacts** and share through files, not function calls:

```
Member 2  →  owns:  agent/data/etl.py, agent/data/api_client.py
                    Provides: raw CSV loaders as utility (optional to use)

Member 3  →  owns:  agent/models/saved/congestion.pkl
                    agent/models/saved/trust.pkl
                    agent/models/saved/targeting.pkl
                    agent/models/saved/drift_map.json       ← NEW
                    agent/models/saved/rolling_share.json   ← NEW
                    (Member 3 computes and SAVES these — Member 4 just loads them)

Member 4  →  owns:  agent/routing/* + agent/main.py
                    Loads Member 3's .pkl and .json files at startup
                    Uses Member 2's live API client (only needs is_link_available())
```

---

## What Changed in Each Doc

### member3_ml_models.md — Changes Made
1. **Added direct CSV loading section**: Member 3 reads CSVs independently using Pandas, without calling Member 2's feature functions. Member 2's ETL is a nice-to-have convenience, not a hard dependency.
2. **Member 3 now computes and saves `drift_map.json` and `rolling_share.json`** to `models/saved/` as part of the training step — these are lookup tables that Member 4 loads.
3. **Added `mock_training_data.py`** in the models folder so Member 3 can validate their training pipeline works before the real CSVs are connected.
4. Updated the `trainer.py` to also save the lookup maps.

### member4_routing_agent.md — Changes Made
1. **Removed all imports from `agent.data.features`** — `agent_loop.py` no longer touches Member 2's code at import time.
2. **`agent_loop.py` now loads `drift_map.json` and `rolling_share.json` from Member 3's `models/saved/`** using plain `json.load()` — no cross-member function call.
3. **Added mock mode**: Member 4 can run the full agent loop with mock API state and mock model scores, without needing Member 2 or Member 3's code to be ready.

### member2_data_pipeline.md — Changes Made
1. **Separated ETL and API client into two fully independent tasks** — Member 2 can commit one without the other.
2. **Made it clear**: ETL is a library of utility functions. Member 3 may call them, but Member 3 also has its own direct CSV loading path. There is no "must use Member 2's functions" requirement.
3. **Added explicit interface contract** — what Member 2 guarantees to deliver and when.

---

## Revised Member Independence Map

```
┌─────────────────────────────────────────────────────────┐
│  ALL MEMBERS START DAY 1 — NO WAITING                   │
│                                                         │
│  Member 1                                               │
│  ├── Needs: Ollama, Pydantic (external only)           │
│  ├── Blocked by: Nobody                                 │
│  └── Delivers: parse_and_validate() function            │
│                                                         │
│  Member 2                                               │
│  ├── Needs: CSV files (already in challenge/)          │
│  │         Chimera API (external only)                  │
│  ├── Blocked by: Nobody                                 │
│  └── Delivers: ETL utils + api_client.py               │
│                                                         │
│  Member 3                                               │
│  ├── Needs: CSV files (already in challenge/)          │
│  ├── Blocked by: Nobody (reads CSVs directly)          │
│  └── Delivers: .pkl models + drift_map.json            │
│                  + rolling_share.json                   │
│                                                         │
│  Member 4                                               │
│  ├── Needs: Member 1 output (mock until ready)         │
│  │          Member 2 api_client (mock until ready)      │
│  │          Member 3 .pkl files (mock until ready)      │
│  ├── Blocked by: Nobody (has mock mode for all)        │
│  └── Delivers: Full agent pipeline + JSON output        │
└─────────────────────────────────────────────────────────┘
```

---

## The Mock Data Contract

A shared `agent/mock_data.py` file (already added to project_structure.md) provides stubs that every member can use while waiting for others:

```python
# agent/mock_data.py — REMOVE BEFORE FINAL DEMO

MOCK_PARSED_INTENT = {
    "origin_id": "Aegis",
    "destination_id": "Caelum",
    "payload": "TEST_PAYLOAD",
}

MOCK_LINK_STATE = {
    "Aegis-Elysium": {
        "status": "ok",
        "self_reported_latency_ms": 42.0,
        "load_ratio": 0.5,
        "current_load": 101.0,
        "traffic_share": 0.08,
    },
    "Caelum-Elysium": {
        "status": "ok",
        "self_reported_latency_ms": 38.0,
        "load_ratio": 0.4,
        "current_load": 33.2,
        "traffic_share": 0.05,
    },
}

MOCK_DRIFT_MAP = {link: 2.0 for link in [
    "Aegis-Boreas", "Aegis-Dawn", "Aegis-Elysium",
    "Boreas-Dawn", "Boreas-Elysium", "Boreas-Fenix",
    "Caelum-Dawn", "Caelum-Elysium", "Caelum-Fenix",
    "Dawn-Elysium", "Dawn-Fenix", "Elysium-Fenix",
]}

MOCK_ROLLING_SHARE = {link: 0.083 for link in MOCK_DRIFT_MAP}
```

---

## Recommended Git Branch Structure

```
main
├── feature/m1-nlp-parser          ← Member 1 works here
├── feature/m2-etl-pipeline        ← Member 2 (ETL part)
├── feature/m2-api-client          ← Member 2 (API part — can be separate branch)
├── feature/m3-ml-models           ← Member 3 works here
└── feature/m4-routing-agent       ← Member 4 works here
```

Members 1, 2 (both branches), and 3 can all be merged as soon as they're ready. Member 4 merges last after smoke-testing against real member outputs.

---

## Daily Sync Checkpoints

| Time | Action |
|------|--------|
| Start of Day 1 | Agree on `agent/schemas.py` together — this is the **only** shared contract |
| Mid Day 1 | Each member confirms their mock-mode test passes |
| End of Day 2 | Member 3 delivers `.pkl` files + drift/rolling maps to Member 4 |
| End of Day 2 | Member 1 delivers `parse_and_validate()` to Member 4 |
| Day 3 | Member 4 integrates all modules; end-to-end test with real components |
| Final Day | Full pipeline demo with live API |

---

## Additional Suggestions

### 1. Add a `Makefile` or `run.bat` (Member 4)
```bash
make train    # python -m agent.models.trainer
make run      # python -m agent.main
make test     # pytest agent/
```

### 2. Version the model metadata
Save a `model_meta.json` alongside the `.pkl` files after training:
```json
{
  "trained_at": "2026-07-07T08:00:00",
  "congestion_mae_ms": 3.21,
  "trust_mae": 0.042,
  "targeting_roc_auc": 0.87
}
```
Useful when swapping model versions and debugging on the final day.

### 3. Protect the API key and model files
Add to `.gitignore` immediately:
```
agent/.env
agent/models/saved/*.pkl
agent/models/saved/*.json
```
Model files can be large and are always regeneratable from the CSVs — don't commit them.

### 4. Single test command
Each member writes `test_<module>.py` in their folder. Then Member 4 runs:
```bash
pytest agent/ -v
```
All member tests run in one shot before final integration.
