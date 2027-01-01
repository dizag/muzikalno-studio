"""Заявките за гласове: нов глас и колко високо да пее."""
from errors import Bad
from routes import Part
from uploads import recording
from web import title

MAX_FILE, LEAST = 60_000_000, 8


def add(request):
    name = title(request, 30)
    wav, seconds = recording(request.body(MAX_FILE), LEAST)
    return {"id": request.app.store.add("glasove", {"name": name, "seconds": seconds, "shift": 0}, {"glas.wav": wav})}


def change(request, id):
    shift = request.body_json().get("shift")
    if not isinstance(shift, int) or not -12 <= shift <= 12:
        raise Bad("Височината е между -12 и 12")
    request.app.store.change("glasove", id, shift=shift)
    return {}


PART = Part(post=((r"/api/glasove", add), (r"/api/glasove/(\w+)", change)),
            files=(r"glasove/\w+/glas\.wav",), kinds=("glasove",), removable=("glasove",))
