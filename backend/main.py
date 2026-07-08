"""
BinaryMinds — Zeta-26 Interplanetary Routing System
FastAPI application entry point.

Start with:
    uvicorn main:app --reload --host 0.0.0.0 --port 8000

Swagger UI:  http://localhost:8000/docs
ReDoc:       http://localhost:8000/redoc
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from services.parser import get_universe
from routers import universe, routing, latency, simulation


# ---------------------------------------------------------------------------
# Lifespan — replaces deprecated @app.on_event("startup")
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Start the server without initial configuration. Configuration happens after map upload."""
    print("[INFO] Server starting. Universe config not initialized yet.")
    yield   # server runs here

# ---------------------------------------------------------------------------
# App init
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Zeta-26 Routing API",
    description=(
        "Interplanetary packet routing system for universe Zeta-26.\n\n"
        "Routes packets between planets, calculates multi-component latency, "
        "translates payloads between codex bases, and simulates node/link failures."
    ),
    version="1.0.0",
    contact={"name": "BinaryMinds", "url": "https://github.com/BinaryMinds"},
    license_info={"name": "MIT"},
    lifespan=lifespan,
)

# Allow traffic from our localized frontend development server origins
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Force UTF-8 encoding charset for JSON responses
# ---------------------------------------------------------------------------

@app.middleware("http")
async def add_utf8_charset(request: Request, call_next):
    response = await call_next(request)
    content_type = response.headers.get("content-type")
    if content_type and "application/json" in content_type and "charset" not in content_type:
        response.headers["content-type"] = f"{content_type}; charset=utf-8"
    return response

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------

app.include_router(universe.router, prefix="/api")
app.include_router(routing.router, prefix="/api")
app.include_router(latency.router, prefix="/api")
app.include_router(simulation.router, prefix="/api")
from routers.simulation import chaos_router, api_router
app.include_router(chaos_router, prefix="/api")
app.include_router(api_router, prefix="/api")


# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------

@app.get("/", tags=["Health"], summary="Health Check")
async def health_check() -> dict:
    """
    Confirms the server is running and the universe config is loaded.
    """
    config = get_universe()
    return {
        "status": "ok",
        "universe": config.universe_metadata.system_name,
        "planets": len(config.nodes),
        "version": "1.0.0",
    }
