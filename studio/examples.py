"""Готовите примери за показването в страниците. Само се четат и нямат нищо общо с песните на децата."""
import json
from pathlib import Path

from routes import Part
from web import Sound

FOLDER = Path(__file__).parent / "primeri"


def show(request):
    return {"examples": [json.loads(p.read_text("utf-8")) for p in sorted(FOLDER.glob("*/info.json"))]}


def play(request, id, name):
    path = FOLDER / id / f"{name}.mp3"
    if not path.exists():
        raise LookupError(path)
    return Sound(path.read_bytes())


PART = Part(get=((r"/api/primeri", show), (r"/api/primeri/(\w+)/(glas|muzika|pesen)\.mp3", play)))
