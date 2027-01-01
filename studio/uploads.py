"""Качен звук: чете го и отказва негодния с разбираеми думи."""
import sound
from errors import Bad


def readable(read, raw, *how, why="Този файл не може да се прочете като звук"):
    """read: някой от четците в sound."""
    try:
        return read(raw, *how)
    except ValueError:
        raise Bad(why)


def recording(raw, least):
    """Всякакъв запис от браузър -> (wav, секунди). Отказва празно и твърде кратко."""
    audio = readable(sound.decode, raw)
    seconds = len(audio) / sound.SR
    if seconds < least:
        raise Bad(f"Записът е {seconds:.0f} секунди, трябват поне {least}")
    if sound.rms(audio) < 0.003:
        raise Bad("Почти нищо не се чува. Провери микрофона и опитай пак")
    return sound.encode(audio, "wav"), round(seconds, 1)
