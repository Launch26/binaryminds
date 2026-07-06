# BinaryMinds — Phase 2 Deep Analysis
## Launch26 · "The Relic Ring, Under Siege" · Phase 2 Challenge Brief

> **Team API Key**: `binaryminds-659db77009f390df`  
> **Live API Base URL**: `https://chimera.launch26.space`  
> **Organizer**: IEEE Computer Society Chapter, University of Kelaniya

---

## 1. The Narrative — What Changed from Phase 1

Phase 1 routing protocols successfully awoke the silent Zeta-26 network. Messages flowed between worlds, codex-translated correctly, and delivered through the void.

But that awakening triggered something dormant deep inside the machine.

**Chimera** — an ancient, hardcoded legacy defense mechanism — has activated. Dormant for centuries, it has no knowledge of the current inhabitants of Zeta-26. Because it cannot verify the identity or authorization of the sudden traffic surge, it interprets the communications as a hostile planetary invasion.

**Chimera is not random.** It attacks with strict, automated protocols. The network no longer behaves purely as physics predicts. Chimera is:
- Actively sabotaging the grid
- Choking the most-travelled routes
- Rewriting telemetry data to hide its tracks

**Critical**: Chimera operates exclusively in the interplanetary void — the links between planets. Planet-level physics (tower rings, fiber-arc transits, local transit) remains completely safe and unchanged.

The Galactic Council requires the routing protocol to **evolve**. Computing a route once from fixed physics and trusting it is no longer enough. The system must learn Chimera's defensive signatures, anticipate its sabotage, and autonomously reroute in real time.

---

## 2. The Three Directives of Chimera's Sabotage

Chimera executes three distinct, systematic attack strategies:

### 2.1 Congestion Tactics
Chimera limits active interplanetary link capacity and heavily throttles their traffic. As load increases, the system experiences artificial, measurable delay far beyond the physical baseline. If traffic exceeds Chimera's invisible thresholds, the link becomes entirely saturated for that time window — exactly like Phase 1's `Lmax` exceeded hop that became unusable.

**What your system must do**: Accurately predict:
- How Chimera scales congestion (penalty in ms)
- The exact point at which a link transitions from "slow" to complete hard failure

### 2.2 Spoofed Telemetry (Trust Attack)
Chimera actively deceives. It intercepts link reporting and causes links to consistently self-report as faster, cleaner, and more reliable than they actually are. Even links with no interference suffer from natural environmental noise.

**What your system must do**: Study historical performance to distinguish:
- Normal background noise
- Chimera's deliberate digital deception pattern

And output a per-link **Trust Score** (0 to 1).

### 2.3 Predictable-Route Targeting
Chimera is designed to maximize defense efficiency — it targets the links that get leaned on the most. If your protocol over-relies on a single "optimal" route, it marks those coordinates as a target.

**What your system must do**: A truly resilient system must:
- Not just find the lowest physical latency
- Evaluate its own predictability
- Deliberately diversify routes to prevent Chimera from anticipating the next packet

---

## 3. Day 1 Intelligence Package (Data Given to You)

The Council delivers all intelligence as a single one-time drop at competition start. No further updates or corrections during the containment window.

| Dataset | Contents |
|---------|---------|
| `link_traffic_history.csv` | Historical congestion data: how Chimera introduces artificial load across different traffic conditions. Columns used: `load_ratio`, `load_units`, `observed_latency_ms`, saturation thresholds |
| `link_telemetry.csv` | Telemetry delta history: comparison of self-reported vs. independently-measured performance. Key feature: `latency_drift = |self_reported_latency_ms − measured_latency_ms|` for identifying "lying links" |
| `link_incident_history.csv` | Disruption event logs: historical traffic share at time of Chimera attacks. Key feature: `traffic_share` vs. `jammed_flag=True` correlation |
| `universe-config.json` | Phase 1 physics config (unchanged): planet coordinates, speed of light, tower delays, radii, atmosphere, fiber fraction |

> **Intact Foundations**: All Phase 1 planet-level physics, config schemas, tower rings, fiber-arc transits, and baseline void latency algorithms carry forward unchanged.

---

## 4. What Must Be Built — Architectural Requirements

### Overview
Do NOT replace the Phase 1 router. The physics-based baseline calculation remains essential. Instead, place an active **Analytical Co-Pilot Agent** in front of the baseline router. This agent acts as a dynamic gatekeeper, assessing the safety of every link at each stage of the journey before the packet is committed to the void.

