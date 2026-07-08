# Member 3 — Machine Learning Specialist
## Role: The Brains
### BinaryMinds · Phase 2

---

## Responsibility

You design, train, evaluate, and serialize the **three predictive sub-models** that power the Co-Pilot Agent's threat assessment. Your models run inside a tight per-link loop at inference time — accuracy and speed are both critical.

You read the three CSV files directly from `challenge/` and produce `.pkl` model files that Member 4 loads at runtime. You do not depend on Member 2's code to do this — you have your own independent CSV loading and processing layer.

> **Independence**: Member 3 can begin work on Day 1 with only the CSV files and the `challenge/universe-config.json`. No other member's code is required.

---

## Deliverables

| File | Purpose |
|------|---------|
| `agent/models/congestion_model.py` | Congestion penalty predictor — train + inference |
| `agent/models/trust_model.py` | Trust scorer — train + inference |
| `agent/models/targeting_model.py` | Targeting risk tracker — train + inference |
| `agent/models/trainer.py` | Unified training entry point — runs all three models |
| `agent/models/saved/congestion.pkl` | Serialized congestion model |
| `agent/models/saved/trust.pkl` | Serialized trust model |
| `agent/models/saved/targeting.pkl` | Serialized targeting risk model |

---

## Tech Stack

| Tool | Version | Why |
|------|---------|-----|
| **Scikit-Learn** | `>=1.4` | Linear models, evaluation metrics, train/test split |
| **XGBoost** | `>=2.0` | Fast gradient boosting on tabular data — microsecond inference |
| **Joblib** | stdlib with scikit | Save and load `.pkl` files efficiently |
| **NumPy** | `>=1.24` | Numerical operations |
| **Pandas** | `>=2.0` | Direct CSV loading and feature engineering |

---

## Setup

```bash
cd binaryminds/agent
pip install scikit-learn xgboost joblib numpy pandas

# Create the saved models directory
mkdir -p models/saved
```

---

## Critical Performance Requirement

> All three models are called **inside the agent loop, once per link, per routing request**.  
> Each inference call must complete in **< 1 millisecond**.  
> Do **NOT** use neural networks, TensorFlow, or PyTorch here. XGBoost and Scikit-Learn regressors are the correct tools — they load from disk in milliseconds and infer in microseconds.

---

## Direct CSV Loading & Feature Engineering (Independent)

Member 3 loads and engineers features from the CSVs independently by calculating isolated link-level physical baseline latencies using `challenge/universe-config.json`.

