# Member 3 — Machine Learning Specialist
## Role: The Brains
### BinaryMinds · Phase 2

---

## Responsibility

You design, train, evaluate, and serialize the **three predictive sub-models** that power the Co-Pilot Agent's threat assessment. Your models run inside a tight per-link loop at inference time — accuracy and speed are both critical.

You consume feature arrays delivered by Member 2 and produce `.pkl` model files that Member 4 loads at runtime.

---

## Deliverables

| File | Purpose |
|------|---------|
| `agent/models/congestion_model.py` | Congestion penalty predictor — train + inference |
| `agent/models/trust_model.py` | Trust scorer — train + inference |
| `agent/models/targeting_model.py` | Targeting risk tracker — train + inference |
| `agent/models/trainer.py` | Unified training entry point — runs all three |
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
| **Pandas** | `>=2.0` | Receive feature DataFrames from Member 2 |
| **Jupyter** (optional) | Any | Exploratory training and visualization |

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

## Model 1: Congestion Predictor

### What It Does
Predicts the **artificial latency penalty (in ms)** that Chimera is currently adding to a link given its live traffic load.

### Training Data (`link_traffic_history.csv`)

| Input Feature | Description |
|---------------|-------------|
| `load_ratio` | `current_load / capacity_units` (0.0 – ~0.90) |
| `load_units` | Raw traffic volume |

| Target | Description |
|--------|-------------|
| `observed_latency_ms` | Actual measured latency (null rows excluded) |

> Also train a **saturation classifier** on the same data: does `load_ratio ≥ 0.90` reliably predict `status == "saturated"`? This validates your saturation boundary detection.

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
    y: Series with observed_latency_ms values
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
    Returns 0.0 if load_ratio is below saturation threshold (link is clean).
    """
    X = np.array([[load_ratio, load_units]])
    penalty = float(model.predict(X)[0])
    return max(0.0, penalty)   # clamp — no negative penalties
```

---

## Model 2: Trust Scorer

### What It Does
Evaluates how much to trust a link's `self_reported_latency_ms`. Returns a score from 0.0 (actively lying — Chimera spoof) to 1.0 (fully trustworthy).

### Training Data (`link_telemetry.csv`)

| Input Feature | Description |
|---------------|-------------|
| `latency_drift` | `|self_reported_ms − measured_ms|` — computed by Member 2 |
| `self_reported_latency_ms` | Raw self-reported value |

| Target | Description |
|--------|-------------|
| `trust_label` | `1.0 − normalized(latency_drift)` — derived label from Member 2 |

> This is a regression problem. High drift → low trust. Near-zero drift → trust ≈ 1.0.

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
    X: DataFrame with columns [latency_drift, self_reported_latency_ms]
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

def predict(model, latency_drift: float, self_reported_ms: float) -> float:
    """
    Predict trust score (0.0 to 1.0) for a given link's telemetry.
    If self_reported_ms is None (saturated link), return 0.0 immediately.
    """
    if self_reported_ms is None:
        return 0.0
    X = np.array([[latency_drift, self_reported_ms]])
    score = float(model.predict(X)[0])
    return float(np.clip(score, 0.0, 1.0))   # enforce [0, 1] bounds
```

### Computing `latency_drift` at Runtime

At inference time, Member 2's live API only gives `self_reported_latency_ms`. The `measured_latency_ms` is unknown (that's the whole point). Use the **per-link historical mean drift** as the runtime proxy:

```python
# Precompute during ETL — Member 2 provides this dict
historical_drift = {
    "Aegis-Elysium": 2.45,
    "Dawn-Fenix": 18.7,
    # ... all links
}

# At runtime
drift_estimate = historical_drift.get(link_id, 0.0)
trust = predict(trust_model, drift_estimate, live_self_reported_ms)
```

---

## Model 3: Targeting Risk Tracker

### What It Does
Estimates the probability (0.0 to 1.0) that Chimera will **jam this link** based on how heavily it has been used. High traffic share → high targeting risk.

### Training Data (`link_incident_history.csv`)

| Input Feature | Description |
|---------------|-------------|
| `traffic_share` | This link's fraction of total network traffic |
| `rolling_share` | Rolling mean traffic share over last 5 ticks (computed by Member 2) |

| Target | Description |
|--------|-------------|
| `jammed_flag` | `1` if jammed this tick, `0` otherwise |

> This is a **binary classification** problem. XGBoost's `predict_proba` gives the jam probability directly.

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
        scale_pos_weight=scale,   # handles imbalance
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
    X = np.array([[traffic_share, rolling_share]])
    prob = float(model.predict_proba(X)[0][1])
    return float(np.clip(prob, 0.0, 1.0))
```

---

## Unified Training Entry Point

### `agent/models/trainer.py`

```python
"""
Run this script once to train all three sub-models from the historical CSV data.
Saves .pkl files to agent/models/saved/

