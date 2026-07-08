# Master UI Architecture Specification — Phase 2 Cyberpunk Command Center

This document outlines the master layout, system hierarchy, state flow, and spatial constraints for the Phase 2 Cyberpunk Command Center. It integrates five dedicated interface zones ("the five boxes") into a high-performance, single-page real-time dashboard.

---

## 1. Executive Summary & Spatial Objectives

The main objective of the Command Center interface is to provide a zero-latency, context-rich environment for monitoring interplanetary telemetry routing, detecting network spoofing, and testing network resilience via simulated chaos injection. 

### Key Architectural Guidelines:
- **No Scrolling Body**: The main viewport is strictly locked at `100vh` and `100vw`. Scrolling is exclusively delegated to inner panel slots (e.g., long lists or log streams) to prevent layout shifting.
- **Visual Priority**: The 3D viewport occupies 75% of the central grid to give orbital tracking maps maximum landscape area.
- **Telemetry Fidelity**: State updates flow selectively from a centralized store (`starGridStore.ts`) to avoid redrawing the entire application tree, keeping frame rates capped at 60 FPS.

---

## 2. Global Viewport Wireframe (Text/ASCII Grid Layout)

The diagram below represents the layout grid distribution of the screen space:

```
+------------------------------------------------------------------------------------------+
|  [BOX 1] CO-PILOT DISPATCHER CONSOLE (NLP Input Terminal) - Full Width (w-full h-auto)   |
+------------------------------------------------------------------------------------------+
|                                                              | [BOX 3] MULTI-MODEL       |
|                                                              |         INFERENCE SIDEBAR |
|                                                              |         (Telemetry/ML)    |
|                                                              |         Col 4 - Top Slot  |
|                                                              |         flex-1 min-h-0    |
|  [BOX 2] 3D STAR GRID VIEWPORT CANVAS (Three.js/R3F)          |                           |
|          Col 1 to 3 (lg:col-span-3)                          +---------------------------+
|          h-full min-h-0                                      | [BOX 4] CHAOS PANEL       |
|                                                              |         (Manual Attacks)  |
|                                                              |         Col 4 - Bottom    |
|                                                              |         flex-shrink-0     |
+------------------------------------------------------------------------------------------+
|  [BOX 5] UNIFIED OUTPUT LEDGER & EXPLANATION CARD - Full Width (w-full h-[22vh])         |
+------------------------------------------------------------------------------------------+
```

---

## 3. Master File Directory Tree & Mounting Hierarchies

Components are organized modularly under the React application front-end path:

```
frontend/src/
├── App.tsx                   # Renders <Layout /> within the app entry point
├── store/
│   └── starGridStore.ts      # Central Zustand store (routing routes, live metrics, killed states)
└── components/
    ├── Layout.tsx            # Coordinates the global grid wrapper, mounting boxes 1-5
    ├── NlpConsole.tsx        # Box 1: Co-Pilot Dispatcher Console (NLP Input)
    ├── StarMap.tsx           # Box 2: R3F Canvas Map Wrapper
    │   ├── PlanetMesh.tsx    # 3D Planet mesh with orbital rings
    │   └── LinkFilament.tsx  # 3D Neon laser connectors
    ├── InferenceSidebar.tsx  # Box 3: Recharts telemetry metrics gauge
    ├── ChaosPanel.tsx        # Box 4: Chaos engineering backoff controls
    └── OutputLedger.tsx      # Box 5: Unified output ledger & explanation tabs
```

---

## 4. Tailwind CSS Grid Code Implementation

The following complete React/TSX component defines the shell wrapper layout:

