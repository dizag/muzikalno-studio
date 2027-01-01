"""Звук: четене, запис и смесване. Не знае нищо за модели, песни и мрежа."""
import subprocess
import tempfile

import numpy as np

SR = 48000
FADE_MS = 80


def _ffmpeg(args, data):
    run = subprocess.run(["ffmpeg", "-v", "error", "-y", *args], input=data, capture_output=True)
    if run.returncode:
        raise ValueError("Звукът не може да се прочете: " + run.stderr.decode(errors="replace")[-300:])
    return run.stdout


def _read(raw, args):
    """През файл, а не през поток: m4a често държи описанието си в края."""
    with tempfile.NamedTemporaryFile() as file:
        file.write(raw)
        file.flush()
        return _ffmpeg(["-i", file.name, "-vn", *args], None)


def decode(raw):
    out = _read(raw, ["-t", "600", "-ar", str(SR), "-ac", "2", "-f", "f32le", "pipe:1"])
    return np.frombuffer(out, np.float32).reshape(-1, 2)


def encode(audio, kind):
    """kind: wav или mp3."""
    peak = float(np.abs(audio).max(initial=0))
    audio = audio * min(1.0, 0.97 / max(peak, 1e-9))
    extra = ["-b:a", "256k"] if kind == "mp3" else []
    return _ffmpeg(["-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0", *extra, "-f", kind, "pipe:1"],
                   audio.astype(np.float32).tobytes())


def encode_together(tracks, kind):
    """Пази съотношението между пистите: събрани пак дават същата песен."""
    scale = min(1.0, 0.97 / max(1e-9, *(float(np.abs(t).max(initial=0)) for t in tracks)))
    return [encode(t * scale, kind) for t in tracks]


def to_mp3(raw, longest):
    return _read(raw, ["-t", str(longest), "-ar", str(SR), "-ac", "2", "-b:a", "256k", "-f", "mp3", "pipe:1"])


def length(raw):
    """Секунди. Брои самия звук, защото записите от браузър често нямат дължина."""
    return len(_read(raw, ["-ar", "8000", "-ac", "1", "-f", "s16le", "pipe:1"])) / 16000


def mono(audio, rate):
    """Един канал с друга честота, за разпознаване на думи."""
    raw = audio.mean(1).astype(np.float32).tobytes()
    out = _ffmpeg(["-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0", "-ar", str(rate), "-f", "f32le", "pipe:1"], raw)
    return np.frombuffer(out, np.float32)


def fit(audio, n):
    return np.pad(audio[:n], ((0, max(0, n - len(audio))), (0, 0)))


def rms(audio):
    return float(np.sqrt(np.mean(np.square(audio)))) if len(audio) else 0.0


def match_level(audio, target):
    return audio * min(4.0, rms(target) / max(rms(audio), 1e-9))


def envelopes(spans, count, n):
    """Сила на всеки глас във времето. spans: [(начало, край, номера на гласове)] в секунди.

    Гласовете се сменят по средата на паузата между два реда. Без нито един ред пеят всички.
    """
    spans = sorted(spans) or [(0, n / SR, tuple(range(count)))]
    cuts = [0] + [min(n, max(0, int((a[1] + b[0]) / 2 * SR))) for a, b in zip(spans, spans[1:])] + [n]
    env = np.zeros((count, n), np.float32)
    for (_, _, who), a, b in zip(spans, cuts, cuts[1:]):
        for v in who:
            env[v, a:b] = 1 / np.sqrt(len(who))
    step, k = SR // 1000, FADE_MS
    grid, full = np.arange(0, n, step), np.arange(n)
    smooth = lambda e: np.convolve(np.pad(e[::step], k, "edge"), np.ones(k) / k, "same")[k:-k]
    return np.stack([np.interp(full, grid, smooth(e)) for e in env]).astype(np.float32)


def combine(backing, voices, env):
    mix = backing.copy()
    for voice, level in zip(voices, env):
        mix += voice * level[:, None]
    return mix
