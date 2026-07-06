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
    - Drop rows where observed_latency_ms is null (saturated ticks).
    - Flag saturation based on SATURATION_LOAD_RATIO threshold.
    """
    df = pd.read_csv(config.CSV_TRAFFIC)
    df["is_saturated"] = df["status"] == "saturated"
    # Keep null latency rows as training signal for the saturation boundary
    return df

def load_telemetry() -> pd.DataFrame:
    """
    Load link_telemetry.csv.
    - Compute latency_drift: absolute difference between self-reported and ground-truth.
    - High drift = Chimera is spoofing this link.
    """
    df = pd.read_csv(config.CSV_TELEMETRY)
    df["latency_drift"] = (
        df["self_reported_latency_ms"] - df["measured_latency_ms"]
    ).abs()
    return df

def load_incidents() -> pd.DataFrame:
    """
    Load link_incident_history.csv.
    - Convert jammed_flag to integer (1 = jammed, 0 = safe).
    - Traffic share is the primary targeting predictor.
    """
    df = pd.read_csv(config.CSV_INCIDENTS)
    df["jammed_flag"] = df["jammed_flag"].astype(int)
    return df
```

### `agent/data/features.py`

```python
import pandas as pd
from agent.data.etl import load_traffic, load_telemetry, load_incidents

def build_congestion_features() -> pd.DataFrame:
    """
    Feature set for the Congestion Predictor model.
    
    Features (X):  load_ratio, load_units
    Target   (y):  observed_latency_ms  (regression)
                   is_saturated         (classification — saturation prediction)
    """
    df = load_traffic()
    # Training rows: only non-saturated ticks for regression target
    df_regression = df[~df["is_saturated"]].copy()
    X = df_regression[["load_ratio", "load_units"]]
    y = df_regression["observed_latency_ms"]
    return X, y, df  # full df also returned for saturation model

def build_trust_features() -> pd.DataFrame:
    """
    Feature set for the Trust Scorer model.
    
    Features (X):  latency_drift, self_reported_latency_ms
    Target   (y):  trust_score = 1 - normalized(latency_drift)
                   (no direct label — trust is derived from drift magnitude)
    """
    df = load_telemetry()
    # Normalize drift to [0, 1] then invert for trust score
    max_drift = df["latency_drift"].quantile(0.99)   # cap outliers
    df["latency_drift_norm"] = (df["latency_drift"] / max_drift).clip(0, 1)
    df["trust_label"] = 1.0 - df["latency_drift_norm"]
    
    X = df[["latency_drift", "self_reported_latency_ms"]]
    y = df["trust_label"]
    return X, y

def build_targeting_features() -> pd.DataFrame:
    """
    Feature set for the Targeting Risk Tracker model.
    
    Features (X):  traffic_share, rolling_share_mean (per link, last N ticks)
    Target   (y):  jammed_flag (binary 0/1)
    """
    df = load_incidents()
    # Rolling average traffic share per link (window = 5 ticks)
    df = df.sort_values(["link_id", "tick"])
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
    """Fetch /state from Chimera API and update the in-memory cache."""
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

        _latest_state.clear()
        _latest_state.update(snapshot)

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

### For Member 3 (optional — they also have their own CSV loader)

```python
# Member 3 may call these, but does not need to.
# Their own agent/models/csv_loader.py is the fallback.
from agent.data.features import (
    build_congestion_features,
    build_trust_features,
    build_targeting_features,
)

X_cong, y_cong = build_congestion_features()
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
print("Mean drift:", df_m["latency_drift"].mean())

df_i = load_incidents()
print("Incident rows:", len(df_i))
print("Jammed events:", df_i["jammed_flag"].sum())

X_c, y_c, _ = build_congestion_features()
print("Congestion features shape:", X_c.shape)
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

- [ ] `etl.py` — all three CSVs load without errors
- [ ] `etl.py` — `latency_drift` computed in telemetry loader
- [ ] `etl.py` — `jammed_flag` cast to int in incidents loader
- [ ] `features.py` — congestion, trust, targeting feature vectors built correctly
- [ ] `api_client.py` — async polling works, caches state in `_latest_state`
- [ ] `api_client.py` — `is_link_available()` correctly handles `null` and `"saturated"` cases
- [ ] `api_client.py` — 401 error raises a clear RuntimeError
- [ ] Test script confirms ETL shapes and API connectivity
