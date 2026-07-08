import pandas as pd
from agent.data.etl import load_traffic, load_telemetry, load_incidents

def build_congestion_features():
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

def build_trust_features():
    """
    Feature set for the Trust Scorer model.
    
    Features (X):  latency_drift, self_reported_latency_ms
    Target   (y):  trust_score = 1 - normalized(latency_drift)
                   (no direct label — trust is derived from drift magnitude)
    """
    df = load_telemetry()
    # Drop rows where telemetry reported latency or drift is null (saturated ticks)
    df = df.dropna(subset=["latency_drift", "self_reported_latency_ms"]).copy()
    # Normalize drift to [0, 1] then invert for trust score
    max_drift = df["latency_drift"].quantile(0.99)   # cap outliers
    df["latency_drift_norm"] = (df["latency_drift"] / max_drift).clip(0, 1)
    df["trust_label"] = 1.0 - df["latency_drift_norm"]
    
    X = df[["latency_drift", "self_reported_latency_ms"]]
    y = df["trust_label"]
    return X, y

def build_targeting_features():
    """
    Feature set for the Targeting Risk Tracker model.
    
    Features (X):  traffic_share, rolling_share (per link, last N ticks)
    Target   (y):  jammed_flag (binary 0/1)
    """
    df = load_incidents()
    # Ensure NaN values are filled with 0.0 before rolling calculation to avoid NaN propagation
    df["traffic_share"] = df["traffic_share"].fillna(0.0)
    
    # Rolling average traffic share per link (window = 5 ticks)
    df = df.sort_values(["link_id", "tick"])
    df["rolling_share"] = (
        df.groupby("link_id")["traffic_share"]
          .transform(lambda x: x.rolling(5, min_periods=1).mean())
    )
    X = df[["traffic_share", "rolling_share"]]
    y = df["jammed_flag"]
    return X, y
