from typing import Optional
from datetime import timedelta

from fastapi import APIRouter, Depends, Header, Request
from fastapi.security import OAuth2PasswordRequestForm

from models.orm.models import User
from models.pydantic.scheme import (UserRegitryModel, PydanticUserWithRoles, PydanticRole, 
                                PydanticPermission, PydanticUserRoleLink, PydanticRolePermissionLink, 
                                PydanticUserUpdate, PydanticUserUpdatePwd, PydanticUserIds,
                                PydanticInvitationCode, UserRegitryInvCodeModel)
from DAO.DAO import UserDAO, RoleDAO, PermissionDAO, UserRoleLinkDAO, RolePermissionLinkDAO
from core.deps import authenticate, get_current_user, hasRole, self_or_admin, Logger
from core.jwt_utils import create_access_token, ACCESS_TOKEN_EXPIRE_MINUTES
from core.invitation_code import get_invitation_code, set_invitation_code
from core.exc import ErrorInvitationCode
from utils.common import generate_resp, dict_filter, non_null
from core.initial import cfg

router = APIRouter(
    prefix='/api/user',
    tags=['users']
)

# @router.get('/test', dependencies=[Depends(hasRole('admin'))])
@router.get('/test')
# def test_api(logger=Depends(Logger)):     # 需要logger的时候声明logger
def test_api():
    # UserDAO.select(exclude=["password"])
    # UserDAO.select(where={'username': 'fengxx'})
    # UserDAO.select(not_equal={'username': 'None'})
    # UserDAO.select(where_or={'username': 'fengxx', 'password': 'string'})
    # UserDAO.select(select_in={'username': ['fengxx', 'string']})
    # UserDAO.select(like={'username': 'fe%'})
    # UserDAO.select(order={'username': 'asc'})
    # UserDAO.select(compare={'id': {'<=': 2}})
    # import datetime
    # UserDAO.select(compare={'create_time': {'<=': datetime.datetime.now()}})
    # UserDAO.select(like={'username': 'fe%'}, rst_mode="count")
    
    # UserDAO.update(target={'password': 'test1'}, where={'username': 'string', 'password': 'test'})
    # UserDAO.update(target={'password': 'qingtong'}, not_equal={'username': 'None'})
    # UserDAO.update(target={'password': 'qingtong'}, select_in={'username': ['fengxx', 'string']})
    # UserDAO.update(target={'password': 'qingtong'}, compare={'create_time': {'<=': datetime.datetime.now()}})
    
    # UserDAO.delete(where_or={'username': 'string', 'password': 'test'})
    
    # logger.debug('url: /test')
    return UserDAO.find_by_page(page=1, per_page=10, order={'create_time': 'desc'}, exclude=['password'])

@router.get('/test_async')
async def test_async_api():
    # UserDAO.select(exclude=["password"])
    # UserDAO.select(where={'username': 'fengxx'})
    # UserDAO.select(not_equal={'username': 'None'})
    # UserDAO.select(where_or={'username': 'fengxx', 'password': 'string'})
    # UserDAO.select(select_in={'username': ['fengxx', 'string']})
    # UserDAO.select(like={'username': 'fe%'})
    # UserDAO.select(order={'username': 'asc'})
    # UserDAO.select(compare={'id': {'<=': 2}})
    # import datetime
    # UserDAO.select(compare={'create_time': {'<=': datetime.datetime.now()}})
    
    # UserDAO.update(target={'password': 'test1'}, where_or={'username': 'string', 'password': 'test'})
    
    # UserDAO.delete(where_or={'username': 'string', 'password': 'test'})
    return await UserDAO.find_by_page(page=2, per_page=10)

# 设置必须登录后才可访问的接口： Depends(get_current_user)
# 设置必须某个角色或权限才可访问的接口： Depends(hasRole('admin'))

@router.get('/me')
def get_own_info(user: User=Depends(get_current_user)):
    return generate_resp(data=dict_filter(user.to_dict(), exclude=['password']))


@router.get('/pagination')
def get_user_pagination(page: int, per_page:int):
    data = UserDAO.find_by_page(page, per_page, exclude=['password'])
    return generate_resp(data=data)


@router.post('/login')
def login(form_data: OAuth2PasswordRequestForm = Depends()):
    # 1、authenticate验证用户
    user = authenticate(form_data.username, form_data.password)
    # 2、access_token_expires访问令牌过期
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    # 3、create_access_token创建访问令牌
    access_token = create_access_token(data={"sub": user.username}, expires_delta=access_token_expires)
    data = {
        'access_token': access_token,
        'token_type': "bearer",
        'access_token_expire_minutes': ACCESS_TOKEN_EXPIRE_MINUTES
    }
    return generate_resp(data=data)


