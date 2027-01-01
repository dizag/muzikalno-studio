"""От готова песен към материал за караоке и миксер: музика, глас, думи и темпо."""
import beat
import sound

QUIET = 0.004  # под това няма пеене


class TrackTask:
    def __init__(self, store, engine, listener):
        self.store, self.engine, self.listener = store, engine, listener

    def run(self, id, report):
        report("Събуждам музиканта", 0)
        self.engine.start()
        song = sound.decode(self.store.path("parcheta", id, "original").read_bytes())
        step = "Отделям гласа от музиката"
        report(step, 0)
        made = self.engine.upload(sound.encode(song, "wav"))
        names = self.engine.separate(made, lambda f: report(step, f))
        track = lambda name: sound.fit(sound.decode(self.engine.track(made, name)), len(song))
        vocal, music = track("vocals"), sum(track(n) for n in names if n != "vocals")
        report("Търся ритъма", 0)
        bpm, first = beat.tempo(song)
        report("Слушам думите", 0)
        sung = sound.rms(vocal) > QUIET
        lines = self.listener.lines(vocal, self.store.get("parcheta", id)["language"]) if sung else []
        voice, rest = sound.encode_together([vocal, music], "mp3")
        return ({"glas.mp3": voice, "muzika.mp3": rest},
                {"bpm": bpm, "first": first, "lines": [{"text": t, "start": round(a, 2), "end": round(b, 2)} for t, a, b in lines]})
