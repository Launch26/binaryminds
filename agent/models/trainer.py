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
