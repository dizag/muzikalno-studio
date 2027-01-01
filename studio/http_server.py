"""HTTPS сървърът: страниците, входът и предаването на заявките. Не знае какво прави всяка част."""
import json
import mimetypes
import re
import ssl
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from errors import Bad
from states import RUNNING
from web import Sound

STATIC = Path(__file__).parent / "static"
PAGES = {"/": "index.html", "/karaoke": "karaoke.html", "/mikser": "mikser.html",
         **{f"/{p.name}": p.name for p in STATIC.iterdir() if p.suffix in (".js", ".css")}}
MAX_DRAIN, MAX_JSON = 1_000_000_000, 100_000
CSP = "default-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 60

    # --- заявки ---
    def do_GET(self):
        self._answer(self._get)

    def do_POST(self):
        self._answer(self._post)

    def do_DELETE(self):
        self._answer(self._delete)

    def _get(self):
        if self.path in PAGES:
            return self._file(STATIC / PAGES[self.path])
        self._guard()
        file = self.app.router.file(self.path)
        return self._file(self.app.store.path(*file)) if file else self._act()

    def _post(self):
        if self.path == "/api/vhod":
            return self._enter()
        self._guard()
        self._act()

    def _delete(self):
        self._guard()
        kind, id = self.app.router.removal(self.path)
        if self.app.store.get(kind, id).get("status") == RUNNING:
            raise Bad("Тази песен се обработва в момента")
        self.app.store.remove(kind, id)
        self._json({})

    def _enter(self):
        cookie = self.app.access.enter(self.client_address[0], self.body_json().get("code", ""))
        if not cookie:
            raise Bad("Кодът не е верен")
        self._json({}, cookie=cookie)

    def _act(self):
        """Заявките на отделните части."""
        action, found = self.app.router.action(self.command, self.path)
        reply = action(self, *found)
        self._bytes(reply.data, reply.kind) if isinstance(reply, Sound) else self._json(reply)

    # --- общо ---
    @property
    def app(self):
        return self.server.app

    def _answer(self, action):
        size = self.headers.get("Content-Length") or "0"
        self.unread = int(size) if size.isdecimal() else 0
        try:
            if not self.app.access.home(self.client_address[0]):
                return self._json({"error": "Само от домашната мрежа"}, 403)
            # Чужда страница не може да прати това заглавие без разрешение от сървъра.
            if self.command != "GET" and self.headers.get("X-Studio") != "1":
                self.close_connection = True
                return self._json({"error": "Отказано"}, 403)
            action()
        except Bad as e:
            self._json({"error": str(e)}, 400)
        except LookupError:
            self._json({"error": "Няма такова нещо"}, 404)
        except PermissionError as e:
            self.close_connection = True
            locked = not e.args
            self._json({"error": "Твърде много опити. Почакай пет минути" if locked else "Въведи кода"}, 429 if locked else 401)
        except (ConnectionError, TimeoutError, ssl.SSLError):
            self.close_connection = True

    def _guard(self):
        if not self.app.access.known(self.headers.get("Cookie")):
            raise PermissionError("code")

    def body(self, limit):
        size = self.unread
        if not 0 < size <= limit:
            raise Bad("Файлът е празен или твърде голям")
        self.unread = 0
        return self.rfile.read(size)

    def _drain(self):
        """Отказана заявка се дочита и изхвърля, иначе браузърът вижда прекъсната връзка вместо причината."""
        if self.unread > MAX_DRAIN:
            self.close_connection = True
            self.unread = 0
        while self.unread:
            piece = self.rfile.read(min(self.unread, 1 << 20))
            self.unread = self.unread - len(piece) if piece else 0

    def body_json(self):
        try:
            data = json.loads(self.body(MAX_JSON))
        except ValueError:
            raise Bad("Неразбираема заявка")
        if not isinstance(data, dict):
            raise Bad("Неразбираема заявка")
        return data

    def _json(self, data, status=200, cookie=None):
        self._drain()
        self._send(status, json.dumps(data, ensure_ascii=False).encode(), "application/json; charset=utf-8",
                   {"Set-Cookie": cookie} if cookie else {})

    def _file(self, path):
        if not path.exists():
            raise KeyError(path)
        kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        if kind.startswith("text/"):
            kind += "; charset=utf-8"
        self._bytes(path.read_bytes(), kind)

    def _bytes(self, data, kind):
        size = len(data)
        # Safari пуска звук само от сървър, който отговаря на части.
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if m and (m[1] or m[2]):
            a = int(m[1]) if m[1] else max(0, size - int(m[2]))
            b = min(size - 1, int(m[2])) if m[1] and m[2] else size - 1
            if a > b:
                return self._send(416, b"", kind, {"Content-Range": f"bytes */{size}"})
            return self._send(206, data[a:b + 1], kind, {"Content-Range": f"bytes {a}-{b}/{size}"})
        self._send(200, data, kind)

    def _send(self, status, data, kind, extra=()):
        self.send_response(status)
        for k, v in {"Content-Type": kind, "Content-Length": len(data), "Accept-Ranges": "bytes", "Cache-Control": "no-store",
                     "Content-Security-Policy": CSP, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                     **dict(extra)}.items():
            self.send_header(k, str(v))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, app, tls):
        super().__init__(address, Handler)
        self.app, self.tls = app, tls

    def finish_request(self, request, client):
        # Ръкостискането е в нишката на клиента, за да не спира останалите.
        request.settimeout(15)
        with self.tls.wrap_socket(request, server_side=True) as secure:
            super().finish_request(secure, client)

    def handle_error(self, request, client):
        if not isinstance(sys.exc_info()[1], (OSError, ssl.SSLError)):
            super().handle_error(request, client)
