from agent.data.etl import load_traffic, load_telemetry, load_incidents
from agent.data.features import build_congestion_features, build_trust_features, build_targeting_features

def test_etl_shapes():
    print("Testing ETL and Feature generation...")
    
    # 1. Traffic History
    df_t = load_traffic()
    print("Traffic rows:", len(df_t))
    print("Saturated rows:", df_t["is_saturated"].sum())
    assert "is_saturated" in df_t.columns, "Missing is_saturated column"

    # 2. Telemetry
    df_m = load_telemetry()
    print("Telemetry rows:", len(df_m))
    print("Mean drift:", df_m["latency_drift"].mean())
    assert "latency_drift" in df_m.columns, "Missing latency_drift column"

    # 3. Incidents
    df_i = load_incidents()
    print("Incident rows:", len(df_i))
    print("Jammed events:", df_i["jammed_flag"].sum())
    assert "jammed_flag" in df_i.columns, "Missing jammed_flag column"
    assert df_i["jammed_flag"].dtype in (int, 'int32', 'int64'), "Jammed flag must be an integer type"

    # 4. Congestion Features
    X_c, y_c = build_congestion_features("challenge/universe-config.json")
    print("Congestion features X shape:", X_c.shape)
    print("Congestion target y shape:", y_c.shape)
    assert not y_c.isna().any(), "Target congestion_penalty contains NaN values! Latency dropping bug is NOT fixed."

    # 5. Trust Features
    X_t, y_t = build_trust_features()
    print("Trust features X shape:", X_t.shape)
    print("Trust target y shape:", y_t.shape)
    assert not y_t.isna().any(), "Trust target contains NaN values!"

    # 6. Targeting Features
    X_r, y_r = build_targeting_features()
    print("Targeting risk features X shape:", X_r.shape)
    print("Targeting risk target y shape:", y_r.shape)
    assert not X_r.isna().any().any(), "Targeting risk features contain NaN values! Zero-fill safety check failed."

    print("\n--- All ETL and Feature tests passed successfully! ---")

if __name__ == "__main__":
    test_etl_shapes()