---

### Component 1: Natural Language Input Parser

**What it does**: Accepts unstructured natural-language text from the user and automatically extracts three entities:
- `origin` (source planet)
- `destination` (target planet)
- `message_payload` (the message)

The user must NOT need to provide separate structured fields.

**Example input**:
```
"Transmit the core logs from Caelum to Aegis immediately"
```

**Extracted output**:
```json
{
  "origin_id": "Caelum",
  "destination_id": "Aegis",
  "payload": "core logs"
}
```

**Technology**: Local LLM via Ollama (Llama 3 / Mistral) + Instructor or Pydantic for forced JSON schema output.

**Why local LLM over regex**: Traditional regex breaks if the user changes phrasing. A local lightweight LLM guarantees data privacy and low token latency, and Instructor forces strict JSON output matching a Pydantic schema, failing early if intent cannot be parsed safely.

---

### Component 2: Sequential Analytical Co-Pilot Agent (The Core Loop)

**What it does**: After getting the baseline physics route (from Phase 1 Dijkstra), instead of evaluating the whole path statically upfront, the agent walks the path **node-by-node**, pausing at each node to invoke three diagnostic sub-models before allowing the packet to proceed to the next hop.

**The Loop**:
```
Generate baseline physics path (Phase 1 Dijkstra)
    ↓
For each node on the path:
    1. Fetch live API state (/state endpoint)
    2. Run Congestion Predictor → penalty_ms
    3. Run Trust Evaluator → trust_score (0-1)
    4. Run Targeting Risk Evaluator → risk_score (0-1)
    5. Compute True Cost for the next link
    6. If True Cost is too high → find alternative route
    ↓
Output final Unified JSON Report
```

**Technology**: Direct Python + NetworkX graph traversal. Do NOT use heavy agent frameworks (LangChain, CrewAI) — they add abstract latency and unpredictable execution paths.

---

### Component 3: The Three Predictive Sub-Models

All three must achieve **microsecond inference speed** — they run inside a tight loop for every single node on the path. Use Scikit-Learn or XGBoost (not deep learning).

#### Sub-Model A: Congestion Predictor
- **Input**: `load_ratio`, `current_load`, `capacity_units` (from live API), + historical features from `link_traffic_history.csv`
- **Output**: `predicted_congestion_penalty_ms` — the artificial delay Chimera is adding right now
- **Training data**: `link_traffic_history.csv` — maps `load_ratio` → `observed_latency_ms` and identifies saturation thresholds
- **Model type**: XGBoost or linear regression (tabular data, fast inference)

#### Sub-Model B: Trust Scorer
- **Input**: `self_reported_latency_ms`, `load_ratio`, `traffic_share` (from live API), + `latency_drift` features from `link_telemetry.csv`
- **Output**: `trust_score` (0.0 = completely lying, 1.0 = fully trustworthy)
- **Training data**: `link_telemetry.csv` — computes `latency_drift = |self_reported − measured|` and identifies deception patterns
- **Model type**: Classification or regression (XGBoost)

#### Sub-Model C: Targeting Risk Tracker
- **Input**: `traffic_share`, recent route history (how often this link has been used), + `jammed_flag` history from `link_incident_history.csv`
- **Output**: `targeting_risk_score` (0.0 = safe, 1.0 = highly likely to be jammed next)
- **Training data**: `link_incident_history.csv` — maps `traffic_share` patterns to `jammed_flag=True` outcomes
- **Model type**: Binary classification or probability estimator (XGBoost)

**All models** are serialized via `pickle` / `joblib` for fast load and microsecond inference.

---

### Component 4: Live API Integration

**Base URL**: `https://chimera.launch26.space`  
**Auth Header**: `X-Team-Key: binaryminds-659db77009f390df` (required on `/state`)

#### Endpoints

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `GET /` | None | Health check, list available endpoints |
| `GET /links` | None | Static directory of all active interplanetary links with their `capacity_units` |
| `GET /state` | **Required** | Live operational state of every link — the main polling endpoint |

#### `/state` Response Fields

