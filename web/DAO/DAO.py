from .base import BaseDAO
from core.exc import UserExists, UserNotFound, RoleExists, RoleNotFound, PermissionExists, PermissionNotFound
# from core.hash_utils import hash_password
from models.orm import models as orm_models
from core.initial import cfg

AsnHeader = getattr(orm_models, "AsnHeader", None)
DataCollect = getattr(orm_models, "DataCollect", None)
KmzyResult = getattr(orm_models, "KmzyResult", None)
ProductInfo = getattr(orm_models, "ProductInfo", None)
User = orm_models.User
Role = orm_models.Role
Permission = orm_models.Permission
UserRoleLink = orm_models.UserRoleLink
RolePermissionLink = orm_models.RolePermissionLink
ReviewSession = orm_models.ReviewSession
ReviewNode = orm_models.ReviewNode
ReviewEdge = orm_models.ReviewEdge
ReviewTableCell = orm_models.ReviewTableCell
DailyReview = orm_models.DailyReview

ASYNC_MODE = cfg.database.mysql.async_engine

class UserDAO(BaseDAO[User]):
    Cls = User
    async_mode = ASYNC_MODE
    
    @classmethod
    def registry(cls, username, password, nickname, **kwargs):
        with cls.DBSession() as session:
            user = session.query(cls.Cls).filter(getattr(cls.Cls, 'username') == username).one_or_none()
            if user:
                raise UserExists
            user = User()
            user.username = username
            # user.password = hash_password(password)
            user.password = password
            user.nickname = nickname
            for k, v in kwargs.items():
                setattr(user, k, v)
            session.add(user)
            session.commit()
        return 1
    
    @classmethod
    def register_ur(cls, username, password, nickname, l_role_id, **kwargs):
        with cls.DBSession() as session:
            user = session.query(cls.Cls).filter(getattr(cls.Cls, 'username') == username).one_or_none()
            if user:
                raise UserExists
            user = User()
            user.username = username
            # user.password = hash_password(password)
            user.password = password
            user.nickname = nickname
            for k, v in kwargs.items():
                setattr(user, k, v)
            for role_id in l_role_id:
                r = RoleDAO.find_one_by_field('id', role_id, one_or_none=True)
                if r and r not in user.roles:
                    user.roles.append(r)
                elif not r:
                    raise RoleNotFound
            session.add(user)
            session.commit()
        return 1
    
    @classmethod
    def register_urn(cls, username, password, nickname, l_role_name, **kwargs):
        with cls.DBSession() as session:
            user = session.query(cls.Cls).filter(getattr(cls.Cls, 'username') == username).one_or_none()
            if user:
                raise UserExists
            user = User()
            user.username = username
            # user.password = hash_password(password)
            user.password = password
            user.nickname = nickname
            for k, v in kwargs.items():
                setattr(user, k, v)
            for role_name in l_role_name:
                r = RoleDAO.find_one_by_field('role_name', role_name, one_or_none=True)
                if r and r not in user.roles:
                    user.roles.append(r)
                elif not r:
                     raise RoleNotFound
            session.add(user)
            session.commit()
        return 1
    
    @classmethod
    def register_ur_link(cls, username:str, l_role_name:list, cover:bool = False):
        with cls.DBSession() as session:
            user = session.query(cls.Cls).filter(getattr(cls.Cls, 'username') == username).one_or_none()
            if not user:
                raise UserNotFound
            if cover:
                user.roles = []
                session.add(user)
                session.commit()
            if l_role_name:
                for role_name in l_role_name:
                    r = RoleDAO.find_one_by_field('role_name', role_name, one_or_none=True)
                    if r and r not in user.roles:
                        user.roles.append(r)
                    elif not r:
                        raise RoleNotFound
                session.add(user)
                session.commit()
        return 1
    
    @classmethod
    def find_roles_by_username(cls, username):
        with cls.DBSession() as session:
            user = session.query(cls.Cls).filter(getattr(cls.Cls, 'username') == username).one_or_none()
            return [i.role_name for i in user.roles]

    @classmethod
    def find_permissions_by_username(cls, username):
        with cls.DBSession() as session:
            user = session.query(cls.Cls).filter(getattr(cls.Cls, 'username') == username).one_or_none()
            s_permissions = set()
            for role in user.roles:
                s_permissions.update([i.permission_name for i in role.permissions])
            return list(s_permissions)
    

