# The Relic Ring Protocol — Phase 2 UI Refactoring Plan
## UI/UX Architect Blueprint & Technical Specification

---

## 1. Phase 1 UI Gap Analysis

### 1.1 Existing Frontend Inspection & Findings
An audit of the [frontend/src/](file:///d:/LAUNCH'26/Final/frontend/src) workspace reveals a fully functional React + TypeScript + Tailwind CSS application using custom SVG-based visualization:
- **`App.tsx`**: Manages monolithic local component state (`useState`, `useEffect`, `useMemo`) for routing calculations, configuration updates, and log handling. It performs manual polling and state-synchronization loops during simulation runs.
- **`StarMap.tsx`**: A 2D SVG canvas that maps planetary nodes (`x`, `y`) onto a flat screen bounding box using custom coordinate normalization. Clicking planets toggles node state (live/dead) or link state.
- **`PlanetTowersMap.tsx`**: A secondary detail component visualizing subsurface fiber links and egress/ingress tower positions using standard 2D SVG math.
- **`ControlPanel.tsx`**: Coordinates payload inputs and origin/destination selectors.
- **`utils/api.ts`**: Axios-based client interacting with `/initialize`, `/route`, `/packet`, `/kill`, and `/toggle-link` REST endpoints.

### 1.2 Identified Gaps & Deficiencies
While sufficient for Phase 1, the architecture fails to meet Phase 2 requirements for real-time adversarial monitoring and premium user experience:

1. **Rendering Performance Bottle-necks (SVG Scalability)**: SVG scales poorly when animating multiple real-time laser packets, rendering dozens of perimeter towers, or overlaying multi-state vector paths. Frame drops occur during packet simulation.
2. **State Management Overhead**: Propagating state across multiple components (`App`, `StarMap`, `PlanetTowersMap`, `ControlPanel`, `LogConsole`) relies on prop-drilling and local state. Real-time streaming from the backend `/state` endpoint will trigger recursive re-renders.
3. **Flat 2D Aesthetic**: The SVG-based interface lacks spatial depth, orbital perspective, and premium gaming/tactical visual cues (vibrant glow, dynamic particles, depth of field).
4. **NLP Console & Machine Learning Interface Absence**: No natural language input parser exists to process Co-Pilot Dispatcher prompts, and there is no UI component mapping ML multi-model inference scores (Trust Scorer, Congestion Predictor, Targeting Risk Tracker) to the visual vectors.

---

## 2. Core Architecture & Tech Stack

To support high-frequency telemetry updates and premium graphics, the Phase 2 UI will transition to a modern 3D decoupled architecture.

```mermaid
graph TD
    A[Backend /state Streaming Endpoint] -->|High-Freq SSE/WebSockets| B(Zustand StarGrid Store)
    C[Co-Pilot Dispatcher NLP Input] -->|POST /query| B
    B -->|React State Hooks| D[Three.js / React Three Fiber Viewport]
    B -->|Selectors| E[ML Multi-Model Sidebar]
    B -->|Direct Bindings| F[Chaos Injection Panel]
    B -->|JSON Payload| G[Unified Output Ledger]
```

### 2.1 The Tech Stack Mandate
- **Core Framework**: React 18+ bootstrapped with **Vite** (retaining TypeScript compiler configuration).
- **Styling**: **Tailwind CSS v3** utilizing a customized cyber-neon palette (Slate dark theme background, emerald/cyan accents, warning-amber telemetry alerts, critical-red alarms).
- **State Management**: **Zustand** (store located at `src/store/starGridStore.ts`) to serve as the single source of truth. Features selective selector-based re-rendering to decouple state updates from 3D frame cycles.
- **3D Viewport**: **React Three Fiber (R3F)** and **@react-three/drei** to coordinate GPU-accelerated rendering.
- **Analytics**: **Recharts** for visualizing historical traffic share trends, congestion spikes, and trust variances.

### 2.2 The Coplanar 3D Static Plane System (Z=0)
To combine 3D camera dynamics (orbit, pan, tilt, zoom) with the official 2D coordinate system, all entities are mapped to a flat plane with `Z = 0`:

```python
# Euclidean distance computation in 3D matches 2D physics
dx = x_a - x_b
dy = y_a - y_b
dz = 0.0  # Z-axis value clamped strictly to 0
distance = math.sqrt(dx**2 + dy**2 + dz**2)
```

- **Camera Setup**: `<OrbitControls enableRotate={true} enablePan={true} maxPolarAngle={Math.PI / 2} />` to lock the view from shifting below the grid horizon, keeping spatial interactions crisp.
- **Camera Clipping Limits**: Because True Kilometer Scale distances span tens of millions of kilometers, the React Three Fiber perspective camera must be configured with a deep view boundary (e.g., `<perspectiveCamera far={200000000} />`) to prevent planet meshes from being clipped out of the visual buffer by default engine parameters.
- **Visual Grid**: At a multi-million kilometer scale, a standard grid is microscopic and completely invisible. The grid must be scaled up to span the entire network bounds:
  ```tsx
  {/* Size: 150,000,000 km to encapsulate all planetary nodes, Divisions: 30 */}
  <gridHelper args={[150000000, 30, '#1e293b', '#0f172a']} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.1]} />
  ```

---

## 3. Procedural Layout & Placement Logic

Planet meshes and their integrated tower rings are rendered procedurally on the 3D plane using configuration metrics from the `/universe-config` JSON.

```
                  [Tower 0] (0 deg / Top Y-Axis)
                     * (x_t, y_t)
                *         *
             *               *
 [Tower 3]  *     Planet      *  [Tower 1] (120 deg)
            *    (x_p, y_p)   *
             *               *
                *         *
                     *
                  [Tower 2] (240 deg)
```

### 3.1 Angular Perimeter Tower Placement (Unified Scale Space)
Planet centers $(x_p, y_p)$ from `universe-config.json` are defined in abstract map coordinates, whereas the planetary radii ($R$) and atmosphere thicknesses are defined in kilometers. Adding them directly ($x_t = x_p + R \cdot \cos(\theta)$) leads to severe unit mixing bugs: the scale factor is extremely large ($100,000$ km per abstract map unit), causing overlapping planet meshes or pushing towers entirely out of orbit.

To resolve this, the 3D viewport coordinates are mapped entirely to a unified **True Kilometer Scale**. Let:
- $(x_p, y_p)$ be the abstract coordinates of planet $P$.
- $S$ be the coordinate scale factor (`coordinate_scale_unit_km` from metadata, e.g., $100,000$).
- $R$ be the physical radius of planet $P$ in kilometers.
- $N$ be the total number of towers configured for $P$.
- $t \in \{0, 1, \dots, N-1\}$ be the index of a specific tower.

First, the abstract planet center is scaled to True Kilometer Space:
$$x_{p,\text{km}} = x_p \cdot S$$
$$y_{p,\text{km}} = y_p \cdot S$$

Next, tower $t$'s positions are computed procedurally along the physical boundary (radius) using uniform angular steps offset to start clockwise from the top vertical axis (positive Y-axis):
$$\theta_t = \frac{\pi}{2} - \frac{2\pi \cdot t}{N}$$
$$x_t = x_{p,\text{km}} + R \cdot \cos(\theta_t)$$
$$y_t = y_{p,\text{km}} + R \cdot \sin(\theta_t)$$
$$z_t = 0$$

This scaling conversion prevents overlapping visual meshes and ensures that the procedurally rendered tower ring remains perfectly locked onto the visual perimeter surface of the planet mesh.

### 3.2 Scale-Aware Laser Path Tracing
For a link between planet $A$ and planet $B$:
1. The frontend calculates all possible coordinate combinations between towers $\{t_A\}$ on planet $A$ and $\{t_B\}$ on planet $B$. **Crucially, all tower coordinates must be converted into the same True Kilometer Scale space before computing spatial distances.**
2. The closest pair $(t_A, t_B)$ is selected by finding the minimum Euclidean distance in this scaled metric space:
   $$D = \sqrt{(x_{t_A} - x_{t_B})^2 + (y_{t_A} - y_{t_B})^2}$$
3. The laser line is rendered in R3F using:
   ```tsx
   <Line points={[[x_ta, y_ta, 0], [x_tb, y_tb, 0]]} color={getLinkColor(status)} lineWidth={2} />
   ```
4. For internal transit, fiber cables are drawn as curved quadratic Bezier paths matching the planet's physical radius $R$, connecting ingress and egress towers in True Kilometer Space.

---

## 4. UI Component Wireframe Specifications

The interface will feature a dark terminal dashboard split into a 3D main canvas, a top NLP Command Console, and a detail-rich sidebar.

```
+----------------------------------------------------------------------------------+
|  [>] CO-PILOT DISPATCHER CONSOLE                                                 |
|  "Route a high priority packet from Aegis to Caelum stating 'INIT SECURE PROTOCOL'" |
+------------------------------------+---------------------------------------------+
|                                    |  MULTI-MODEL INFERENCE SIDEBAR              |
|                                    |  Link Selected: Aegis-Boreas                |
|                                    |  ------------------------------------------ |
|                                    |  [Live Metrics]                             |
|          3D STAR GRID VIEWPORT     |  Status: ACTIVE   Load: 0.72   Share: 0.14  |
|                                    |  [Machine Learning Predictions]             |
|                                    |  - Congestion Penalty: +12.42 ms            |
|              (Planet Mesh)         |  - Telemetry Trust:    89.2% (TRUSTED)      |
|                    \               |  - Jamming Risk:       0.08 (LOW)           |
|                     \ [Link Mesh]  |  ------------------------------------------ |
|                      \             |  CHAOS INJECTION ENGINE                     |
|                    (Planet Mesh)   |  [ SATURATE LINK ]    [ KILL NODE ]         |
|                                    |  [ RESTORE ALL SYSTEMS ]                    |
+------------------------------------+---------------------------------------------+
| UNIFIED OUTPUT LEDGER & EXPLANATION CARD                                         |
| Selected Path: [Aegis] -> [Boreas] -> [Caelum]  Total Latency: 48.15 ms          |
| Co-Pilot Reasoning: "Path avoids Caelum-Aegis link due to spoofed trust (0.21)   |
| and predicted targeting risk of 0.85."                                           |
+----------------------------------------------------------------------------------+
```

### 4.1 Co-Pilot Dispatcher NLP Input
- **State Bindings**: `starGridStore.nlpQuery` (string).
- **Behavior**: User inputs natural language commands. A Regex/NLP parser highlights key variables:
  - Origin Node: e.g., `from [Aegis]` (Cyan highlight).
  - Destination Node: e.g., `to [Caelum]` (Emerald highlight).
  - Payload Text: e.g., `'Hello'` (Yellow string literal).
- **Action**: Pressing Enter submits the parsed payload to `/packet` and triggers the 3D route animation.

### 4.2 Dynamic Visual Threat Overlays
Link colors and visual treatments update dynamically based on backend state variables:
- **Clean/Nominal**: Solid green vector.
- **Saturated (load_ratio >= 0.90)**: Dashed flashing red vector (`#ef4444`).
- **Spoofed/Untrusted (Model 2 Trust Score < 0.40)**: Solid amber vector (`#f59e0b`) with a floating exclamation warning billboard.
- **Jammed/Targeted (Model 3 Jam Prob > 0.60)**: Neon orange path underlaid by a red spinning wireframe crosshair `<ringGeometry />`.

### 4.3 Multi-Model Inference Sidebar
Selected links display a split evaluation grid:
- **Raw Telemetry**: Measured latency vs. self-reported latency.
- **ML Insights**:
  - Congestion Predictor output (penalty in ms).
  - Trust Scorer output (percentage value with red/yellow/green color thresholds).
  - Jamming Tracker risk index (gauge chart).

### 4.4 Unified Output Ledger & Explanation Card
- Displays raw response payloads in a collapsible JSON viewer.
- Renders the Co-Pilot explanation text in a terminal-themed callout box to explain why the route was chosen (e.g., *“Rerouted packet through Boreas to bypass a suspected spoofing attack on Caelum.”*).

### 4.5 Chaos Injection Panel
- Fast-access buttons to trigger adversarial scenarios:
  - **Saturate Link**: Triggers POST request to artificially load a link, simulating a congestion spike.
  - **Sever Link / Kill Node**: Temporarily disables nodes to demonstrate instant path rerouting.
  - **Reset**: Restores grid status to a clean baseline.

---

## 5. Live Presentation Verification Checklist

- [ ] **Real-Time Data Sync**: Verify Zustand store updates telemetry metrics from the backend `/state` endpoint without causing page freezes.
- [ ] **Coplanar 3D Geometry**: Confirm nodes are aligned to `Z = 0` while allowing camera orbit adjustments.
  - [ ] Verify perspective camera clipping limits (e.g. `far={200000000}`) and background grid scale (e.g. 150,000,000 km size) prevent rendering glitches.
- [ ] **Procedural Tower Placement**: Verify that towers are drawn on the perimeter of planet circles, starting at the top vertical axis and numbering clockwise.
- [ ] **Scale-Aware Coordinate Resolution**: Confirm planet centers are scaled by `coordinate_scale_unit_km` before adding physical radii and placing towers.
- [ ] **Threat Highlight Rendering**:
  - [ ] Confirmed red-dashed animations on links with `load_ratio >= 0.90`.
  - [ ] Confirmed yellow alert indicators on spoofed links.
  - [ ] Confirmed crosshair graphics targeting high-risk links.
- [ ] **NLP Command Routing**: Confirm natural language query parsing translates correctly to backend path requests.
- [ ] **Multi-Model Inspector**: Verify ML inferences display beside link telemetry metrics in the sidebar.
- [ ] **Chaos Simulation Rerouting**: Confirm that killing a link or planet immediately updates the visual path in real-time.