Usage:
    python -m models.trainer
"""
from agent.data.features import (
    build_congestion_features,
    build_trust_features,
    build_targeting_features,
)
from agent.models import congestion_model, trust_model, targeting_model

def train_all() -> None:
    print("=" * 50)
    print("Training Congestion Predictor...")
    X_c, y_c, _ = build_congestion_features()
    congestion_model.train(X_c, y_c)

    print("\nTraining Trust Scorer...")
    X_t, y_t = build_trust_features()
    trust_model.train(X_t, y_t)

    print("\nTraining Targeting Risk Tracker...")
    X_r, y_r = build_targeting_features()
    targeting_model.train(X_r, y_r)

    print("\n" + "=" * 50)
    print("All models trained and saved to agent/models/saved/")

if __name__ == "__main__":
    train_all()
```

```bash
# Run from binaryminds/agent/
python -m models.trainer
```

Expected output:
```
==================================================
Training Congestion Predictor...
[Congestion Model] Test MAE: X.XXXX ms
[Congestion Model] Saved to agent/models/saved/congestion.pkl

Training Trust Scorer...
[Trust Model] Test MAE: 0.XXXXXX
[Trust Model] Saved to agent/models/saved/trust.pkl

Training Targeting Risk Tracker...
[Targeting Model] ROC-AUC: 0.XXXX
[Targeting Model] Saved to agent/models/saved/targeting.pkl
==================================================
All models trained and saved.
```

---

## Interface Contract (for Member 4)

Member 4 loads the models once at startup and calls `predict()` on each link:

```python
from agent.models import congestion_model, trust_model, targeting_model

# Load once
cong_model   = congestion_model.load_model()
trust_mdl    = trust_model.load_model()
target_model = targeting_model.load_model()

# Per-link inference (inside the agent loop)
congestion_penalty = congestion_model.predict(cong_model, load_ratio, load_units)
trust              = trust_model.predict(trust_mdl, latency_drift, self_reported_ms)
targeting_risk     = targeting_model.predict(target_model, traffic_share, rolling_share)
```

---

## Quick Evaluation Script

```python
# agent/models/evaluate.py
from agent.data.features import build_congestion_features, build_trust_features, build_targeting_features
from agent.models import congestion_model, trust_model, targeting_model
import numpy as np

print("Loading models...")
c_model = congestion_model.load_model()
t_model = trust_model.load_model()
r_model = targeting_model.load_model()

# Quick inference sanity check
print("\nCongestion: load_ratio=0.75 →", congestion_model.predict(c_model, 0.75, 150.0), "ms")
print("Congestion: load_ratio=0.95 →", congestion_model.predict(c_model, 0.95, 190.0), "ms")

print("\nTrust: drift=1.0  →", trust_model.predict(t_model, 1.0,  40.0))
print("Trust: drift=30.0 →", trust_model.predict(t_model, 30.0, 40.0))

print("\nTargeting: share=0.05 →", targeting_model.predict(r_model, 0.05, 0.05))
print("Targeting: share=0.40 →", targeting_model.predict(r_model, 0.40, 0.38))
```

---

## Commit Checklist

- [ ] `congestion_model.py` — trains, saves, and loads correctly
- [ ] `trust_model.py` — trains with derived trust labels, clamps to [0, 1]
- [ ] `targeting_model.py` — handles class imbalance with `scale_pos_weight`
- [ ] `trainer.py` — `python -m models.trainer` runs end-to-end without errors
- [ ] All three `.pkl` files exist in `models/saved/` after training
- [ ] Evaluate script shows sensible predictions (high load → high penalty; high drift → low trust; high share → high risk)
- [ ] Inference time verified < 1 ms per call
