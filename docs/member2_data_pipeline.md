# Member 2 — Data Pipeline, Feature Engineer & API Poller
## Role: The Data Master
### BinaryMinds · Phase 2

---

## Responsibility

You have **two fully independent tasks** that can be worked on simultaneously:

1. **Offline ETL Pipeline** — Process the three historical CSV datasets into clean, reusable feature engineering utilities. Member 3 can also read the CSVs directly without your code, but your polished ETL functions become the team's canonical data layer.
2. **Live API Client** — Build and maintain the async background worker that polls the Chimera API and caches live network state for the agent loop.

Neither task depends on the other. You can commit the API client before touching the ETL, or vice versa.

> **Independence**: Member 2 can begin work on Day 1 with only the CSV files (already in `challenge/`) and the Chimera API. No other member's code is required at any point.

---

## Deliverables

| File | Purpose | Blocks anyone? |
|------|---------|----------------|
| `agent/data/etl.py` | Load and clean the three CSVs; compute derived features | No — Member 3 has own CSV loading fallback |
| `agent/data/features.py` | Assemble per-link feature vectors from cleaned data | No — optional convenience layer |
| `agent/data/api_client.py` | Async HTTP client for polling `/state` from Chimera API | No — Member 4 has mock mode |
| `agent/data/__init__.py` | Exports `get_live_state()` and ETL helpers | No |

> **Note**: Member 3 reads the CSVs independently with their own loader (`models/csv_loader.py`). Your ETL functions are an optional enhancement that the team can adopt if convenient. Member 4 uses your API client directly but has a mock mode to work independently until you deliver.

---

## Tech Stack

| Tool | Version | Why |
|------|---------|-----|
| **Pandas** | `>=2.0` | CSV loading, groupby aggregations, join operations |
| **NumPy** | `>=1.24` | Numerical operations, feature normalization |
| **HTTPX** | `>=0.27` | Async HTTP client — non-blocking API polling |
| **Asyncio** | stdlib | Concurrent polling without blocking the routing loop |
| **Pydantic** | `>=2.0` | Validate and parse live API JSON responses |
| **Python-dotenv** | Any | Load API key from `.env` without hardcoding |

> **Task A (ETL)** and **Task B (API client)** use completely different libraries. Work on them in any order — there is no internal dependency between them.

---

## Setup

```bash
cd binaryminds/agent
pip install pandas numpy httpx pydantic python-dotenv
```

Create a `.env` file in `binaryminds/agent/`:
```
CHIMERA_API_KEY=binaryminds-659db77009f390df
```

---

## Part A: Offline ETL Pipeline (Independent)

> Commit separately as `feature/m2-etl-pipeline`. This part has zero dependency on the API client or other members.

### Dataset Overview

| CSV | Purpose | Key columns |
|-----|---------|-------------|
| `link_traffic_history.csv` | Congestion patterns | `link_id`, `tick`, `load_units`, `load_ratio`, `status`, `observed_latency_ms` |
| `link_telemetry.csv` | Trust / telemetry accuracy | `link_id`, `tick`, `self_reported_latency_ms`, `measured_latency_ms` |
| `link_incident_history.csv` | Targeting events | `link_id`, `tick`, `traffic_share`, `jammed_flag` |

### `agent/data/etl.py`

```python
import pandas as pd
import numpy as np
from pathlib import Path
from agent import config

def load_traffic() -> pd.DataFrame:
    """
    Load link_traffic_history.csv.
    - Flag saturation based on status column.
    """
    df = pd.read_csv(config.CSV_TRAFFIC)
    df["is_saturated"] = df["status"] == "saturated"
    return df

def load_telemetry() -> pd.DataFrame:
    """
    Load link_telemetry.csv.
    """
    df = pd.read_csv(config.CSV_TELEMETRY)
    return df

def load_incidents() -> pd.DataFrame:
    """
    Load link_incident_history.csv.
    - Convert jammed_flag to integer (1 = jammed, 0 = safe).
    """
    df = pd.read_csv(config.CSV_INCIDENTS)
    df["jammed_flag"] = df["jammed_flag"].astype(int)
    return df
```

### `agent/data/features.py`

