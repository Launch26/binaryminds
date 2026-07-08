@echo off
echo =====================================================================
echo 🌌 Zeta-26 Interplanetary Tactical Routing Engine - Startup
echo =====================================================================
echo.

echo [1/2] Launching FastAPI Backend on http://localhost:8000...
start "FastAPI Backend" cmd /k "cd backend && if not exist venv (if not exist .venv (python -m venv venv && venv\Scripts\pip install -r requirements.txt)) && if exist venv (call venv\Scripts\activate) else (call .venv\Scripts\activate) && uvicorn main:app --reload --host 0.0.0.0 --port 8000"

echo.
echo [2/2] Launching Vite Frontend on http://localhost:5173...
start "Vite Frontend" cmd /k "cd frontend && if not exist node_modules (npm install) && npm run dev"

echo.
echo =====================================================================
echo ✅ Startup triggers completed!
echo.
echo - Backend: http://localhost:8000 (Swagger docs at /docs)
echo - Frontend: http://localhost:5173
echo =====================================================================
echo.
pause