```json
{
  "tick": 1000042,
  "links": [
    {
      "link_id": "Aegis-Elysium",
      "planet_a": "Aegis",
      "planet_b": "Elysium",
      "capacity_units": 150,
      "current_load": 88.4,
      "load_ratio": 0.5893,
      "self_reported_latency_ms": 41.238,
      "traffic_share": 0.03217,
      "status": "ok"
    }
  ]
}
```

| Field | Meaning |
|-------|---------|
| `link_id` | Alphabetical join of two planet IDs (always sorted A-Z) |
| `planet_a` / `planet_b` | The two connected planets |
| `capacity_units` | Fixed traffic capacity for the entire competition |
| `current_load` | Live traffic volume on this link right now |
| `load_ratio` | `current_load / capacity_units` — normalized 0-1 busyness score |
| `self_reported_latency_ms` | What the link *claims* its latency is. **Could be a Chimera lie.** Returns `null` if saturated |
| `traffic_share` | This link's proportional share of total network traffic right now |
| `status` | `"ok"` or `"saturated"` |

#### Critical Rule: Handling Saturated Links
When `status == "saturated"`, `self_reported_latency_ms` returns `null`. The agent **MUST**:
- Mark the link as completely **UNAVAILABLE** for that tick
- NOT treat `null` as `latency = 0`
- NOT treat `null` as "unknown but fine"
- Immediately find an alternative route

#### Build Days vs Live Day

| Period | API Behavior |
|--------|-------------|
| **Days 1-3 (Build)** | `/state` returns structurally valid JSON but with deliberately scrambled/randomized values. **Do NOT train your models on this data.** Use the historical CSVs for training. Use the API only to test your integration plumbing. |
| **Final (Live Demo)** | `/state` switches to real, live values. Your models score against these. |

#### Async Polling Pattern (Python)
```python
import asyncio
import httpx

API_URL = "https://chimera.launch26.space/state"
HEADERS = {"X-Team-Key": "binaryminds-659db77009f390df"}

async def fetch_network_state():
    async with httpx.AsyncClient() as client:
        response = await client.get(API_URL, headers=HEADERS, timeout=5.0)
        data = response.json()
        for link in data.get("links", []):
            if link.get("status") == "saturated" or link.get("self_reported_latency_ms") is None:
                # Mark as UNAVAILABLE — set True Cost to infinity
                pass
        return data

async def poll_loop():
    while True:
        await fetch_network_state()
        await asyncio.sleep(10.0)  # Poll at a reasonable interval
```

---

### Component 5: True Cost Formula

The agent combines the sub-model outputs into a single **True Cost** per link:

```
True Cost = Physics Latency
          + Congestion Penalty
          + (1 - Trust Score) × C1
          + Targeting Risk × C2
```

Where `C1` and `C2` are tunable constants that weight trust and targeting risk relative to raw latency. The team determines these constants during training.

The Dijkstra router uses **True Cost** as the edge weight instead of raw physics latency. If a link's True Cost spikes during the node-by-node walk, the agent dynamically overrides the baseline path with the next best alternative.

---

### Component 6: Unified Reporting Protocol (Mandatory Output Schema)

Every routing decision must be output in this **exact** JSON schema. Missing or modified fields = immediate disqualification.

```json
{
  "origin_id": "Caelum",
  "destination_id": "Aegis",
  "chosen_path": ["Caelum", "Elysium", "Aegis"],
  "link_evaluations": [
    {
      "link_id": "Caelum-Elysium",
      "predicted_congestion_penalty_ms": 12.4,
      "trust_score": 0.91,
      "targeting_risk_score": 0.18,
      "combined_cost": 44.2
    },
    {
      "link_id": "Aegis-Elysium",
      "predicted_congestion_penalty_ms": 8.1,
      "trust_score": 0.85,
      "targeting_risk_score": 0.22,
      "combined_cost": 39.6
    }
  ],
  "final_latency_estimate_ms": 88.7,
  "explanation": "Avoided Aethon-Nexara direct link: trust score 0.31 (Chimera footprint flagged), routed via Corvus detour."
}
```

> **CRITICAL**: `link_id` strings must ALWAYS be the two planet IDs joined in **alphabetical order** (e.g., `"Aegis-Elysium"` not `"Elysium-Aegis"`). Write a strict utility function to enforce this — grading scripts may be case/order sensitive.

---

## 5. Evaluation Criteria

