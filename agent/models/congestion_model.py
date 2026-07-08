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