```python
import pandas as pd
from agent.data.etl import load_traffic, load_telemetry, load_incidents
from agent.models.csv_loader import compute_physical_baselines

def build_congestion_features(universe_config_path: str):
    """
    Feature set for the Congestion Predictor model.
    Subtracts the base physical latency to predict ONLY the artificial congestion penalty.
    """
    df = load_traffic()
    baselines = compute_physical_baselines(universe_config_path)
    df["base_physical"] = df["link_id"].map(baselines)

    # Exclude saturated links and rows missing observed latency or base metadata
    df_clean = df[~df["is_saturated"]].dropna(subset=["observed_latency_ms", "base_physical"])

    # Calculate true congestion penalty: observed minus base physical latency
    df_clean["congestion_penalty"] = df_clean["observed_latency_ms"] - df_clean["base_physical"]
    df_clean["congestion_penalty"] = df_clean["congestion_penalty"].clip(lower=0.0)

    X = df_clean[["load_ratio", "load_units"]]
    y = df_clean["congestion_penalty"]
    return X, y

def build_trust_features():
    """
    Feature set for the Trust Scorer model.
    Merges telemetry and traffic history on [link_id, tick] to resolve feature overlaps
    where a low self-reported latency requires context on current traffic load.
    """
    df_tel = load_telemetry()
    df_traf = load_traffic()

    # Merge on link_id and tick to expose current traffic loads
    df = pd.merge(df_tel, df_traf, on=["link_id", "tick"], how="inner")

    # Compute ground-truth drift and generate labels (used for training target only)
    df["true_drift"] = (df["self_reported_latency_ms"] - df["measured_latency_ms"]).abs()
    max_drift = df["true_drift"].quantile(0.99)
    df["true_drift_norm"] = (df["true_drift"] / max_drift).clip(0, 1)
    df["trust_label"] = 1.0 - df["true_drift_norm"]

    df_clean = df.dropna(subset=["load_ratio", "load_units", "self_reported_latency_ms", "trust_label"])

    X = df_clean[["load_ratio", "load_units", "self_reported_latency_ms"]]
    y = df_clean["trust_label"]
    return X, y

def build_targeting_features() -> pd.DataFrame:
    """
    Feature set for the Targeting Risk Tracker model.
    """
    df = load_incidents()
    # Chronological sort of dataset to avoid sequence-breaking during rolling calculation
    df = df.sort_values(["link_id", "tick"]).reset_index(drop=True)
    
    # Rolling average traffic share per link (window = 5 ticks)
    df["rolling_share"] = (
        df.groupby("link_id")["traffic_share"]
          .transform(lambda x: x.rolling(5, min_periods=1).mean())
    )
    X = df[["traffic_share", "rolling_share"]]
    y = df["jammed_flag"]
    return X, y
```

---

## Part B: Live API Client (Independent)

> Commit separately as `feature/m2-api-client`. This part has zero dependency on the ETL or other members.

### API Details

| Item | Value |
|------|-------|
| Base URL | `https://chimera.launch26.space` |
| Auth header | `X-Team-Key: binaryminds-659db77009f390df` |
| Main endpoint | `GET /state` |
| Poll interval | Every 10 seconds (universe updates in discrete ticks) |

### `agent/data/api_client.py`

```python
import asyncio
import httpx
from typing import Dict, Optional
from agent import config
from agent.schemas import LiveLinkState

# Module-level cache — holds the latest snapshot from the API
_latest_state: Dict[str, LiveLinkState] = {}

async def _fetch_state(client: httpx.AsyncClient) -> None:
    """Fetch /state from Chimera API and update the in-memory cache atomically."""
    global _latest_state
    headers = {"X-Team-Key": config.API_KEY}
    try:
        response = await client.get(
            f"{config.API_BASE_URL}/state",
            headers=headers,
            timeout=5.0,
        )
        response.raise_for_status()
        data = response.json()

        snapshot: Dict[str, LiveLinkState] = {}
        for raw_link in data.get("links", []):
            link = LiveLinkState(**raw_link)
            snapshot[link.link_id] = link

        # Atomic assignment to avoid race conditions with concurrent routing requests
        _latest_state = snapshot

    except httpx.HTTPStatusError as e:
        if e.response.status_code == 401:
            raise RuntimeError("Chimera API: Invalid or missing API key.") from e
        print(f"[api_client] HTTP error: {e}")
    except httpx.RequestError as e:
        print(f"[api_client] Connection error: {e}")

async def start_polling() -> None:
    """
    Background polling loop. Call once at application startup.
    Runs indefinitely until cancelled.
    """
    async with httpx.AsyncClient() as client:
        while True:
            await _fetch_state(client)
            await asyncio.sleep(config.POLL_INTERVAL)

def get_live_state() -> Dict[str, LiveLinkState]:
    """
    Synchronous accessor for the latest cached link states.
    Called by Member 4's agent loop during routing.
    Returns: dict mapping link_id -> LiveLinkState
    """
    return dict(_latest_state)

def get_link_state(link_id: str) -> Optional[LiveLinkState]:
    """
    Get state for a single link by ID.
    Returns None if the link is not in the latest snapshot.
    """
    return _latest_state.get(link_id)

def is_link_available(link_id: str) -> bool:
    """
    Returns True only if the link exists in the snapshot AND is not saturated
    AND has a non-null self_reported_latency_ms.
    A link missing from the snapshot is treated as unavailable.
    """
    link = _latest_state.get(link_id)
    if link is None:
        return False
    if link.status == "saturated":
        return False
    if link.self_reported_latency_ms is None:
        return False
    return True
```

