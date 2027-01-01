"""Заявките за нова песен: поръчка, мелодия, описание на музиката и докъде е стигнало всичко."""
import lyrics
from errors import Bad
from routes import Part
from states import waiting
from uploads import recording
from web import text

MAX_FILE, LEAST, MAX_SOUND = 60_000_000, 4, 1000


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
    how = lyrics.STYLES.get(data.get("style")) or _wish(data.get("sound"))
    words, _ = lyrics.compose(parts)
    if len(words) + len(lyrics.caption(how)) > 3900:
        raise Bad("Песента е твърде дълга. Махни малко думи")
    melody = data.get("melody") or None
    if melody:
        store.get("melodii", melody)
    return {"title": text(data.get("title"), 80, "Името на песента"), "sound": how, "tempo": data["tempo"],
            "parts": parts, "melody": melody, **waiting()}


def _wish(value):
    return text(value, MAX_SOUND, "Описанието на музиката")


def show(request):
    store = request.app.store
    return {"voices": store.all("glasove"), "songs": store.all("pesni")[::-1]}


def add(request):
    app = request.app
    id = app.store.add("pesni", order(request.body_json(), app.store))
    app.worker.add("pesni", id)
    return {"id": id}


def add_melody(request):
    wav, seconds = recording(request.body(MAX_FILE), LEAST)
    return {"id": request.app.store.add("melodii", {"seconds": seconds}, {"melodia.wav": wav})}


def describe(request):
    return {"sound": request.app.describer.describe(_wish(request.body_json().get("text")))}


PART = Part(get=((r"/api/state", show),),
            post=((r"/api/pesni", add), (r"/api/melodii", add_melody), (r"/api/opis", describe)),
            files=(r"pesni/\w+/pesen\.mp3",), kinds=("pesni", "melodii"), removable=("pesni",))
