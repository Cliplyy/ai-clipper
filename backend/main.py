"""Cliplyy backend. Supabase enforces owner access using the caller's JWT."""
import os
import httpx
from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI, HTTPException, Request, Response

app = FastAPI(title="Cliply API", docs_url=None, redoc_url=None, openapi_url=None)
# The static frontend uses an explicit bearer token, never cookies.
# This read-only API can serve Pages previews and production alike.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["Authorization"],
    allow_credentials=False,
    max_age=600,
)
url = os.environ["SUPABASE_URL"].rstrip("/")
key = os.environ["SUPABASE_PUBLISHABLE_KEY"]
if not url.startswith("https://") or not key.startswith("sb_publishable_"):
    raise RuntimeError("Expected HTTPS Supabase URL and a publishable key")


@app.get("/health")
def health():
    return {"status": "ok", "service": "cliply-api"}


@app.get("/v1/edits")
async def edits(request: Request, response: Response, limit: int = 30, offset: int = 0):
    auth = request.headers.get("authorization", "")
    if not auth.startswith("Bearer ") or len(auth.split()) != 2 or not auth.isascii() or len(auth) > 8192:
        raise HTTPException(401, "Sign in required")
    headers = {"apikey": key, "Authorization": auth}
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            user = await client.get(url + "/auth/v1/user", headers=headers)
            if user.status_code in (400, 401, 403):
                raise HTTPException(401, "Sign in required")
            user.raise_for_status()
            result = await client.get(url + "/rest/v1/cliply_edits", headers=headers, params={
                "select": "id,title,seconds,duration,bytes,crop,highlights,saved",
                "owner_id": "eq." + user.json()["id"],
                "order": "saved.desc,id.desc", "offset": max(0, offset), "limit": min(100, max(1, limit))
            })
            result.raise_for_status()
            response.headers["Cache-Control"] = "private, no-store"
            return result.json()
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "Supabase unavailable") from None
