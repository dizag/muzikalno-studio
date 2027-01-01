import sys, tempfile, time, unittest
from pathlib import Path
sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[1])]
import numpy as np
import align, beat, jobs, songs, library, lyrics, pipeline, sound, tracks
from fake import FakeEngine, tone
from errors import Bad
from store import Store

KINDS = ("glasove", "melodii", "pesni", "parcheta")

ORDER = {"sound": "jazz band", "tempo": "sredno", "melody": None, "parts": [
    {"kind": "kuplet", "text": "едно\nдве", "who": ["a"]},
    {"kind": "kuplet", "text": "три\n[x]четири", "who": ["b"]},
    {"kind": "pripev", "text": "пет\nшест", "who": ["a", "b"]}]}


def both():
    return [FakeEngine()] * 2


def power(audio, hz, a, b):
    x = audio[int(a * sound.SR):int(b * sound.SR), 0]
    return abs(np.dot(x, np.exp(-2j * np.pi * hz * np.arange(len(x)) / sound.SR))) * 2 / len(x)


class Tests(unittest.TestCase):
    def test_rows(self):
        text, who = lyrics.compose(ORDER["parts"])
        rows = text.splitlines()
        self.assertEqual({rows[r]: w for r, w in who.items()}["xчетири"], ("b",))
        self.assertEqual(len(who), 6)

    def test_each_part_has_its_singers(self):
        mp3 = pipeline.make(ORDER, {"a": (b"", 0), "b": (b"", 3)}, None, *both(), lambda *a: None)
        out = sound.decode(mp3)
        for hz, a, b, heard in [(600, .5, 3.5, 1), (900, .5, 3.5, 0), (600, 4.5, 7.5, 0), (900, 4.5, 7.5, 1),
                                (600, 8.5, 11.5, 1), (900, 8.5, 11.5, 1), (440, 1, 11, 0), (100, 1, 11, 1)]:
            (self.assertGreater if heard else self.assertLess)(power(out, hz, a, b), .05 if heard else .01, (hz, a))

    def test_no_voices_keeps_original(self):
        order = ORDER | {"parts": [p | {"who": []} for p in ORDER["parts"]]}
        self.assertGreater(power(sound.decode(pipeline.make(order, {}, None, *both(), lambda *a: None)), 440, 1, 11), .05)

    def test_melody_becomes_score(self):
        e = FakeEngine(); pipeline.make(ORDER, {}, sound.encode(np.zeros((sound.SR * 5, 2), np.float32), "wav"), e, e, lambda *a: None)
        self.assertEqual(e.calls[0][3], "X:1")

    def test_store_rejects_paths_and_keeps_trash(self):
        with tempfile.TemporaryDirectory() as d:
            s = Store(d, KINDS); id = s.add("glasove", {"name": "Ани"}, {"glas.wav": b"1"})
            for bad in ("../x", "..", "", "zz"):
                self.assertRaises(KeyError, s.path, "glasove", bad)
            s.remove("glasove", id)
            self.assertEqual(s.all("glasove"), [])
            self.assertTrue((Path(d) / "koshche" / f"glasove-{id}" / "glas.wav").exists())

    def test_own_description_replaces_the_ready_style(self):
        with tempfile.TemporaryDirectory() as d:
            s, base = Store(d, KINDS), {"title": "П", "tempo": "sredno", "parts": [{"kind": "kuplet", "text": "ред"}]}
            self.assertEqual(songs.order(base | {"style": "pop"}, s)["sound"], lyrics.STYLES["pop"])
            own = songs.order(base | {"style": "sam", "sound": "Dixieland brass"}, s)["sound"]
            self.assertTrue(lyrics.caption(own).startswith("Dixieland brass. Clear youthful"))
            self.assertRaises(Bad, songs.order, base | {"style": "sam", "sound": " "}, s)

    def test_deleted_voice_fails_the_waiting_song(self):
        with tempfile.TemporaryDirectory() as d:
            s = Store(d, KINDS); w = jobs.Worker(s, {"pesni": pipeline.SongTask(s, *both())})
            id = s.add("pesni", ORDER | {"status": "chaka", "parts": [ORDER["parts"][0] | {"who": ["0" * 12]}]})
            w.add("pesni", id)
            for _ in range(50):
                time.sleep(.02)
                if s.get("pesni", id)["status"] == "greshka": break
            self.assertIn("изтрит", s.get("pesni", id)["step"])

    def test_tempo_and_beats_are_found(self):
        for bpm, start in ((87.3, .31), (128, .12), (110, .4)):
            t, out = np.arange(sound.SR * 40) / sound.SR, np.zeros(sound.SR * 40)
            for i, at in enumerate(np.arange(start, 39, 30 / bpm)):
                k, hz, loud = int(at * sound.SR), (60, 3000)[i % 2], (.6, .15)[i % 2]
                hit = t[:6000]; out[k:k + 6000] += loud * np.sin(2 * np.pi * hz * hit) * np.exp(-hit * 40)
            found, first = beat.tempo(np.stack([out, out], 1).astype(np.float32))
            self.assertAlmostEqual(found, bpm, delta=.06)
            off = (first - start) * bpm / 60 % 1
            self.assertLess(min(off, 1 - off) * 60 / bpm, .03, (bpm, first))
        self.assertEqual(beat.tempo(np.zeros((sound.SR * 10, 2), np.float32)), (None, 0.0))

    def test_uploaded_song_becomes_voice_and_music(self):
        with tempfile.TemporaryDirectory() as d:
            s = Store(d, KINDS); raw = sound.encode(tone(440) + tone(100), "wav")
            id = s.add("parcheta", {"title": "П", "status": "chaka", "language": None}, {"original": raw})
            files, fields = tracks.TrackTask(s, *both()).run(id, lambda *a: None)
            voice, music = sound.decode(files["glas.mp3"]), sound.decode(files["muzika.mp3"])
            self.assertGreater(power(voice, 440, 1, 11), .1); self.assertLess(power(voice, 100, 1, 11), .01)
            self.assertGreater(power(music, 100, 1, 11), .1); self.assertLess(power(music, 440, 1, 11), .01)
            self.assertEqual(len(voice), len(music)); self.assertEqual(fields["lines"][1]["start"], 4)

    def test_phone_recordings_are_read(self):
        import subprocess
        with tempfile.TemporaryDirectory() as d:
            subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=440:duration=6", f"{d}/a.m4a"], check=True)
            raw = Path(f"{d}/a.m4a").read_bytes()
        self.assertAlmostEqual(sound.length(raw), 6, delta=.1); self.assertAlmostEqual(len(sound.decode(raw)) / sound.SR, 6, delta=.1)

    def test_levels_between_tracks_are_kept(self):
        a, b = (sound.decode(x) for x in sound.encode_together([tone(440) * 9, tone(100) * 3], "wav"))
        self.assertAlmostEqual(sound.rms(a) / sound.rms(b), 3, delta=.01)

    def test_song_with_missing_lines_is_made_again_once(self):
        for deaf, made in (((), 1), (("пет", "шест"), 2)):
            e = FakeEngine(deaf=deaf); pipeline.make(ORDER, {}, None, e, e, lambda *a: None)
            self.assertEqual(e.songs, made)

    def test_lines_are_found_in_misheard_words(self):
        rows = {1: "Кучето лае, вика ме на двора", 2: "Пеем заедно", 4: "Този ден хубав не е само сън"}
        times = align.line_times(rows, [("Кулче", 1, 2), ("това", 2, 3), ("е,", 3, 3.5), ("викаме", 3.5, 4.5), ("на", 4.5, 5), ("двора", 5, 6),
                                        ("Този", 9, 10), ("ден", 10, 11), ("кубав", 11, 12), ("не", 12, 13), ("е", 13, 14), ("само", 14, 15), ("сън", 15, 16)])
        self.assertEqual(sorted(times), [1, 4])
        self.assertAlmostEqual(times[1][1], 6, delta=.3); self.assertAlmostEqual(times[4][0], 9)
        self.assertEqual(align.spread(times, rows)[2], (times[1][1], times[4][0]))

    def test_lines_of_another_song_are_not_heard(self):
        rows = {1: "О, щом засвири тромпетът пак", 2: "аз ще танцувам с вас до мрак", 3: "ще пеем всички с весел звук"}
        sung = "Кучето лае вика ме на двора този ден хубав не е само сън чукай по масата пляскай с ръцете да ни чуе и татко и мама"
        self.assertEqual(align.line_times(rows, [(w, i, i + 1) for i, w in enumerate(sung.split())]), {})

    def test_played_tune_goes_to_the_singer(self):
        from score import for_singing
        head = 'X:1\nL:1/16\nV: Vocal clef=treble\nV: Ins clef=treble\nK:C\n% verse\n'
        played = head + 'V: Vocal\n"C"z8"G"z8|"F"z16|\nV: Ins\nc\'4e\'8^f\'4-|Z|\n'
        self.assertEqual(for_singing(played), head + 'V: Vocal\n"C"c4e4-"G"e4^f4-|"F"z16|\nV: Ins\nz8z8|z16|\n')
        sung = head + 'V: Vocal\n"C"c8e8|\nV: Ins\nz16|\n'
        self.assertEqual(for_singing(sung), sung)
        low = head + 'V: Vocal\n"Am"C8^E,8-|\nV: Ins\nc16|\n'
        self.assertEqual(for_singing(low), head + 'V: Vocal\n"Am"c8^E8-|\nV: Ins\nc16|\n')

    def test_no_instrument_takes_the_lead_from_the_singer(self):
        text = lyrics.caption("bright cornet lead, lead guitar, warm lead vocal")
        self.assertTrue(text.startswith("bright cornet fills, guitar fills, warm lead vocal."), text)


if __name__ == "__main__":
    unittest.main()
