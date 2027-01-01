"""Сглобява студиото: кои части има, къде се пазят нещата им и кой върши дългите задачи."""
import examples
import freemusic
import library
import samples
import songs
import voices
from access import Access
from jobs import Worker
from pipeline import SongTask
from routes import Router
from store import Store
from tracks import TrackTask

PARTS = tuple(module.PART for module in (voices, songs, library, samples, freemusic, examples))


class App:
    def __init__(self, folder, engine, listener, describer, catalogue=None):
        self.router = Router(PARTS)
        self.store, self.access = Store(folder, self.router.kinds), Access(folder)
        self.describer, self.catalogue = describer, catalogue
        self.worker = Worker(self.store, {"pesni": SongTask(self.store, engine, listener), "parcheta": TrackTask(self.store, engine, listener)})