### Starting the Background Poller

In `agent/main.py` (Member 4's responsibility, but Member 2 provides this):

```python
import asyncio
from agent.data.api_client import start_polling

# Start the poller as a background task
asyncio.create_task(start_polling())
```

---

## Interface Contracts

### For Member 3 (offline ETL inputs)

```python
from agent.data.features import (
    build_congestion_features,
    build_trust_features,
    build_targeting_features,
)

# Align features with the exact signatures expected by Member 3
X_cong, y_cong = build_congestion_features("challenge/universe-config.json")
X_trust, y_trust = build_trust_features()
X_risk, y_risk   = build_targeting_features()
```

### For Member 4 (live runtime — required)

```python
# Member 4 depends on the API client (but has mock mode until it's ready)
from agent.data.api_client import get_link_state, is_link_available

state = get_link_state("Aegis-Elysium")  # Returns LiveLinkState or None
if not is_link_available("Aegis-Elysium"):
    # Route around this link
    pass
```

---

## Testing Your Module Independently

### Test ETL (offline)

```python
# agent/data/test_etl.py
from agent.data.etl import load_traffic, load_telemetry, load_incidents
from agent.data.features import build_congestion_features, build_trust_features, build_targeting_features

df_t = load_traffic()
print("Traffic rows:", len(df_t))
print("Saturated rows:", df_t["is_saturated"].sum())

df_m = load_telemetry()
print("Telemetry rows:", len(df_m))

df_i = load_incidents()
print("Incident rows:", len(df_i))
print("Jammed events:", df_i["jammed_flag"].sum())

X_c, y_c = build_congestion_features("challenge/universe-config.json")
print("Congestion features shape:", X_c.shape)

X_t, y_t = build_trust_features()
print("Trust features shape:", X_t.shape)
```

### Test Live API (online)

```python
# agent/data/test_api.py
import asyncio
from agent.data.api_client import _fetch_state, get_live_state
import httpx

async def test():
    async with httpx.AsyncClient() as client:
        await _fetch_state(client)
    state = get_live_state()
    print(f"Got {len(state)} links from API")
    for link_id, link in state.items():
        print(f"  {link_id}: status={link.status}, load_ratio={link.load_ratio:.3f}")

asyncio.run(test())
```

---

## Important Warnings

> **Do NOT train models on live API data during Days 1–3.**  
> The `/state` endpoint returns intentionally scrambled values during the build period. Use only the historical CSVs for training. Use the live API only to validate that your connection and response parsing work correctly.

> **Null latency is never zero.**  
> When `self_reported_latency_ms` is `None`, the link is saturated. Always use `is_link_available()` before reading latency. Never substitute `0` for `None`.

---

## Commit Checklist

- [x] `etl.py` — all three CSVs load without errors
- [x] `etl.py` — `jammed_flag` cast to int in incidents loader
- [x] `features.py` — congestion, trust, targeting feature vectors built correctly
- [x] `features.py` — congestion feature alignment: isolates congestion penalty using physical baseline calculations
- [x] `features.py` — trust feature alignment: eliminates drift blindspot by training on load_ratio, load_units, and self_reported_latency_ms
- [x] `api_client.py` — async polling works, caches state atomically in `_latest_state` to prevent thread/async race conditions
- [x] `api_client.py` — `is_link_available()` correctly handles `null` and `"saturated"` cases
- [x] `api_client.py` — 401 error raises a clear RuntimeError
- [x] Test script confirms ETL shapes and API connectivity
