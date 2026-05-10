import toml
from omegaconf import OmegaConf
from omegaconf.dictconfig import DictConfig
from fastapi import APIRouter, Depends

from core.deps import get_current_user, hasRole
from utils.common import generate_resp, check_rpc_connect, get_pubber
from models.pydantic.config_scheme import SQLModel, Config, KeyValuePair, ConfigUpdate
from core.initial import cfg

router = APIRouter(
    prefix='/api/config',
    tags=['config']
)

pubbers = list(get_pubber(
    routing_key=[
        cfg.evt_q.hik,
        cfg.evt_q.DH,
    ]))

(pubber_hik, pubber_DH) = pubbers


@router.get('/get')
def get_config():
    cf_path = cfg.dyncmic.config_file_path
    _cfg = read_whole_config(cf_path)
    _cfg = map_to_schema(_cfg, Config)
    write_toml(cf_path, _cfg)
    return generate_resp(data=getattr(_cfg, str(_cfg.using_config_id)), fields=_cfg.field)


@router.post('/insert')
def insert_configid():
    cf_path = cfg.dyncmic.config_file_path
    _cfg = read_whole_config(cf_path)
    new_config_id = _cfg.next_config_id
    _cfg[str(new_config_id)] = DictConfig(Config().dict())
    _cfg.next_config_id += 1
    _cfg = map_to_schema(_cfg, Config)
    write_toml(cf_path, _cfg)
    return generate_resp(message="success", result=OmegaConf.to_container(_cfg))


@router.put('/update')
def update_config(cu: ConfigUpdate):
    cf_path = cfg.dyncmic.config_file_path
    _cfg = read_whole_config(cf_path)
    for i in cu.update_info:
        cmd = f'_cfg["{_cfg.using_config_id}"].{i.key} = i.value'
        exec(cmd)
    _cfg = map_to_schema(_cfg, Config)
    write_toml(cf_path, _cfg)
    return generate_resp(message="success", result=OmegaConf.to_container(_cfg))


@router.put('/toggle/{config_id}')
def toggle_configid(config_id):
    cf_path = cfg.dyncmic.config_file_path
    _cfg = read_whole_config(cf_path)
    if getattr(_cfg, config_id, None) is None:
        return generate_resp(code=-1, message="config_id not found")
    else:
        _cfg.using_config_id = int(config_id)
        _cfg = map_to_schema(_cfg, Config)
        write_toml(cf_path, _cfg)
        return generate_resp(message="success", result=getattr(_cfg, str(_cfg.using_config_id)))


@router.delete('/delete/{config_id}')
def delete_config(config_id):
    cf_path = cfg.dyncmic.config_file_path
    _cfg = read_whole_config(cf_path)
    if str(_cfg.using_config_id) == str(config_id):
        return generate_resp(code=-1, message="config_id is in use")
    else:
        del _cfg[config_id]
        _cfg = map_to_schema(_cfg, Config)
        write_toml(cf_path, _cfg)
        return generate_resp(message="success", result=OmegaConf.to_container(_cfg))
    
    
def read_config(path):
    with open(path, "r", encoding="utf-8") as cfg_fp:
        _cfg = OmegaConf.create(toml.load(cfg_fp))
    return getattr(_cfg, str(_cfg.using_config_id))

def read_whole_config(path):
    with open(path, "r", encoding="utf-8") as cfg_fp:
        _cfg = OmegaConf.create(toml.load(cfg_fp))
    return _cfg

def write_toml(path, content: DictConfig):
    content = OmegaConf.to_container(content)
    with open(path, 'w', encoding="utf-8") as f:
        f.write(toml.dumps(content))

def map_to_schema(dconfig: DictConfig, config_Cls):
    # map
    for key in dconfig.keys():
        if key in ['using_config_id', 'next_config_id', 'field']:
            continue
        _cfg = getattr(dconfig, key)
        _cfg.update(config_Cls(**OmegaConf.to_container(_cfg)).dict())
    
    # proc fields
    field_info = {'field': {}}
    get_field_info(field_info, config_Cls, extra=[])
    dconfig.update(field_info)
    
    return dconfig

def get_field_info(field_info, config_Cls, extra=[]):
    print(config_Cls.__fields__)
    for k, v in config_Cls.__fields__.items():
        if issubclass(v.type_, SQLModel):
            extra.append(k)
            get_field_info(field_info, v.type_, extra)
        else:
            field_info['field']['.'.join([*extra, k])] = v.field_info.title