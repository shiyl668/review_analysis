from datetime import datetime
import json
import asyncio
from asyncio.queues import Queue
from typing import List

from fastapi import APIRouter, WebSocket, Depends
from aiomqsrv.server import make_server, run_server
from aiomqsrv.client import make_client
from loguru import logger
from starlette.websockets import WebSocketDisconnect
from collections import Counter
from typing import List, Dict, Tuple
from core.deps import get_current_user, hasRole
from DAO.DAO import AsnHeaderDAO, KmzyResultDAO
from core.initial import cfg
from kmzy_web.models.orm.models import AsnHeader, KmzyResult
from kmzy_web.routers.asn import create_lpn, push_asn_to_wms

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.evt_queue = Queue()
        self.results = None
        self.current_uuid = ''
        
    async def start_server(self):
        server = make_server(
            conn = "amqp://guest:guest@127.0.0.1:5672/",
            event_routing_keys= cfg.evt_q.web
        )
        await run_server(server, block=False)
        server.register_event_handler('finish', self.put_event)
        server.register_event_handler('detect', self.put_event)
        server.register_event_handler('ws', self.put_event)
        server.register_event_handler('stitch', self.put_event)
        server.register_event_handler('get_recognition_result', self.put_event)

        client = make_client()
        self.controller_pubber = client.get_pubber(cfg.evt_q.controller)

            
    async def put_event(self, evt_type, evt_data):
        await self.evt_queue.put((evt_type, evt_data))
        
    async def loop_process_event(self):
        while True:
            # try:
                evt_type, evt_data = await self.evt_queue.get()
                logger.info(f"recv event {evt_type}: {evt_data}")
                data = {
                    'type': evt_type,
					'data': evt_data
                }
                if evt_type == 'get_recognition_result':
                    if evt_data['goods_id']:
                        uuid = evt_data['goods_id']
                        self.current_uuid = uuid
                        if evt_data['recognition_results']:
                            recognition_results = evt_data['recognition_results']
                            result_num = len(recognition_results)
                            if evt_data['goods_id'] != self.current_uuid:
                                self.current_uuid = evt_data['goods_id']
                            
                            if asn_head := AsnHeaderDAO.select(where={'uuid': uuid}):
                                asn_head = asn_head[0]
                                asn_head_dict = asn_head.to_dict()
                            else:
                                logger.warning(f"ASN head not found for goods_id: {uuid}")
                                continue

                            with KmzyResultDAO.DBSession() as session:
                                # 当前 session 重新绑定 header
                                db_header = session.query(AsnHeader).get(asn_head.id)
                                
                                for result in recognition_results:
                                    data = KmzyResult(
                                        asn_id=db_header.id,
                                        name=result['name'],
                                        barcode=result['barcode_text'],
                                        batch_no=result['batch_no'],
                                        product_scale=result['spec'],
                                        bbox = result["bbox"],
                                        camera=result['camera'],
                                        status=1 if result['status'] == 'correct' else 0,
                                        error_reason=result.get('error', ''),
                                        imgs=result['img_path'],
                                        deg=result['deg']

                                    )
                                    session.add(data)
                                    db_header.results.append(data)
                                session.commit()

                                num_right = False
                                status_right = False
                                lpn_right = False
                                # 未识别到的数据当作空数据插入，供修改
                                if result_num == asn_head.cargo_num:
                                    num_right = True
                                else:
                                    for i in range(asn_head.cargo_num - result_num):
                                        KmzyResultDAO.insert_one(**{"asn_id":db_header.id,"name":'', "barcode": '', 'error_reason': "未识别到信息", "status": 2})
                                    num_right = False

                                results = KmzyResultDAO.select(where={"asn_id": db_header.id})
                                
                                procude_info, count = self.find_most_common_product(recognition_results)
                                AsnHeaderDAO.update(where={"uuid": uuid}, target={"scan_num": result_num, "asn_reference2": procude_info["batch_no"]})
                                for r in results:
                                    if r.status == 0:
                                        status_right = False
                                        break
                                else:
                                    status_right = True
                                    lpn = create_lpn(uuid=self.current_uuid)
                                    if "data" in lpn:
                                        lpn = lpn["data"]["lpn"]
                                    # 推送智算系统
                                    logger.info(f"status_right:{status_right}, num_right:{num_right}, lpn_right{lpn_right}")
                                    result = await push_asn_to_wms(self.current_uuid, lpn)
                                    if result["baseflag"] == "S":
                                        lpn_right = True
                                    else:
                                        if result["lpn"] == "repeate":
                                            lpn_right = False
                                            await self.broadcast(json.dumps({"type": "lpn", "data":lpn, "status": 1, "message":"Lpn码重复，请确认"}))
                                        else:
                                            await self.broadcast(json.dumps({"type": "wms_error", "status": 1, "message":result.get("msg", '')}))
                                    # await self.controller_pubber("exc_completed_generate_lpn", lpn)
                                logger.info(f"status_right:{status_right}, num_right:{num_right}, lpn_right{lpn_right}")
                                
                                if num_right and status_right and lpn_right:
                                    AsnHeaderDAO.update(where={"uuid": uuid}, target={"status": True, "scan_num": result_num, "lpn": lpn, 
                                                        "progress": 3, "asn_name": procude_info["name"],})
                                else:

                                    AsnHeaderDAO.update(where={"uuid": uuid}, target={"status": False, "scan_num": result_num, "progress": 2, 
                                            "asn_name": procude_info["name"], })
                        else:
                            results= []
                            procude_info = {}
                            AsnHeaderDAO.update(where={"uuid": uuid}, target={"progress": 0})
                        # 出 session 后广播 dict
                        asn_head_dict = AsnHeaderDAO.select(where={'uuid': uuid})[0].to_dict()
                        results = [r.to_dict() for r in results]
                        asn_head_dict["kmzy_results"] = self.sort_and_reset_id(results)
                        asn_head_dict["procude_info"] = procude_info
                        
                        self.results = json.dumps(asn_head_dict, default=str)
                        print(self.results)
                        await self.broadcast(json.dumps({"type": "results", "data":self.results}))
                    else:
                        logger.warning("goods_id is missing in evt_data")
                            

            # except Exception as e:
            #     print(e)
            #     continue
    
    def sort_and_reset_id(self, data: list[dict]) -> list[dict]:
        def parse_time(t):
            if isinstance(t, datetime):
                return t
            return datetime.strptime(t, "%Y-%m-%d %H:%M:%S")

        # 1️⃣ 排序
        sorted_data = sorted(
            data,
            key=lambda x: (
                x.get("status") == 1,
                parse_time(x["create_time"])
            ),
            reverse=False
        )

        # 2️⃣ 重新赋值 id（从 1 开始）
        for idx, item in enumerate(sorted_data, start=1):
            item["index"] = idx

        return sorted_data

    def find_most_common_product(self, items: List[Dict]) -> Tuple[Dict, int]:
        """
        查找 batch_no + name + spec 组合出现频率最高的结果
        返回：({name, batch_no, spec}, count)
        """
        counter = Counter()

        for item in items:
            key = (
                item.get("batch_no"),
                item.get("name"),
                item.get("spec")
            )
            counter[key] += 1

        if not counter:
            return {}, 0

        (batch_no, name, spec), count = counter.most_common(1)[0]

        return {
            "batch_no": batch_no,
            "name": name,
            "spec": spec
        }, count

    async def listen_ws_input(self, websocket: WebSocket):
        while True:
            try:
                data = await websocket.receive_text()
                if data == 'refresh':
                    logger.info("接收到 refresh 指令，广播刷新事件")
                    self.results = None
                if data == 'get_results':
                    # await self.send_personal_message(json.dumps("asdadasd"), websocket)
                    # await self.send_personal_message(json.dumps("231313123"), websocket)
                    # await self.send_personal_message(json.dumps("asw13123313dadasd"), websocket)
                    logger.info("get_results received")
                    if self.current_uuid:
                        logger.info(f"current_uuid {self.current_uuid}")
                        asn_head = AsnHeaderDAO.select(where={'uuid': self.current_uuid})[0]
                        asn_head = asn_head.to_dict()
                        results = [r.to_dict() for r in KmzyResultDAO.select(where={'asn_id': asn_head["id"]})]
                        asn_head["kmzy_results"] = self.sort_and_reset_id(results)
                        self.results = json.dumps(asn_head, default=str)
                        logger.info(self.results)
                        await self.send_personal_message(json.dumps({"type": "results","data":self.results}), websocket)

                if data == 'procude_info':
                    procude_info = {
                        "batch_no": "ABCDEF",
                        "name": "六味地黄丸",
                        "spec": "666*888*999"
                    }
                    await self.send_personal_message(json.dumps({"type": "procude_info","data":procude_info}), websocket)
            except (WebSocketDisconnect, TypeError, KeyboardInterrupt): # Network exception will raise a TypeError in "receive_text"
                self.disconnect(websocket)
                break

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def send_personal_message(self, message: str, websocket: WebSocket):
        await websocket.send_text(message)

    async def broadcast(self, message: str):
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except RuntimeError:
                self.disconnect(connection)
                return await self.broadcast(message)
            

router = APIRouter(
    # prefix='/ws',
    tags=['ws']
)

managers = []

@router.on_event('startup')
async def startup():
    manager = ConnectionManager()
    await manager.start_server()
    asyncio.create_task(manager.loop_process_event())
    managers.append(manager)


@router.websocket('/ws')
# @router.websocket('/ws', dependencies=[Depends(get_current_user)])    # only py311 env
async def websocket_endpoint(websocket: WebSocket):
    manager = managers[0]
    await manager.connect(websocket)
    
    loop = asyncio.get_event_loop()
    await loop.create_task(manager.listen_ws_input(websocket))
    