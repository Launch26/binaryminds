import pandas as pd
import numpy as np
from agent import config

def load_traffic() -> pd.DataFrame:
    """
    Load link_traffic_history.csv.
    - Mark saturation based on status column or observed_latency_ms being null.
    """
    df = pd.read_csv(config.CSV_TRAFFIC)
    # Ensure status mapping is robust, marking as saturated if observed_latency_ms is NaN
    df["is_saturated"] = (df["status"] == "saturated") | (df["observed_latency_ms"].isna())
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
