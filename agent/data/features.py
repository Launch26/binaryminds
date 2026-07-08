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
    df_clean = df[~df["is_saturated"]].dropna(subset=["observed_latency_ms", "base_physical"]).copy()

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

    df_clean = df.dropna(subset=["load_ratio", "load_units", "self_reported_latency_ms", "trust_label"]).copy()

    X = df_clean[["load_ratio", "load_units", "self_reported_latency_ms"]]
    y = df_clean["trust_label"]
    return X, y

def build_targeting_features():
    """
    Feature set for the Targeting Risk Tracker model.
    """
    df = load_incidents()
    # Chronological sort of dataset to avoid sequence-breaking during rolling calculation
    df = df.sort_values(["link_id", "tick"]).reset_index(drop=True)
    
    # Ensure NaN values are filled with 0.0 before rolling calculation to avoid NaN propagation
    df["traffic_share"] = df["traffic_share"].fillna(0.0)
    
    # Rolling average traffic share per link (window = 5 ticks)
    df["rolling_share"] = (
        df.groupby("link_id")["traffic_share"]
          .transform(lambda x: x.rolling(5, min_periods=1).mean())
    )
    X = df[["traffic_share", "rolling_share"]]
    y = df["jammed_flag"]
    return X, y
