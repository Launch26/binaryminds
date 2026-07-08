# 04_chaos_controller.md — Chaos Engineering Controller Specification

## 1. Interactive State Mutations & Trigger States
The **Chaos Engineering Controller** exposes manual controls that allow evaluators to inject artificial latency, terminate nodes, or sever link vectors to test live routing resilience. 

### Trigger Mutations
- **Sever Link / Terminate Node**: Toggles the identifier inside the Zustand store `killedLinks` or `killedNodes` sets and sends a POST payload to `/api/kill`.
- **Dijkstra Re-routing**: Once the node or link is added to the killed set, the UI instantly excludes that link path from the local routing calculations and updates the visual route:
  $$Cost(L_{a,b}) = \infty \quad \text{if } L_{a,b} \in \text{KilledLinks} \text{ or } Node_a \in \text{KilledNodes} \text{ or } Node_b \in \text{KilledNodes}$$

---

## 2. Tailwind Visual Component Design & Monospace Indicators

```
+------------------------------------------+
|  [Skull] CHAOS INJECTION PANEL           |
|  --------------------------------------- |
|  [ SATURATE / SEVER SELECTED LINK ]      |
|  [ TERMINATE SELECTED NODE ]             |
|                                          |
|  [Refresh] RESTORE GRID BASELINE         |
|  Status: System nominal                  |
+------------------------------------------+
```

- Background: `bg-red-950/10` with a red border `border-red-500/20`
- Saturate Button: `bg-red-900/40 hover:bg-red-800/60 text-red-300 border border-red-700/30 rounded py-2 text-xs font-mono font-bold transition-all`
- Restore Button: `bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded py-1.5 text-[10px] font-mono tracking-wider font-bold transition-all`

---

## 3. Async Action & Exponential Backoff Code Implementation
To guarantee transaction delivery on faulty networks, we implement exponential backoff:

```typescript
export async function sendChaosRequest(url: string, payload: any, retries = 5, delay = 1000): Promise<any> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
    return await res.json();
  } catch (error) {
    if (retries <= 1) throw error;
    console.warn(`Chaos Inject Failed. Retrying in ${delay}ms...`, error);
    await new Promise((r) => setTimeout(r, delay));
    return sendChaosRequest(url, payload, retries - 1, delay * 2);
  }
}
```

---

## 4. Integration Validation Checkpoints for Evaluators
- [ ] Clicking a link and pressing "Saturate / Sever" successfully marks that connection line red in the 3D map.
- [ ] Active transmission path immediately routes around the severed link.
- [ ] Status bar at the bottom of the card displays network logs in real-time.
- [ ] Restoring the grid removes all visual warnings.
