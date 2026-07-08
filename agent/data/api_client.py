import asyncio
import httpx
from typing import Dict, Optional
from agent import config
from agent.schemas import LiveLinkState

# Module-level cache — holds the latest snapshot from the API
_latest_state: Dict[str, LiveLinkState] = {}

async def _fetch_state(client: httpx.AsyncClient) -> None:
    """Fetch /state from Chimera API and update the in-memory cache."""
    headers = {"X-Team-Key": config.API_KEY}
    try:
        response = await client.get(
            f"{config.API_BASE_URL}/state",
            headers=headers,
            timeout=5.0,
        )
        response.raise_for_status()
        data = response.json()

        snapshot: Dict[str, LiveLinkState] = {}
        for raw_link in data.get("links", []):
            link = LiveLinkState(**raw_link)
            snapshot[link.link_id] = link

        # Swap references instantly to guarantee thread safety
        global _latest_state
        _latest_state = snapshot

    except httpx.HTTPStatusError as e:
        if e.response.status_code == 401:
            raise RuntimeError("Chimera API: Invalid or missing API key.") from e
        print(f"[api_client] HTTP error: {e}")
    except httpx.RequestError as e:
        print(f"[api_client] Connection error: {e}")

def _fetch_state_sync() -> None:
    """Synchronous fallback to fetch /state if cache is empty."""
    headers = {"X-Team-Key": config.API_KEY}
    try:
        with httpx.Client(timeout=5.0) as client:
            response = client.get(
                f"{config.API_BASE_URL}/state",
                headers=headers,
            )
            if response.status_code == 200:
                data = response.json()
                snapshot = {}
                for raw_link in data.get("links", []):
                    link = LiveLinkState(**raw_link)
                    snapshot[link.link_id] = link
                global _latest_state
                _latest_state = snapshot
    except Exception as e:
        # Silently absorb connection errors during tests or local runs
        pass

async def start_polling() -> None:
    """
    Background polling loop. Call once at application startup.
    Runs indefinitely until cancelled.
    """
    async with httpx.AsyncClient() as client:
        while True:
            try:
                await _fetch_state(client)
            except RuntimeError as e:
                # Log invalid key securely and retry gracefully with a longer delay
                print(f"[api_client] CRITICAL AUTHENTICATION ERROR: {e}")
                print(f"[api_client] Retrying in 60 seconds...")
                await asyncio.sleep(60.0)
                continue
            except Exception as e:
                print(f"[api_client] Unexpected error in polling: {e}")
            
            await asyncio.sleep(config.POLL_INTERVAL)

def get_live_state() -> Dict[str, LiveLinkState]:
    """
    Synchronous accessor for the latest cached link states.
    Falls back to synchronous fetch if cache is empty.
    """
    if not _latest_state:
        _fetch_state_sync()
    return dict(_latest_state)

def get_link_state(link_id: str) -> Optional[LiveLinkState]:
    """
    Get state for a single link by ID.
    Falls back to synchronous fetch if cache is empty.
    """
    if not _latest_state:
        _fetch_state_sync()
    return _latest_state.get(link_id)

def is_link_available(link_id: str) -> bool:
    """
    Returns True only if the link exists in the snapshot AND is not saturated
    AND has a non-null self_reported_latency_ms.
    """
    if not _latest_state:
        _fetch_state_sync()
    link = _latest_state.get(link_id)
    if link is None:
        return False
    if link.status == "saturated":
        return False
    if link.self_reported_latency_ms is None:
        return False
    return True
