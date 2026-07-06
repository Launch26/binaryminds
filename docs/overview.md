# Zeta-26 Routing Engine — Phase 2 Overview
## BinaryMinds · Launch26 Challenge

---

## Project Context

Phase 1 delivered a physics-based interplanetary packet routing system for universe **Zeta-26**. It successfully computed lowest-latency paths, translated payloads between planetary codices, and rerouted automatically on node/link failure.

Phase 2 extends that foundation with an intelligent **Analytical Co-Pilot Agent** layered on top of the Phase 1 router. The agent detects and responds to Chimera — an ancient defense system that actively sabotages interplanetary links through congestion, telemetry spoofing, and predictable-route targeting.

**Core principle**: Phase 1 is untouched. Phase 2 wraps it.

---

## What Changed in Phase 2

| Aspect | Phase 1 | Phase 2 |
|--------|---------|---------|
| Graph topology | Dynamically computed from void distance | Explicitly defined in config (`interplanetary_links`) |
| Routing logic | Physics latency (Dijkstra) | Physics latency **+ True Cost** (Dijkstra + Agent) |
| Link evaluation | One-time, static | Node-by-node, sequential, live |
| Data sources | `universe-config.json` only | Config + 3 historical CSVs + live API |
| Input format | Structured API request | Unstructured natural-language text |
| Output format | Packet delivery result | Unified JSON report with per-link evaluations |

---

## System Architecture

```
┌──────────────────────────────────────────────────────────┐
│                    USER INPUT                            │
│     "Send core logs from Caelum to Aegis urgently"      │
└──────────────────────┬───────────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────────┐
│         MEMBER 1: NLP PARSER & CONFIG VALIDATOR          │
│  Ollama (Llama 3) + Instructor/Pydantic                  │
│  → Extracts: origin_id, destination_id, payload          │
│  → Validates planet names against universe-config.json   │
└──────────────────────┬───────────────────────────────────┘
                       │ { origin, destination, payload }
                       ▼
┌──────────────────────────────────────────────────────────┐
│         MEMBER 4: PHASE 1 BASELINE ROUTER                │
│  NetworkX + Phase 1 Dijkstra (physics latency weight)    │
│  → Generates: baseline_path [ A → B → C ]               │
└──────────────────────┬───────────────────────────────────┘
                       │ baseline_path
                       ▼
╔══════════════════════════════════════════════════════════╗
║     SEQUENTIAL NODE-BY-NODE AGENT LOOP  (Member 4)      ║
║                                                          ║
║   For each link on the path:                            ║
║   ┌────────────────────────────────────────────────┐   ║
║   │  Member 2: Poll /state API                     │   ║
║   │  → load_ratio, self_reported_latency, status   │   ║
║   ├────────────────────────────────────────────────┤   ║
║   │  Member 3: Congestion Predictor                │   ║
║   │  → predicted_congestion_penalty_ms             │   ║
║   ├────────────────────────────────────────────────┤   ║
║   │  Member 3: Trust Scorer                        │   ║
║   │  → trust_score  (0.0 – 1.0)                   │   ║
║   ├────────────────────────────────────────────────┤   ║
║   │  Member 3: Targeting Risk Tracker              │   ║
║   │  → targeting_risk_score  (0.0 – 1.0)          │   ║
║   ├────────────────────────────────────────────────┤   ║
║   │  Member 4: True Cost                           │   ║
║   │  = Physics + Congestion                        │   ║
║   │    + (1-Trust)×C1 + Risk×C2                   │   ║
║   │  → Override route if cost exceeds threshold    │   ║
║   └────────────────────────────────────────────────┘   ║
╚══════════════════════════════════════════════════════════╝
                       │
                       ▼
┌──────────────────────────────────────────────────────────┐
│         MEMBER 4: UNIFIED JSON OUTPUT                    │
│  origin_id, destination_id, chosen_path,                 │
│  link_evaluations, final_latency_estimate_ms,            │
│  explanation                                             │
└──────────────────────────────────────────────────────────┘
```

