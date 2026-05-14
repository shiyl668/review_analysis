import sys
from pathlib import Path

import uvicorn
from fastapi import FastAPI, Depends, HTTPException
from starlette.middleware.base import BaseHTTPMiddleware
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.docs import (
    get_redoc_html,
    get_swagger_ui_html,
    get_swagger_ui_oauth2_redirect_html,
)
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
sys.path.append('.')
from routers import daily_reviews, items, users, reviews
from core.deps import log_request_info
from core.middlewares import proc_custom_exception
from core.initial import cfg

ROUTERS = (
    users.router, 
    items.router, 
    reviews.router,
    daily_reviews.router,
)
app = FastAPI(title=cfg.base.name.upper(), docs_url=None, redoc_url=None)

@app.get("/docs", include_in_schema=False)
async def custom_swagger_ui_html():
    return get_swagger_ui_html(
        openapi_url=app.openapi_url,
        title=app.title + " - Swagger UI",
        oauth2_redirect_url=app.swagger_ui_oauth2_redirect_url,
        swagger_js_url="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js",
        swagger_css_url="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css",
    )


# ROUTERS
for r in ROUTERS:
    app.include_router(r)

# MIDDLEWARE
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)
app.add_middleware(BaseHTTPMiddleware, dispatch=proc_custom_exception)

FRONTEND_DIST = Path(__file__).resolve().parents[1] / "html" / "dist"
FRONTEND_INDEX = FRONTEND_DIST / "index.html"
FRONTEND_ASSETS = FRONTEND_DIST / "assets"

if FRONTEND_ASSETS.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_ASSETS), name="frontend-assets")


@app.get("/", include_in_schema=False)
async def serve_frontend_root():
    if FRONTEND_INDEX.exists():
        return FileResponse(FRONTEND_INDEX)
    raise HTTPException(status_code=404, detail="frontend dist not found, run npm.cmd run build in html first")


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_frontend_app(full_path: str):
    if full_path.startswith(("api/", "docs", "redoc", "openapi.json", "assets/")):
        raise HTTPException(status_code=404, detail="not found")
    if FRONTEND_INDEX.exists():
        return FileResponse(FRONTEND_INDEX)
    raise HTTPException(status_code=404, detail="frontend dist not found, run npm.cmd run build in html first")


if __name__ == '__main__':
    uvicorn.run(
        app='main:app', 
        host="0.0.0.0", 
        port=cfg.base.web_port, 
        reload=cfg.base.debug, 
        ws_ping_interval=cfg.base.ws_ping_interval,
        ws_ping_timeout=cfg.base.ws_ping_timeout
    )
