# 🌌 BinaryMinds — Frontend (React + Vite + TypeScript)

Interactive dashboard for the interplanetary packet routing system **Zeta-26**.  
Connects to the FastAPI backend, renders the universe graph, animates packet movement, displays multi-model inference telemetry, and translates codex payloads.

> ⚠️ **Shell**: All commands below are written for **Git Bash on Windows**.  
> Do **not** use PowerShell or CMD for these commands.

---

## 📁 Project Structure

```
frontend/
├── index.html               # App entry point (Vite)
├── package.json             # Node dependencies and scripts
├── tsconfig.json            # TypeScript configuration
├── vite.config.ts           # Vite build configuration
├── .env                     # Local env variables
│
└── src/
    ├── main.tsx             # React root mount
    ├── App.tsx              # Main dashboard layout
    ├── index.css            # Global Tailwind/Vanilla CSS styles
    │
    ├── components/          # Reusable UI components
    │   ├── StarMap.tsx              # 3D planet network and laser edge visualizer
    │   ├── PlanetMesh.tsx           # Three.js 3D planet mesh rendering
    │   ├── LinkFilament.tsx         # Edge connections for routing pathways
    │   ├── ControlPanel.tsx         # Dispatch, Reset, Failure injection triggers
    │   ├── NlpConsole.tsx           # NLP query command bar
    │   ├── OutputLedger.tsx         # Unified Output Ledger & Co-Pilot reasoning card
    │   ├── DialectMutationConsole.tsx # Character base-X numerical conversion stream
    │   ├── InferenceSidebar.tsx     # ML model predictive inspector
    │   └── LatencyMetrics.tsx       # Live transmission metrics & speed of light gauges
    │
    ├── store/
    │   └── starGridStore.ts         # Zustand state store for the Star Grid
    │
    └── utils/
        ├── api.ts                   # Fetch wrappers for API requests
        └── math.ts                  # Shared coordinates, distances, and base math
```

---

## ⚙️ Environment Setup (Git Bash on Windows)

### Prerequisites

| Tool | Version | Check |
|------|---------|-------|
| Node.js | **18+** (LTS) | `node --version` |
| npm | **9+** | `npm --version` |
| Git Bash | any | comes with Git for Windows |

---

### 📦 Installing Dependencies

```bash
# 1. Navigate into the frontend directory
cd frontend

# 2. Install all packages
npm install
```

---

### 🔧 Environment Variables

Create a `.env` file in the `frontend/` directory to configure the backend API location:

```env
VITE_API_BASE_URL=http://localhost:8000
```

---

## ▶️ Running the Development Server

Make sure the backend is running (`http://localhost:8000`) before starting the frontend.

```bash
# Start the Vite dev server
npm run dev
```

The app will be available at:
`http://localhost:5173`

---

## 🏗️ Building for Production

```bash
# Compiles TypeScript and builds production bundles
npm run build

# Preview the built production files locally
npm run preview
```

---

## 🔁 Full Setup from Scratch (copy-paste)

```bash
# From the project root (BinaryMinds/)
cd frontend
npm install
echo 'VITE_API_BASE_URL=http://localhost:8000' > .env
npm run dev
```

---

## 🔤 Codex Dialect Mutations

The **Dialect Mutation Console** displays character values mapped to their base representation at every hop based on the destination planet's codex configuration:

```
Hop 1 ➔ Boreas (Base 3): [ 11111, 21102, 21121, 21121, 22000 ]
Hop 2 ➔ Elysium (Base 5): [ 242, 401, 413, 413, 414 ]
```

---

## 📐 Key Rules (DO NOT violate)

- **Zustand Data Parsing Contracts**: When `activeRoute === null`, the dashboard displays `"WAITING FOR CO-PILOT DISPATCH TARGETS..."`.
- **Red Error Boundaries**: On routing failures (e.g. all paths severed), the Co-Pilot card displays the raw error message inside a red styling overlay (`text-red-400 bg-red-950/10 border-red-500/20`).
- **Dynamic Hot-Reloading**: Changes to universe parameters hot-reload dynamically in the viewport without needing to reload the tab.
