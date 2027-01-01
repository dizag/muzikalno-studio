"""От поръчка до готова песен: създаване, отделяне на вокала, смяна на гласовете, смесване."""
import align
import lyrics
import sound
from score import for_singing

TRIES, ENOUGH = 2, 0.8  # нов опит, ако се чуват под 80% от редовете
LONGEST = 360  # секунди


def make(order, voices, melody, engine, listener, report):
    """voices: {id: (wav, полутонове)}. report(стъпка, дял 0..1). Връща mp3."""
    report("Събуждам музиканта", 0)
    engine.start()
    text, who = lyrics.compose(order["parts"])
    score, seconds = None, lyrics.seconds(text, order["tempo"])
    if melody:
        report("Слушам мелодията", 0)
        score = for_singing(engine.melody(melody))
        seconds = min(LONGEST, max(seconds, len(sound.decode(melody)) / sound.SR))
    song, names, vocal, times = _compose(order, text, who, score, seconds, engine, listener, report)
    n = len(vocal)
    backing = sum(sound.fit(sound.decode(engine.track(song, s)), n) for s in names if s != "vocals")
    ids = list(voices)
    if not ids:
        return sound.encode(backing + vocal, "mp3")
    spans = [(start, end, tuple(ids.index(v) for v in who[row]))
             for row, (start, end) in align.spread(times, who).items() if who[row]]
    sung = []
    for i, (wav, shift) in enumerate(voices.values()):
        step = f"Сменям гласа {i + 1} от {len(ids)}"
        report(step, 0)
        raw = engine.convert(song, wav, shift, lambda f: report(step, f))
        sung.append(sound.match_level(sound.fit(sound.decode(raw), n), vocal))
    report("Смесвам всичко", 0)
    return sound.encode(sound.combine(backing, sung, sound.envelopes(spans, len(ids), n)), "mp3")


def _compose(order, text, who, score, seconds, engine, listener, report):
    """Прави песен и проверява изпети ли са думите. Връща най-пълния опит."""
    lines = text.splitlines()
    rows, best = {row: lines[row] for row in who}, None
    for attempt in range(TRIES):
        again = " отново" if attempt else ""
        step = f"Измислям музиката{again}"
        report(step, 0)
        song = engine.generate(lyrics.caption(order["sound"]), text, seconds,
                               lyrics.BPM[order["tempo"]], score, lambda f: report(step, f))
        report(f"Отделям гласа от музиката{again}", 0)
        names = engine.separate(song, lambda f: report(f"Отделям гласа от музиката{again}", f))
        vocal = sound.decode(engine.track(song, "vocals"))
        report(f"Проверявам дали всичко е изпято{again}", 0)
        times = align.line_times(rows, listener.words(vocal))
        if best is None or len(times) > len(best[3]):
            best = song, names, vocal, times
        if len(times) >= ENOUGH * len(rows):
            break
    return best


class SongTask:
    """Поръчка от „Нова песен“."""

    def __init__(self, store, engine, listener):
        self.store, self.engine, self.listener = store, engine, listener

    def run(self, id, report):
        order = self.store.get("pesni", id)
        voices = {v: (self.store.path("glasove", v, "glas.wav").read_bytes(), self.store.get("glasove", v)["shift"])
                  for v in dict.fromkeys(v for p in order["parts"] for v in p["who"])}
        melody = self.store.path("melodii", order["melody"], "melodia.wav").read_bytes() if order["melody"] else None
        return {"pesen.mp3": make(order, voices, melody, self.engine, self.listener, report)}, {}
