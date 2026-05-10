from utils.base import BaseRedis

def auto_connect(func):
    async def wrap(*args, **kwargs):
        ins = args[0]
        if not ins.client:
            await ins.connect()
        result = await func(*args, **kwargs)
        return result
    return wrap


class TinyRedis(BaseRedis):
    @auto_connect
    async def set_invitation_code(self, code):
        await self.client.set('invitation_code', code)
        
    @auto_connect
    async def get_invitation_code(self):
        return await self.client.get('invitation_code')
    

    
    