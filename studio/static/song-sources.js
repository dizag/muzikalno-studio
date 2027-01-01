// Откъде още идват песни. Всеки източник е функция (списък) => елемент; от списъка ползва само upload и refresh.
import { el, clock } from "./common.js";
import { FreeMusic } from "./free-music.js";
import { TabSound, canHearTabs } from "./tab-sound.js";
const LONGEST = 590; // сървърът приема до 10 минути

export const freeSongs = (library) => {
  const box = el("details", {}, el("summary", { textContent: "Търси безплатна музика" }));
  new FreeMusic({ root: box, use: "pesen", label: "Вземи", take: () => library.refresh() });
  return box;
};
export const tabSongs = (library) => {
  const name = el("input", { maxLength: 80, autocomplete: "off", placeholder: "Както искаш да се казва" }), b = el("button", { type: "button", textContent: "● Избери раздел и записвай" });
  const error = el("p", { className: "error" }); error.setAttribute("role", "alert");
  let sound = null;
  b.disabled = !canHearTabs();
  b.onclick = async () => {
    if (sound) return sound.stop();
    error.textContent = "";
    try { sound = await TabSound.open(); } catch (e) { error.textContent = e.message; return; }
    const since = Date.now(), show = () => { const s = (Date.now() - since) / 1000; b.textContent = `■ Спри записа ${clock(s)}`; if (s > LONGEST) sound.stop(); }, tick = setInterval(show, 500);
    show(); b.setAttribute("aria-pressed", true);
    const blob = await sound.done;
    clearInterval(tick); b.setAttribute("aria-pressed", false); b.disabled = true; b.textContent = "Пращам…";
    try { await library.upload(blob, name.value.trim() || "Запис от браузъра"); name.value = ""; } catch (e) { error.textContent = e.message; }
    sound = null; b.disabled = false; b.textContent = "● Избери раздел и записвай";
  };
  return el("details", {}, el("summary", { textContent: "Запиши звука на друг раздел" }), el("p", { className: "hint", textContent: canHearTabs()
    ? "Отвори песента в друг раздел, избери го тук и отметни да се споделя и звукът. Записва се, докато свири." : "Работи в Chrome и Edge на компютър." }), el("label", {}, "Име", name), b, error);
};
// Пускане на файл с мишката върху списъка.
export const dropSongs = (library) => {
  const note = el("p", { className: "hint drop", textContent: "Може и да пуснеш файл тук с мишката." }); note.setAttribute("role", "status");
  note.ondragover = (e) => { e.preventDefault(); note.classList.add("over"); };
  note.ondragleave = () => note.classList.remove("over");
  note.ondrop = async (e) => {
    e.preventDefault(); note.classList.remove("over");
    for (const file of [...e.dataTransfer.files]) {
      note.textContent = `Качвам „${file.name}“…`;
      try { await library.upload(file, file.name.replace(/\.[^.]+$/, "")); note.textContent = `„${file.name}“ е качена.`; } catch (x) { note.textContent = `${file.name}: ${x.message}`; }
    }
  };
  return note;
};
export const SONG_SOURCES = [dropSongs, freeSongs, tabSongs];
