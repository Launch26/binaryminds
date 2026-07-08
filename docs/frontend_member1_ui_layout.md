# Frontend Member 1 — UI/UX Layout, NLP Console, & Ledger Architect
## Role: The Interface Designer
### BinaryMinds · Phase 2 Frontend Team

---

## Responsibility
You are responsible for the master dashboard shell, responsive grids, NLP dispatcher terminal, and the post-routing output ledger card. Your components establish the structural layout and typography conventions for the Phase 2 interface.

---

## Deliverables
| File | Purpose |
|------|---------|
| `frontend/src/App.tsx` | Main dashboard scaffold, layout grid, and component coordination |
| `frontend/src/components/ControlPanel.tsx` | General parameter controls and settings |
| `frontend/src/components/LogConsole.tsx` | Core log telemetry output console |

---

## Technical Specifications

### 1. The Dashboard Layout Grid
Construct a full-width, screen-filling layout using **Tailwind CSS** that splits the viewport cleanly:
* **Top Command Banner (`w-full` / `mb-4`)**: Spans the entire width to house the NLP console.
* **Main Section Grid (`grid-cols-1 lg:grid-cols-4 gap-4`)**:
  - **Left Section (`lg:col-span-3 h-[75vh]`)**: The 3D viewport canvas (holds StarMap) maximizing map size.
  - **Right Section (`lg:col-span-1`)**: Sidebar panel container (for multi-model inference and chaos controller).
* **Bottom Panel (`w-full` / `mt-4`)**: Expands full-width to display route evaluations, JSON payloads, and explanation cards.

### 2. Co-Pilot Dispatcher NLP Input
- Create a terminal-themed input form inside the header.
- Implement regex parsers to highlight extraction tokens:
  - Origin node: `from [Planet]` (Highlight: Cyan)
  - Destination node: `to [Planet]` (Highlight: Emerald)
  - Message: `stating '[message]'` (Highlight: Yellow string literal)
- Bind the submit event to trigger Zustand routing calculations.

### 3. Unified Output Ledger & Explanation Card
- Render the final JSON routing payload inside a collapsible, scrollable terminal ledger codeblock.
- Build a prominent callout box displaying the Co-Pilot explanation string explaining the chosen path (e.g. why a link was overridden due to a trust check or congestion spike).

---

## Commit Checklist
- [ ] Tailwind layout grid occupies full viewport without vertical scroll bars
- [ ] NLP parser console extracts and highlights origin, destination, and payload fields
- [ ] Unified ledger collapses raw JSON data elegantly
- [ ] Callout box handles dynamic Co-Pilot text explanations
