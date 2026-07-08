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
