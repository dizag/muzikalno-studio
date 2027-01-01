"""Подставен музикант за проба без модели: тонове вместо песен."""
import time
import numpy as np
import sound


def tone(hz, seconds=12):
    t = np.arange(int(seconds * sound.SR)) / sound.SR
    return np.repeat((0.2 * np.sin(2 * np.pi * hz * t))[:, None], 2, 1).astype(np.float32)


class FakeEngine:
    def __init__(self, delay=0, deaf=()):
        self.delay, self.deaf, self.calls, self.songs = delay, deaf, [], 0

    def start(self): pass

    def generate(self, caption, lyrics, seconds, bpm, score, progress):
        self.calls.append((caption, lyrics, bpm, score))
        for i in range(5):
            progress(i / 5); time.sleep(self.delay)
        self.songs += 1
        self.rows = [l for l in lyrics.splitlines() if l and not l.startswith("[")]
        return "s"

    def upload(self, wav): return "u"

    def lines(self, audio, language=None): return [("first line", 1, 3), ("second line", 4, 6)]

    def separate(self, song, progress): return ["vocals", "drums"]

    def words(self, audio):
        """Чува всеки ред в равни части от песента, освен редовете в deaf при първия опит."""
        part = 12 / len(self.rows)
        deaf = self.deaf if self.songs == 1 else ()
        return [(l, i * part, (i + .8) * part) for i, l in enumerate(self.rows) if l not in deaf]

    def track(self, song, name): return sound.encode(tone({"vocals": 440, "drums": 100}[name]), "wav")
    def describe(self, wish): return f"brass band, {wish}"
    def melody(self, recording): return "X:1"

    def convert(self, song, reference, shift, progress):
        time.sleep(self.delay)
        self.calls.append(shift)
        return sound.encode(tone(600 if shift == 0 else 900), "wav")
