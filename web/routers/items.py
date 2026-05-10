from datetime import datetime
from fastapi import FastAPI, HTTPException, status
from fastapi import APIRouter, Depends
from loguru import logger
from pydantic import BaseModel, Field, validator
from typing import List, Optional
import re
from core.deps import get_current_user, hasRole

from utils.common import generate_resp

router = APIRouter(
    prefix='/api/items',
    tags=['items']
)

# @router.get('/testTimeout')
# async def test_timeout_api():
#     # (caller_hik, 
#     #  caller_DH) = await get_caller_coro(
#     #     routing_key=[
#     #         cfg.rpc_q.hik,
#     #         cfg.rpc_q.DH,
#     #     ], 
#     #     desc=[
#     #         'Hik',
#     #         'DH'
#     #     ],
#     #     timeout=cfg.base.default_rpc_timeout)
#     logger.debug("test timeout api")
#     await caller_hik.echo(1, timeout=2)
#     return generate_resp(message="success")


# test_client = make_client()
# camera_caller = test_client.get_caller("test_rpc_queue")

# @router.get('/testTimeout')
# async def test_api():
#     await camera_caller.call_api(timeout=2)
#     # await check_rpc_connect(camera_caller.call_api, seconds=2)
#     return generate_resp(message="success")

