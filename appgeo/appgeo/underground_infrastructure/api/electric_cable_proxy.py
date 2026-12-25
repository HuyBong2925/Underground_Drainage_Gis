"""Endpoint CRUD tài sản Cáp điện ngầm (ELECTRIC_CABLE) — sinh từ
_proxy_factory.py, cùng shape với proxy.py (DRAINAGE)/water_supply_proxy.py
(WATER_SUPPLY) nhưng không copy tay: get_electric_cable_assets,
create_electric_cable_asset, v.v.
"""
from appgeo.underground_infrastructure.api._proxy_factory import build_asset_proxy_endpoints

globals().update(build_asset_proxy_endpoints("ELECTRIC_CABLE", "electric_cable"))
