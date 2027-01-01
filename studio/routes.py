"""Частите на студиото и кой отговаря на коя заявка. Нова част е нов Part, сървърът не се пипа."""
import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Part:
    """get, post: ((адрес, действие(заявка, *части от адреса)), ...); files: кои записани файлове се дават;
    kinds: какво пази на диска; removable: кое от него може да се изтрие от страницата."""
    get: tuple = ()
    post: tuple = ()
    files: tuple = ()
    kinds: tuple = ()
    removable: tuple = ()


class Router:
    def __init__(self, parts):
        self.actions = {"GET": [r for p in parts for r in p.get], "POST": [r for p in parts for r in p.post]}
        self.kinds = tuple(k for p in parts for k in p.kinds)
        self.files = "|".join(f for p in parts for f in p.files)
        self.removable = "|".join(k for p in parts for k in p.removable)

    def action(self, method, path):
        """(действие, части от адреса)"""
        for pattern, action in self.actions[method]:
            if m := re.fullmatch(pattern, path):
                return action, m.groups()
        raise KeyError(path)

    def file(self, path):
        """(вид, номер, име) или None, ако адресът не е на записан файл."""
        m = re.fullmatch(f"/api/({self.files})", path)
        return m and m[1].split("/")

    def removal(self, path):
        """(вид, номер)"""
        m = re.fullmatch(f"/api/({self.removable})/(\\w+)", path)
        if not m:
            raise KeyError(path)
        return m.groups()