```python
# agent/models/csv_loader.py
import json
import math
import pandas as pd
import numpy as np
from agent import config

def compute_physical_baselines(universe_config_path: str) -> dict:
    """
    Computes and returns a dictionary mapping link_ids to their theoretical
    speed-of-light physical baseline latencies (in ms).
    
    The link baseline consists strictly of:
    Void transmission time + Atmospheric Exit time + Atmospheric Entry time + 2 Tower delays.
    It does not include internal crust transit.
    """
    with open(universe_config_path, "r") as f:
        cfg = json.load(f)

    metadata = cfg["universe_metadata"]
    c = metadata["speed_of_light_kms"]
    scale = metadata["coordinate_scale_unit_km"]
    td = metadata["tower_processing_delay_ms"]

    nodes = {node["id"]: node for node in cfg["nodes"]}

    baselines = {}
    for link in cfg["interplanetary_links"]:
        link_id = link["link_id"]
        node_a = nodes[link["planet_a"]]
        node_b = nodes[link["planet_b"]]

        # 1. Void Distance Calculation (planet center-to-center minus radii and atmosphere heights)
        dx = node_a["x"] - node_b["x"]
        dy = node_a["y"] - node_b["y"]
        center_to_center = math.sqrt(dx**2 + dy**2) * scale
        void_dist = (
            center_to_center
            - node_a["radius_km"]
            - node_a["atmosphere_thickness_km"]
            - node_b["radius_km"]
            - node_b["atmosphere_thickness_km"]
        )
        void_dist = max(void_dist, 0.0)

        # 2. Atmosphere transits
        atm_exit = (node_a["atmosphere_thickness_km"] * node_a["refraction_index"] / c) * 1000.0
        atm_entry = (node_b["atmosphere_thickness_km"] * node_b["refraction_index"] / c) * 1000.0

        # 3. Void travel time
        void_ms = (void_dist / c) * 1000.0

        # 4. Tower processing delays (1 sending + 1 receiving = 2 * td)
        tower_delays = 2.0 * td

        # 5. Total baseline latency
        total_base = atm_exit + void_ms + atm_entry + tower_delays
        baselines[link_id] = round(total_base, 6)

    return baselines

def load_congestion_features(universe_config_path: str):
    """
    Load and prepare congestion training data directly from CSV.
    Subtracts the base physical latency to predict ONLY the artificial congestion penalty.
    """
    df = pd.read_csv(config.CSV_TRAFFIC)
    baselines = compute_physical_baselines(universe_config_path)
    df["base_physical"] = df["link_id"].map(baselines)

    # Exclude saturated links and rows missing observed latency or base metadata
    df_clean = df[df["status"] != "saturated"].dropna(subset=["observed_latency_ms", "base_physical"])

    # Calculate true congestion penalty: observed minus base physical latency
    df_clean["congestion_penalty"] = df_clean["observed_latency_ms"] - df_clean["base_physical"]
    df_clean["congestion_penalty"] = df_clean["congestion_penalty"].clip(lower=0.0)

    X = df_clean[["load_ratio", "load_units"]]
    y = df_clean["congestion_penalty"]
    return X, y

def load_trust_features(universe_config_path: str):
    """
    Load and prepare trust training data directly from CSV.
    Merges telemetry and traffic history on [link_id, tick] to resolve feature overlaps
    where a low self-reported latency requires context on current traffic load.
    """
    df_tel = pd.read_csv(config.CSV_TELEMETRY)
    df_traf = pd.read_csv(config.CSV_TRAFFIC)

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

def load_targeting_features():
    """Load and prepare targeting risk training data directly from CSV."""
    df = pd.read_csv(config.CSV_INCIDENTS)
    df["jammed_flag"] = df["jammed_flag"].astype(int)
    
    # Chronological sort of dataset to avoid sequence-breaking during rolling calculation
    df = df.sort_values(["link_id", "tick"]).reset_index(drop=True)
    
    # Pre-calculate rolling share using historical progression
    df["rolling_share"] = (
        df.groupby("link_id")["traffic_share"]
          .transform(lambda x: x.rolling(5, min_periods=1).mean())
    )
    
    X = df[["traffic_share", "rolling_share"]]
    y = df["jammed_flag"]
    return X, y
```

---

## Model 1: Congestion Predictor

### What It Does
Predicts the **artificial latency penalty (in ms)** that Chimera is currently adding to a link given its live traffic load. By predicting the isolated congestion penalty rather than the total observed latency, we resolve the double-counting bug (where physical distance was previously counted twice: once by the static physics model and once by the machine learning model).

### Training Data (`link_traffic_history.csv`)

| Input Feature | Description |
|---------------|-------------|
| `load_ratio` | `current_load / capacity_units` (0.0 – ~0.90) |
| `load_units` | Raw traffic volume |

| Target | Description |
|--------|-------------|
| `congestion_penalty` | isolated penalty: `observed_latency_ms - base_physical_latency` (clamped to $\ge 0.0$) |

### Boundary Safety Clamps
At runtime, we apply explicit boundaries to prevent unexpected edge case outputs:
- **Low-Load Bypass**: If `load_ratio <= 0.05`, the link has negligible traffic; bypass model inference and return a `0.0` penalty instantly.
- **Saturated Link Protection**: Saturated links (which return `None` or show saturation flags in telemetry) do not route standard traffic; we return a high default penalty or handle it safely by returning `0.0` if the calling routing engine marks it as infinite/blocked elsewhere.
- **Non-negative Constraint**: Predictors can output small negative values near zero load. The output is clamped using `max(0.0, penalty)`.

### `agent/models/congestion_model.py`

