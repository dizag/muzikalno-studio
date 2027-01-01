// Откъде идва нов звук за бутон. Всеки източник прави свой ред и вика give({blob или id, name}).
import { el } from "./common.js";
import { Capture } from "./capture.js";
import { FreeMusic } from "./free-music.js";
import { slice, trim } from "./clip.js";
import { wav } from "./wav.js";

const button = (textContent, act) => { const b = el("button", { type: "button", textContent }); b.onclick = act; return b; };

export const fromFile = () => (give) => {
  const file = el("input", { type: "file", accept: "audio/*,.mp3,.m4a,.wav,.flac,.ogg" });
  file.onchange = async () => { const f = file.files[0]; if (f) await give({ blob: f, name: f.name.replace(/\.[^.]+$/, "") }); file.value = ""; };
  return el("label", {}, "Файл от компютъра", file);
};
export const fromMic = (context) => (give, fail) => {
  let mic = null, limit;
  const b = button("● Запиши с микрофона", async () => {
    if (!mic) {
      b.disabled = true;
      try { await context.resume(); mic = await Capture.open(context); b.textContent = "■ Готово"; b.setAttribute("aria-pressed", true); limit = setTimeout(() => b.click(), 30000); } catch (e) { fail(e); }
      b.disabled = false;
      return;
    }
    clearTimeout(limit);
    const got = mic.stop();
    mic = null;
    b.textContent = "● Запиши с микрофона"; b.setAttribute("aria-pressed", false);
    try { if (got) await give({ blob: wav(trim(context, got.buffer)), name: "Мой звук" }); } catch (e) { fail(e); }
  });
  b.className = "record";
  return b;
};
// Повтаряното парче на дека, а без повтаряне следващите четири удара.
export const fromDeck = (context, deck, name) => (give, fail) => button(`Отрежи от дек ${name}`, async () => {
  try {
    if (!deck.buffers) throw new Error(`Дек ${name} е празен`);
    const at = deck.position(), { start, end } = deck.transport.loop ?? { start: at, end: at + (deck.grid ? 240 / deck.grid.bpm : 2) };
    await give({ blob: wav(slice(context, Object.values(deck.buffers), start, end)), name: `Парче от дек ${name}`, loop: Boolean(deck.transport.loop) });
  } catch (e) { fail(e); }
});
export const fromFree = () => (give) => {
  const box = el("details", {}, el("summary", { textContent: "Търси безплатен звук" }));
  new FreeMusic({ root: box, use: "zvuk", label: "Сложи", take: give });
  return box;
};
