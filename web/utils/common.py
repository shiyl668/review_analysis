import inspect
import asyncio
import datetime
import functools
from typing import Optional, Callable, Union, Iterable
from asyncio.exceptions import TimeoutError

from aiomqsrv.client import make_client, Caller

from core.exc import MSTimeout

def generate_resp(code: Optional[int]=200, message: Optional[str]=None, data: Optional[dict]=None, error: Optional[str]=None, **kwargs):
    # assert message or data or error, 'generate response error'
    resp = {
        'code': code
    }
    if message is not None:
        resp['message'] = message
    if data is not None:
        resp['data'] = data
    if error is not None:
        resp['error'] = error
    for k, v in kwargs.items():
        resp[k] = v
    return resp

def asyncinit(obj):
    """
    Add async `__init__` functionality to the given class.
    """

    if not inspect.isclass(obj):
        raise ValueError("decorated object must be a class")

    if obj.__new__ is object.__new__:
        cls_new = _new
    else:
        cls_new = _force_async(obj.__new__)

    @functools.wraps(obj.__new__)
    async def new(cls, *args, **kwargs):
        self = await cls_new(cls, *args, **kwargs)

        cls_init = _force_async(self.__init__)
        await cls_init(*args, **kwargs)

        return self

    obj.__new__ = new

    return obj

# Force the given function to be `await`-able.
def _force_async(fn):
    if inspect.iscoroutinefunction(fn):
        return fn

    async def wrapped(*args, **kwargs):
        return fn(*args, **kwargs)

    return wrapped

# Wraps `object.__new__` in a coroutine, only passing it the class object. This kludge is
# required because that function throws `TypeError: object() takes no parameters` if
# passed any other parameters.
async def _new(cls, *args, **kwargs):
    return object.__new__(cls)

def pagination_to_dict(pagination, include:Optional[list]=None, exclude:Optional[list]=None, time_format:str='%Y-%m-%d %H:%M:%S'):
    obj = dict()
    obj['has_next'] = pagination.has_next
    obj['has_prev'] = pagination.has_prev
    obj['page'] = pagination.page
    obj['per_page'] = pagination.per_page
    obj['prev_num'] = pagination.prev_num
    obj['next_num'] = pagination.next_num
    obj['pages'] = pagination.pages
    obj['total'] = pagination.total
    
    if include:
        obj['items'] = []
        for ins in pagination.items:
            obj['items'].append({k: _get_values(ins, k, time_format) for k in include})
    elif exclude:
        obj['items'] = []
        for ins in pagination.items:
            obj['items'].append({k: _get_values(ins, k, time_format) for k in ins.to_dict() if k not in exclude})
    else:
        obj['items'] = [ins.to_dict() for ins in pagination.items]
    return obj
    
def _get_values(ins, key, time_format='%Y-%m-%d %H:%M:%S'):
    try:
        if isinstance(v:=getattr(ins, key), datetime.datetime):
            return v.strftime(time_format)
        else:
            return v
    except AttributeError:
        return None
    
def dict_filter(d_ins, include:Optional[list]=None, exclude:Optional[list]=None):
    if include:
        return {k: v for k, v in d_ins.items() if k in include}
    elif exclude:
        return {k: v for k, v in d_ins.items() if k not in exclude}
    else:
        return d_ins
    

non_null = lambda x: {k: v for k, v in x.items() if v is not None}

async def check_rpc_connect(func: Callable, *args, async_code=True, seconds=1, code=-1, timeout_msg="MicroService Disconnect", **kwargs):
    try:
        await func(*args, timeout=seconds, **kwargs)
    except TimeoutError:
        raise MSTimeout(code=code, message=timeout_msg, func=func.method, seconds=seconds, routing_key=func.routing_key)
    
    # 使用greenthead时参考以下代码：
    # try:
    #     t = GreenTimeout(seconds)
    #     func(*args, **kwargs)
    #     t.cancel()
    # except GreenTimeout:
    #     raise MSTimeout(code=code, message=timeout_msg, func=func.method, seconds=seconds, routing_key=func.routing_key)
    
'''
Mqsrv Encapsulation
'''
def get_pubber(routing_key:Union[str, Iterable], conn:Optional[str]=None):
    if isinstance(routing_key, Iterable):
        for r in routing_key:
            yield asyncio.run(_get_pubber(r, conn))
    elif isinstance(routing_key, str):
        return asyncio.run(_get_pubber(routing_key, conn))
    
async def get_pubber_coro(routing_key:Union[str, Iterable], conn:Optional[str]=None):
    if isinstance(routing_key, Iterable):
        return await asyncio.gather(*[_get_pubber(r, conn) for r in routing_key])
    elif isinstance(routing_key, str):
        return await _get_pubber(routing_key, conn)

async def _get_pubber(routing_key, conn:Optional[str]=None):
    client = make_client(conn)
    await client.connect()
    return client.get_pubber([routing_key])
    
def get_caller(routing_key:Union[str, Iterable], desc:Union[str, Iterable]=None, conn:Optional[str]=None, timeout=None):
    if not desc:
        desc = [None] * len(routing_key)
    if isinstance(routing_key, Iterable):
        for r, d in zip(routing_key, desc):
            yield asyncio.run(_get_caller(r, d, conn, timeout))
    elif isinstance(routing_key, str):
        return asyncio.run(_get_caller(routing_key, desc, conn, timeout))
    
async def get_caller_coro(routing_key:Union[str, Iterable], desc:Union[str, Iterable]=None, conn:Optional[str]=None, timeout=None):
    if not desc:
        desc = [None] * len(routing_key)
    if isinstance(routing_key, Iterable):
        return await asyncio.gather(*[_get_caller(r, d, conn, timeout) for r, d in zip(routing_key, desc)])
    elif isinstance(routing_key, str):
        return await _get_caller(routing_key, desc, conn, timeout)
    
async def _get_caller(routing_key, desc=None, conn=None, timeout=None):
    client = make_client(conn)
    # await client.connect()
    return TimeoutCaller(client, routing_key, desc, timeout)

class TimeoutCaller(Caller):
    def __init__(self, client, routing_key, desc, timeout=None):
        self.client = client
        self.routing_key = routing_key
        self.desc = desc
        self.timeout = timeout
        
    def __getattr__(self, meth):
        return TimeoutMethod(self.client, self.routing_key, meth, self.desc, timeout=self.timeout)
    
class TimeoutMethod:
    def __init__(self, client, routing_key, method, desc=None, timeout=None):
        self.client = client
        self.routing_key = routing_key
        self.method = method
        self.desc = desc
        self.timeout = timeout
        
    async def __call__(self, *args, **kws):
        timeout = kws.pop('timeout', self.timeout)
        try:
            return await self.client.call(self.routing_key, self.method, timeout=timeout, *args, **kws)
        except TimeoutError:
            s = f'{self.desc} RPC Disconnect' if self.desc else f'MicroService Disconnect'
            raise MSTimeout(code=-1, message=s, func=self.method, seconds=timeout, routing_key=self.routing_key)
    
    async def call_async(self, *args, **kws):
        return await self.client.call_async(self.routing_key, self.method, timeout=self.timeout, *args, **kws)