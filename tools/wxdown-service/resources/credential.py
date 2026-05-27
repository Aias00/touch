import mitmproxy.http
import mitmproxy.ctx
import json
from urllib.parse import urlparse, parse_qs
import time
from typing import Optional
from bs4 import BeautifulSoup

REQUIRED_QUERY_KEYS = ('__biz', 'uin', 'key', 'pass_ticket')


def extract_query_fields(url: str):
    parsed_url = urlparse(url)
    query_params = parse_qs(parsed_url.query)
    return {
        '__biz': query_params.get('__biz', [None])[0],
        'uin': query_params.get('uin', [None])[0],
        'key': query_params.get('key', [None])[0],
        'pass_ticket': query_params.get('pass_ticket', [None])[0],
        'appmsg_token': query_params.get('appmsg_token', [None])[0],
    }


def has_required_fields(fields):
    return all(fields.get(key) for key in REQUIRED_QUERY_KEYS)


def normalize_cookie_header(cookie_header: str, appmsg_token: Optional[str] = None):
    if not cookie_header:
        return None

    normalized = []
    seen = set()
    for chunk in cookie_header.split(';'):
        cookie = chunk.strip()
        if not cookie or '=' not in cookie:
            continue
        name = cookie.split('=', 1)[0].strip()
        if name in seen:
            continue
        seen.add(name)
        normalized.append(f'{cookie}; Path=/')

    if appmsg_token and 'appmsg_token' not in seen:
        normalized.append(f'appmsg_token={appmsg_token}; Path=/')

    return ', '.join(normalized) if normalized else None


def should_capture(parsed_url, fields):
    if parsed_url.netloc != 'mp.weixin.qq.com':
        return False
    if parsed_url.path == '/s' and fields.get('__biz'):
        return True
    if parsed_url.path == '/mp/jsmonitor' and has_required_fields(fields):
        return True
    return False


class ExtractWxCredentials:
    def __init__(self):
        self.cookies = {}

    def load(self, loader):
        loader.add_option(
            name="credentials",
            typespec=Optional[str],
            default=None,
            help="指定 Credentials.json 文件路径",
        )

    def running(self):
        # mitmproxy 在同进程内重启（mitm.py 的 while True）时，本类会重新实例化，
        # self.cookies 为空；此时第一次写入会用空字典覆盖磁盘上累计的历史凭证。
        # 在服务就绪后把已有文件读回内存，避免数据丢失。
        path = mitmproxy.ctx.options.credentials
        if not path:
            return
        try:
            with open(path, 'r', encoding='utf-8') as f:
                content = f.read()
            if not content:
                return
            for item in json.loads(content):
                biz = item.get('biz')
                if biz:
                    self.cookies[biz] = item
        except FileNotFoundError:
            pass
        except Exception as e:
            print(f"加载已有 credentials.json 失败: {e}")

    def response(self, flow: mitmproxy.http.HTTPFlow):
        # 兼容文章页直出 (/s?__biz=...) 和桌面微信上报链路 (/mp/jsmonitor?...__biz=...)
        parsed_url = urlparse(flow.request.url)
        fields = extract_query_fields(flow.request.url)
        if not should_capture(parsed_url, fields):
            return

        biz = fields['__biz']

        # 优先使用服务端下发的 Set-Cookie；桌面微信的 jsmonitor 请求通常没有这类响应头，
        # 所以回退到请求里的 Cookie 头并补回 appmsg_token，供下游继续复用现有解析逻辑。
        set_cookie_header = flow.response.headers.get("Set-Cookie")
        if not set_cookie_header:
            set_cookie_header = normalize_cookie_header(
                flow.request.headers.get('Cookie', ''),
                fields.get('appmsg_token')
            )
        if not set_cookie_header:
            return

        # 提取 HTML 中的信息，仅文章页响应里才会有；jsmonitor 链路则保留已缓存的名称/头像。
        name = None
        avatar = None
        if flow.response.content:
            try:
                soup = BeautifulSoup(flow.response.content, 'html.parser')
                name_tag = soup.css.select_one('.wx_follow_nickname')
                avatar_tag = soup.css.select_one('.wx_follow_avatar > img.wx_follow_avatar_pic')
                if name_tag:
                    name = name_tag.get_text(strip=True)
                if avatar_tag:
                    avatar = avatar_tag['src']
            except Exception as e:
                print(f"Error parsing HTML: {e}")

        previous = self.cookies.get(biz, {})
        self.cookies[biz] = {
            "biz": biz,
            "uin": fields['uin'],
            "key": fields['key'],
            "pass_ticket": fields['pass_ticket'],
            "name": name or previous.get('name'),
            "avatar": avatar or previous.get('avatar'),
            "url": flow.request.url,
            "set_cookie": set_cookie_header,
            "timestamp": int(time.time() * 1000),
        }

        # 将 cookies 数据保存到文件中
        if mitmproxy.ctx.options.credentials:
            with open(mitmproxy.ctx.options.credentials, "w", encoding="utf-8") as file:
                json.dump(list(self.cookies.values()), file, indent=4, ensure_ascii=False)

addons = [
    ExtractWxCredentials(),
]
