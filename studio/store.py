"""Всичко записано на диска. Изтритото отива в папка „кошче“."""
import json
import re
import shutil
import threading
import time
import uuid
from pathlib import Path


class Store:
    def __init__(self, root, kinds):
        """kinds: видовете неща, които може да се пазят."""
        self.root, self.kinds, self.lock = Path(root), tuple(kinds), threading.RLock()
        for kind in (*self.kinds, "koshche"):
            (self.root / kind).mkdir(parents=True, exist_ok=True)

    def path(self, kind, id, name=""):
        if kind not in self.kinds or not re.fullmatch(r"[0-9a-f]{12}", id):
            raise KeyError(id)
        folder = self.root / kind / id
        if not (folder / "info.json").exists():
            raise KeyError(id)
        return folder / name if name else folder

    def add(self, kind, info, files=None):
        id = uuid.uuid4().hex[:12]
        folder = self.root / kind / id
        folder.mkdir()
        for name, data in (files or {}).items():
            (folder / name).write_bytes(data)
        self._write(folder, {"id": id, "created": time.time(), **info})
        return id

    def get(self, kind, id):
        with self.lock:
            return json.loads(self.path(kind, id, "info.json").read_text())

    def change(self, kind, id, **fields):
        with self.lock:
            self._write(self.path(kind, id), self.get(kind, id) | fields)

    def all(self, kind):
        with self.lock:
            items = [json.loads(p.read_text()) for p in (self.root / kind).glob("*/info.json")]
        return sorted(items, key=lambda i: i["created"])

    def remove(self, kind, id):
        with self.lock:
            shutil.move(self.path(kind, id), self.root / "koshche" / f"{kind}-{id}")

    def _write(self, folder, info):
        with self.lock:
            temp = folder / "info.tmp"
            temp.write_text(json.dumps(info, ensure_ascii=False, indent=1))
            temp.replace(folder / "info.json")