class RoleDAO(BaseDAO):
    Cls = Role
    async_mode = ASYNC_MODE
    
    @classmethod
    def registry(cls, role_name:str) -> int:
        params = {
            'role_name': role_name
        }
        try:
            cls.insert_one(**params)
        except:
            raise RoleExists
    
    @classmethod
    def register_rp_link(cls, role_name:str, l_permission_name:list, cover:bool = False):
        with cls.DBSession() as session:
            role = session.query(cls.Cls).filter(getattr(cls.Cls, 'role_name') == role_name).one_or_none()
            if not role:
                raise RoleNotFound
            if cover:
                role.permissions = []
                session.add(role)
                session.commit()
            if l_permission_name:
                for permission_name in l_permission_name:
                    p = PermissionDAO.find_one_by_field('permission_name', permission_name, one_or_none=True)
                    if p and p not in role.permissions:
                        role.permissions.append(p)
                    elif not p:
                        raise PermissionNotFound
                session.add(role)
                session.commit()
        return 1
    
    
class PermissionDAO(BaseDAO):
    Cls = Permission
    async_mode = ASYNC_MODE
    
    @classmethod
    def registry(cls, permission_name:str) -> int:
        params = {
            'permission_name': permission_name
        }
        try:
            cls.insert_one(**params)
        except:
            raise PermissionExists
        

class UserRoleLinkDAO(BaseDAO):
    Cls = UserRoleLink
    async_mode = ASYNC_MODE
    
    
class RolePermissionLinkDAO(BaseDAO):
    Cls = RolePermissionLink
    async_mode = ASYNC_MODE
    

class AsnHeaderDAO(BaseDAO):
    Cls = AsnHeader
    async_mode = ASYNC_MODE
    
# class AsnDetailDAO(BaseDAO):
#     Cls = AsnDetail
#     async_mode = ASYNC_MODE
    
class ProductInfoDAO(BaseDAO):
    Cls = ProductInfo
    async_mode = ASYNC_MODE
        
class KmzyResultDAO(BaseDAO):
    Cls = KmzyResult
    async_mode = ASYNC_MODE

class DataCollectDAO(BaseDAO):
    Cls = DataCollect
    async_mode = ASYNC_MODE


class ReviewSessionDAO(BaseDAO):
    Cls = ReviewSession
    async_mode = ASYNC_MODE

    @classmethod
    def create_review(cls, name, review_start_time, description=''):
        with cls.DBSession() as session:
            review = ReviewSession(
                name=name,
                review_start_time=review_start_time,
                description=description,
                viewport={"x": 0, "y": 0, "zoom": 1},
            )
            session.add(review)
            session.commit()
            session.refresh(review)
            return review.to_dict()

    @classmethod
    def get_review_detail(cls, review_id):
        with cls.DBSession() as session:
            review = session.query(ReviewSession).filter(ReviewSession.id == review_id).one_or_none()
            if not review:
                return None

            nodes = (
                session.query(ReviewNode)
                .filter(ReviewNode.session_id == review_id)
                .order_by(ReviewNode.sort_order.asc(), ReviewNode.id.asc())
                .all()
            )
            edges = (
                session.query(ReviewEdge)
                .filter(ReviewEdge.session_id == review_id)
                .order_by(ReviewEdge.id.asc())
                .all()
            )
            cells = (
                session.query(ReviewTableCell)
                .filter(ReviewTableCell.session_id == review_id)
                .order_by(ReviewTableCell.node_id.asc(), ReviewTableCell.row_index.asc(), ReviewTableCell.col_index.asc())
                .all()
            )

            parent_key_map = {node.id: node.node_key for node in nodes}
            review_data = review.to_dict()
            review_data["nodes"] = []
            review_data["edges"] = [edge.to_dict() for edge in edges]
            review_data["table_cells"] = []

            for node in nodes:
                item = node.to_dict()
                item["parent_key"] = parent_key_map.get(node.parent_id)
                review_data["nodes"].append(item)

            for cell in cells:
                item = cell.to_dict()
                item["node_key"] = parent_key_map.get(cell.node_id)
                review_data["table_cells"].append(item)

            return review_data

    @classmethod
    def save_canvas(cls, review_id, viewport, nodes, edges, table_cells):
        with cls.DBSession() as session:
            review = session.query(ReviewSession).filter(ReviewSession.id == review_id).one_or_none()
            if not review:
                return None

            review.viewport = viewport or {"x": 0, "y": 0, "zoom": 1}

            session.query(ReviewTableCell).filter(ReviewTableCell.session_id == review_id).delete()
            session.query(ReviewEdge).filter(ReviewEdge.session_id == review_id).delete()
            session.query(ReviewNode).filter(ReviewNode.session_id == review_id).update(
                {ReviewNode.parent_id: None},
                synchronize_session=False,
            )
            session.query(ReviewNode).filter(ReviewNode.session_id == review_id).delete()
            session.flush()

            created_nodes = []
            parent_refs = {}
            for item in nodes:
                payload = dict(item)
                parent_key = payload.pop("parent_key", None)
                node = ReviewNode(session_id=review_id, **payload)
                session.add(node)
                created_nodes.append(node)
                parent_refs[node.node_key] = parent_key

            session.flush()
            node_key_map = {node.node_key: node.id for node in created_nodes}

            for node in created_nodes:
                parent_key = parent_refs.get(node.node_key)
                node.parent_id = node_key_map.get(parent_key)

            for item in edges:
                session.add(ReviewEdge(session_id=review_id, **item))

            for item in table_cells:
                payload = dict(item)
                node_key = payload.pop("node_key")
                node_id = node_key_map.get(node_key)
                if node_id is None:
                    continue
                session.add(ReviewTableCell(session_id=review_id, node_id=node_id, **payload))

            session.commit()

        return cls.get_review_detail(review_id)


