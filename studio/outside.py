"""Единственото излизане в интернет: само познати адреси, с ограничен размер и време."""
import json
import ssl
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

from errors import Bad

AGENT = "studio-home/1.0"


class Busy(Bad):
    """Другата страна отказва засега: твърде много търсения."""


def _tls():
    context = ssl.create_default_context()
    if not context.get_ca_certs():
        for path in ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt"):
            try:
                context.load_verify_locations(path)
                break
            except OSError:
                pass
    return context


class _Known(urllib.request.HTTPRedirectHandler):
    def __init__(self, allow):
        self.allow = allow

    def redirect_request(self, request, fp, code, msg, headers, url):
        self.allow(url)
        return super().redirect_request(request, fp, code, msg, headers, url)


class Outside:
    """hosts: точни имена, или „.име“ за всичките му поддомейни."""

    def __init__(self, hosts, longest=60):
        self.hosts, self.longest = hosts, longest
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _Known(self.allow), urllib.request.HTTPSHandler(context=_tls()))

    def allow(self, url):
        parts = urlsplit(url)
        host = parts.hostname or ""
        if parts.scheme != "https" or parts.port not in (None, 443) or not any(host == h or (h[0] == "." and host.endswith(h)) for h in self.hosts):
            raise Bad("Непознат адрес за звук")

    def get(self, url, limit):
        self.allow(url)
        end, pieces, size = time.monotonic() + self.longest, [], 0
        try:
            with self.opener.open(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=15) as reply:
                while piece := reply.read(1 << 16):
                    pieces.append(piece)
                    size += len(piece)
                    if size > limit:
                        raise Bad("Файлът е твърде голям")
                    if time.monotonic() > end:
                        raise Bad("Тегленето е твърде бавно. Опитай пак")
        except urllib.error.HTTPError as error:
            if error.code in (401, 429):
                raise Busy("Търсенията тук свършиха за днес. Опитай друг източник")
            raise Bad("Източникът не даде звука. Опитай друг")
        except OSError:
            raise Bad("Няма връзка с източника. Провери интернета")
        return b"".join(pieces)

    def json(self, url):
        try:
            return json.loads(self.get(url, 5_000_000))
        except ValueError:
            raise Bad("Източникът отговори неразбираемо. Опитай пак")
