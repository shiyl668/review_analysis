from typing import List, Optional, Any

from sqlmodel import Field, SQLModel


class KeyValuePair(SQLModel):
    config_id: Optional[str] = '0'
    key: str = 'mysql.mysql_host'
    value: Any = '127.0.0.1'
    
    
class ConfigUpdate(SQLModel):
    update_info: List[KeyValuePair]
    
    
'''
configuration management
Tip:
    not support: change field_name(title) with API
'''
class ConfigMysql(SQLModel):
    mysql_host: str = Field(default="127.0.0.1", title="主机IP")
    mysql_port: int = Field(default=3306, title="端口号")
    mysql_user: str = Field(default="root", title="用户名")
    mysql_passwd: str = Field(default="qingtong", title="密码")
    mysql_db: str = Field(default="DB", title="数据库")
    
class Config(SQLModel):
    DESCRIPTION: str = 'config'
    
    suitability: float = Field(default=1.0, title="匹配度")
    mysql: ConfigMysql = Field(ConfigMysql(), title='数据库配置')
    