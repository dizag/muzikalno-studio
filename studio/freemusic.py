"""Заявките за безплатна музика и звуци: търсене, слушане и вземане."""
from urllib.parse import unquote

from errors import Bad
from library import add_track
from routes import Part
from samples import add_sample
from web import Sound, text


def sources(request):
    return {"sources": request.app.catalogue.about() if request.app.catalogue else []}


def search(request, name, words):
    words = "".join(c if c.isalnum() else " " for c in unquote(words))
    found = _catalogue(request).search(name, text(" ".join(words.split()), 60, "Търсенето"))
    return {"items": [{k: v for k, v in item.items() if k != "url"} for item in found]}


def listen(request, id):
    return Sound(_catalogue(request).audio(id))


def take(request, id):
    """for: pesen отива при песните, zvuk става звук за бутоните."""
    where = request.body_json().get("for")
    if where not in PLACES:
        raise Bad("Непознато място")
    item, raw = _catalogue(request).item(id), _catalogue(request).audio(id)
    return PLACES[where](request.app, item["title"], raw, " · ".join(filter(None, (item["author"], item["license"]))))


def _catalogue(request):
    if not request.app.catalogue:
        raise Bad("Безплатната музика е изключена")
    return request.app.catalogue


PLACES = {"pesen": lambda app, title, raw, credit: add_track(app, title, raw, None, credit), "zvuk": add_sample}
PART = Part(get=((r"/api/katalog", sources), (r"/api/katalog/(\w+)\?q=([^&]*)", search), (r"/api/katalog/([0-9a-f]{16})/zvuk", listen)),
            post=((r"/api/katalog/([0-9a-f]{16})/vzemi", take),))