---

## Parallel Data Flows

```
  TRAINING TIME (offline, before demo)
  ─────────────────────────────────────
  link_traffic_history.csv   → Member 2 (ETL) → Member 3 → Congestion Model (.pkl)
  link_telemetry.csv         → Member 2 (ETL) → Member 3 → Trust Model (.pkl)
  link_incident_history.csv  → Member 2 (ETL) → Member 3 → Targeting Risk Model (.pkl)

  INFERENCE TIME (runtime, per routing request)
  ─────────────────────────────────────────────
  User Text         → Member 1 → { origin, dest, payload }
  universe-config   → Member 4 → Baseline Path
  /state API        → Member 2 → Live link state
  Live State + path → Member 3 (loaded .pkl models) → Scores
  Scores            → Member 4 → True Cost → Final route + JSON output
```

---

## Folder Structure

```
binaryminds/
├── backend/                        ← Phase 1 FastAPI backend (unchanged)
│   ├── main.py
│   ├── models/
│   ├── routers/
│   ├── services/
│   └── tests/
├── frontend/                       ← Phase 1 React frontend (unchanged)
├── challenge/                      ← Phase 2 data package
│   ├── DATASETS.md                 ← Column documentation (this guide)
│   ├── universe-config.json        ← Extended config with link capacities
│   ├── link_traffic_history.csv    ← Congestion training data
│   ├── link_telemetry.csv          ← Trust training data
│   └── link_incident_history.csv   ← Targeting risk training data
├── agent/                          ← Phase 2 Co-Pilot Agent (NEW — to be built)
│   ├── parser/                     ← Member 1: NLP input parsing
│   ├── data/                       ← Member 2: ETL pipeline + API client
│   ├── models/                     ← Member 3: ML sub-models
│   ├── routing/                    ← Member 4: Agent loop + output
│   └── main.py                     ← Entry point for the agent
├── docs/                           ← Documentation (this folder)
│   ├── overview.md                 ← This file
│   ├── project_structure.md        ← Folder layout + setup commands
│   ├── member1_nlp_parser.md       ← Member 1 guide
│   ├── member2_data_pipeline.md    ← Member 2 guide
│   ├── member3_ml_models.md        ← Member 3 guide
│   ├── member4_routing_agent.md    ← Member 4 guide
│   └── api_reference.md            ← Live Chimera API reference
├── universe-config.json            ← Phase 1 config (kept for backend)
└── start.bat                       ← Phase 1 startup script
```

---

## Key Constraints & Rules

| Rule | Detail |
|------|--------|
| `link_id` format | Always alphabetical: `"Aegis-Elysium"` not `"Elysium-Aegis"` |
| Saturated link | `status == "saturated"` or `latency == null` → treat as UNAVAILABLE, never latency 0 |
| Build days API | `/state` returns scrambled data on Days 1–3. Train on CSVs only |
| Output schema | Missing or modified fields = immediate disqualification |
| Model speed | Sub-models must run at microsecond inference speed (no deep learning in the loop) |
| Phase 1 intact | Do not modify Phase 1 backend/frontend during Phase 2 development |

---

## Docs Index

| File | Contents |
|------|----------|
| [overview.md](overview.md) | This file — system context, architecture, data flow |
| [project_structure.md](project_structure.md) | Folder layout, setup commands, running the agent |
| [member1_nlp_parser.md](member1_nlp_parser.md) | NLP parser + config validator guide |
| [member2_data_pipeline.md](member2_data_pipeline.md) | ETL pipeline + live API client guide |
| [member3_ml_models.md](member3_ml_models.md) | ML sub-models training guide |
| [member4_routing_agent.md](member4_routing_agent.md) | Routing agent loop + output formatter guide |
| [api_reference.md](api_reference.md) | Live Chimera API endpoint reference |
