"""Темпо и място на ударите. Приема, че темпото е постоянно."""
import numpy as np

import sound

RATE, HOP, SIZE = 12000, 120, 512
SLOW, FAST, USUAL = 65, 185, 115


def _onsets(wave):
    """Колко силно „почва“ нещо във всеки миг (100 пъти в секунда). Басът и барабанът тежат повече."""
    count = (len(wave) - SIZE) // HOP
    frames = np.lib.stride_tricks.sliding_window_view(wave, SIZE)[::HOP][:count]
    power = np.log1p(50 * np.abs(np.fft.rfft(frames * np.hanning(SIZE), axis=1)))
    rise = np.maximum(0, np.diff(power, axis=0))
    flux = rise.mean(1) + 2 * rise[:, 1:7].mean(1)
    return np.maximum(0, flux - np.convolve(flux, np.ones(41) / 41, "same"))


def tempo(audio):
    """(удари в минута, секунда на първия удар) или (None, 0), ако няма ритъм."""
    wave = sound.mono(audio, RATE)
    if len(wave) < RATE * 5 or sound.rms(wave) < 1e-4:
        return None, 0.0
    onsets = _onsets(wave)
    fps, n = RATE / HOP, len(onsets)
    if onsets.max() <= 0:
        return None, 0.0
    spectrum = np.fft.rfft(onsets, 2 * n)
    repeat = np.fft.irfft(np.abs(spectrum) ** 2)[:n]
    bpm = np.arange(SLOW, FAST, .5)
    lag = fps * 60 / bpm
    at = lambda k: np.interp(lag * k, np.arange(n), repeat)
    score = (at(1) + .5 * at(2) + .5 * at(4)) * np.exp(-.5 * (np.log2(bpm / USUAL) / .7) ** 2)
    rough = bpm[int(np.argmax(score))]
    # Уточняване: честотата, при която ударите съвпадат през цялата песен.
    when = (np.arange(n) * HOP + HOP + SIZE / 2) / RATE
    fine = np.arange(rough * .97, rough * 1.03, .02)
    waves = [np.sum(onsets * np.exp(-2j * np.pi * b / 60 * when)) for b in fine]
    best = int(np.argmax(np.abs(waves)))
    beat = 60 / fine[best]
    first = (-np.angle(waves[best]) / (2 * np.pi) * beat) % beat
    return round(float(fine[best]), 2), round(float(first), 3)
