"""Заявките на караокето и миксера: качени песни и готови миксове."""
import sound
from web import Bad, title

MAX_FILE, LONGEST = 200_000_000, 600
MAX_MIX, LONGEST_MIX = 200_000_000, 1800
PLACES = ("karaoke", "mikser")
LANGUAGES = ("bg", "en")  # иначе се разпознава само
SOURCES = {"pesni": "pesen.mp3", "miksove": "miks.mp3"}


def add_track(app, title, raw, language, credit=""):
    """Нова песен за караоке и миксер. credit: автор и лиценз, когато е чужда."""
    try:
        seconds = sound.length(raw)
    except ValueError:
        raise Bad("Този файл не може да се прочете като звук")
    if not 5 <= seconds <= LONGEST:
        raise Bad("Песента трябва да е между 5 секунди и 10 минути")
    id = app.store.add("parcheta", {"title": title, "seconds": round(seconds, 1), "status": "chaka", "step": "", "fraction": 0,
                                    "bpm": None, "first": 0, "lines": [], "language": language, "credit": credit}, {"original": raw})
    app.worker.add("parcheta", id)
    return {"id": id}


def show(request):
    store = request.app.store
    return {"tracks": store.all("parcheta")[::-1], "mixes": store.all("miksove")[::-1],
            "songs": [{"id": s["id"], "title": s["title"]} for s in store.all("pesni")[::-1] if s["status"] == "gotova"]}


def upload(request):
    language = request.headers.get("X-Language")
    return add_track(request.app, title(request), request.body(MAX_FILE), language if language in LANGUAGES else None)


def take_ours(request):
    """Наша песен или готов микс става материал за караоке и миксер."""
    data, store = request.body_json(), request.app.store
    kind, id = data.get("kind"), str(data.get("id"))
    if kind not in SOURCES:
        raise Bad("Непознат вид")
    return add_track(request.app, store.get(kind, id)["title"], store.path(kind, id, SOURCES[kind]).read_bytes(),
                "bg" if kind == "pesni" else None)


def words(request, id):
    """Поправени думи. Времената остават, затова редовете са толкова, колкото са били."""
    fixed, old = request.body_json().get("lines"), request.app.store.get("parcheta", id)["lines"]
    if not isinstance(fixed, list) or len(fixed) != len(old):
        raise Bad(f"Редовете трябва да останат {len(old)}")
    request.app.store.change("parcheta", id, lines=[line | {"text": str(t).strip()[:200]} for line, t in zip(old, fixed)])
    return {}


def save_mix(request):
    name, place = title(request), request.headers.get("X-Place")
    if place not in PLACES:
        raise Bad("Непознато място")
    try:
        mp3 = sound.to_mp3(request.body(MAX_MIX), LONGEST_MIX)
    except ValueError:
        raise Bad("Миксът не може да се прочете")
    return {"id": request.app.store.add("miksove", {"title": name, "place": place}, {"miks.mp3": mp3})}


ROUTES = {
    "GET": [(r"/api/library", show)],
    "POST": [(r"/api/parcheta", upload), (r"/api/parcheta/ot", take_ours), (r"/api/parcheta/(\w+)/dumi", words),
             (r"/api/miksove", save_mix)],
}
FILES = (r"parcheta/\w+/(?:glas|muzika)\.mp3", r"miksove/\w+/miks\.mp3")
KINDS = ("parcheta", "miksove")
