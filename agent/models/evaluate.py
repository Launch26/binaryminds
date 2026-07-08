# agent/models/evaluate.py
from agent.models import congestion_model, trust_model, targeting_model
import numpy as np

print("Loading models...")
c_model = congestion_model.load_model()
t_model = trust_model.load_model()
r_model = targeting_model.load_model()

# Base physical latency test parameter
base_phys = 15.420 # ms

# Quick inference sanity check
print("\nCongestion penalty predictions:")
print("  load_ratio=0.03 ->", congestion_model.predict(c_model, 0.03, 10.0), "ms (Should bypass and return 0.0)")
print("  load_ratio=0.50 ->", congestion_model.predict(c_model, 0.50, 100.0), "ms")
print("  load_ratio=0.85 ->", congestion_model.predict(c_model, 0.85, 170.0), "ms")

print("\nTrust scorer predictions:")
# Algorithmic Speed of Light Gate logic check
reported_violating = 10.0
reported_valid = 18.5

print(f"  Self-reported: {reported_violating} ms (Base: {base_phys} ms) -> Algorithmic Gate returns 0.0 (Violates Physics)")
if reported_violating < base_phys:
    trust_violating = 0.0
else:
    trust_violating = trust_model.predict(t_model, 0.80, 150.0, reported_violating)
print(f"  Result: {trust_violating}")

print(f"  Self-reported: {reported_valid} ms (Base: {base_phys} ms) -> Model evaluates:")
if reported_valid < base_phys:
    trust_valid = 0.0
else:
    trust_valid = trust_model.predict(t_model, 0.10, 20.0, reported_valid)
print(f"  Result: {trust_valid}")

print("\nTargeting risk predictions:")
print("  current_share=0.05, rolling_share=0.05 ->", targeting_model.predict(r_model, 0.05, 0.05))
print("  current_share=0.40, rolling_share=0.38 ->", targeting_model.predict(r_model, 0.40, 0.38))

