"""Ноти в ABC от две партии: певец (Vocal, с акордите) и инструмент (Ins)."""
import re

HEAD = re.compile(r"V: (Vocal|Ins)")
TOKEN = re.compile(r'("[^"]*")|([\^_=]*[A-Ga-gzxZ][,\']*)(\d*)(-?)|(\|)|(\S)')
LOW, HIGH = 72, 84  # моделът пее октава под написаното, значи звучи до4 до до5: удобно за 12-годишни


def for_singing(abc):
    """Мелодията е при певеца, дори ако в записа я свири инструмент, и е в удобна височина."""
    lines = abc.splitlines()
    body = next((i for i, line in enumerate(lines) if HEAD.fullmatch(line)), len(lines))
    blocks = _blocks(lines[body:])
    notes = {v: [p for voice, text in blocks if voice == v for p in _pitches(text)] for v in ("Vocal", "Ins")}
    tune = notes["Vocal"] or notes["Ins"]
    if not tune:
        return abc
    middle = sorted(tune)[len(tune) // 2]
    octaves = (LOW - middle + 11) // 12 if middle < LOW else -((middle - HIGH) // 12 + 1) if middle >= HIGH else 0
    if notes["Vocal"]:
        moved = [line for voice, text in blocks for line in
                 (f"V: {voice}", *([_shift(line, octaves) for line in text] if voice == "Vocal" else text))]
        return "\n".join(lines[:body] + moved) + "\n"
    out, n = lines[:body], 0
    while n < len(blocks):
        voice, text = blocks[n]
        if voice == "Vocal" and n + 1 < len(blocks) and blocks[n + 1][0] == "Ins":
            tune = blocks[n + 1][1]
            out += ["V: Vocal", *_join(text, tune, octaves), "V: Ins", *[_silence(line) for line in text]]
            n += 2
        else:
            out += [f"V: {voice}", *text]
            n += 1
    return "\n".join(out) + "\n"


def _blocks(lines):
    blocks = []
    for line in lines:
        head = HEAD.fullmatch(line)
        if head:
            blocks.append((head[1], []))
        else:
            blocks[-1][1].append(line)
    return blocks


def _music(line):
    return not re.match(r"%|[A-Za-z]:", line)


def _pitches(text):
    return [_pitch(m[2]) for line in text if _music(line) for m in TOKEN.finditer(line) if m[2] and m[2][0] not in "zxZ"]


def _pitch(note):
    letter = next(c for c in note if c.isalpha())
    step = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11}[letter.lower()]
    return 60 + step + 12 * letter.islower() + 12 * note.count("'") - 12 * note.count(",")


def _move(note, octaves):
    if note[0] in "zxZ":
        return note
    sign, letter = re.match(r"([\^_=]*)([A-Ga-g])", note).groups()
    height = letter.islower() + note.count("'") - note.count(",") + octaves
    return sign + (letter.lower() + "'" * (height - 1) if height > 0 else letter.upper() + "," * -height)


def _shift(line, octaves):
    if not _music(line):
        return line
    return TOKEN.sub(lambda m: _move(m[2], octaves) + m[3] + m[4] if m[2] else m[0], line)


def _silence(line):
    """Същите тактове, само паузи и без акорди."""
    return re.sub(r'"[^"]*"', "", line) if _music(line) else line


def _join(chords, tune, octaves):
    return [a if not _music(a) else _join_line(a, b, octaves) for a, b in zip(chords, _pad(chords, tune))]


def _pad(chords, tune):
    """Коментарите (% verse) стоят само при певеца; редовете се изравняват по тях."""
    rest = iter([line for line in tune if not line.startswith("%")])
    return [line if line.startswith("%") else next(rest, "") for line in chords]


def _join_line(chords, tune, octaves):
    bars = []
    for harmony, melody in zip(chords.split("|"), tune.split("|")):
        at, changes = 0, {}
        for m in TOKEN.finditer(harmony):
            if m[1]:
                changes[at] = m[1]
            elif m[2]:
                at += int(m[3] or 1)
        at, out = 0, []
        for m in TOKEN.finditer(melody):
            if not m[2]:
                continue
            if m[2] == "Z":
                out.append(harmony)
                break
            note, left = _move(m[2], octaves), int(m[3] or 1)
            while left:
                cut = min([c - at for c in changes if at < c < at + left], default=left)
                tie = "-" if note[0] not in "zx" and (cut < left or m[4]) else ""
                out.append(changes.get(at, "") + note + (str(cut) if cut > 1 else "") + tie)
                at, left = at + cut, left - cut
        bars.append("".join(out))
    return "|".join(bars)
