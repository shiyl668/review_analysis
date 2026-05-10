import toml
from omegaconf import OmegaConf

DEFAULT_CONFIG_PATH = 'config/config.toml'

def read_config(config_path):
    with open(config_path, "r") as cfg_fp:
        cfg = toml.load(cfg_fp)
    return OmegaConf.create(cfg)