"""Каталог от много източници: помни намереното, пропуска неподходящото и дава звука само на вече намерено."""
import hashlib
import json
import re
import threading
import time
from collections import OrderedDict
from pathlib import Path

KEEP = 30 * 86400
MAX_AUDIO, IN_MEMORY = 60_000_000, 4
SEARCHES = 300
# Груб филтър по думи. Не е гаранция, само маха явно неподходящото.
ADULT = re.compile(r"porn|fuck|nsfw|hentai|(?<![a-z])(?:sex|sexy|sexual|xxx|shit|bitch|nude|naked|erotic|orgasm|rape|nazi|suicide|whore|slut|cunt|dick|cock|moan|moaning)(?![a-z])", re.I)


class Catalogue:
    def __init__(self, folder, fetch, sources):
        """fetch(url, limit) -> bytes"""
        self.file, self.fetch, self.sources = Path(folder) / "katalog.json", fetch, {s.name: s for s in sources}
        self.lock, self.audio_lock, self.heard = threading.Lock(), threading.Lock(), OrderedDict()
        try:
            self.past = json.loads(self.file.read_text())
        except (OSError, ValueError):
            self.past = {}

    def about(self):
        return [{"name": s.name, "label": s.label, "use": s.use} for s in self.sources.values()]

    def search(self, name, words):
        source, key = self.sources[name], f"{name} {' '.join(words.lower().split())}"
        with self.lock:
            old = self.past.get(key)
        if old and time.time() - old["when"] < KEEP:
            return old["items"]
        items = [self._item(name, f) for f in source.search(words) if not ADULT.search(f"{f['title']} {f['author']} {f['id']}")]
        with self.lock:
            self.past[key] = {"when": time.time(), "items": items}
            while len(self.past) > SEARCHES:
                self.past.pop(min(self.past, key=lambda k: self.past[k]["when"]))
            temp = self.file.with_suffix(".tmp")
            temp.write_text(json.dumps(self.past, ensure_ascii=False))
            temp.replace(self.file)
        return items

    @staticmethod
    def _item(name, found):
        key = hashlib.sha256(f"{name} {found['id']}".encode()).hexdigest()[:16]
        return {**found, "id": key, "title": found["title"].strip()[:80] or "Без име", "author": found["author"].strip()[:80], "seconds": round(found["seconds"], 1)}

    def item(self, id):
        with self.lock:
            for search in self.past.values():
                for item in search["items"]:
                    if item["id"] == id:
                        return item
        raise KeyError(id)

    def audio(self, id):
        """Плеърът иска файла на части, затова последните няколко стоят в паметта."""
        url = self.item(id)["url"]
        with self.audio_lock:
            if id not in self.heard:
                self.heard[id] = self.fetch(url, MAX_AUDIO)
                while len(self.heard) > IN_MEMORY:
                    self.heard.popitem(last=False)
            self.heard.move_to_end(id)
            return self.heard[id]