```python
import joblib
import numpy as np
from pathlib import Path
from xgboost import XGBRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error

MODEL_PATH = Path(__file__).parent / "saved" / "congestion.pkl"

def train(X, y) -> None:
    """
    Train the congestion penalty predictor and save to disk.
    X: DataFrame with columns [load_ratio, load_units]
    y: Series with congestion_penalty values
    """
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    model = XGBRegressor(
        n_estimators=200,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)
    mae = mean_absolute_error(y_test, y_pred)
    print(f"[Congestion Model] Test MAE: {mae:.4f} ms")

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    print(f"[Congestion Model] Saved to {MODEL_PATH}")

def load_model():
    """Load the saved congestion model."""
    return joblib.load(MODEL_PATH)

def predict(model, load_ratio: float, load_units: float) -> float:
    """
    Predict congestion penalty in ms for a given link state.
    Includes boundary clamps and handles missing values elegantly.
    """
    if load_ratio is None or load_units is None:
        return 0.0
        
    # Low-load bypass clamp
    if load_ratio <= 0.05:
        return 0.0
        
    X = np.array([[load_ratio, load_units]])
    penalty = float(model.predict(X)[0])
    return max(0.0, penalty)  # Clamp negative predictions
```

---

## Model 2: Trust Scorer

### What It Does
Evaluates how much to trust a link's `self_reported_latency_ms`. Returns a score from 0.0 (actively spoofing telemetry) to 1.0 (fully trustworthy). 

### Eliminating the Telemetry Blindspot
Previously, features like perceived drift and self-reported latency caused a blindspot: a clean link and a spoofed congested link could both show low self-reported latency and near-zero physical drift, but require opposite labels.

To resolve this mathematical contradiction:
1. **Feature Realignment**: We merge telemetry data and traffic history. The model accepts features `["load_ratio", "load_units", "self_reported_latency_ms"]`. This allows the XGBRegressor to dynamically evaluate if a low self-reported latency is valid given the active traffic load on that link.
2. **Speed of Light Algorithmic Gate**: If the self-reported latency is less than the calculated physical baseline ($self\_reported\_latency\_ms < calculated\_base\_physical\_latency$), the packet claims to travel faster than physics allows. Trust drops instantly to `0.0` at the code boundary right before calling `predict()`.

### Training Data (`link_telemetry.csv` + `link_traffic_history.csv`)

| Input Feature | Description |
|---------------|-------------|
| `load_ratio` | Normalized link load (0.0 to 1.0) |
| `load_units` | Raw load units |
| `self_reported_latency_ms` | Telemetry reported latency |

| Target | Description |
|--------|-------------|
| `trust_label` | `1.0 − normalized(true_drift)` where true_drift is ground-truth `|self_reported_ms - measured_ms|` |

### `agent/models/trust_model.py`

```python
import joblib
import numpy as np
from pathlib import Path
from xgboost import XGBRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error

MODEL_PATH = Path(__file__).parent / "saved" / "trust.pkl"

def train(X, y) -> None:
    """
    Train the trust scorer and save to disk.
    X: DataFrame with columns [load_ratio, load_units, self_reported_latency_ms]
    y: Series with trust_label values (0.0 to 1.0)
    """
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    model = XGBRegressor(
        n_estimators=150,
        max_depth=4,
        learning_rate=0.1,
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)
    mae = mean_absolute_error(y_test, y_pred)
    print(f"[Trust Model] Test MAE: {mae:.6f}")

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    print(f"[Trust Model] Saved to {MODEL_PATH}")

def load_model():
    """Load the saved trust model."""
    return joblib.load(MODEL_PATH)

def predict(model, load_ratio: float, load_units: float, live_self_reported: float) -> float:
    """
    Predict trust score (0.0 to 1.0) for a given link's telemetry.
    Expects traffic and telemetry variables to match training feature alignments.
    """
    if load_ratio is None or load_units is None or live_self_reported is None:
        return 0.0

    X = np.array([[load_ratio, load_units, live_self_reported]])
    score = float(model.predict(X)[0])
    return float(np.clip(score, 0.0, 1.0))  # Enforce [0, 1] bounds
```

---

## Model 3: Targeting Risk Tracker

### What It Does
Estimates the probability (0.0 to 1.0) that Chimera will **jam this link** based on traffic usage history.

### Dynamic Sequential Route Awareness
A static mapping file leaves the model blind to the team's live footprint. To resolve this, Member 4 (the Router/Agent developer) maintains a dynamic sliding window queue (`collections.deque(maxlen=5)`) in-memory at runtime. When live telemetry is pulled from the `/state` endpoint, the live `traffic_share` is pushed to each link's queue, and the rolling mean is computed dynamically before calling `predict()`.

