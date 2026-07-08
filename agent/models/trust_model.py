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