@router.post('/token')
def token(form_data: OAuth2PasswordRequestForm = Depends()):
    # 1、authenticate验证用户
    user = authenticate(form_data.username, form_data.password)
    # 2、access_token_expires访问令牌过期
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    # 3、create_access_token创建访问令牌
    access_token = create_access_token(data={"sub": user.username}, expires_delta=access_token_expires)
    data = {
        'access_token': access_token,
        'token_type': "bearer"
    }
    return data


@router.post('/registry')
async def registry(user: UserRegitryModel):
    UserDAO.registry(user.username, user.password, user.nickname)
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(data={"sub": user.username}, expires_delta=access_token_expires)
    data = {
        'access_token': access_token,
        'token_type': "bearer",
        'access_token_expire_minutes': ACCESS_TOKEN_EXPIRE_MINUTES
    }
    return generate_resp(data=data)


@router.post('/registry_with_code')
async def registry_with_invcode(user: UserRegitryInvCodeModel):
    input_code = user.invitation_code
    valid_code = await get_invitation_code()
    if not input_code == valid_code:
        raise ErrorInvitationCode
    UserDAO.registry(user.username, user.password, user.nickname)
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(data={"sub": user.username}, expires_delta=access_token_expires)
    data = {
        'access_token': access_token,
        'token_type': "bearer",
        'access_token_expire_minutes': ACCESS_TOKEN_EXPIRE_MINUTES
    }
    return generate_resp(data=data)


@router.patch('/update_pwd', dependencies=[Depends(self_or_admin)])
def update_password(data: PydanticUserUpdatePwd, user: User=Depends(get_current_user)):
    try:
        old_password = data.old_password
        new_password = data.new_password
        user_id = data.user_id
        assert not old_password == new_password
        assert user.password == old_password
        if UserDAO.update_by('id', user_id, password=new_password):
            return generate_resp(message='Update successfully')
        else:
            return generate_resp(code=-1, message='Update failed')
    except:
        return generate_resp(code=-1, message='Update failed')


@router.patch('/update/{user_id}', dependencies=[Depends(self_or_admin)])
def update_user(user_id, data: PydanticUserUpdate):
    if UserDAO.update_by('id', user_id, **non_null(data.dict())):
        return generate_resp(message='Update successfully')
    else:
        return generate_resp(code=-1, message='Update failed')
        
        
@router.delete('/delete/{user_id}', dependencies=[Depends(self_or_admin)])
def delete_user(user_id):
    if UserDAO.delete_by('id', user_id):
        return generate_resp(message='Delete successfully')
    else:
        return generate_resp(code=-1, message='Delete failed')
    
    
@router.delete('/delete_batch', dependencies=[Depends(hasRole('admin'))])
def delete_user(data: PydanticUserIds):
    try:
        userids = data.userids
        for user_id in userids:
            UserDAO.delete_by('id', user_id)
        return generate_resp(message='Delete successfully')
    except:
        return generate_resp(code=-1, message='Delete failed')


@router.post('/registry_uwr')
def registryUserWithRoles(user: PydanticUserWithRoles):
    UserDAO.register_urn(user.username, user.password, user.nickname, user.roles)
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(data={"sub": user.username}, expires_delta=access_token_expires)
    data = {
        'access_token': access_token,
        'token_type': "bearer",
        'access_token_expire_minutes': ACCESS_TOKEN_EXPIRE_MINUTES
    }
    return generate_resp(data=data)


@router.post('/role/insert')
def insert_role(role: PydanticRole):
    RoleDAO.registry(role.role_name)
    return generate_resp(message="create role successfully")


@router.post('/permission/insert')
def insert_permission(permission: PydanticPermission):
    PermissionDAO.registry(permission.permission_name)
    return generate_resp(message="create permission successfully")


@router.post('/urlink/register')
def register_urlink(urlink: PydanticUserRoleLink):
    try:
        UserRoleLinkDAO.insert_one(user_id=urlink.user_id, role_id=urlink.role_id)
    except:
        return generate_resp(code=-1, message="fail")
    return generate_resp(message="success")
    
    
@router.post('/rplink/register')
def register_rplink(rplink: PydanticRolePermissionLink):
    try:
        RolePermissionLinkDAO.insert_one(role_id=rplink.role_id, permission_id=rplink.permission_id)
    except:
        return generate_resp(code=-1, message="fail")
    return generate_resp(message="success")


@router.get('/invcode/get', dependencies=[Depends(hasRole('admin'))])
async def get_system_invitation_code():
    try:
        code = await get_invitation_code()
    except:
        return generate_resp(code=-1, message="fail")
    return generate_resp(data=code)


@router.put('/invcode/set', dependencies=[Depends(hasRole('admin'))])
async def set_system_invitation_code(data: PydanticInvitationCode):
    try:
        await set_invitation_code(data.code)
    except:
        return generate_resp(code=-1, message="fail")
    return generate_resp(message="success")

