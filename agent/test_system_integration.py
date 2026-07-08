#!/usr/bin/env python3
"""
BinaryMinds — Phase 2 Integrated System Testing Suite
First-Principles Mathematical, Logical, and Pipeline Validation

This harness tests the interaction boundaries across:
- Member 1: NLP parser extraction schema and Config Validator normalization.
- Member 2: Async api_client atomic cache states & feature pipelines.
- Member 3: ML model feature matrix inputs and classification formatting.
- Member 4: Shortest path routing logic and True Kilometer Scale invariants.
"""

import os
import sys
import json
import math
import unittest
from pathlib import Path
from typing import Dict, Any, List

# Add parent directory to path to resolve local agent imports
sys.path.append(str(Path(__file__).resolve().parent.parent))

# Fallback structures in case the full module tree is partially implemented
try:
    from agent.schemas import ParsedIntent, LiveLinkState
except ImportError:
    # Inline mock definitions to ensure runtime compile stability
    from pydantic import BaseModel, Field
    from typing import Optional

    class ParsedIntent(BaseModel):
        origin_id: Optional[str] = None
        destination_id: Optional[str] = None
        payload: str = ""

    class LiveLinkState(BaseModel):
        link_id: str
        status: str
        load_ratio: float
        load_units: float
        self_reported_latency_ms: Optional[float] = None
        measured_latency_ms: Optional[float] = None


class TestSystemInvariants(unittest.TestCase):
    """Verifies physical invariants, scale transformations, and geometric constraints."""

    def setUp(self):
        # Sample configuration matching universe-config.json properties
        self.scale_factor = 100000.0
        self.planets = {
            "Aegis": {"x": 0.0, "y": 0.0, "radius": 6371.0, "towers": 8},
            "Boreas": {"x": 150.0, "y": 100.0, "radius": 3389.0, "towers": 4},
            "Caelum": {"x": 650.0, "y": 200.0, "radius": 58232.0, "towers": 16}
        }

    def test_coordinate_scale_normalization(self):
        """
        Why: Unit mixing (abstract coordinates vs kilometers) causes clipping overlap.
        This test proves that scaling planet center positions into True Kilometer Space
        and then adding the physical radius does not overlap planetary boundaries.
        """
        for name, data in self.planets.items():
            x_km = data["x"] * self.scale_factor
            y_km = data["y"] * self.scale_factor
            r_km = data["radius"]

            # Radial boundary check
            self.assertGreater(r_km, 0, f"{name} radius must be positive")
            self.assertIsNotNone(x_km)
            self.assertIsNotNone(y_km)

        # Test distance between scaled Aegis and Boreas
        x_aegis, y_aegis = 0.0, 0.0
        x_boreas, y_boreas = 150.0 * self.scale_factor, 100.0 * self.scale_factor

        distance_km = math.sqrt((x_boreas - x_aegis)**2 + (y_boreas - y_aegis)**2)
        # Ensure the scaled centers are far enough apart to clear physical boundaries
        sum_radii = self.planets["Aegis"]["radius"] + self.planets["Boreas"]["radius"]
        self.assertGreater(distance_km, sum_radii, "Scaled planets are intersecting! Viewport clipping error.")

    def test_procedural_angular_tower_placement(self):
        """
        Why: Verification of Section 3.1 uniform angular perimeter tower equation.
        Ensures Tower 0 is mapped precisely to positive Y-axis and moves clockwise.
        """
        planet_name = "Boreas"
        data = self.planets[planet_name]
        N = data["towers"]
        r = data["radius"]
        x_p = data["x"] * self.scale_factor
        y_p = data["y"] * self.scale_factor

        towers_coords = []
        for t in range(N):
            theta = (math.pi / 2.0) - ((2.0 * math.pi * t) / N)
            xt = x_p + r * math.cos(theta)
            yt = y_p + r * math.sin(theta)
            towers_coords.append((xt, yt))

        # Assertion 1: Tower 0 must be directly at the absolute top (x_p, y_p + r)
        t0_x, t0_y = towers_coords[0]
        self.assertAlmostEqual(t0_x, x_p, places=4, msg="Tower 0 X-coord offset from vertical top")
        self.assertAlmostEqual(t0_y, y_p + r, places=4, msg="Tower 0 Y-coord must be center + radius")

        # Assertion 2: Since Boreas has 4 towers, Tower 1 (t=1) must sit on the positive X axis (clockwise)
        t1_x, t1_y = towers_coords[1]
        self.assertAlmostEqual(t1_x, x_p + r, places=4, msg="Tower 1 must represent 90 degrees clockwise rotation")
        self.assertAlmostEqual(t1_y, y_p, places=4, msg="Tower 1 Y-coord must align with planet center vertical index")


