import asyncio
from dotenv import load_dotenv
load_dotenv()

import httpx
from agent.data.api_client import _fetch_state, get_live_state

async def run_test():
    print("Testing Live API connection...")
    async with httpx.AsyncClient() as client:
        await _fetch_state(client)
    state = get_live_state()
    print(f"Got {len(state)} links from API")
    for link_id, link in state.items():
        print(f"  {link_id}: status={link.status}, load_ratio={link.load_ratio:.3f}")

if __name__ == "__main__":
    asyncio.run(run_test())
