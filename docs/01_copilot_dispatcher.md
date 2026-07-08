# 01_copilot_dispatcher.md — Co-Pilot Dispatcher Console Specification

## 1. Component Context & Physics Model
The **Co-Pilot Dispatcher Console** serves as the primary gateway for user commands within Phase 2 of "The Relic Ring Protocol". Users enter natural language command strings (e.g. *"Route a high-priority packet from Aegis to Caelum stating 'INIT_SECURE_7' immediately"*).

### Why Raw String Capturing Over Client-Side Regex
- **Conversational Flexibility**: Client-side regular expression parsing is fragile and breaks easily on minor string variations (e.g., swapping "Route from A to B" with "B needs data from A"). 
- **LLM-Based Extraction**: By capturing the raw user input and shipping it directly to the local Ollama (Llama 3) + Instructor backend, we leverage the model's schema extraction capability to guarantee reliable parsing into the `ParsedIntent` Pydantic schema.
- **Validation Mapping**: Once the backend validates the inputs, the UI dynamically maps `origin_id` and `destination_id` to highlight planet meshes in the 3D grid.

---

## 2. Tailwind Layout Wireframe & Component Props

```
+----------------------------------------------------------------------------------------+
|  [>] CO-PILOT DISPATCHER CONSOLE                                                       |
|  "Route a high priority packet from [Aegis] to [Caelum] stating 'INIT_SECURE_7'"       |
|                                                                                        |
|  [Status: PROCESSING...] (Neon pulsating grid spinner shown here)                     |
+----------------------------------------------------------------------------------------+
```

### Component Props
```typescript
interface CopilotDispatcherProps {
  // Bindings derived directly from Zustand
  nlpQuery: string;
  isProcessing: boolean;
  setNlpQuery: (query: string) => void;
  onSubmit: (rawText: string) => Promise<void>;
  errorFeedback: string | null;
}
```

### Tailwind Utility Styling
- Background: `#020617` (`bg-slate-950/80`)
- Border: `border border-emerald-500/30`
- Input: `font-mono tracking-wider focus:outline-none focus:ring-1 focus:ring-emerald-500`

---

## 3. Core React (TSX) Component Blueprint

```tsx
import React from 'react';
import { Send, Loader2 } from 'lucide-react';

export const CopilotDispatcher: React.FC<CopilotDispatcherProps> = ({
  nlpQuery,
  isProcessing,
  setNlpQuery,
  onSubmit,
  errorFeedback,
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlpQuery.trim() || isProcessing) return;
    onSubmit(nlpQuery);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`glass-panel p-4 flex gap-3 items-center border transition-all duration-300 rounded-lg ${
        errorFeedback ? 'border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.2)]' : 'border-emerald-500/30 bg-slate-950/80'
      }`}
    >
      <div className={`p-2 rounded ${isProcessing ? 'text-emerald-400 animate-spin' : 'text-emerald-500'}`}>
        {isProcessing ? <Loader2 className="w-5 h-5" /> : <span className="font-mono font-bold">&gt;_</span>}
      </div>
      <div className="flex-grow">
        <label className="block text-[9px] uppercase tracking-wider text-slate-400 font-bold font-mono">
          Co-Pilot Dispatcher Console
        </label>
        <input
          type="text"
          value={nlpQuery}
          onChange={(e) => setNlpQuery(e.target.value)}
          disabled={isProcessing}
          className="w-full bg-transparent text-sm text-slate-100 font-mono tracking-wider border-none outline-none focus:ring-0 mt-0.5"
          placeholder="Enter natural language routing prompt..."
        />
      </div>
      <button
        type="submit"
        disabled={isProcessing || !nlpQuery.trim()}
        className="bg-emerald-600 hover:bg-emerald-500 text-white rounded px-4 py-2 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
      >
        <Send className="w-3 h-3" /> DISPATCH
      </button>
    </form>
  );
};
```

---

## 4. Integration Checklist & Mock Test Cases

### Integration Checklist
- [ ] Render Dispatcher console spanning full-width above main layout grid
- [ ] Connect `nlpQuery` state and loading indicator spinners to the Zustand store
- [ ] Ensure any parsing `ValueError` triggers a glowing red border animation and displays a toast notification
- [ ] Verify raw string transmission to python `/api/packet` endpoint

### Test Cases
1. **Direct Command**: `"Send HELLO packet from Aegis to Boreas"`
2. **Implicit Hops**: `"Route package from Elysium to Dawn saying SECURE_1"`
3. **Out-of-Order Syntax**: `"Caelum needs payload UPDATE_7 from Fenix immediately"`
4. **Invalid Locations**: `"Send code from Earth to Mars"` (Expected: Validation error / red frame alert)
