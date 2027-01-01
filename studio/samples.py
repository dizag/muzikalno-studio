"""Заявките за къси звуци, които се пускат от квадратните бутони."""
import sound
from web import Bad, title

MAX_FILE, LONGEST, QUIET = 60_000_000, 30, .001


def add_sample(app, name, raw, credit=""):
    try:
        audio = sound.decode(raw)[:LONGEST * sound.SR]
    except ValueError:
        raise Bad("Този файл не може да се прочете като звук")
    if len(audio) < sound.SR // 50 or sound.rms(audio) < QUIET:
        raise Bad("В този файл не се чува нищо")
    return {"id": app.store.add("proby", {"title": name, "seconds": round(len(audio) / sound.SR, 2), "credit": credit},
                                {"zvuk.wav": sound.encode(audio, "wav")})}


def show(request):
    return {"samples": request.app.store.all("proby")[::-1]}


def upload(request):
    return add_sample(request.app, title(request), request.body(MAX_FILE))


ROUTES = {"GET": [(r"/api/proby", show)], "POST": [(r"/api/proby", upload)]}
FILES = (r"proby/\w+/zvuk\.wav",)
KINDS = ("proby",)
