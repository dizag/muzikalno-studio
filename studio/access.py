"""Кой може да влезе: само от домашната мрежа и само със семейния код."""
import hashlib
import hmac
import ipaddress
import secrets
import subprocess
import time
from http.cookies import SimpleCookie
from pathlib import Path

COOKIE = "studio"


class Access:
    TRIES, WINDOW = 10, 300

    def __init__(self, folder):
        self.code = self._keep(Path(folder) / "kod.txt", lambda: f"{secrets.randbelow(10**6):06d}")
        secret = self._keep(Path(folder) / "tajna.txt", lambda: secrets.token_hex(32))
        self.token = hmac.new(secret.encode(), self.code.encode(), hashlib.sha256).hexdigest()
        self.fails = {}

    @staticmethod
    def _keep(path, make):
        if not path.exists():
            path.touch(mode=0o600)
            path.write_text(make() + "\n")
        return path.read_text().strip()

    @staticmethod
    def home(address):
        ip = ipaddress.ip_address(address.split("%")[0])
        ip = getattr(ip, "ipv4_mapped", None) or ip
        return ip.is_private or ip.is_loopback or ip.is_link_local

    def known(self, header):
        cookie = SimpleCookie(header or "").get(COOKIE)
        return bool(cookie) and hmac.compare_digest(cookie.value.encode(), self.token.encode())

    def enter(self, address, code):
        """Връща бисквитка, None при грешен код, или вдига PermissionError при твърде много опити."""
        now = time.time()
        recent = [t for t in self.fails.get(address, []) if now - t < self.WINDOW]
        if len(recent) >= self.TRIES:
            raise PermissionError
        if not hmac.compare_digest(str(code).strip().encode(), self.code.encode()):
            self.fails[address] = recent + [now]
            return None
        self.fails.pop(address, None)
        return f"{COOKIE}={self.token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000"


def certificate(folder, names, addresses):
    """Местен сертификат: браузърите дават микрофон само през HTTPS. Нов при смяна на адреса."""
    folder = Path(folder)
    cert, key, seen = folder / "cert.pem", folder / "key.pem", folder / "cert.txt"
    san = ",".join([f"DNS:{n}" for n in names] + [f"IP:{a}" for a in addresses])
    if not (cert.exists() and key.exists() and seen.exists() and seen.read_text() == san):
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "800",
                        "-subj", "/CN=Detsko studio", "-addext", f"subjectAltName={san}",
                        "-addext", "extendedKeyUsage=serverAuth", "-keyout", str(key), "-out", str(cert)],
                       check=True, capture_output=True)
        key.chmod(0o600)
        seen.write_text(san)
    return cert, key
