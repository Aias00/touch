import json
import multiprocessing
import platform
import queue
import re
import ssl
import sys
import threading
import time
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path

import websockets
from watchdog.events import FileSystemEventHandler
from watchdog.observers import Observer
from websockets.sync.server import serve, ServerConnection

import cert
import utils
from logger import logger

# Credentials.json 文件位置
SRC_PATH = Path.absolute(Path(__file__)).parent
CREDENTIALS_DIR = SRC_PATH / 'resources' / 'data'
CREDENTIALS_JSON_PATH = CREDENTIALS_DIR / 'credentials.json'
CREDENTIALS_JSON_FILE = str(CREDENTIALS_JSON_PATH)
WSS_CERT_PATH = CREDENTIALS_DIR / 'wss-cert.pem'
WSS_KEY_PATH = CREDENTIALS_DIR / 'wss-key.pem'


# 保存所有连接的 websocket 客户端；所有访问都要拿 ws_clients_lock
ws_clients: set[ServerConnection] = set()
ws_clients_lock = threading.Lock()
# 串行化 notify_clients，避免 notify_daemon 与 watchdog 事件并发推送
notify_lock = threading.Lock()
remote_reporter_lock = threading.Lock()
active_remote_reporter = None


class RemotePairingReporter:
    def __init__(self, saas_base_url: str, pairing_id: str, pairing_token: str):
        self.saas_base_url = saas_base_url.rstrip('/')
        self.pairing_id = pairing_id
        self.pairing_token = pairing_token
        self.device_id = platform.node() or 'wxdown-service'
        self.helper_version = utils.get_version()
        self.attached = False
        self.last_payload_hash = ''

    def _post_json(self, path: str, payload: dict):
        url = f'{self.saas_base_url}{path}'
        request = urllib.request.Request(
            url,
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'},
            method='POST',
        )
        with urllib.request.urlopen(request, timeout=10) as response:
            return json.loads(response.read().decode('utf-8'))

    def attach(self):
        if self.attached:
            return

        result = self._post_json(
            f'/api/wechat-export/helper/pairings/{self.pairing_id}/attach',
            {
                'pairingToken': self.pairing_token,
                'deviceId': self.device_id,
                'helperVersion': self.helper_version,
                'helperMeta': {
                    'platform': platform.platform(),
                },
            },
        )
        if result.get('code') != 0:
            raise RuntimeError(result.get('message') or 'helper attach failed')
        self.attached = True

    def push(self, captures: list[dict]):
        payload_hash = json.dumps(captures, ensure_ascii=False, sort_keys=True)
        if payload_hash == self.last_payload_hash:
            return

        self.attach()
        result = self._post_json(
            f'/api/wechat-export/helper/pairings/{self.pairing_id}/captures',
            {
                'pairingToken': self.pairing_token,
                'deviceId': self.device_id,
                'helperVersion': self.helper_version,
                'helperMeta': {
                    'platform': platform.platform(),
                },
                'captures': captures,
            },
        )
        if result.get('code') != 0:
            raise RuntimeError(result.get('message') or 'helper capture upload failed')
        self.last_payload_hash = payload_hash


def set_active_remote_reporter(reporter: RemotePairingReporter | None):
    global active_remote_reporter
    with remote_reporter_lock:
        active_remote_reporter = reporter


def get_active_remote_reporter():
    with remote_reporter_lock:
        return active_remote_reporter

# 处理 websocket 连接
def connect_handler(client: ServerConnection):
    with ws_clients_lock:
        ws_clients.add(client)
        size = len(ws_clients)
    logger.debug(f"当前连接客户端数: {size}")
    try:
        for message in client:
            handled = False
            try:
                payload = json.loads(message)
                if payload.get('type') == 'attach_pairing':
                    reporter = RemotePairingReporter(
                        payload.get('saasBaseUrl', ''),
                        payload.get('pairingId', ''),
                        payload.get('pairingToken', ''),
                    )
                    set_active_remote_reporter(reporter)
                    reporter.attach()
                    notify_clients()
                    client.send(json.dumps({
                        'type': 'attach_pairing_ack',
                        'ok': True,
                    }))
                    handled = True
            except Exception as e:
                logger.debug(f"ws control message parse failed: {e}")

            if not handled:
                client.send(message)
    except Exception as e:
        logger.debug(f"ws client exited: {e}")
    finally:
        with ws_clients_lock:
            ws_clients.discard(client)
            size = len(ws_clients)
        logger.debug(f"当前连接客户端数: {size}")


# 每5s通知一次
def notify_daemon(remote_reporter = None):
    while True:
        time.sleep(5)
        notify_clients(remote_reporter)
        with ws_clients_lock:
            size = len(ws_clients)
        print(f'clients:{size}')


