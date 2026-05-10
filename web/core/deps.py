from typing import Optional, List

from fastapi import Depends, Request

from models.orm.models import User
from DAO.DAO import UserDAO
from core.jwt_utils import jwt_decode, oauth2_scheme, SECRET_KEY, ALGORITHM, PyJWTError
from core.hash_utils import verify_password
from core.exc import HTTPException, status, CredentialException, IncorrectAuthenticate

def hasRole(role_name :Optional[str]=None):
    async def verify(current_roles: Optional[User] = Depends(get_current_user_roles)):
        if role_name not in current_roles and not 'admin' in current_roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN)
    return verify

def hasRoles(l_role_name :Optional[List[str]]=None):
    async def verify(current_roles: Optional[list] = Depends(get_current_user_roles)):
        if not all(r in current_roles for r in l_role_name) and not 'admin' in current_roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN)
    return verify

def hasAnyRole(l_role_name :Optional[List[str]]=None):
    async def verify(current_roles: Optional[list] = Depends(get_current_user_roles)):
        if not any(r in current_roles for r in l_role_name) and not 'admin' in current_roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN)
    return verify

def hasPermission(permission_name :Optional[str]=None):
    async def verify(current_roles: Optional[list] = Depends(get_current_user_roles), 
                     current_permissions: Optional[list] = Depends(get_current_user_permissions)):
        if permission_name not in current_permissions and not 'admin' in current_roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN)
    return verify

def hasPermissions(l_permission_name :Optional[List[str]]=None):
    async def verify(current_roles: Optional[list] = Depends(get_current_user_roles), 
                     current_permissions: Optional[list] = Depends(get_current_user_permissions)):
        if not all(p in current_permissions for p in l_permission_name) and not 'admin' in current_roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN)
    return verify

def hasAnyPermission(l_permission_name :Optional[List[str]]=None):
    async def verify(current_roles: Optional[list] = Depends(get_current_user_roles), 
                     current_permissions: Optional[list] = Depends(get_current_user_permissions)):
        if not any(p in current_permissions for p in l_permission_name) and not 'admin' in current_roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN)
    return verify


# 获取当前用户
# 通过oauth2_scheme，拿到用户请求头文件里的token
async def get_current_user(token: str = Depends(oauth2_scheme)):
    try:
        # jwt 解码
        payload = jwt_decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        # 通常在jwt 解码会进行验证抛出各种异常PyJWTError，如令牌过期等；
        username: str = payload.get("sub")
        if username is None:
            raise CredentialException
    except PyJWTError:
        raise CredentialException
    # 获取该用户信息
    user = UserDAO.find_one_by_field('username', username, one_or_none=True)
    if user is None:
        raise CredentialException
    return user

async def get_current_user_roles(user: User=Depends(get_current_user)):
    return UserDAO.find_roles_by_username(user.username)

async def get_current_user_permissions(user: User=Depends(get_current_user)):
    return UserDAO.find_permissions_by_username(user.username)
    
# 用于登录时校验用户名密码
def authenticate(username, password):
    user = UserDAO.find_one_by_field('username', username, one_or_none=True)
    if not user or not verify_password(password, user.password):
        raise IncorrectAuthenticate
    return user

async def self_or_admin(request:Request, current_user: User=Depends(get_current_user), 
                        current_roles = Depends(get_current_user_roles)):
    user_id = request.path_params.get('user_id')
    if user_id is None:
        data = await request.json()
        user_id = data.get('user_id')
    assert user_id is not None, 'Please confirm whether "user_id" parameter is set'
    
    if int(current_user.id) == int(user_id) or 'admin' in current_roles:
        return True
    else:
        raise HTTPException(status.HTTP_403_FORBIDDEN)

async def log_request_info(request: Request):
    try:
        logger = request.app.state.logger
    except AttributeError:
        return
    try:
        request_body = str(await request.body(), encoding='utf-8').replace('\n', '').replace(' ', '')
    except:
        request_body = ''
    request_form = await request.form()

    logger.info(
        f"{request.method} request to {request.url}\n"
        f"\tBody: {request_body}\n"
        f"\tForm: {request_form}\n"
        f"\tPath Params: {request.path_params}\n"
        f"\tQuery Params: {request.query_params}\n"
        # f"\tCookies: {request.cookies}\n"
    )
    
async def Logger(request: Request):
    try:
        logger = request.app.state.logger
        return logger
    except AttributeError:
        raise Exception('[*] If you want to use logger, please make sure cfg.log.allow_log is True')