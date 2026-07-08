# Phase 2 Frontend Architecture Specification
## The Relic Ring Protocol — Tactical Adversarial Dashboard

---

## 1. Core Visual Layout & Sizing Optimizations (The UI Grid)

To create an immersive, high-frequency command interface under active Chimera countermeasures, the UI components are organized into a screen-filling, layout-balanced grid using **Tailwind CSS**:

```
+-----------------------------------------------------------------------------------------+
| [>] CO-PILOT DISPATCHER CONSOLE (Full Width Banner - w-full)                            |
+-------------------------------------------------------+---------------------------------+
|                                                       |                                 |
|                                                       |                                 |
|                                                       |  MULTI-MODEL INFERENCE SIDEBAR  |
|                                                       |  (Link & Node telemetry metrics)|
|                 MAXIMIZED 3D STAR MAP                 |  ------------------------------ |
|                 (75% Screen Width - h-[75vh])         |                                 |
|                                                       |  CHAOS CONTROLLER PANEL         |
|                                                       |  (Manual injection actions)     |
|                                                       |                                 |
|                                                       |                                 |
+-------------------------------------------------------+---------------------------------+
| UNIFIED OUTPUT LEDGER & CO-PILOT EXPLANATION CARD (Full Width - w-full)                 |
+-----------------------------------------------------------------------------------------+
```

### 1.1 Sizing Grid Constraints
- **Top Command Banner (`w-full`)**: A full-width console displaying parsed NLP dispatcher strings, token parameters, and extraction results.
- **Main Split Workspace**:
  - **Left Section (`w-3/4` / `lg:col-span-3` / `h-[75vh]`)**: Hosts the 3D Star Grid. It occupies 75% of the screen width and uses a tall view height (`75vh`) to maximize spatial interaction.
  - **Right Section (`w-1/4` / `lg:col-span-1`)**: A sticky sidebar housing the Multi-Model Inspector and Chaos Panel stacked vertically to prevent vertical scrolling.
- **Bottom Panel (`w-full`)**: Extends across the bottom of the viewport to display the live packet transit ledger and Co-Pilot reasoning card.

---

## 2. Three.js & Vector Scale Alignments

To coordinate Three.js/React Three Fiber (R3F) rendering with 2D physics baselines, the 3D canvas coordinates are mapped to a unified **True Kilometer Scale**:

### 2.1 Coordinate Transformations
Abstract planet center positions $(x_p, y_p)$ from `universe-config.json` must be scaled to true kilometers before adding physical radii ($R$) or placing towers:
$$x_{p,\text{km}} = x_p \cdot 100,000$$
$$y_{p,\text{km}} = y_p \cdot 100,000$$

$$x_t = x_{p,\text{km}} + R \cdot \cos\left(\frac{\pi}{2} - \frac{2\pi \cdot t}{N}\right)$$
$$y_t = y_{p,\text{km}} + R \cdot \sin\left(\frac{\pi}{2} - \frac{2\pi \cdot t}{N}\right)$$
$$z_t = 0$$

### 2.2 Visual Helper & Camera Settings
- **Camera View Boundary**: Set `<perspectiveCamera far={200000000} />` to prevent distant planets from being clipped from the GPU buffer.
- **Sleek Filament Lines**: Laser connectors use thinned-out R3F `<Line />` components with `lineWidth={0.5}` to `1.0` and opacity blending:
  ```tsx
  <Line
    points={points}
    lineWidth={0.5}
    color={color}
    transparent={true}
    opacity={0.6}
  />
  ```
- **Scaled Grid Helper**: Background grid helpers are scaled up to match system dimensions:
  ```tsx
  <gridHelper args={[150000000, 30, '#1e293b', '#0f172a']} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -100000]} />
  ```

---

## 3. Core Architecture & Zustand Store

### 3.1 Tech Stack
* **Framework**: React 18+ bootstrapped with Vite and TypeScript.
* **State Management**: **Zustand** (located at `src/store/starGridStore.ts`) to manage state-polling updates without re-triggering recursive component updates.
* **3D Canvas**: React Three Fiber (R3F) + `@react-three/drei`.
* **Charts**: **Recharts** for telemetry drift visualization.

### 3.2 Zustand Store Actions
The state store acts as the single source of truth for:
* `config`: Static universe parameters.
* `liveLinkMetrics`: Metrics mapping link IDs to active loads and ML predictions.
* `nlpQuery`: Current parser console string.
* `activeRoute` & `packetProgress`: Current path routing metrics.

When the live Python backend API goes live, it overwrites the `liveLinkMetrics` dictionary atomically, preventing rendering glitches.

---

## 4. UI Component Wireframe Specifications

### 4.1 Co-Pilot Dispatcher NLP Input
* **Location**: Top of the screen.
* **Behavior**: Parses natural language requests. Extracts variables (`origin_id`, `destination_id`, and `payload`), highlights them in real-time, and fires a route simulation query.

### 4.2 Multi-Model Inference Sidebar
* **Location**: Top section of the right sidebar.
* **Behavior**: Displays the selected link's load ratio, raw traffic volume, and self-reported metrics alongside:
  - Congestion Predictor (penalty in ms)
  - Telemetry Trust Scorer (percentage score)
  - Jamming Risk Tracker (risk score index)

### 4.3 Chaos Controller Panel
* **Location**: Bottom section of the right sidebar.
* **Behavior**: Quick-action buttons to saturate links, sever link vectors, or terminate nodes to test live routing resilience.

### 4.4 Unified Output Ledger & Explanation Card
* **Location**: Bottom full-width panel.
* **Behavior**: Displays JSON packets alongside the Co-Pilot explanation text explaining route choices under active countermeasures.

---

## 5. Live Presentation Verification Checklist

- [ ] **Viewport Scalability**: Confirm no overlapping meshes occur on 3D canvas mount.
- [ ] **Sleek Laser Vectors**: Verify connection lines render as thin, glowing filaments with `lineWidth <= 1.0` and `opacity = 0.6`.
- [ ] **Zustand Telemetry Stream**: Confirm live metrics poll atomically.
- [ ] **NLP Console routing**: Confirm raw text commands correctly trigger path routing calculations.
- [ ] **Chaos Injection Response**: Confirm severing a link immediately recalculates the visual route.