# 通知所有客户端最新的 Credentials 数据
def notify_clients(remote_reporter = None):
    with notify_lock:
        try:
            with open(CREDENTIALS_JSON_FILE, 'r', encoding="utf-8") as file:
                data = file.read()
        except Exception as e:
            logger.error(f"Error reading file: {e}")
            return

        if len(data) == 0:
            return

        try:
            json_data = json.loads(data)
        except json.JSONDecodeError as e:
            # 写入侧非原子时可能读到半截 JSON；下一次文件变更会再触发，吞掉即可
            logger.debug(f"credentials.json 解析失败（可能正被写入）: {e}")
            return

        ts = int((datetime.now() - timedelta(minutes=30)).timestamp() * 1000)
        valid_data = [x for x in json_data if x['timestamp'] > ts]
        result = json.dumps(valid_data, indent=4)
        print(f'credentials:{len(valid_data)}')

        effective_remote_reporter = get_active_remote_reporter() or remote_reporter
        if effective_remote_reporter is not None and len(valid_data) > 0:
            try:
                effective_remote_reporter.push(valid_data)
            except Exception as e:
                logger.error(f"远程上报凭证失败: {e}")

        # 先复制快照再迭代；send 失败的客户端集中收集后再统一移除
        with ws_clients_lock:
            snapshot = list(ws_clients)
        dead = []
        for ws_client in snapshot:
            try:
                ws_client.send(result)
            except Exception:
                dead.append(ws_client)
        if dead:
            with ws_clients_lock:
                for c in dead:
                    ws_clients.discard(c)


class CredentialsFileHandler(FileSystemEventHandler):
    def __init__(self, filename, remote_reporter = None):
        self.filename = filename
        self.remote_reporter = remote_reporter
        logger.debug(f"开始监控文件: {filename}")

    def on_modified(self, event):
        logger.debug(f"on_modified: {event}")
        if event.src_path == self.filename:
            notify_clients(self.remote_reporter)


def watcher_process(
    port: str,
    output_queue: multiprocessing.Queue,
    saas_base_url: str = '',
    pairing_id: str = '',
    pairing_token: str = '',
):
    sys.stdout = sys.stderr = utils.Capture(output_queue)

    Path(CREDENTIALS_JSON_FILE).parent.mkdir(parents=True, exist_ok=True)
    Path(CREDENTIALS_JSON_FILE).touch()


    remote_reporter = None
    if saas_base_url and pairing_id and pairing_token:
        remote_reporter = RemotePairingReporter(
            saas_base_url,
            pairing_id,
            pairing_token,
        )
        set_active_remote_reporter(remote_reporter)

    event_handler = CredentialsFileHandler(CREDENTIALS_JSON_FILE, remote_reporter)
    observer = Observer()
    observer.schedule(event_handler, str(CREDENTIALS_DIR), recursive=True)

    # 用本机 mitmproxy CA 签发 wss 叶子证书；前端是 https 必须走 wss
    wss_paths = cert.ensure_wss_cert(WSS_CERT_PATH, WSS_KEY_PATH)
    if wss_paths is None:
        # mitmproxy CA 还没生成；用户稍后看到"未检测到证书"提示后装证书时 mitmproxy 才会创建 CA
        print("wss 证书启动失败: 未找到 ~/.mitmproxy/mitmproxy-ca.pem")
        logger.error("wss 证书无法生成：~/.mitmproxy/mitmproxy-ca.pem 不存在")
        return
    ssl_ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ssl_ctx.load_cert_chain(certfile=wss_paths[0], keyfile=wss_paths[1])

    try:
        observer.start()

        # 启动 websocket 服务
        logger.info(f"开始启动 websocket 服务")
        threading.Thread(
            target=notify_daemon,
            kwargs={'remote_reporter': remote_reporter},
            daemon=True
        ).start()

        with serve(connect_handler, "localhost", int(port), ssl=ssl_ctx) as server:
            port = server.socket.getsockname()[1]
            print(f"服务启动成功:{port}")
            logger.info(f"websocket 端口: {port}")
            logger.info(f"websocket 服务启动完毕")
            server.serve_forever()
    except OSError as e:
        # 端口占用等系统错误：务必写到 stdout，父进程才能从 queue 拿到并快速报错
        print(f"watcher启动失败: {e}")
        logger.error(f"watcher启动失败: {e}")
    except Exception as e:
        print(f"watcher启动失败: {e}")
        logger.error(f"watcher启动失败: {e}")
    finally:
        observer.stop()
        observer.join()
        logger.info(f"watcher process terminated")


def start(
    port: str,
    saas_base_url: str = '',
    pairing_id: str = '',
    pairing_token: str = '',
):
    watcher_output_queue = multiprocessing.Queue()
    process = multiprocessing.Process(
        target=watcher_process,
        args=(port, watcher_output_queue, saas_base_url, pairing_id, pairing_token,),
        daemon=True
    )
    process.start()

    start_time = time.time()
    ws_address = None
    error_line = None

    while time.time() - start_time < 10:
        try:
            line = watcher_output_queue.get(timeout=0.1)
            if "服务启动成功" in line:
                match = re.search(r':(\d+)', line)
                port = match.group(1)
                ws_address = f"wss://127.0.0.1:{port}"
                break
            elif ("address already in use" in line.lower()
                    or "watcher启动失败" in line
                    or "wss 证书启动失败" in line):
                error_line = line
                break
        except queue.Empty:
            pass

    return ws_address, watcher_output_queue, error_line
