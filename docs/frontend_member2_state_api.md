# Frontend Member 2 — Zustand State Store & API Integrator
## Role: The Data & API Master
### BinaryMinds · Phase 2 Frontend Team

---

## Responsibility
You own the client-side state machine and API connection layers. You are responsible for ensuring that all data from backend HTTP REST endpoints or streaming sockets is cached atomically and made available to visual components without triggering recursive re-renders.

---

## Deliverables
| File | Purpose |
|------|---------|
| `frontend/src/store/starGridStore.ts` | Zustand store defining system states, actions, and mutations |
| `frontend/src/utils/api.ts` | HTTP request client interfacing with the live Python backend |

---

## Technical Specifications

### 1. Zustand Store State Layout
Maintain the following properties inside the centralized `starGridStore`:
* `config`: Static universe properties (`nodes`, `universe_metadata`).
* `liveLinkMetrics`: Live link telemetry statuses (load, raw traffic, reported vs. measured latencies) and ML model predictions.
* `nlpQuery`: Current string in the NLP console.
* `activeRoute`: Active path details, total latencies, and hop-by-hop conversion records.
* `killedNodes` / `killedLinks`: Active offline nodes/links severed by chaos injection.

### 2. Atomic Cache Synchronization
- When polling `/state`, load metrics into a temporary `snapshot` dictionary.
- Update `liveLinkMetrics` atomically to prevent race conditions or empty cache states while Member 4's concurrent routing calculations are running:
  ```typescript
  // Atomic assignment prevents partial updates
  _latest_state = snapshot;
  ```

### 3. Route Calculation Action
- Expose an async action `calculateActiveRoute(payload)` that triggers the backend latency endpoint `/api/latency/calculate` using current configurations.
- Parse responses, map exit/entry tower details on the fly using `findClosestTowerPair`, and populate `activeRoute` to update visual paths.

---

## Commit Checklist
- [ ] Zustand store defines complete interface state properties
- [ ] State cache updates atomically during polling cycles
- [ ] REST API client maps `/state` metrics correctly
- [ ] `calculateActiveRoute` action computes egress/ingress paths dynamically
