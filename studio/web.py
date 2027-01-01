"""Общото за всички заявки: отговор със звук и проверка на текст."""
from urllib.parse import unquote

from errors import Bad


class Sound:
    """Отговор със звук вместо с данни."""

    def __init__(self, data, kind="audio/mpeg"):
        self.data, self.kind = data, kind


def text(value, limit, what):
    value = str(value or "").strip()
    if not value or len(value) > limit:
        raise Bad(f"{what}: между 1 и {limit} знака")
    return value


def title(request, limit=80):
    """Името пътува в заглавие, защото тялото на заявката е самият звук."""
    return text(unquote(request.headers.get("X-Name", "")), limit, "Името")
