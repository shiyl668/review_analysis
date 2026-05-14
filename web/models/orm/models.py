import os
import sys

from sqlalchemy import Column, String, Integer, Date, DateTime, ForeignKey, Boolean, JSON, Text, Float, UniqueConstraint
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship

from utils.base import BaseMysql
from core.initial import cfg

# 创建对象的基类:
Base = declarative_base()
Base.to_dict = lambda r: {c.name: getattr(r, c.name) for c in r.__table__.columns}

_cfg = cfg.database.mysql
conn = BaseMysql(_cfg.mysql_host, _cfg.mysql_port, _cfg.mysql_user, _cfg.mysql_passwd,
                     _cfg.mysql_db, is_async_mode=_cfg.async_engine)
engine = conn.engine


class User(Base):
    __tablename__ = _cfg.get('user_table_name') or 'user'

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(30), unique=True, index=True, nullable=False)
    password = Column(String(255), nullable=False)
    nickname = Column(String(20), server_default='')
    email = Column(String(50), server_default='')
    phone = Column(String(40), server_default='')
    is_frozen = Column(Boolean, server_default='0')
    status = Column(String(5), server_default='1')
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())

    roles = relationship(
        'Role',
        secondary= _cfg.get('user_role_table_name') or 'user_role_link',
        back_populates="users"
    )
    
    
class Role(Base):
    __tablename__ = _cfg.get('role_table_name') or 'role'

    id = Column(Integer, primary_key=True, autoincrement=True)
    role_name = Column(String(50), nullable=False, unique=True)
    description = Column(String(100), server_default='')
    available = Column(Boolean, server_default='1')
    status = Column(String(5), server_default='1')
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())
    
    users = relationship(
        'User',
        secondary= _cfg.get('user_role_table_name') or 'user_role_link',
        back_populates="roles"
    )
    
    permissions = relationship(
        'Permission',
        secondary= _cfg.get('role_permission_table_name') or 'role_permission_link',
        back_populates="roles"
    )

    
class Permission(Base):
    __tablename__ = _cfg.get('permission_table_name') or 'permission'
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    permission_name = Column(String(50), nullable=False, unique=True)
    description = Column(String(100), server_default='')
    available = Column(Boolean, server_default='1') 
    status = Column(String(5), server_default='1')
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())
    
    roles = relationship(
        'Role',
        secondary= _cfg.get('role_permission_table_name') or 'role_permission_link',
        back_populates="permissions"
    )
    

class UserRoleLink(Base):
    __tablename__ = _cfg.get('user_role_table_name') or 'user_role_link'
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id =  Column(Integer, ForeignKey(f'{_cfg.get("user_table_name") or "user"}.id'), primary_key=True)
    role_id = Column(Integer, ForeignKey(f'{_cfg.get("role_table_name") or "role"}.id'), primary_key=True)
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())
    
    
class RolePermissionLink(Base):
    __tablename__ = _cfg.get('role_permission_table_name') or 'role_permission_link'
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    role_id = Column(Integer, ForeignKey(f'{_cfg.get("role_table_name") or "role"}.id'), primary_key=True)
    permission_id =  Column(Integer, ForeignKey(f'{_cfg.get("permission_table_name") or "permission"}.id'), primary_key=True)
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())


class DataCollect(Base):
    __tablename__ = "data_collect"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)    # 主键ID
    data_type = Column(String(50), server_default='')                             # 数据类型
    data_content = Column(String(500), server_default='')                         # 数据内容
    pics_data = Column(JSON, nullable=True)    
    top_deep_pics =  Column(JSON, nullable=True) 
    side_deep_pics = Column(JSON, nullable=True) 
    create_time = Column(DateTime, server_default=func.now())                 # 创建时间
    updated_time = Column(DateTime, server_default=func.now(),
                        onupdate=func.now())      