### Training Data (`link_incident_history.csv`)

| Input Feature | Description |
|---------------|-------------|
| `traffic_share` | Current traffic share of the network (0.0 - 1.0) |
| `rolling_share` | Dynamic rolling mean of the traffic share over the last 5 ticks |

| Target | Description |
|--------|-------------|
| `jammed_flag` | `1` if jammed this tick, `0` otherwise |

### `agent/models/targeting_model.py`

```python
import joblib
import numpy as np
from pathlib import Path
from xgboost import XGBClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, roc_auc_score

MODEL_PATH = Path(__file__).parent / "saved" / "targeting.pkl"

def train(X, y) -> None:
    """
    Train the targeting risk classifier and save to disk.
    X: DataFrame with columns [traffic_share, rolling_share]
    y: Series with jammed_flag values (0 or 1)
    """
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    # Handle class imbalance — jammed events are rare
    scale = (y_train == 0).sum() / (y_train == 1).sum()

    model = XGBClassifier(
        n_estimators=200,
        max_depth=4,
        learning_rate=0.05,
        scale_pos_weight=scale,  # handles imbalance
        use_label_encoder=False,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)
    y_prob = model.predict_proba(X_test)[:, 1]
    auc = roc_auc_score(y_test, y_prob)
    print(f"[Targeting Model] ROC-AUC: {auc:.4f}")
    print(classification_report(y_test, y_pred, target_names=["safe", "jammed"]))

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    print(f"[Targeting Model] Saved to {MODEL_PATH}")

def load_model():
    """Load the saved targeting risk model."""
    return joblib.load(MODEL_PATH)

def predict(model, traffic_share: float, rolling_share: float) -> float:
    """
    Predict targeting risk score (0.0 to 1.0).
    Returns the probability that Chimera will jam this link.
    """
    if traffic_share is None or rolling_share is None:
        return 0.0
    X = np.array([[traffic_share, rolling_share]])
    prob = float(model.predict_proba(X)[0][1])
    return float(np.clip(prob, 0.0, 1.0))
```

---

## Unified Training Entry Point

The unified training script loads data using the dynamic baseline latencies, trains the models, and serializes only the model files.

### `agent/models/trainer.py`

```python
"""
Unified training entry point. Runs training for all three sub-models from the historical CSV data.
Saves .pkl files to agent/models/saved/

Usage:
    python -m agent.models.trainer
"""
import os
from pathlib import Path
from agent.models.csv_loader import (
    load_congestion_features,
    load_trust_features,
    load_targeting_features,
)
from agent.models import congestion_model, trust_model, targeting_model

SAVED_DIR = Path(__file__).parent / "saved"
UNIVERSE_CONFIG = Path(__file__).parents[2] / "challenge" / "universe-config.json"

def train_all() -> None:
    SAVED_DIR.mkdir(parents=True, exist_ok=True)
    universe_config_path = str(UNIVERSE_CONFIG.resolve())

    print("=" * 50)
    print("Training Congestion Predictor...")
    X_c, y_c = load_congestion_features(universe_config_path)
    congestion_model.train(X_c, y_c)

    print("\nTraining Trust Scorer...")
    X_t, y_t = load_trust_features(universe_config_path)
    trust_model.train(X_t, y_t)

    print("\nTraining Targeting Risk Tracker...")
    X_r, y_r = load_targeting_features()
    targeting_model.train(X_r, y_r)

    print("\n" + "=" * 50)
    print("All models saved to agent/models/saved/")
    print("  congestion.pkl, trust.pkl, targeting.pkl")

if __name__ == "__main__":
    train_all()
```

---

## Interface Contract (for Member 4)

Member 4 (the Router/Agent developer) loads the models once at startup, maps node configuration properties to calculate physical baseline latencies for all links, and maintains sequential route queues in memory.

### Startup Ingestion & Initialization
```python
from collections import deque
from agent.models import congestion_model, trust_model, targeting_model
from agent.models.csv_loader import compute_physical_baselines

# 1. Load models
cong_model   = congestion_model.load_model()
trust_mdl    = trust_model.load_model()
target_model = targeting_model.load_model()

# 2. Compute static physical baselines once at startup (for physics verification check)
baselines = compute_physical_baselines("challenge/universe-config.json")

# 3. Maintain sliding window queues for targeting model sequential awareness
# Maxlen=5 per link to store recent traffic shares dynamically
traffic_queues = {}
```

