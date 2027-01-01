"""Чути думи с времена + написани редове -> кога се пее всеки ред."""
import numpy as np

GAP, MISS, HIT = -1.0, -1.0, 2.0
HEARD = 0.6  # изпетите редове дават над 0.8, редове от друга песен най-много 0.54


def _letters(text):
    return [c for c in text.lower() if c.isalpha()]


def _pairs(a, b):
    """Най-доброто общо подреждане на две редици букви: двойки индекси с еднаква буква."""
    a, b = np.array([ord(c) for c in a]), np.array([ord(c) for c in b])
    steps = GAP * np.arange(len(b) + 1)
    table = np.empty((len(a) + 1, len(b) + 1), np.float32)
    table[0] = steps
    for i, letter in enumerate(a, 1):
        best = table[i - 1] + GAP
        best[1:] = np.maximum(best[1:], table[i - 1, :-1] + np.where(b == letter, HIT, MISS))
        table[i] = np.maximum.accumulate(best - steps) + steps
    i, j, pairs = len(a), len(b), []
    while i and j:
        same = a[i - 1] == b[j - 1]
        if np.isclose(table[i, j], table[i - 1, j - 1] + (HIT if same else MISS)):
            i, j = i - 1, j - 1
            if same:
                pairs.append((i, j))
        elif np.isclose(table[i, j], table[i - 1, j] + GAP):
            i -= 1
        else:
            j -= 1
    return pairs[::-1]


def line_times(rows, words):
    """rows: {номер: текст}. Връща {номер: (начало, край)} само за редовете, които наистина се чуват."""
    written = [(c, row) for row, text in rows.items() for c in _letters(text)]
    heard = []
    for word, start, end in words:
        letters = _letters(word)
        step = (end - start) / max(1, len(letters))
        heard += [(c, start + k * step, start + (k + 1) * step) for k, c in enumerate(letters)]
    if not written or not heard:
        return {}
    found = {}
    for i, j in _pairs([c for c, _ in written], [h[0] for h in heard]):
        found.setdefault(written[i][1], []).append(j)
    return {row: (heard[hits[0]][1], heard[hits[-1]][2]) for row, hits in found.items()
            if _likeness(hits, len(_letters(rows[row]))) >= HEARD}


def _likeness(hits, letters):
    """1: целият ред подред и без чужди букви. Случайните съвпадения са разпилени и дават малко."""
    return 2 * len(hits) / (letters + hits[-1] - hits[0] + 1)


def spread(times, rows):
    """Нечутите редове получават място в паузата между чутите им съседи."""
    order, full = sorted(rows), dict(times)
    known = [r for r in order if r in times]
    for before, after in zip(known, known[1:]):
        lost = [r for r in order if before < r < after]
        start, step = times[before][1], (times[after][0] - times[before][1]) / max(1, len(lost))
        if step >= 1:
            full |= {r: (start + k * step, start + (k + 1) * step) for k, r in enumerate(lost)}
    return full
