"""Заявките за къси звуци, които се пускат от квадратните бутони."""
import sound
from errors import Bad
from routes import Part
from uploads import readable
from web import title

MAX_FILE, LONGEST, QUIET = 60_000_000, 30, .001


def add_sample(app, name, raw, credit=""):
    audio = readable(sound.decode, raw)[:LONGEST * sound.SR]
    if len(audio) < sound.SR // 50 or sound.rms(audio) < QUIET:
        raise Bad("В този файл не се чува нищо")
    return {"id": app.store.add("proby", {"title": name, "seconds": round(len(audio) / sound.SR, 2), "credit": credit},
                                {"zvuk.wav": sound.encode(audio, "wav")})}


def show(request):
    return {"samples": request.app.store.all("proby")[::-1]}


def upload(request):
    return add_sample(request.app, title(request), request.body(MAX_FILE))


PART = Part(get=((r"/api/proby", show),), post=((r"/api/proby", upload),),
            files=(r"proby/\w+/zvuk\.wav",), kinds=("proby",), removable=("proby",))