class ReviewSession(Base):
    __tablename__ = "review_session"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(100), nullable=False, index=True)
    review_start_time = Column(DateTime, nullable=False)
    description = Column(Text, default='')
    viewport = Column(JSON, nullable=True)
    status = Column(String(20), server_default='draft')
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())

    nodes = relationship("ReviewNode", back_populates="session", cascade="all, delete-orphan")
    edges = relationship("ReviewEdge", back_populates="session", cascade="all, delete-orphan")
    table_cells = relationship("ReviewTableCell", back_populates="session", cascade="all, delete-orphan")


class ReviewNode(Base):
    __tablename__ = "review_node"
    __table_args__ = (
        UniqueConstraint("session_id", "node_key", name="uq_review_node_session_key"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("review_session.id"), nullable=False, index=True)
    parent_id = Column(Integer, ForeignKey("review_node.id"), nullable=True, index=True)
    node_key = Column(String(64), nullable=False, index=True)
    node_type = Column(String(20), nullable=False)
    shape_type = Column(String(20), server_default='')
    level = Column(Integer, server_default='1')
    title = Column(String(255), server_default='')
    content = Column(Text, default='')
    x = Column(Float, server_default='0')
    y = Column(Float, server_default='0')
    width = Column(Float, server_default='220')
    height = Column(Float, server_default='120')
    sort_order = Column(Integer, server_default='0')
    collapsed = Column(Boolean, server_default='0')
    style = Column(JSON, nullable=True)
    extra = Column(JSON, nullable=True)
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())

    session = relationship("ReviewSession", back_populates="nodes")
    parent = relationship("ReviewNode", remote_side=[id], back_populates="children")
    children = relationship("ReviewNode", back_populates="parent")
    table_cells = relationship("ReviewTableCell", back_populates="node", cascade="all, delete-orphan")


class ReviewEdge(Base):
    __tablename__ = "review_edge"
    __table_args__ = (
        UniqueConstraint("session_id", "edge_key", name="uq_review_edge_session_key"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("review_session.id"), nullable=False, index=True)
    edge_key = Column(String(64), nullable=False, index=True)
    source_node_key = Column(String(64), nullable=False, index=True)
    source_handle = Column(String(30), server_default='')
    target_node_key = Column(String(64), nullable=False, index=True)
    target_handle = Column(String(30), server_default='')
    label = Column(String(255), server_default='')
    style = Column(JSON, nullable=True)
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())

    session = relationship("ReviewSession", back_populates="edges")


class ReviewTableCell(Base):
    __tablename__ = "review_table_cell"
    __table_args__ = (
        UniqueConstraint("node_id", "row_index", "col_index", name="uq_review_table_cell_pos"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("review_session.id"), nullable=False, index=True)
    node_id = Column(Integer, ForeignKey("review_node.id"), nullable=False, index=True)
    row_index = Column(Integer, nullable=False)
    col_index = Column(Integer, nullable=False)
    cell_key = Column(String(80), server_default='')
    content = Column(Text, default='')
    width = Column(Float, server_default='160')
    height = Column(Float, server_default='44')
    row_span = Column(Integer, server_default='1')
    col_span = Column(Integer, server_default='1')
    style = Column(JSON, nullable=True)
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())

    session = relationship("ReviewSession", back_populates="table_cells")
    node = relationship("ReviewNode", back_populates="table_cells")


class DailyReview(Base):
    __tablename__ = "daily_review"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    review_date = Column(Date, nullable=False, index=True)
    title = Column(String(100), nullable=False, index=True)
    market_environment = Column(Text, default='')
    tomorrow_plan = Column(Text, default='')
    operation_analysis = Column(Text, default='')
    directions = Column(JSON, nullable=True)
    create_time = Column(DateTime, server_default=func.now())
    update_time = Column(DateTime, server_default=func.now(), onupdate=func.now())


if not _cfg.async_engine:
    Base.metadata.create_all(engine)
    
