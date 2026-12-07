"""FastAPI app entrypoint.

Run locally:
    uvicorn vgc_toolkit.main:app --reload
Interactive docs at http://127.0.0.1:8000/docs
"""

import os
from pathlib import Path

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from vgc_toolkit.api.routes import router

app = FastAPI(title="Champions VGC Toolkit", version="0.1.0")

# Allow the Vite dev server during frontend development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)

# Hosted single-container deployment: the browser can only reach this
# process, so forward /sim/* to the Showdown sidecar running beside it.
# Locally the Vite dev server proxies /sim instead and this stays off.
_SIM_PROXY = os.environ.get("SIM_PROXY_URL", "").rstrip("/")
if _SIM_PROXY:
    _sim_client = httpx.AsyncClient(base_url=_SIM_PROXY, timeout=60.0)

    @app.api_route("/sim/{path:path}", methods=["GET", "POST", "DELETE"])
    async def sim_proxy(path: str, request: Request) -> Response:
        try:
            upstream = await _sim_client.request(
                request.method, f"/sim/{path}",
                params=request.query_params, content=await request.body(),
                headers={"Content-Type": request.headers.get("content-type", "application/json")},
            )
        except httpx.HTTPError:
            return Response('{"error": "simulator is starting or unavailable"}',
                            status_code=503, media_type="application/json")
        return Response(upstream.content, status_code=upstream.status_code,
                        media_type=upstream.headers.get("content-type", "application/json"))

# If a built frontend exists (frontend/dist), serve it as the site root so
# the whole tool deploys as a single unit.
_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _dist.exists():
    app.mount("/", StaticFiles(directory=_dist, html=True), name="frontend")
