"""Връзка с ACE Music на този компютър. Единственото място, което знае нейния интерфейс."""
import json
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path


class EngineError(RuntimeError):
    pass


class AceMusic:
    def __init__(self, base="http://127.0.0.1:23765", program=Path.home() / ".local/bin/acemusic"):
        self.base, self.program = base, str(program)

    # --- това ползват задачите ---
    def start(self):
        run = subprocess.run([self.program, "service", "start"], capture_output=True, text=True)
        if run.returncode:
            raise EngineError("Музикалният модел не тръгна: " + (run.stderr or run.stdout)[-400:])

    def generate(self, caption, lyrics, seconds, bpm, score, progress):
        body = {"caption": caption, "lyrics": lyrics, "language": "bg", "duration": seconds}
        body |= {"score": score} if score else {"bpm": bpm}
        song = self._call("/api/sessions", body)["id"]
        seen = 0
        while True:
            state = self._call(f"/api/sessions/{song}/events?since={seen}&progress=1")
            for event in state["events"]:
                seen = event["seq"]
                if event["event"] == "error":
                    raise EngineError(event.get("message", "Грешка при правенето на песента"))
            if state["status"] == "complete":
                return song
            if state["status"] in ("failed", "stopped", "paused"):
                raise EngineError(f"Песента спря ({state['status']})")
            now = state.get("progress") or {}
            if now.get("total"):
                progress(now["current"] / now["total"])
            time.sleep(1)

    def separate(self, song, progress):
        self._call(f"/api/sessions/{song}/stems", {"model": "htdemucs"})
        state = self._wait(f"/api/sessions/{song}/stems", lambda s: (s["status"], s.get("progress")), progress)
        return [s["name"] for s in state["stems"] if not s.get("derived")]

    def convert(self, song, reference, shift, progress):
        ref = self._call(f"/api/sessions/{song}/stems/references", reference)["upload"]
        self._call(f"/api/sessions/{song}/stems/vocals/convert",
                   {"model": "soulx-svc", "reference": {"upload": ref}, "pitch_shift": shift})
        state = self._wait(f"/api/sessions/{song}/stems",
                           lambda s: (s["job"]["status"], s["job"].get("progress")), progress)
        return self.track(song, state["job"]["output"])

    def track(self, song, name):
        return self._call(f"/api/sessions/{song}/stems/{name}/audio.wav")

    def melody(self, recording):
        return self._call(f"/api/sessions/{self.upload(recording)}/score", {})["abc"]

    def upload(self, wav):
        return self._call("/api/library/upload", wav, {"X-Filename": "zapis.wav"})["id"]

    # --- подробности ---
    def _wait(self, url, read, progress):
        while True:
            state = self._call(url)
            status, now = read(state)
            if status in ("failed", "cancelled"):
                raise EngineError(json.dumps(state.get("job") or state, ensure_ascii=False)[:600])
            if status != "running":
                return state
            if now and now.get("fraction"):
                progress(now["fraction"])
            time.sleep(1)

    def _call(self, path, body=None, headers=None):
        raw = isinstance(body, bytes)
        data = body if raw or body is None else json.dumps(body).encode()
        headers = {"Content-Type": "audio/wav" if raw else "application/json", **(headers or {})}
        try:
            with urllib.request.urlopen(urllib.request.Request(self.base + path, data, headers), timeout=900) as r:
                out = r.read()
                return json.loads(out) if "json" in r.headers.get("Content-Type", "") else out
        except urllib.error.HTTPError as e:
            raise EngineError(f"{path}: {e.code} {e.read().decode(errors='replace')[:400]}") from e
