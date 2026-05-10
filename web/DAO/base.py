import typing
from math import ceil
import datetime
from typing import Iterable, Optional, Union, Generic, TypeVar, Dict, List, Any
from operator import itemgetter
from itertools import groupby

from sqlalchemy import select, desc, or_, func
# from flask_sqlalchemy import BaseQuery, Pagination

from models.orm.models import conn, Base

ModelT = TypeVar('ModelT', bound=Base)

class BaseDAO(Generic[ModelT]):
    Cls: ModelT
    DBSession = conn.DBSession
    async_mode:Optional[bool] = False
    
    @classmethod
    def select(cls, include:Optional[List[str]]=None, exclude:Optional[List[str]]=None, where:Optional[Dict[str, Any]]=None, 
               where_or:Optional[Dict[str, Any]]=None, not_equal:Optional[Dict[str, Any]]=None,
               select_in:Optional[Dict[str, list]]=None, not_in:Optional[Dict[str, list]]=None, 
               like:Optional[Dict[str, str]]=None, compare:Optional[Dict[str, Dict[str, int]]]=None,
               order:Optional[Dict[str, str]]=None, offset:Optional[int]=None, limit:Optional[int]=None, rst_mode='all') -> Union[List[ModelT], int]:
        assert rst_mode in ['all', 'one', 'one_or_none', 'count']
        if not cls.async_mode:
            return cls._select_sync(include, exclude, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode)
        else:
            return cls._select_async(include, exclude, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode)
        
    @classmethod
    def _select_sync(cls, include, exclude, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode):
        with cls.DBSession() as session:
            stmt = cls.gen_select_statement(include, exclude, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode)

            res = session.execute(stmt)

            if rst_mode == "count":
                return res.scalar()
            elif rst_mode == "all":
                if include or exclude:
                    return res.fetchall()
                else:
                    return res.scalars().all()
            elif rst_mode == "one":
                return res.scalars().one()
            elif rst_mode == "one_or_none":
                return res.scalars().one_or_none()
            
    @classmethod
    async def _select_async(cls, include, exclude, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode):
        async with cls.DBSession() as session:
            stmt = cls.gen_select_statement(include, exclude, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode)

            res = await session.execute(stmt)
            
            if rst_mode == "count":
                return res.scalar()
            elif rst_mode == "all":
                if include or exclude:
                    return res.fetchall()
                else:
                    return res.scalars().all()
            elif rst_mode == "one":
                return res.scalars().one()
            elif rst_mode == "one_or_none":
                return res.scalars().one_or_none()
            
    @classmethod
    def update(cls, target:Dict[str, Any], where:Optional[Dict[str, Any]]=None, where_or:Optional[Dict[str, Any]]=None, not_equal:Optional[Dict[str, Any]]=None,
               select_in:Optional[Dict[str, list]]=None, not_in:Optional[Dict[str, list]]=None, 
               like:Optional[Dict[str, str]]=None, compare:Optional[Dict[str, Dict[str, int]]]=None) -> int:
        if not cls.async_mode:
            return cls._update_sync(target, where, where_or, not_equal, select_in, not_in, like, compare)
        else:
            return cls._update_async(target, where, where_or, not_equal, select_in, not_in, like, compare)
    
    @classmethod
    def _update_sync(cls, target, where, where_or, not_equal, select_in, not_in, like, compare):
        with cls.DBSession() as session:
            stmt = cls.gen_ud_statement('update', target, where, where_or, not_equal, select_in, not_in, like, compare)
            res = session.execute(stmt)
            session.commit()
            return res.rowcount
        
    @classmethod
    async def _update_async(cls, target, where, where_or, not_equal, select_in, not_in, like, compare):
        async with cls.DBSession() as session:
            stmt = cls.gen_ud_statement('update', target, where, where_or, not_equal, select_in, not_in, like, compare)
            res = await session.execute(stmt)
            await session.commit()
            return res.rowcount
    
    @classmethod
    def delete(cls, where:Optional[Dict[str, Any]]=None, where_or:Optional[Dict[str, Any]]=None, not_equal:Optional[Dict[str, Any]]=None,
               select_in:Optional[Dict[str, list]]=None, not_in:Optional[Dict[str, list]]=None, 
               like:Optional[Dict[str, str]]=None, compare:Optional[Dict[str, Dict[str, int]]]=None) -> int:
        if not cls.async_mode:
            return cls._delete_sync(where, where_or, not_equal, select_in, not_in, like, compare)
        else:
            return cls._delete_async(where, where_or, not_equal, select_in, not_in, like, compare)
    
    @classmethod
    def _delete_sync(cls, where, where_or, not_equal, select_in, not_in, like, compare):
        with cls.DBSession() as session:
            stmt = cls.gen_ud_statement('delete', None, where, where_or, not_equal, select_in, not_in, like, compare)
            res = session.execute(stmt)
            session.commit()
            return res.rowcount
        
    @classmethod
    async def _delete_async(cls, where, where_or, not_equal, select_in, not_in, like, compare):
        async with cls.DBSession() as session:
            stmt = cls.gen_ud_statement('delete', None, where, where_or, not_equal, select_in, not_in, like, compare)
            res = await session.execute(stmt)
            await session.commit()
            return res.rowcount
    
    @classmethod
    def insert_one(cls, raise_error=True, **kwargs) -> int:
        if not cls.async_mode:
            return cls._insert_one_sync(raise_error, **kwargs)
        else:
            return cls._insert_one_async(raise_error, **kwargs)
            
    @classmethod
    def _insert_one_sync(cls, raise_error=True, **kwargs) -> int:
        try:
            if required_fields := getattr(cls.Cls, '_required_fields', None) or list(cls.get_required_fields()):
                # print('required_fields:', required_fields)
                for i in required_fields:
                    assert i in kwargs, f'{i} is a required field'
            with cls.DBSession() as session:
                ins = cls.Cls()
                for k, v in kwargs.items():
                    setattr(ins, k, v)
                session.add(ins)
                session.commit()
            return 1
        except Exception as e:
            if raise_error:
                raise e
            else:
                return 0
          
    @classmethod  
    async def _insert_one_async(cls, raise_error=True, **kwargs) -> int:
        try:
            if required_fields := getattr(cls.Cls, '_required_fields', None) or list(cls.get_required_fields()):
                # print('required_fields:', required_fields)
                for i in required_fields:
                    assert i in kwargs, f'{i} is a required field'
            async with cls.DBSession() as session:
                ins = cls.Cls()
                for k, v in kwargs.items():
                    setattr(ins, k, v)
                session.add(ins)
                await session.commit()
            return 1
        except Exception as e:
            if raise_error:
                raise e
            else:
                return 0

    @classmethod
    def insert_many(cls, data: Iterable[dict], distinct: bool=True, raise_error=True) -> int:
        if not cls.async_mode:
            return cls._insert_many_sync(data, distinct, raise_error)
        else:
            return cls._insert_many_async(data, distinct, raise_error)
            
    @classmethod
    def _insert_many_sync(cls, data: Iterable[dict], distinct: bool=True, raise_error=True) -> int:
        try:
            with cls.DBSession() as session:
                if distinct:
                    unique_fields = list(cls.get_unique_fields())
                    for unique_field in unique_fields:
                        data = cls.distinct(data, unique_field)
                        res = session.query(getattr(cls.Cls, unique_field)).all()
                        res = [i[0] for i in res]
                        data = list(filter(lambda x: x[unique_field] not in res, data))
                session.execute(
                    cls.Cls.__table__.insert(),
                    data
                )
                session.commit()
                return len(data)
        except Exception as e:
            if raise_error:
                raise e
            else:
                return 0
            
    @classmethod
    async def _insert_many_async(cls, data: Iterable[dict], distinct: bool=True, raise_error=True) -> int:
        try:
            async with cls.DBSession() as session:
                if distinct:
                    unique_fields = list(cls.get_unique_fields())
                    for unique_field in unique_fields:
                        data = cls.distinct(data, unique_field)
                        res = await session.execute(select(getattr(cls.Cls, unique_field)))
                        res = res.all()
                        res = [i[0] for i in res]
                        data = list(filter(lambda x: x[unique_field] not in res, data))
                if data:
                    await session.execute(
                        cls.Cls.__table__.insert(),
                        data
                    )
                    await session.commit()
                    return len(data)
                else:
                    return 0
        except Exception as e:
            if raise_error:
                raise e
            else:
                return 0

    @classmethod
    def find_by(cls, by_field=None, by_value=None, find_count=False):
        if not cls.async_mode:
            return cls._find_by_sync(by_field, by_value, find_count)
        else:
            return cls._find_by_async(by_field, by_value, find_count)
        
    @classmethod
    def _find_by_sync(cls, by_field=None, by_value=None, find_count=False):
        if by_field:
            with cls.DBSession() as session:
                res = session.query(cls.Cls).filter(getattr(cls.Cls, by_field) == by_value)
        else:
            with cls.DBSession() as session:
                res = session.query(cls.Cls)
        if find_count:
            return res.count()
        else:
            return res.all()
            
    @classmethod
    async def _find_by_async(cls, by_field=None, by_value=None, find_count=False):
        if by_field:
            async with cls.DBSession() as session:
                res = await session.execute(select(cls.Cls).filter(getattr(cls.Cls, by_field) == by_value))
        else:
            async with cls.DBSession() as session:
                res = await session.execute(select(cls.Cls))
        res = res.scalars().all()
        if find_count:
            return len(res)
        else:
            return res

    @classmethod
    def find_one_by_field(cls, by_field, by_value, one_or_none=False) -> ModelT:
        if not cls.async_mode:
            return cls._find_one_by_field_sync(by_field, by_value, one_or_none)
        else:
            return cls._find_one_by_field_async(by_field, by_value, one_or_none)
        
    @classmethod
    def _find_one_by_field_sync(cls, by_field, by_value, one_or_none=False) -> ModelT:
        with cls.DBSession() as session:
            if one_or_none:
                res = session.query(cls.Cls).filter(getattr(cls.Cls, by_field) == by_value).one_or_none()
            else:
                # res = eval(f'session.query(cls.Cls).filter(cls.Cls.{field}==value).first()')
                res = session.query(cls.Cls).filter(getattr(cls.Cls, by_field) == by_value).first()
            return res
        
    @classmethod
    async def _find_one_by_field_async(cls, by_field, by_value, one_or_none=False) -> ModelT:
        async with cls.DBSession() as session:
            res = await session.execute(select(cls.Cls).filter(getattr(cls.Cls, by_field) == by_value))
            if one_or_none:
                res = res.scalars().one_or_none()
            else:
                # res = eval(f'session.query(cls.Cls).filter(cls.Cls.{field}==value).first()')
                res = res.scalars().first()
            return res

    '''
        has_next :是否还有下一页
        has_prev :是否还有上一页
        items : 返回当前页的所有内容
        next(error_out=False) : 返回下一页的Pagination对象
        prev(error_out=False) : 返回上一页的Pagination对象
        page : 当前页的页码(从1开始) 
        pages : 总页数 
        per_page : 每页显示的数量
        prev_num : 上一页页码数 
        next_num :下一页页码数 
        query :返回 创建这个Pagination对象的查询对象 
        total :查询返回的记录总数 
        iter_pages(left_edge=2, left_current=2, right_current=5, right_edge=2)
    '''
    @classmethod
    def find_by_page(cls, page: int, per_page:int, where:Optional[Dict[str, Any]]=None, 
                            include:Optional[List[str]]=None, exclude:Optional[List[str]]=None, 
                            where_or:Optional[Dict[str, Any]]=None, not_equal:Optional[Dict[str, Any]]=None,
                            select_in:Optional[Dict[str, list]]=None, not_in:Optional[Dict[str, list]]=None, 
                            like:Optional[Dict[str, str]]=None, compare:Optional[Dict[str, Dict[str, int]]]=None,
                            order:Optional[Dict[str, str]]=None, time_format='%Y-%m-%d %H:%M:%S'):
        if not cls.async_mode:
            return cls._find_by_page_sync(page, per_page, where, include, exclude, 
                            where_or, not_equal, select_in, not_in, like, compare, order, time_format)
        else:
            return cls._find_by_page_async(page, per_page, where, include, exclude, 
                            where_or, not_equal, select_in, not_in, like, compare, order, time_format)
        
    @classmethod
    def _find_by_page_sync(cls, page: int, per_page:int, where:Optional[Dict[str, Any]]=None, 
                            include:Optional[List[str]]=None, exclude:Optional[List[str]]=None, 
                            where_or:Optional[Dict[str, Any]]=None, not_equal:Optional[Dict[str, Any]]=None,
                            select_in:Optional[Dict[str, list]]=None, not_in:Optional[Dict[str, list]]=None, 
                            like:Optional[Dict[str, str]]=None, compare:Optional[Dict[str, Dict[str, int]]]=None,
                            order:Optional[Dict[str, str]]=None, time_format='%Y-%m-%d %H:%M:%S'): 
        with cls.DBSession() as session:
            rst_mode = "all"
            limit = per_page
            offset = (page-1) * per_page
            stmt = cls.gen_select_statement(None, None, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode)
            count_stmt = cls.gen_select_statement(None, None, where, where_or, not_equal, select_in, not_in, like, compare, order, None, None, "count")
            items = session.execute(stmt).scalars().all()
            count = session.execute(count_stmt).scalar()
        pagination = Pagination(page, per_page, count, items)
        return cls._pagination_to_dict(pagination, include, exclude, time_format)
        
    @classmethod
    async def _find_by_page_async(cls, page: int, per_page:int, where:Optional[Dict[str, Any]]=None, 
                            include:Optional[List[str]]=None, exclude:Optional[List[str]]=None, 
                            where_or:Optional[Dict[str, Any]]=None, not_equal:Optional[Dict[str, Any]]=None,
                            select_in:Optional[Dict[str, list]]=None, not_in:Optional[Dict[str, list]]=None, 
                            like:Optional[Dict[str, str]]=None, compare:Optional[Dict[str, Dict[str, int]]]=None,
                            order:Optional[Dict[str, str]]=None, time_format='%Y-%m-%d %H:%M:%S'):
        async with cls.DBSession() as session:
            rst_mode = "all"
            limit = per_page
            offset = (page-1) * per_page
            stmt = cls.gen_select_statement(None, None, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode)
            count_stmt = cls.gen_select_statement(None, None, where, where_or, not_equal, select_in, not_in, like, compare, order, None, None, "count")
            
            res = await session.execute(stmt)
            items = res.scalars().all()
            count = await session.execute(count_stmt)
            count = count.scalar()
        pagination = Pagination(page, per_page, count, items)
        return cls._pagination_to_dict(pagination, include, exclude, time_format)

    @classmethod
    def update_by(cls, by_field, by_value, **kwargs) -> int:
        if not cls.async_mode:
            return cls._update_by_sync(by_field, by_value, **kwargs)
        else:
            return cls._update_by_async(by_field, by_value, **kwargs)
        
    @classmethod
    def _update_by_sync(cls, by_field, by_value, **kwargs) -> int:
        with cls.DBSession() as session:
            res = session.query(cls.Cls).filter(getattr(cls.Cls, by_field) == by_value).update(kwargs)
            session.commit()
            return res
        
    @classmethod
    async def _update_by_async(cls, by_field, by_value, **kwargs) -> int:
        async with cls.DBSession() as session:
            stmt = cls.Cls.__table__.update().where(getattr(cls.Cls, by_field) == by_value).values(kwargs)
            res = await session.execute(stmt)
            await session.commit()
            return res.rowcount

    @classmethod
    def delete_by(cls, by_field, by_value) -> int:
        if not cls.async_mode:
            return cls._delete_by_sync(by_field, by_value)
        else:
            return cls._delete_by_async(by_field, by_value)
        
        
    @classmethod
    def _delete_by_sync(cls, by_field, by_value) -> int:
        with cls.DBSession() as session:
            res = session.query(cls.Cls).filter(getattr(cls.Cls, by_field) == by_value).delete()
            session.commit()
            return res
        
    @classmethod
    async def _delete_by_async(cls, by_field, by_value) -> int:
        async with cls.DBSession() as session:
            stmt = cls.Cls.__table__.delete().where(getattr(cls.Cls, by_field) == by_value)
            res = await session.execute(stmt)
            await session.commit()
            return res.rowcount
        
    @classmethod
    def delete_all(cls) -> int:
        if not cls.async_mode:
            return cls._delete_all_sync()
        else:
            return cls._delete_all_async()
        
        
    @classmethod
    def _delete_all_sync(cls) -> int:
        with cls.DBSession() as session:
            res = session.query(cls.Cls).delete()
            session.commit()
            return res
        
    @classmethod
    async def _delete_all_async(cls) -> int:
        async with cls.DBSession() as session:
            stmt = cls.Cls.__table__.delete()
            res = await session.execute(stmt)
            await session.commit()
            return res.rowcount

    @classmethod
    def execute(cls, s_sql):
        if not cls.async_mode:
            return cls._execute_sync(s_sql)
        else:
            return cls._execute_async(s_sql)
    
    @classmethod    
    def _execute_sync(cls, s_sql):
        with cls.DBSession() as session:
            res = session.execute(s_sql)
            session.commit()
            if 'SELECT' in s_sql.upper():
                res = res.fetchall()
            else:
                res = res.rowcount
            return res
        
    @classmethod    
    async def _execute_async(cls, s_sql):
        async with cls.DBSession() as session:
            res = await session.execute(s_sql)
            await session.commit()
            if 'SELECT' in s_sql.upper():
                res = res.fetchall()
            else:
                res = res.rowcount
            return res
        
    @classmethod
    @property
    def fields(cls):
        return cls.Cls.__table__.columns.keys()
    
    @classmethod
    def get_unique_fields(cls):
        for column_name, column in cls.Cls.__table__.columns.items():
            if column.unique:
                yield column_name
                
    @classmethod
    def get_required_fields(cls):
        for column_name, column in cls.Cls.__table__.columns.items():
            if not(column.default or column.server_default or 'id' in column_name.lower() or column.nullable):
                yield column_name
    
    @classmethod
    def distinct(cls, items, key):
        key = itemgetter(key)
        items = sorted(items, key=key)
        return [next(v) for _, v in groupby(items, key=key)]
    
    @classmethod
    def _pagination_to_dict(cls, pagination, include:Optional[list]=None, exclude:Optional[list]=None, 
                            time_format:str='%Y-%m-%d %H:%M:%S'):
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
                obj['items'].append({k: cls._get_values(ins, k, time_format) for k in include})
        elif exclude:
            obj['items'] = []
            for ins in pagination.items:
                obj['items'].append({k: cls._get_values(ins, k, time_format) for k in ins.to_dict() if k not in exclude})
        else:
            obj['items'] = [ins.to_dict() for ins in pagination.items]
        return obj
    
    @classmethod
    def _get_values(cls, ins, key, time_format='%Y-%m-%d %H:%M:%S'):
        try:
            if isinstance(v:=getattr(ins, key), datetime.datetime):
                return v.strftime(time_format)
            else:
                return v
        except AttributeError:
            return None
        
    @classmethod
    def gen_select_statement(cls, include, exclude, where, where_or, not_equal, select_in, not_in, like, compare, order, offset, limit, rst_mode):
        if include:
            fields = (getattr(cls.Cls, i) for i in include)
            stmt = select(*fields)
        elif exclude:
            fields = (getattr(cls.Cls, i) for i in cls.fields if i not in exclude)
            stmt = select(*fields)
        elif rst_mode=="count":
            stmt = select(func.count()).select_from(cls.Cls)
        else:
            fields = (getattr(cls.Cls, i) for i in cls.fields)
            stmt = select(cls.Cls)
            
        if where:
            condition = (getattr(cls.Cls, k) == v for k, v in where.items() if v != 'None')
            stmt = stmt.filter(*condition)
            condition = (getattr(cls.Cls, k) == None for k, v in where.items() if v == 'None')
            stmt = stmt.filter(*condition)
            
        if where_or:
            condition = or_(getattr(cls.Cls, k) == v for k, v in where_or.items() if v != 'None')
            stmt = stmt.filter(condition)
            condition = or_(getattr(cls.Cls, k) == None for k, v in where_or.items() if v == 'None')
            stmt = stmt.filter(condition)
            
        if not_equal:
            condition = (getattr(cls.Cls, k) != v for k, v in not_equal.items() if v != 'None')
            stmt = stmt.filter(*condition)
            condition = (getattr(cls.Cls, k) != None for k, v in not_equal.items() if v == 'None')
            stmt = stmt.filter(*condition)
            
        if select_in:
            condition = (getattr(cls.Cls, k).in_(v) for k, v in select_in.items())
            stmt = stmt.filter(*condition)
            
        if not_in:
            condition = (~getattr(cls.Cls, k).in_(v) for k, v in not_in.items())
            stmt = stmt.filter(*condition)
            
        if like:
            condition = (getattr(cls.Cls, k).like(v) for k, v in like.items())
            stmt = stmt.filter(*condition)
            
        if order:
            for k, v in order.items():
                assert v in ['asc', 'desc']
                if v == 'desc':
                    stmt = stmt.order_by(desc(getattr(cls.Cls, k)))
                else:
                    stmt = stmt.order_by(getattr(cls.Cls, k))
                    
        if compare:
            condition = []
            for k, v in compare.items():
                for operator, value in v.items():
                    if operator == '>':
                        condition.append(getattr(cls.Cls, k) > value)
                    elif operator == '<':
                        condition.append(getattr(cls.Cls, k) < value)
                    elif operator == '>=':
                        condition.append(getattr(cls.Cls, k) >= value)
                    elif operator == '<=':
                        condition.append(getattr(cls.Cls, k) <= value)
            stmt = stmt.filter(*condition)
            
        if offset:
            stmt = stmt.offset(offset)
            
        if limit:
            stmt = stmt.limit(limit)
            
        return stmt
    
    @classmethod
    def gen_ud_statement(cls, mode, target, where, where_or, not_equal, select_in, not_in, like, compare):
        assert mode in ['update', 'delete']
        if mode == 'update':
            stmt = cls.Cls.__table__.update()
        else:
            stmt = cls.Cls.__table__.delete()
            
        if where:
            condition = (getattr(cls.Cls, k) == v for k, v in where.items() if v != 'None')
            stmt = stmt.where(*condition)
            condition = (getattr(cls.Cls, k) == None for k, v in where.items() if v == 'None')
            stmt = stmt.where(*condition)
            
        if where_or:
            condition = or_(getattr(cls.Cls, k) == v for k, v in where_or.items() if v != 'None')
            stmt = stmt.where(condition)
            condition = or_(getattr(cls.Cls, k) == None for k, v in where_or.items() if v == 'None')
            stmt = stmt.where(condition)
            
        if not_equal:
            condition = (getattr(cls.Cls, k) != v for k, v in not_equal.items() if v != 'None')
            stmt = stmt.where(*condition)
            condition = (getattr(cls.Cls, k) != None for k, v in not_equal.items() if v == 'None')
            stmt = stmt.where(*condition)
            
        if select_in:
            condition = (getattr(cls.Cls, k).in_(v) for k, v in select_in.items())
            stmt = stmt.where(*condition)
            
        if not_in:
            condition = (~getattr(cls.Cls, k).in_(v) for k, v in not_in.items())
            stmt = stmt.where(*condition)
            
        if like:
            condition = (getattr(cls.Cls, k).like(v) for k, v in like.items())
            stmt = stmt.where(*condition)
                    
        if compare:
            condition = []
            for k, v in compare.items():
                for operator, value in v.items():
                    if operator == '>':
                        condition.append(getattr(cls.Cls, k) > value)
                    elif operator == '<':
                        condition.append(getattr(cls.Cls, k) < value)
                    elif operator == '>=':
                        condition.append(getattr(cls.Cls, k) >= value)
                    elif operator == '<=':
                        condition.append(getattr(cls.Cls, k) <= value)
            stmt = stmt.where(*condition)
        
        if mode == 'update':
            return stmt.values(target)
        else:
            return stmt
        
        
class Pagination(object):
    def __init__(self, page, per_page, total, items):
        #: the current page number (1 indexed)
        self.page = page
        #: the number of items to be displayed on a page.
        self.per_page = per_page
        #: the total number of items matching the query
        self.total = total
        #: the items for the current page
        self.items = items
        
    @property
    def pages(self):
        """The total number of pages"""
        if self.per_page == 0:
            pages = 0
        else:
            pages = int(ceil(self.total / float(self.per_page)))
        return pages

    @property
    def prev_num(self):
        """Number of the previous page."""
        if not self.has_prev:
            return None
        return self.page - 1

    @property
    def has_prev(self):
        """True if a previous page exists"""
        return self.page > 1

    @property
    def has_next(self):
        """True if a next page exists."""
        return self.page < self.pages

    @property
    def next_num(self):
        """Number of the next page"""
        if not self.has_next:
            return None
        return self.page + 1
        