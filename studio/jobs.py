"""Опашка: дългите задачи вървят една по една, по реда на поръчване. Не знае какво правят."""
import queue
import threading
import traceback

from states import FAILED, READY, RUNNING, WAITING


class Worker:
    """tasks: {вид: задача}. Задачата има run(id, report) и връща (файлове, полета)."""

    def __init__(self, store, tasks):
        self.store, self.tasks, self.jobs = store, tasks, queue.Queue()
        for kind in tasks:
            for item in store.all(kind):
                if item["status"] in (WAITING, RUNNING):
                    store.change(kind, item["id"], status=FAILED, step="Прекъсната при спиране. Пусни я отново.")
        threading.Thread(target=self._loop, daemon=True).start()

    def add(self, kind, id):
        self.jobs.put((kind, id))

    def _loop(self):
        while True:
            kind, id = self.jobs.get()
            try:
                self._run(kind, id)
            except Exception as error:
                traceback.print_exc()
                missing = isinstance(error, KeyError)
                self._fail(kind, id, "Нещо избрано вече е изтрито" if missing else str(error)[:300])

    def _fail(self, kind, id, why):
        try:
            self.store.change(kind, id, status=FAILED, step=why)
        except KeyError:
            pass  # самата задача е изтрита, докато чака

    def _run(self, kind, id):
        def report(step, fraction):
            self.store.change(kind, id, status=RUNNING, step=step, fraction=round(fraction, 3))

        files, fields = self.tasks[kind].run(id, report)
        for name, data in files.items():
            self.store.path(kind, id, name).write_bytes(data)
        self.store.change(kind, id, status=READY, step="", fraction=1, **fields)
