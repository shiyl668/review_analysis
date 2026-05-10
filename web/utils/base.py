from typing import Optional

try:
    from redis import asyncio as aioredis
    from redis.asyncio.client import Redis
except ImportError:
    ...
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, scoped_session
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy_utils import database_exists, create_database


class BaseMysql(object):
    def __init__(self, host, port, user, passwd, db, is_async_mode=False):
        # 初始化数据库连接:
        self.host = host
        self.port = port
        self.user = user
        self.passwd = passwd
        self.db = db
        self.is_async_mode = is_async_mode
        self.engine = self.create_engine(is_async_mode)
        if is_async_mode:
            self.Session = sessionmaker(self.engine, class_=AsyncSession, expire_on_commit=False)
        else:
            self.Session = sessionmaker(bind=self.engine)

    def __new__(cls, *args, **kwargs):
        if not hasattr(BaseMysql, "_instance"):  # 反射
            BaseMysql._instance = object.__new__(cls)
        return BaseMysql._instance

    def create_engine(self, is_async_mode: Optional[bool]=None):
        if is_async_mode:
            engine = create_async_engine(f'mysql+aiomysql://{self.user}:{self.passwd}@{self.host}:{self.port}/{self.db}',
                                    pool_recycle=3600, pool_pre_ping=True)
        else:
            engine = create_engine(f'mysql+pymysql://{self.user}:{self.passwd}@{self.host}:{self.port}/{self.db}',
                                    pool_recycle=3600, pool_pre_ping=True)
        if not self.is_async_mode and not database_exists(engine.url):
            create_database(engine.url)
        return engine

    def DBSession(self, scoped=False):
        return self.Session() if not scoped else scoped_session(self.Session)()
    
    
class BaseRedis(object):
    def __init__(self, host: str="127.0.0.1", port: int=6379, db: int=0):
        self.host = host
        self.port = port
        self.db = db
        self.client: Optional[Redis] = None

    async def connect(self):
        if not self.client:
            self.client = await aioredis.from_url(f"redis://{self.host}:{self.port}/{self.db}", decode_responses=True)
        
        