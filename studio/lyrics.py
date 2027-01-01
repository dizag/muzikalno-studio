"""Части на песента -> текст за модела и кой пее всеки ред."""
import re

TAGS = {"kuplet": "Verse", "pripev": "Chorus", "most": "Bridge"}
STYLES = {
    "pop": "Modern pop, punchy drums, warm synth bass, electric guitar, layered synths, catchy hook",
    "rok": "Energetic alternative rock, distorted electric guitars, driving drums, bass",
    "rap": "Modern hip hop, rhythmic rap delivery, deep 808 bass, crisp trap hi-hats, dark keys",
    "elektro": "Electronic dance, four-on-the-floor kick, side-chained synth bass, bright arpeggios, big drop",
    "dzhaz": "Swing jazz, upright bass, brushed drums, piano, trumpet and saxophone answering between vocal lines",
    "latino": "Cuban son and salsa, piano montuno, tres guitar, congas, bongos, clave, brass stabs",
    "narodna": "Modern Bulgarian folk fusion, gadulka, kaval, tambura, tapan drum, electronic bass",
    "balada": "Emotional ballad, piano, warm strings, soft drums, building to a big chorus",
}
BPM = {"bavno": 80, "sredno": 108, "barzo": 132}


def compose(parts):
    """Връща (текст, {ред: идентификатори на гласове})."""
    rows, who, counts = [], {}, {}
    for part in parts:
        tag = TAGS[part["kind"]]
        counts[tag] = counts.get(tag, 0) + 1
        label = f"{tag} {counts[tag]}" if tag == "Verse" else tag
        if rows:
            rows.append("")
        rows.append(f"[{label} - Solo Lead Vocal]")
        for line in part["text"].splitlines():
            # Скобите са команди за модела, не думи за пеене.
            line = line.strip().replace("[", "").replace("]", "")
            if line:
                who[len(rows)] = tuple(part["who"])
                rows.append(line)
    return "\n".join(rows), who


def seconds(text, tempo):
    """Колко дълга да е песента. Оставен сам, моделът свършва, преди да изпее всичко."""
    beats = 8  # за край
    for line in text.splitlines():
        if line.startswith("["):
            beats += 8  # въведение или преход пред всяка част
        elif line:
            sung = sum(c in "аъоуеиюяaeiou" for c in line.lower())
            beats += 8 * max(1, -(-sung // 14))  # два такта на фраза
    return round(beats * 60 / BPM[tempo], 1)


def caption(sound):
    """sound: как свири музиката, на английски. Певецът е винаги един, за да може гласът му да се смени."""
    # „lead trumpet“ би взел мелодията от певеца, затова става „trumpet fills“.
    sound = re.sub(r"\blead (?!vocal|sing|voice)(\w+)", r"\1 fills", sound, flags=re.I)
    sound = re.sub(r"(\w+) lead\b(?! (?:vocal|sing|voice))", r"\1 fills", sound, flags=re.I)
    return f"{sound.strip().rstrip('.')}. Clear youthful teenage lead vocal singing every line, sung in Bulgarian, single voice, dry and upfront."
