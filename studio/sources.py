"""Откъде идва безплатната музика. Всеки източник: name, label, use (pesen или zvuk) и search(words) -> [находка].

Находка: {id, title, author, seconds, license, page, url}. Нов източник е нов клас, добавен в all_sources().
"""
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote, urlencode

from errors import Bad
from outside import Outside

HOSTS = ("archive.org", ".archive.org", "api.openverse.org", "prod-1.storage.jamendo.com", "cdn.freesound.org")
SONG, SOUND = (20, 600), (0, 30)  # позволени секунди


def _seconds(value):
    """Дължината е „213.4“ или „3:33“."""
    try:
        total = 0
        for part in str(value).split(":"):
            total = total * 60 + float(part)
        return total
    except ValueError:
        return 0


def _first(value):
    return str((value[0] if value else "") if isinstance(value, list) else value or "")


def _license(url):
    """https://creativecommons.org/licenses/by-nc/3.0/ -> CC BY-NC"""
    parts = url.split("creativecommons.org/", 1)[-1].split("/") if "creativecommons.org/" in url else []
    if len(parts) > 1 and parts[0] == "licenses":
        return "CC " + parts[1].upper()
    return "свободно" if parts and parts[0] == "publicdomain" else ""


class NetLabels:
    """Независими издатели в Internet Archive: цели песни, без дневно ограничение."""
    name, label, use = "archive", "Internet Archive", "pesen"
    ALBUMS, EACH = 8, 3

    def __init__(self, web):
        self.web = web

    def search(self, words):
        q = f"collection:netlabels AND mediatype:audio AND ({' AND '.join(words.split())})"
        found = self.web.json("https://archive.org/advancedsearch.php?" + urlencode(
            {"q": q, "fl[]": "identifier", "sort[]": "downloads desc", "rows": self.ALBUMS, "output": "json"}))
        names = [d["identifier"] for d in found.get("response", {}).get("docs", [])]
        with ThreadPoolExecutor(self.ALBUMS) as pool:
            return [item for album in pool.map(self._album, names) for item in album]

    def _album(self, name):
        try:
            data = self.web.json(f"https://archive.org/metadata/{quote(name, safe='')}")
        except Bad:
            return []  # един недостъпен албум не разваля търсенето
        about, out = data.get("metadata", {}), []
        for file in data.get("files", []):
            seconds = _seconds(file.get("length"))
            if "MP3" not in file.get("format", "") or not SONG[0] <= seconds <= SONG[1]:
                continue
            out.append({"id": f"{name}/{file['name']}", "title": _first(file.get("title")) or file["name"].rsplit(".", 1)[0],
                        "author": _first(file.get("artist") or file.get("creator") or about.get("creator")), "seconds": seconds,
                        "license": _license(_first(about.get("licenseurl"))), "page": f"https://archive.org/details/{quote(name)}",
                        "url": f"https://archive.org/download/{quote(name)}/{quote(file['name'])}"})
            if len(out) == self.EACH:
                break
        return out


class Openverse:
    """Каталогът на Openverse. Без регистрация дава десет търсения на ден, затова отговорите се пазят."""

    def __init__(self, web, source, label, use, seconds):
        self.web, self.name, self.label, self.use, self.seconds = web, source, label, use, seconds

    def search(self, words):
        found = self.web.json("https://api.openverse.org/v1/audio/?" + urlencode(
            {"q": words, "source": self.name, "page_size": 20, "mature": "false"}))
        out = []
        for r in found.get("results", []):
            seconds = (r.get("duration") or 0) / 1000
            if r.get("url") and not r.get("mature") and self.seconds[0] <= seconds <= self.seconds[1]:
                out.append({"id": r["id"], "title": r.get("title") or "", "author": r.get("creator") or "", "seconds": seconds,
                            "license": _license(r.get("license_url") or ""), "page": r.get("foreign_landing_url") or "", "url": r["url"]})
        return out


def all_sources():
    web = Outside(HOSTS)
    return web, [NetLabels(web), Openverse(web, "jamendo", "Jamendo", "pesen", SONG), Openverse(web, "freesound", "Freesound", "zvuk", SOUND)]