### Per-Tick Inference Loop
For each tick, as live metrics are pulled from the `/state` endpoint:

```python
# For each link in the network:
link_id = "Aegis-Boreas"
base_phys_ms = baselines[link_id]

# Extract telemetry variables
live_self_reported = link_data.get("self_reported_latency_ms")
load_ratio = link_data.get("load_ratio")
load_units = link_data.get("load_units")
current_share = link_data.get("traffic_share")

# Update in-memory sliding window for sequential routing awareness
if link_id not in traffic_queues:
    traffic_queues[link_id] = deque(maxlen=5)
traffic_queues[link_id].append(current_share)
rolling_share = sum(traffic_queues[link_id]) / len(traffic_queues[link_id])

# 1. Evaluate trust score (with algorithmic Speed of Light physical gate)
if live_self_reported is None or live_self_reported < base_phys_ms:
    # Telemetry report is missing or physically impossible (speed of light violation)
    trust = 0.0
else:
    # Pass traffic and telemetry metrics to predict spoof likelihood
    trust = trust_model.predict(trust_mdl, load_ratio, load_units, live_self_reported)

# 2. Predict congestion penalty
congestion_penalty = congestion_model.predict(cong_model, load_ratio, load_units)

# 3. Predict targeting risk
targeting_risk = targeting_model.predict(target_model, current_share, rolling_share)
```

---

## Quick Evaluation Script

```python
# agent/models/evaluate.py
from agent.models import congestion_model, trust_model, targeting_model
import numpy as np

print("Loading models...")
c_model = congestion_model.load_model()
t_model = trust_model.load_model()
r_model = targeting_model.load_model()

# Base physical latency test parameter
base_phys = 15.420 # ms

# Quick inference sanity check
print("\nCongestion penalty predictions:")
print("  load_ratio=0.03 →", congestion_model.predict(c_model, 0.03, 10.0), "ms (Should bypass and return 0.0)")
print("  load_ratio=0.50 →", congestion_model.predict(c_model, 0.50, 100.0), "ms")
print("  load_ratio=0.85 →", congestion_model.predict(c_model, 0.85, 170.0), "ms")

print("\nTrust scorer predictions:")
# Algorithmic Speed of Light Gate logic check
reported_violating = 10.0
reported_valid = 18.5

print(f"  Self-reported: {reported_violating} ms (Base: {base_phys} ms) -> Algorithmic Gate returns 0.0 (Violates Physics)")
if reported_violating < base_phys:
    trust_violating = 0.0
else:
    trust_violating = trust_model.predict(t_model, 0.80, 150.0, reported_violating)
print(f"  Result: {trust_violating}")

print(f"  Self-reported: {reported_valid} ms (Base: {base_phys} ms) -> Model evaluates:")
if reported_valid < base_phys:
    trust_valid = 0.0
else:
    trust_valid = trust_model.predict(t_model, 0.10, 20.0, reported_valid)
print(f"  Result: {trust_valid}")

print("\nTargeting risk predictions:")
print("  current_share=0.05, rolling_share=0.05 →", targeting_model.predict(r_model, 0.05, 0.05))
print("  current_share=0.40, rolling_share=0.38 →", targeting_model.predict(r_model, 0.40, 0.38))
```

---

## Commit Checklist

- [x] **Congestion Predictor** isolates congestion penalty by subtracting only direct link-level physical base latency.
- [x] **Link Baseline Physics** correctly simplified: internal crust transit and tower selection loops removed from baseline model.
- [x] **Trust Scorer** blindspot eliminated: merged telemetry and traffic data frames to train features `["load_ratio", "load_units", "self_reported_latency_ms"]`.
- [x] **Trust Model Signature** updated to `predict(model, load_ratio, load_units, live_self_reported)`.
- [x] **Speed of Light Check** is algorithmically gated before model execution to set trust to 0.0 instantly if physics is violated.
- [x] **Chronological Sorting Safeguard** added to target risk feature loader.
- [x] **Targeting Risk Tracker** uses dynamic, sliding window deque (`maxlen=5`) managed in-memory at runtime.
