"""Заявките през истински сървър на този компютър, с подставен музикант."""
import json, ssl, sys, tempfile, threading, time, unittest, urllib.error, urllib.request
from pathlib import Path
sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[1])]
import access, sound, states
from app import App
from catalogue import Catalogue
from outside import Outside
from errors import Bad
from http_server import Server
from fake import FakeEngine, tone


class FakeSource:
    def __init__(self, name, use): self.name, self.label, self.use, self.asked = name, name.title(), use, 0
    def search(self, words):
        self.asked += 1
        return [{"id": str(i), "title": t, "author": "Ann", "seconds": 12, "license": "CC BY", "page": "https://a.test/", "url": f"https://a.test/{i}"} for i, t in enumerate((words, "sexy beat"))]


class Web(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory(); e = FakeEngine()
        cls.songs, cls.sounds = FakeSource("muzika", "pesen"), FakeSource("zvuci", "zvuk")
        cls.app = App(cls.dir.name, e, e, e, Catalogue(cls.dir.name, lambda url, limit: sound.encode(tone(440), "mp3"), [cls.songs, cls.sounds]))
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); tls.load_cert_chain(*access.certificate(cls.dir.name, ["localhost"], ["127.0.0.1"]))
        cls.server = Server(("127.0.0.1", 0), cls.app, tls)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.cookie = f"{access.COOKIE}={cls.app.access.token}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown(); cls.server.server_close(); cls.dir.cleanup()

    def call(self, path, body=None, method=None, cookie=True, **headers):
        data = body if isinstance(body, (bytes, type(None))) else json.dumps(body).encode()
        h = {"X-Studio": "1", **({"Cookie": self.cookie} if cookie else {}), **{k.replace("_", "-"): v for k, v in headers.items()}}
        q = urllib.request.Request(f"https://127.0.0.1:{self.server.server_address[1]}{path}", data, h, method=method)
        try:
            with urllib.request.urlopen(q, context=ssl._create_unverified_context(), timeout=20) as r:
                raw = r.read(); return r.status, json.loads(raw) if "json" in r.headers["Content-Type"] else raw
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def ready(self, id):
        for _ in range(100):
            t = next(t for t in self.call("/api/library")[1]["tracks"] if t["id"] == id)
            if t["status"] in ("gotova", "greshka"): return t
            time.sleep(.05)

    def test_pages_are_served_and_data_is_locked(self):
        for page in ("/", "/karaoke", "/mikser", "/common.js", "/capture-worklet.js"):
            self.assertEqual(self.call(page, cookie=False)[0], 200, page)
        for path in ("/api/library", "/api/parcheta/000000000000/glas.mp3"):
            self.assertEqual(self.call(path, cookie=False)[0], 401, path)
        self.assertEqual(self.call("/api/miksove", b"x", cookie=False)[0], 401)

    def test_examples_are_locked_complete_and_read_only(self):
        self.assertEqual(self.call("/api/primeri", cookie=False)[0], 401)
        self.assertEqual(self.call("/api/primeri/trompet/glas.mp3", cookie=False)[0], 401)
        shown = self.call("/api/primeri")[1]["examples"]; self.assertEqual([e["id"] for e in shown], ["trompet", "zaedno"])
        for e in shown:
            times = [t for l in e["lines"] for t in (l["start"], l["end"])]
            self.assertEqual(times, sorted(times)); self.assertLessEqual(times[-1], e["seconds"]); self.assertGreater(e["bpm"], 0)
            for name in ("glas", "muzika", "pesen"):
                self.assertGreater(len(self.call(f"/api/primeri/{e['id']}/{name}.mp3")[1]), 1_000_000)
        for path in ("/api/primeri/nyama/glas.mp3", "/api/primeri/trompet/info.json", "/api/primeri/../glas.mp3"):
            self.assertEqual(self.call(path)[0], 404, path)
        self.assertEqual(self.call("/api/primeri/trompet", method="DELETE")[0], 404)

    def test_track_life(self):
        wav = sound.encode(tone(440) + tone(100), "wav")
        status, made = self.call("/api/parcheta", wav, X_Name="Song%201"); self.assertEqual(status, 200)
        track = self.ready(made["id"]); self.assertEqual((track["status"], track["title"]), ("gotova", "Song 1"))
        base = f"/api/parcheta/{made['id']}"
        for name in ("glas", "muzika"): self.assertGreater(len(self.call(f"{base}/{name}.mp3")[1]), 1000)
        self.assertEqual(self.call(f"{base}/original")[0], 404)
        self.assertEqual(self.call(f"{base}/dumi", {"lines": ["x"]})[0], 400)
        self.assertEqual(self.call(f"{base}/dumi", {"lines": ["x", "y"]})[0], 200)
        self.assertEqual([(l["text"], l["start"]) for l in self.ready(made["id"])["lines"]], [("x", 1), ("y", 4)])
        self.assertEqual(self.call(base, method="DELETE")[0], 200); self.assertEqual(self.call(f"{base}/glas.mp3")[0], 404)

    def test_mix_is_kept_and_can_be_mixed_again(self):
        wav = sound.encode(tone(440), "wav")
        self.assertEqual(self.call("/api/miksove", wav, X_Name="M", X_Place="other")[0], 400)
        id = self.call("/api/miksove", wav, X_Name="M", X_Place="karaoke")[1]["id"]
        self.assertAlmostEqual(len(sound.decode(self.call(f"/api/miksove/{id}/miks.mp3")[1])) / sound.SR, 12, delta=.1)
        self.assertEqual(self.ready(self.call("/api/parcheta/ot", {"kind": "miksove", "id": id})[1]["id"])["title"], "M")
        self.assertEqual(self.call("/api/parcheta/ot", {"kind": "glasove", "id": id})[0], 400)

    def test_bad_files_are_refused(self):
        self.assertEqual(self.call("/api/parcheta", b"not sound", X_Name="a")[0], 400)
        self.assertEqual(self.call("/api/parcheta", sound.encode(tone(440, 2), "wav"), X_Name="a")[0], 400)

    def test_free_music_is_found_heard_and_taken(self):
        self.assertEqual([x["use"] for x in self.call("/api/katalog")[1]["sources"]], ["pesen", "zvuk"])
        for _ in range(2): items = self.call("/api/katalog/muzika?q=funk%20brass")[1]["items"]
        self.assertEqual(([i["title"] for i in items], self.songs.asked), (["funk brass"], 1))
        self.assertNotIn("url", items[0]); base = f"/api/katalog/{items[0]['id']}"
        self.assertEqual(self.call(f"{base}/zvuk", Range="bytes=0-9")[0], 206)
        self.assertEqual(len(self.call(f"{base}/zvuk", Range="bytes=0-9")[1]), 10)
        track = self.ready(self.call(f"{base}/vzemi", {"for": "pesen"})[1]["id"])
        self.assertEqual((track["title"], track["credit"], track["status"]), ("funk brass", "Ann · CC BY", "gotova"))
        self.assertEqual(self.call(f"{base}/vzemi", {"for": "drugo"})[0], 400)
        self.assertEqual(self.call(f"{base}/vzemi", {"for": "pesen"}, cookie=False)[0], 401)
        for path in ("/api/katalog/0000000000000000/zvuk", "/api/katalog/nyama?q=a"): self.assertEqual(self.call(path)[0], 404, path)
        self.assertEqual(self.call("/api/katalog/muzika?q=", cookie=True)[0], 400)

    def test_sample_life(self):
        id = self.call("/api/proby", sound.encode(tone(440, 40), "wav"), X_Name="Horn")[1]["id"]
        self.assertAlmostEqual(len(sound.decode(self.call(f"/api/proby/{id}/zvuk.wav")[1])) / sound.SR, 30, delta=.01)
        found = self.call("/api/katalog/zvuci?q=horn")[1]["items"][0]["id"]
        self.assertEqual(self.call(f"/api/katalog/{found}/vzemi", {"for": "zvuk"})[0], 200)
        self.assertEqual([x["title"] for x in self.call("/api/proby")[1]["samples"]], ["horn", "Horn"])
        self.assertEqual(self.call("/api/proby", sound.encode(tone(440) * 0, "wav"), X_Name="a")[0], 400)
        self.assertEqual(self.call(f"/api/proby/{id}", method="DELETE")[0], 200); self.assertEqual(self.call(f"/api/proby/{id}/zvuk.wav")[0], 404)

    def test_song_page_life(self):
        wav = sound.encode(tone(440), "wav")
        self.assertEqual(self.call("/api/glasove", wav, X_Name="A", cookie=False)[0], 401)
        self.assertEqual(self.call("/api/glasove", sound.encode(tone(440, 5), "wav"), X_Name="A")[1]["error"], "Записът е 5 секунди, трябват поне 8")
        self.assertEqual(self.call("/api/glasove", b"not sound", X_Name="A")[1]["error"], "Този файл не може да се прочете като звук")
        self.assertIn("Почти нищо", self.call("/api/glasove", sound.encode(tone(440) * 0, "wav"), X_Name="A")[1]["error"])
        self.assertEqual(self.call("/api/glasove", wav, X_Name="A" * 31)[1]["error"], "Името: между 1 и 30 знака")
        voice = self.call("/api/glasove", wav, X_Name="%D0%90%D0%BD%D0%B8")[1]["id"]
        self.assertGreater(len(self.call(f"/api/glasove/{voice}/glas.wav")[1]), 1000)
        for shift, status in ((13, 400), ("2", 400), (-5, 200)): self.assertEqual(self.call(f"/api/glasove/{voice}", {"shift": shift})[0], status)
        melody = self.call("/api/melodii", sound.encode(tone(440, 5), "wav"))[1]["id"]
        self.assertEqual(self.call(f"/api/melodii/{melody}", method="DELETE")[0], 404)
        self.assertEqual(self.call("/api/opis", {"text": "funk"})[1], {"sound": "brass band, funk"})
        self.assertEqual(self.call("/api/opis", {"text": " "})[0], 400)
        order = {"title": "T", "style": "pop", "tempo": "sredno", "melody": melody, "parts": [{"kind": "kuplet", "text": "едно\nдве", "who": [voice]}]}
        for wrong in ({"tempo": "x"}, {"parts": []}, {"parts": [{"kind": "x"}]}, {"title": ""}): self.assertEqual(self.call("/api/pesni", order | wrong)[0], 400, wrong)
        self.assertEqual(self.call("/api/pesni", order | {"melody": "0" * 12})[0], 404)
        song = self.call("/api/pesni", order)[1]["id"]
        for _ in range(200):
            state = self.call("/api/state")[1]; made = next(s for s in state["songs"] if s["id"] == song)
            if made["status"] in ("gotova", "greshka"): break
            time.sleep(.05)
        self.assertEqual((made["status"], made["step"], made["fraction"]), ("gotova", "", 1))
        self.assertEqual([(v["name"], v["shift"]) for v in state["voices"]], [("Ани", -5)])
        self.assertEqual(self.call(f"/api/pesni/{song}/pesen.mp3", Range="bytes=0-9")[0], 206)
        self.assertEqual(self.ready(self.call("/api/parcheta/ot", {"kind": "pesni", "id": song})[1]["id"])["language"], "bg")
        self.app.store.change("pesni", song, status="raboti"); self.assertEqual(self.call(f"/api/pesni/{song}", method="DELETE")[0], 400)
        self.app.store.change("pesni", song, status="gotova")
        for path in (f"/api/pesni/{song}", f"/api/glasove/{voice}"): self.assertEqual(self.call(path, method="DELETE")[0], 200)
        self.assertEqual(self.call("/api/state")[1], {"voices": [], "songs": []})

    def test_page_and_server_use_the_same_states(self):
        page = self.call("/progress.js", cookie=False)[1].decode()
        for word in (states.WAITING, states.RUNNING, states.READY, states.FAILED): self.assertIn(f'"{word}"', page)

    def test_entering_needs_the_code_and_our_page(self):
        self.assertEqual(self.call("/api/vhod", {"code": "wrong"}, cookie=False)[1]["error"], "Кодът не е верен")
        self.assertEqual(self.call("/api/vhod", {"code": self.app.access.code}, cookie=False)[0], 200)
        self.assertEqual(self.call("/api/opis", {"text": "funk"}, X_Studio="0")[0], 403)
        for method in ("GET", "DELETE"): self.assertEqual(self.call("/api/nyama", method=method)[0], 404)

    def test_only_known_hosts_are_reached(self):
        web = Outside(("a.test",))
        for url in ("http://a.test/", "https://b.test/", "https://127.0.0.1/", "https://a.test:8443/", "https://a.test.evil.test/", "file:///etc/passwd"):
            with self.assertRaises(Bad, msg=url): web.allow(url)
        web.allow("https://a.test/x")


if __name__ == "__main__":
    unittest.main()
