"""Слуша пеене и казва коя дума кога е. Вграденият в ACE разпознавател не знае български."""
import numpy as np

import sound

LONG, PAUSE = 8, 0.8  # думи на ред; секунди мълчание


class Whisper:
    RATE = 16000

    def __init__(self, model="large-v3-turbo"):
        self.name, self.model = model, None

    def words(self, audio):
        """Български: [(дума, начало, край)] в секунди."""
        return [(w.word, w.start, w.end) for s in self._hear(audio, language="bg") for w in s.words]

    def lines(self, audio, language=None):
        """Без посочен език го разпознава само: [(ред, начало, край)], къси редове за показване при пеене."""
        out, row = [], []
        for segment in self._hear(audio, language=language, vad_filter=True):
            for w in segment.words:
                if row and (len(row) >= LONG or w.start - row[-1].end > PAUSE):
                    out.append(row); row = []
                row.append(w)
            if row:
                out.append(row); row = []
        return [("".join(w.word for w in r).strip(), r[0].start, r[-1].end) for r in out]

    def _hear(self, audio, **how):
        if self.model is None:
            from faster_whisper import WhisperModel
            self.model = WhisperModel(self.name, device="cpu", compute_type="int8", cpu_threads=8)
        mono = sound.mono(audio, self.RATE)
        return self.model.transcribe(mono, word_timestamps=True, condition_on_previous_text=False, **how)[0]