class ReviewNodeDAO(BaseDAO):
    Cls = ReviewNode
    async_mode = ASYNC_MODE


class ReviewEdgeDAO(BaseDAO):
    Cls = ReviewEdge
    async_mode = ASYNC_MODE


class ReviewTableCellDAO(BaseDAO):
    Cls = ReviewTableCell
    async_mode = ASYNC_MODE


class DailyReviewDAO(BaseDAO):
    Cls = DailyReview
    async_mode = ASYNC_MODE

    @staticmethod
    def _to_dict(review):
        if not review:
            return None
        data = review.to_dict()
        if data.get("review_date") is not None:
            data["review_date"] = data["review_date"].isoformat()
        if data.get("create_time") is not None:
            data["create_time"] = data["create_time"].isoformat()
        if data.get("update_time") is not None:
            data["update_time"] = data["update_time"].isoformat()
        data["directions"] = data.get("directions") or []
        return data

    @classmethod
    def list_daily_reviews(cls, start_date=None, end_date=None):
        with cls.DBSession() as session:
            query = session.query(DailyReview)
            if start_date:
                query = query.filter(DailyReview.review_date >= start_date)
            if end_date:
                query = query.filter(DailyReview.review_date <= end_date)
            reviews = query.order_by(DailyReview.review_date.desc(), DailyReview.id.desc()).all()
            return [cls._to_dict(review) for review in reviews]

    @classmethod
    def list_daily_reviews_chronological(cls, start_date=None, end_date=None):
        with cls.DBSession() as session:
            query = session.query(DailyReview)
            if start_date:
                query = query.filter(DailyReview.review_date >= start_date)
            if end_date:
                query = query.filter(DailyReview.review_date <= end_date)
            reviews = query.order_by(DailyReview.review_date.asc(), DailyReview.id.asc()).all()
            return [cls._to_dict(review) for review in reviews]

    @classmethod
    def get_daily_review(cls, daily_review_id):
        with cls.DBSession() as session:
            review = session.query(DailyReview).filter(DailyReview.id == daily_review_id).one_or_none()
            return cls._to_dict(review)

    @classmethod
    def create_daily_review(cls, data):
        with cls.DBSession() as session:
            review = DailyReview(
                review_date=data["review_date"],
                title=data.get("title") or f"{data['review_date']} 每日复盘",
                market_environment=data.get("market_environment", ""),
                tomorrow_plan=data.get("tomorrow_plan", ""),
                operation_analysis=data.get("operation_analysis", ""),
                directions=data.get("directions") or [],
            )
            session.add(review)
            session.commit()
            session.refresh(review)
            return cls._to_dict(review)

    @classmethod
    def update_daily_review(cls, daily_review_id, data):
        with cls.DBSession() as session:
            review = session.query(DailyReview).filter(DailyReview.id == daily_review_id).one_or_none()
            if not review:
                return None
            for key, value in data.items():
                if value is not None:
                    setattr(review, key, value)
            session.commit()
            session.refresh(review)
            return cls._to_dict(review)