| Criterion | What It Measures |
|-----------|-----------------|
| **Congestion Accuracy** | How precisely the system predicts Chimera's throttling penalties during unrecorded time windows |
| **Trust Accuracy** | Precision of isolating Chimera-spoofed links without disrupting legitimate noisy connections |
| **Live Resilience** | Flawless real-time adaptation during the Chaos Test with zero packet loss and no Lmax violations |
| **Live Generalization** | Logical system behavior when facing a never-before-seen network event (The Unseen Vector) |
| **Explanation Quality** | Verbal clarity of the system's strategic choices under cross-examination (Decision Audit) |
| **Code & Docs** | Readable code, dynamic config parsing, clear README, correct output format |

---

## 6. Evaluation Trials (Final Day)

### Trial 1: System Initialization
Demonstrate that the engine successfully:
- Parses the extended config
- Maps Chimera's historical footprint from the CSV data

### Trial 2: Intelligence Walkthrough
Present findings:
- How the models identified Chimera's congestion scaling
- Which links were flagged as corrupted (Trust Score < threshold)
- How route entropy is maintained to prevent predictable targeting

### Trial 3: Live Chaos Test
While actively routing, the Council simulates Chimera completely cutting the single most-used link in the current route. The system must:
- Dynamically pivot to an alternative path
- Without packet loss
- Without violating Lmax constraints

### Trial 4: The Unseen Vector
The system is exposed to a brand-new network event never documented in the training sets. Architecture must:
- Handle the anomaly safely, OR
- Clearly flag uncertainty in the output

### Trial 5: Decision Audit
Council judges pull a single `link_evaluations` record from your logs and ask you to explain the scoring logic — **without looking at the code**. Your output's `explanation` field and system design must make this answerable on the spot.

---

## 7. Team Workload Division (4 Members)

Based on the CSV datasets provided and the Zeta-26 JSON config:

---

### Member 1: Intent NLP Parser & Config Validator — "The Gateway"
**Primary goal**: Parse unstructured user text into structured routing intent, and validate planet names against the universe config.

| Task | Details |
|------|---------|
| LLM Setup | Set up Ollama with Llama 3 or Mistral locally |
| Prompt Engineering | Extract `origin`, `destination`, `payload` from natural language |
| Schema Validation | Use Instructor/Pydantic to force strict JSON output from LLM |
| Node Validation | Validate extracted planet names against `universe-config.json` (Aegis, Boreas, Dawn, Elysium, Fenix, Caelum) |
| Error Handling | Return clear error if planet names don't match |

**Independence**: Very high. Outputs a clean `{origin_id, destination_id, payload}` dict independently.  
**Commit activity**: LLM configurations, prompt iterations, validation schemas, edge-case test cases.

---

### Member 2: Data Pipeline, Feature Engineer & API Poller — "The Data Master"
**Primary goal**: Process all 3 CSV files into clean feature vectors for the ML models, and build the async live API polling client.

| Task | Details |
|------|---------|
| ETL Pipeline | Read and clean `link_traffic_history.csv`, `link_telemetry.csv`, `link_incident_history.csv` using Pandas/Polars |
| Feature: Trust | Compute `latency_drift = |self_reported_ms − measured_ms|` from `link_telemetry.csv` |
| Feature: Congestion | Map `load_ratio` → `observed_latency_ms`, extract saturation thresholds from `link_traffic_history.csv` |
| Feature: Targeting | Compute `traffic_share` vs `jammed_flag=True` historical frequency from `link_incident_history.csv` |
| Async API Client | Build `httpx + asyncio` polling worker for `/state`; handle `null` latency when `saturated` |
| Pydantic Validation | Validate API response structure; flag structural anomalies immediately |

**Independence**: High. Delivers clean feature arrays to Member 3 and live data feed to Member 4.  
**Commit activity**: Feature extraction scripts, data cleaning, API integration code, test payloads.

---

### Member 3: Machine Learning Specialist — "The Brains"
**Primary goal**: Train three predictive sub-models on the historical CSV features from Member 2.

| Model | Training Data | Input Features | Output |
|-------|-------------|----------------|--------|
| Congestion Predictor | `link_traffic_history.csv` | `load_ratio`, `current_load`, `capacity_units` | `congestion_penalty_ms` |
| Trust Scorer | `link_telemetry.csv` | `latency_drift`, `load_ratio`, `traffic_share` | `trust_score` (0–1) |
| Targeting Risk Tracker | `link_incident_history.csv` | `traffic_share`, route frequency | `targeting_risk_score` (0–1) |

