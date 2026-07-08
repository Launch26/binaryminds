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
