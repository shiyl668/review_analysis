import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from loguru import logger

from utils.common import get_caller
from utils.config import read_config, DEFAULT_CONFIG_PATH

# init configuation
cfg = read_config(DEFAULT_CONFIG_PATH)
