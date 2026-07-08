# 05_output_ledger_card.md — Unified Output Ledger & Co-Pilot Explanation Card Specification

## 1. Component Interface Layout & Monospace Typographic Spec
The **Unified Output Ledger** occupies the full-width bottom section of the screen (`w-full`), functioning as the central auditing interface for judges:

```
+----------------------------------------------------------------------------------------+
|  UNIFIED ROUTING PLAN / LEDGER                                    [ SHOW RAW JSON ]    |
|  ------------------------------------------------------------------------------------  |
|  CHOSEN PATH: Aegis ➔ Boreas ➔ Elysium                                                  |
|  LATENCY: 585.200 ms                                                                   |
|                                                                                        |
|  [ CO-PILOT REASONING ]                                                                |
|  Path detour safely through Boreas to bypass a suspected spoofing attack on Elysium.    |
+----------------------------------------------------------------------------------------+
```

- Typography: Monospace font layout (`font-mono`)
- Colors: Carbon slate backgrounds (`bg-[#0f172a]/30`), cyan highlighting (`text-cyan-400`), emerald metrics (`text-emerald-400`)

---

## 2. Dialect Mutation Mapping Logic & Visual Components
As a message hops across the star system, it is converted into numerical base dialects based on the destination planet's `codex` configuration:

```tsx
import React from 'react';

interface DialectMutationProps {
  payloadText: string;
  hops: { hop: number; to_planet: string; codex: number }[];
}

export const DialectMutationConsole: React.FC<DialectMutationProps> = ({ payloadText, hops }) => {
  return (
    <div className="bg-[#030509] border border-slate-800 rounded p-3 font-mono text-xs flex flex-col gap-2">
      <span className="text-[10px] text-purple-400 font-bold uppercase">Numerical Base Dialect Stream</span>
      <div className="flex flex-col gap-1.5">
        <div>Input: <span className="text-slate-200">"{payloadText}"</span> (ASCII)</div>
        {hops.map((hop) => (
          <div key={hop.hop} className="text-[11px] text-slate-400">
            Hop {hop.hop} ➔ {hop.to_planet} (Base {hop.codex}):{' '}
            <span className="text-purple-300 font-bold">
              [{/* Render character values mapped to base representation */}]
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
```

---

## 3. Zustand Data Parsing Contracts & Error Boundaries
- When `starGridStore.activeRoute` is `null`, display:
  `"WAITING FOR CO-PILOT DISPATCH TARGETS..."`
- Manage routing failure states by displaying the raw error message directly inside the Co-Pilot reasoning card with a red styling overlay (`text-red-400 bg-red-950/10 border-red-500/20`).

---

## 4. Verification Checklist for Live Demonstrations
- [ ] Displays chosen route path in order using arrows (`Aegis ➔ Boreas`).
- [ ] Automatically displays the recalculated latency estimates.
- [ ] Co-Pilot explanation text accurately summarizes network conditions.
- [ ] JSON Ledger collapses and reveals the raw telemetry tree correctly.
