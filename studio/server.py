"""Музикално студио: страница за домашната мрежа.

python server.py [--port 8443] [--data папка] [--proba]
"""
import argparse
import ssl
import sys
from pathlib import Path

import sources
from access import certificate
from app import App
from catalogue import Catalogue
from http_server import Server
from network import addresses

HERE = Path(__file__).parent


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
