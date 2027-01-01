"""Състоянията на една дълга задача. Същите думи чете и страницата (static/progress.js)."""
WAITING, RUNNING, READY, FAILED = "chaka", "raboti", "gotova", "greshka"


def waiting():
    """Полетата на нова задача."""
    return {"status": WAITING, "step": "", "fraction": 0}
