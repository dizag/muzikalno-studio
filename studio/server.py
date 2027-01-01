"""Музикално студио: страница за домашната мрежа.

python server.py [--port 8443] [--data папка] [--proba]
"""
import argparse
import json
import mimetypes
import re
import ssl
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

import examples
import freemusic
import library
import lyrics
import samples
import sound
import sources
from access import Access, certificate
from catalogue import Catalogue
from describer import DescribeError
from jobs import Worker
from network import addresses
from pipeline import SongTask
from store import Store
from tracks import TrackTask
from web import Bad, Sound, text

HERE = Path(__file__).parent
PAGES = {"/": "index.html", "/karaoke": "karaoke.html", "/mikser": "mikser.html",
         **{f"/{p.name}": p.name for p in (HERE / "static").iterdir() if p.suffix in (".js", ".css")}}
PARTS = (library, freemusic, samples, examples)  # всяка част носи своите заявки, файлове и видове
FILES = "|".join((r"glasove/\w+/glas\.wav", r"pesni/\w+/pesen\.mp3", *(f for part in PARTS for f in part.FILES)))
KINDS = "|".join(("glasove", "pesni", *(k for part in PARTS for k in part.KINDS)))
MAX_DRAIN = 1_000_000_000
MAX_AUDIO, MAX_JSON, MAX_SOUND = 60_000_000, 100_000, 1000
CSP = "default-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"


def recording(raw, least):
    """Всякакъв запис от браузър -> wav. Отказва празно и твърде кратко."""
    try:
        audio = sound.decode(raw)
    except ValueError:
        raise Bad("Този файл не може да се прочете като звук")
    seconds = len(audio) / sound.SR
    if seconds < least:
        raise Bad(f"Записът е {seconds:.0f} секунди, трябват поне {least}")
    if sound.rms(audio) < 0.003:
        raise Bad("Почти нищо не се чува. Провери микрофона и опитай пак")
    return sound.encode(audio, "wav"), round(seconds, 1)


def order(data, store):
    voices = {v["id"] for v in store.all("glasove")}
    parts = []
    for part in data.get("parts") or []:
        if part.get("kind") not in lyrics.TAGS:
            raise Bad("Непозната част")
        who = [v for v in part.get("who") or [] if v in voices]
        parts.append({"kind": part["kind"], "text": text(part.get("text"), 1500, "Думите"), "who": who})
    if not 1 <= len(parts) <= 12:
        raise Bad("Песента има нужда от поне една част")
    if any(p["who"] for p in parts) and not all(p["who"] for p in parts):
        raise Bad("Избери кой пее във всяка част")
    if data.get("tempo") not in lyrics.BPM:
        raise Bad("Избери темпо")
    how = lyrics.STYLES.get(data.get("style")) or text(data.get("sound"), MAX_SOUND, "Описанието на музиката")
    words, _ = lyrics.compose(parts)
    if len(words) + len(lyrics.caption(how)) > 3900:
        raise Bad("Песента е твърде дълга. Махни малко думи")
    melody = data.get("melody") or None
    if melody:
        store.get("melodii", melody)
    return {"title": text(data.get("title"), 80, "Името на песента"), "sound": how, "tempo": data["tempo"],
            "parts": parts, "melody": melody, "status": "chaka", "step": "", "fraction": 0}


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
            return self._file(HERE / "static" / PAGES[self.path])
        self._guard()
        if self.path == "/api/state":
            return self._json({"voices": self.app.store.all("glasove"), "songs": self.app.store.all("pesni")[::-1]})
        m = re.fullmatch(f"/api/({FILES})", self.path)
        if not m:
            return self._extra()
        return self._file(self.app.store.path(*m[1].split("/")))

    def _post(self):
        if self.path == "/api/vhod":
            cookie = self.app.access.enter(self.client_address[0], self.body_json().get("code", ""))
            if not cookie:
                raise Bad("Кодът не е верен")
            return self._json({}, cookie=cookie)
        self._guard()
        store = self.app.store
        if self.path == "/api/glasove":
            name = text(unquote(self.headers.get("X-Name", "")), 30, "Името")
            wav, seconds = recording(self.body(MAX_AUDIO), 8)
            return self._json({"id": store.add("glasove", {"name": name, "seconds": seconds, "shift": 0}, {"glas.wav": wav})})
        if self.path == "/api/melodii":
            wav, seconds = recording(self.body(MAX_AUDIO), 4)
            return self._json({"id": store.add("melodii", {"seconds": seconds}, {"melodia.wav": wav})})
        if self.path == "/api/pesni":
            id = store.add("pesni", order(self.body_json(), store))
            self.app.worker.add("pesni", id)
            return self._json({"id": id})
        if self.path == "/api/opis":
            wish = text(self.body_json().get("text"), MAX_SOUND, "Описанието на музиката")
            try:
                return self._json({"sound": self.app.describer.describe(wish)})
            except DescribeError as error:
                raise Bad(str(error))
        m = re.fullmatch(r"/api/glasove/(\w+)", self.path)
        if m:
            shift = self.body_json().get("shift")
            if not isinstance(shift, int) or not -12 <= shift <= 12:
                raise Bad("Височината е между -12 и 12")
            store.change("glasove", m[1], shift=shift)
            return self._json({})
        self._extra()

    def _extra(self):
        """Заявките на другите страници."""
        for pattern, action in (route for part in PARTS for route in part.ROUTES.get(self.command, ())):
            m = re.fullmatch(pattern, self.path)
            if m:
                reply = action(self, *m.groups())
                return self._bytes(reply.data, reply.kind) if isinstance(reply, Sound) else self._json(reply)
        raise KeyError(self.path)

    def _delete(self):
        self._guard()
        m = re.fullmatch(f"/api/({KINDS})/(\\w+)", self.path)
        if not m:
            raise KeyError(self.path)
        if self.app.store.get(m[1], m[2]).get("status") == "raboti":
            raise Bad("Тази песен се обработва в момента")
        self.app.store.remove(m[1], m[2])
        self._json({})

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


class App:
    def __init__(self, folder, engine, listener, describer, catalogue=None):
        self.catalogue = catalogue
        self.store, self.access, self.describer = Store(folder), Access(folder), describer
        self.worker = Worker(self.store, {"pesni": SongTask(self.store, engine, listener), "parcheta": TrackTask(self.store, engine, listener)})


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=8443)
    p.add_argument("--data", default=HERE / "danni")
    p.add_argument("--proba", action="store_true", help="без модели, с тонове вместо песни")
    a = p.parse_args()
    if a.proba:
        sys.path.insert(0, str(HERE / "tests"))
        from fake import FakeEngine
        engine = listener = describer = FakeEngine(delay=1)
    else:
        from describer import Qwen
        from engine import AceMusic
        from listener import Whisper
        engine, listener, describer = AceMusic(), Whisper(), Qwen()
    web, found = sources.all_sources()
    app = App(a.data, engine, listener, describer, Catalogue(a.data, web.get, found))
    names, ips = addresses()
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain(*certificate(a.data, names, ips))
    server = Server(("0.0.0.0", a.port), app, tls)
    print(f"\nМузикално студио работи.\n  Адрес: https://{ips[-1]}:{a.port}\n  Код:   {app.access.code}\n\nСпиране: Ctrl-C", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