| Task | Details |
|------|---------|
| Model Training | Scikit-Learn or XGBoost (NOT deep learning — must be microsecond-fast) |
| Serialization | Save as `.pkl` via `joblib` for fast loading at inference time |
| Testing | Validate inference speed and accuracy against held-out validation sets |

**Independence**: Medium. Start with mock arrays; connect to Member 2's feature pipeline later.  
**Commit activity**: Jupyter notebooks, training scripts, hyperparameter tuning logs, `.pkl` model files, scoring tests.

---

### Member 4: Physics Graph & Agent Routing Loop Architect — "The System Integrator"
**Primary goal**: Build the sequential co-pilot agent loop on top of Phase 1's NetworkX graph, implement the True Cost formula, handle chaos rerouting, and format the final JSON output.

| Task | Details |
|------|---------|
| Baseline Graph | Load `universe-config.json`, rebuild NetworkX physics graph from Phase 1 |
| Sequential Agent Loop | Walk path node-by-node; call Member 3's 3 models per link; fetch live API state |
| True Cost Formula | Combine physics latency + congestion penalty + (1-trust)×C1 + targeting_risk×C2 |
| Route Override | Dynamically switch to best alternative if True Cost spikes or link is saturated |
| Output Formatter | Serialize to the mandatory JSON schema; enforce alphabetical `link_id` sorting |
| Chaos Test Logic | Handle mid-simulation link failure with zero packet loss |

**Independence**: Medium-high. Core graph traversal can be built with mocked model outputs, integrated last.  
**Commit activity**: Routing algorithms, graph scripts, chaos simulation tests, integration pipelines, JSON formatter.

---

## 8. Full System Architecture Diagram

```
[User: unstructured text input]
        │
        ▼
[Member 1: NLP Parser (Ollama/Pydantic)]
        │ { origin_id, destination_id, payload }
        ▼
[Member 4: Phase 1 Dijkstra → Baseline Physics Path]
        │
        ▼
════════ Sequential Node-by-Node Agent Loop ════════
  For each link on the baseline path:
  │
  ├─ [Member 2: Live API Poll → /state]
  │         → current_load, load_ratio,
  │           self_reported_latency_ms, status
  │
  ├─ [Member 3: Congestion Predictor]
  │         → predicted_congestion_penalty_ms
  │
  ├─ [Member 3: Trust Scorer]
  │         → trust_score
  │
  ├─ [Member 3: Targeting Risk Tracker]
  │         → targeting_risk_score
  │
  └─ [Member 4: True Cost Calculation]
         = Physics Latency + Congestion
           + (1-Trust)×C1 + Risk×C2
         → Override route if cost too high
         → Mark UNAVAILABLE if saturated
══════════════════════════════════════════════
        │
        ▼
[Member 4: Unified JSON Output Formatter]
        │
        ▼
{
  origin_id, destination_id,
  chosen_path, link_evaluations,
  final_latency_estimate_ms, explanation
}
```

---

## 9. Key Technical Decisions Summary

| Decision | Reasoning |
|----------|-----------|
| **Local LLM (Ollama) for NLP** | Privacy, low latency, no external dependency for parsing |
| **XGBoost/Scikit-Learn for models** | Microsecond inference — runs in a tight per-node loop. Deep learning is too slow here |
| **Direct NetworkX loop — no agent framework** | LangChain/CrewAI add abstract overhead and unpredictable execution. Deterministic state-machine is faster and auditable |
| **Async HTTPX for API polling** | Non-blocking — main routing logic never waits on network I/O |
| **Pydantic for API response validation** | Immediately catches structural anomalies if the API changes (Build Days use scrambled data) |
| **Alphabetical `link_id` utility** | Hard requirement — bypasses rigid grading scripts. Write once, enforce everywhere |
| **Historical CSV → model training; Live API → inference input** | Never train on Build Day scrambled data. CSVs are the only clean historical truth |

---

## 10. Known Credentials & Endpoints

| Item | Value |
|------|-------|
| **Team API Key** | `binaryminds-659db77009f390df` |
| **Live API** | `https://chimera.launch26.space` |
| **Auth Header** | `X-Team-Key: binaryminds-659db77009f390df` |
| **Key endpoints** | `GET /` · `GET /links` · `GET /state` |