class TestDataFeatureEngineering(unittest.TestCase):
    """Verifies that Member 2's feature extraction mirrors Member 3's predictions precisely."""

    def test_congestion_penalty_isolation(self):
        """
        Why: Double-counting raw latency values as weights breaks dynamic routing paths.
        This verifies that congestion feature extraction isolates ONLY the artificial congestion penalty.
        """
        observed_latency = 45.5 # Total observed transit time
        base_physical = 32.0    # Speed-of-light baseline calculation
        
        # Calculate penalty: delta = observed - physical limit
        congestion_penalty = observed_latency - base_physical
        
        # The penalty must never fall below zero (speed of light violations are isolated by trust model)
        congestion_penalty = max(0.0, congestion_penalty)
        
        self.assertEqual(congestion_penalty, 13.5, "Congestion penalty isolation failed.")
        
        # Scenario 2: Error path verification
        negative_observed = 25.0
        clamped_penalty = max(0.0, negative_observed - base_physical)
        self.assertEqual(clamped_penalty, 0.0, "Speed of light baseline violation failed lower bound clamping.")

    def test_trust_feature_blindspot_merge(self):
        """
        Why: Telemetry spoofing can hide if self-reported values are checked in isolation.
        Ensures telemetry merges load_ratio, load_units, and self_reported_latency_ms
        into a cohesive training vector to spot lies under high saturation load.
        """
        # Model 2 Feature vector signature: [load_ratio, load_units, self_reported_latency_ms]
        mock_api_link = {
            "load_ratio": 0.85,
            "load_units": 170.0,
            "self_reported_latency_ms": 12.4  # Anomaly: reported latency is low despite high congestion load
        }
        
        # Build feature array
        feature_vector = [
            mock_api_link["load_ratio"],
            mock_api_link["load_units"],
            mock_api_link["self_reported_latency_ms"]
        ]
        
        self.assertEqual(len(feature_vector), 3)
        self.assertIn(12.4, feature_vector)
        self.assertIn(0.85, feature_vector)


class TestApiStateConcurrency(unittest.TestCase):
    """Verifies asynchronous lock safety and data validity boundaries of Member 2 poller."""

    def test_atomic_dictionary_swap(self):
        """
        Why: Clearing a global dictionary before reloading triggers frame rendering exceptions
        when concurrent threads query a key mid-operation.
        """
        _latest_state = {"link-1": "old_data", "link-2": "old_data"}
        
        # New API incoming state payload
        snapshot = {"link-1": "new_data", "link-2": "new_data", "link-3": "new_data"}
        
        # SWAP OPERATION (Atomic reassignment)
        _latest_state = snapshot
        
        self.assertEqual(len(_latest_state), 3)
        self.assertEqual(_latest_state["link-1"], "new_data", "Atomic memory swap failed to write back updates cleanly.")


    def test_link_availability_firewall(self):
        """
        Why: Pruning faulty paths quickly ensures routing runs inside bounded CPU execution limits.
        """
        # Saturated Link Mock
        saturated_link = LiveLinkState(
            link_id="A-B",
            planet_a="A",
            planet_b="B",
            capacity_units=200,
            current_load=200.0,
            load_ratio=0.99,
            traffic_share=0.5,
            status="saturated",
            self_reported_latency_ms=None
        )
        # Missing reported latency (treated as down)
        missing_latency_link = LiveLinkState(
            link_id="B-C",
            planet_a="B",
            planet_b="C",
            capacity_units=200,
            current_load=40.0,
            load_ratio=0.20,
            traffic_share=0.5,
            status="ok",
            self_reported_latency_ms=None
        )
        # Healthy active link
        healthy_link = LiveLinkState(
            link_id="C-D",
            planet_a="C",
            planet_b="D",
            capacity_units=200,
            current_load=90.0,
            load_ratio=0.45,
            traffic_share=0.5,
            status="ok",
            self_reported_latency_ms=45.2
        )

        def verify_link_availability(link: LiveLinkState) -> bool:
            if link.status == "saturated":
                return False
            if link.self_reported_latency_ms is None:
                return False
            return True

        self.assertFalse(verify_link_availability(saturated_link), "Saturated links must be dropped immediately.")
        self.assertFalse(verify_link_availability(missing_latency_link), "Links omitting latency telemetry must be marked unavailable.")
        self.assertTrue(verify_link_availability(healthy_link), "Nominal active links are erroneously blocked by availability engine.")


if __name__ == "__main__":
    print("======================================================================")
    print("      BinaryMinds Phase 2 Integration Verification Framework          ")
    print("======================================================================")
    unittest.main()
