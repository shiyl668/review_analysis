from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from models.orm.models import User, Role, Permission, UserRoleLink, RolePermissionLink
from utils.pydantic_sqlalchemy import sqlalchemy_to_pydantic
# from pydantic_sqlalchemy import sqlalchemy_to_pydantic
PydanticUser = sqlalchemy_to_pydantic(User)
PydanticRole = sqlalchemy_to_pydantic(Role)
PydanticPermission = sqlalchemy_to_pydantic(Permission)
PydanticUserRoleLink = sqlalchemy_to_pydantic(UserRoleLink)
PydanticRolePermissionLink = sqlalchemy_to_pydantic(RolePermissionLink)

class PydanticUserWithRoles(PydanticUser):
    roles: List[str] = []

class Token(BaseModel):
    access_token: str
    token_type: str
    
class UserRegitryModel(BaseModel):
    username: str
    password: str
    nickname: str
    
class UserRegitryInvCodeModel(BaseModel):
    username: str
    password: str
    nickname: str
    invitation_code: str
    
class PydanticURLink(BaseModel):
    username: str
    role_name: str
    
class PydanticRPLink(BaseModel):
    role_name: str
    permission_name: str
    
    
class PydanticUserUpdate(BaseModel):
    password: Optional[str] = None
    nickname: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    
    
class PydanticUserUpdatePwd(BaseModel):
    user_id: Optional[int] = None
    old_password: Optional[str] = None
    new_password: Optional[str] = None
    
    
class PydanticUserIds(BaseModel):
    userids: List[int]
    
    
class PydanticInvitationCode(BaseModel):
    code: str


class ReviewSessionCreateModel(BaseModel):
    name: str
    review_start_time: datetime
    description: str = ''


class ReviewNodeSaveModel(BaseModel):
    node_key: str
    parent_key: Optional[str] = None
    node_type: str
    shape_type: str = ''
    level: int = 1
    title: str = ''
    content: str = ''
    x: float
    y: float
    width: float = 220
    height: float = 120
    sort_order: int = 0
    collapsed: bool = False
    style: Optional[Dict[str, Any]] = None
    extra: Optional[Dict[str, Any]] = None


class ReviewEdgeSaveModel(BaseModel):
    edge_key: str
    source_node_key: str
    source_handle: str = ''
    target_node_key: str
    target_handle: str = ''
    label: str = ''
    style: Optional[Dict[str, Any]] = None


class ReviewTableCellSaveModel(BaseModel):
    node_key: str
    row_index: int
    col_index: int
    cell_key: str = ''
    content: str = ''
    width: float = 160
    height: float = 44
    row_span: int = 1
    col_span: int = 1
    style: Optional[Dict[str, Any]] = None


class ReviewCanvasSaveModel(BaseModel):
    viewport: Optional[Dict[str, Any]] = None
    nodes: List[ReviewNodeSaveModel] = Field(default_factory=list)
    edges: List[ReviewEdgeSaveModel] = Field(default_factory=list)
    table_cells: List[ReviewTableCellSaveModel] = Field(default_factory=list)


class DailyReviewPayloadModel(BaseModel):
    review_date: date
    title: str = ''
    market_environment: str = ''
    tomorrow_plan: str = ''
    operation_analysis: str = ''
    directions: List[Dict[str, Any]] = Field(default_factory=list)


class DailyReviewUpdateModel(BaseModel):
    review_date: Optional[date] = None
    title: Optional[str] = None
    market_environment: Optional[str] = None
    tomorrow_plan: Optional[str] = None
    operation_analysis: Optional[str] = None
    directions: Optional[List[Dict[str, Any]]] = None
