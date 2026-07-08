# 03_inference_sidebar.md — Multi-Model Inference Sidebar Specification

## 1. Analytical UI Mockup & Tailwind Classes

The sidebar provides critical analysis of the selected node/link's physical and machine learning metrics:

```
+------------------------------------------+
|  [Cpu] MULTI-MODEL INFERENCE             |
|  --------------------------------------- |
|  LINK: Aegis ➔ Boreas                    |
|                                          |
|  [ Live Telemetry ]                      |
|  Status: OK                              |
|  Load: 12%       Traffic: 25.0 U         |
|  Self-Reported Latency: 75.20 ms         |
|                                          |
|  [ ML Predictive Inference ]             |
|  Congestion Penalty: +0.00 ms            |
|  Telemetry Trust: 100%                   |
|  Targeting Risk: 2%                      |
+------------------------------------------+
```

### Tailwind Component Styles
- Card wrapper: `panel-card border border-slate-800 bg-[#0b0f19] p-4 rounded-lg flex flex-col gap-4`
- Telemetry block: `bg-slate-900/50 p-2.5 rounded border border-slate-800 flex flex-col gap-1.5`
- Alert highlight: `text-amber-400 font-mono font-bold animate-pulse`

---

## 2. Recharts Component Implementation Blueprint
For visualizing load ratio vs. telemetry drift:

```tsx
import React from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

interface TelemetryDriftChartProps {
  data: { timestamp: string; load: number; trust: number }[];
}

export const TelemetryDriftChart: React.FC<TelemetryDriftChartProps> = ({ data }) => {
  return (
    <div className="w-full h-32 mt-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
          <XAxis dataKey="timestamp" stroke="#475569" fontSize={8} tickLine={false} />
          <YAxis stroke="#475569" fontSize={8} tickLine={false} />
          <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '9px' }} />
          <Area type="monotone" dataKey="load" stroke="#06b6d4" fill="rgba(6, 182, 212, 0.1)" strokeWidth={1} />
          <Area type="monotone" dataKey="trust" stroke="#a855f7" fill="rgba(168, 85, 247, 0.1)" strokeWidth={1} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
```

---

## 3. Zustand Selector State Binding Contract
To preserve 60 FPS performance, hooks must selectively listen *only* to updates in the active link state:

```typescript
import { useStarGridStore } from '../store/starGridStore';

// Selector selects ONLY the currently inspected link's metrics
const selectedLinkId = useStarGridStore((state) => state.inspectedLinkId);
const metrics = useStarGridStore((state) => 
  selectedLinkId ? state.liveLinkMetrics[selectedLinkId] : null
);
```

---

## 4. Failsafe Telemetry Checking Formulas & Edge-Cases
- **Speed of Light Check**: For void distance $d$ in kilometers, the physical baseline latency limit is:
  $$t_{\text{min}} = \frac{d}{299,792.458}$$
- **Discrepancy Violation**: If the self-reported telemetry latency $t_{\text{reported}}$ violates the physics boundary:
  $$t_{\text{reported}} < t_{\text{min}}$$
  The UI triggers the warning banner and highlights `Telemetry Trust` at `0%` due to a physical spoofing detection.