```tsx
import React from 'react';
import { NlpConsole } from './NlpConsole';
import { StarMap } from './StarMap';
import { InferenceSidebar } from './InferenceSidebar';
import { ChaosPanel } from './ChaosPanel';
import { OutputLedger } from './OutputLedger';

export const Layout: React.FC = () => {
  return (
    <div className="w-screen h-screen overflow-hidden bg-slate-950 text-slate-100 p-4 flex flex-col select-none">
      {/* Box 1: Header NLP Console Slot */}
      <header className="w-full h-auto mb-4 flex-shrink-0">
        <NlpConsole />
      </header>

      {/* Central Operating Workspace */}
      <main className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 min-h-0">
        {/* Box 2: R3F Viewport Canvas (75% Width) */}
        <section className="lg:col-span-3 h-full min-h-0 bg-slate-950/40 border border-slate-800 rounded-lg relative overflow-hidden">
          <StarMap />
        </section>

        {/* Right Command Sidebar Stack (25% Width) */}
        <aside className="lg:col-span-1 h-full flex flex-col gap-4 min-h-0">
          {/* Box 3: Multi-Model Inference Sidebar (Grows to fill remaining space) */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-[#0b0f19] border border-slate-800 rounded-lg p-4 flex flex-col gap-4">
            <InferenceSidebar />
          </div>

          {/* Box 4: Chaos Engineering Panel (Fixed Height Anchor) */}
          <div className="flex-shrink-0 bg-red-950/10 border border-red-900/20 rounded-lg p-4">
            <ChaosPanel />
          </div>
        </aside>
      </main>

      {/* Box 5: Footer Unified Output Ledger */}
      <footer className="w-full h-[22vh] mt-4 flex min-h-0 bg-[#070b13]/60 border border-slate-800 rounded-lg p-4 overflow-hidden">
        <OutputLedger />
      </footer>
    </div>
  );
};
```

---

## 5. Cross-Component State Lifecycle Chart

This chart details the sequence of state transitions when a user dispatches a packet while an adversarial attack is active:

```mermaid
sequenceDiagram
    autonumber
    actor User as Judge/User
    participant B1 as Box 1 (NlpConsole)
    participant Store as Zustand Store (starGridStore)
    participant R3F as Box 2 (StarMap)
    participant B3 as Box 3 (InferenceSidebar)
    participant B4 as Box 4 (ChaosPanel)
    participant B5 as Box 5 (OutputLedger)

    Note over User, B4: Active Attack Setup
    User->>B4: Clicks "Saturate / Sever Selected Link"
    B4->>Store: Dispatches kill action (Atomic state update: killedLinks.add(id))
    Store->>R3F: Renders severed link line as Red/Ok/Jammed (dashed/solid styles)
    Store->>Store: Recalculates cost matrix (Cost(L_ab) = infinity)

    Note over User, B1: Command Dispatching
    User->>B1: Enters "Route from Aegis to Caelum stating INIT_SECURE_7"
    B1->>Store: Set isProcessing = true (Loading Spinner active)
    B1->>Store: Sends payload to Python backend /api/packet
    Note over Store: Backend returns routing hops & explanation metadata
    Store->>B5: Update activeRoute, reasoning, and character base mutation hops
    Store->>B1: Set isProcessing = false (Loading Spinner disabled)
    
    Note over R3F, B3: Viewport & Analytics Update
    Store->>R3F: Highlights bypassed route hops dynamically (lineWidth = 1.0, cyan neon line)
    User->>R3F: Clicks on highlighted route link
    R3F->>Store: Set inspectedLinkId = link_id
    Store->>B3: Recharts AreaChart & Telemetry gauges update selectively for inspectedLinkId
    Note over B3: Minimum physical latency verification:
    B3->>B3: Computes t_min = d / 299,792.458. If reported < t_min, warning banner flashes 0% trust.
```

---

## 6. Integration Verification & Layout Stress-Test Checklist

Use this checklist during local verification to confirm UI layout integrity:

- [ ] **Scroll-Lock Verification**: Resize the viewport manually. Confirm that no global viewport-level scrollbars (`x` or `y`) appear at any aspect ratio down to `1024x768`.
- [ ] **Canvas Dimensional Locks**: Ensure the R3F Canvas in Box 2 updates its aspect ratio dynamically without collapsing or overflowing parent container boundaries.
- [ ] **Font Layout Alignment**: Verify that all telemetry metrics, mathematical formulas, and numerical dialect representations render inside a clean monospace (`font-mono`) configuration.
- [ ] **Responsive Transition Breakpoints**: Verify that at narrow screen widths (<1024px), columns gracefully wrap into a stack layout, while maintaining correct grid margin-collapsing without clipping text.
- [ ] **Zustand Performance Metrics**: Confirm that selecting a node/link inside the StarMap triggers updates only in the Inference Sidebar and ledger components, avoiding layout flicker in Box 1 or Box 4.
