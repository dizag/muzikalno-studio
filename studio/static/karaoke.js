import { $, el, api, onSubmit, clock } from "./common.js";
import { Library, saveMix } from "./library.js";
import { SONG_SOURCES } from "./song-sources.js";
import { loadStems, rms } from "./stems.js";
import { Capture } from "./capture.js";
import { KaraokeMix, pathDelay, render } from "./karaoke-mix.js";
import { wav } from "./wav.js";
import { Guide } from "./guide.js";
import { KARAOKE_STEPS, karaokeStage } from "./guide-karaoke.js";

const KNOBS = {
  music: ["Музика", 0, 1.5, .01, .8], guide: ["Оригинален глас", 0, 1.5, .01, 0], voice: ["Моят глас", 0, 2.5, .01, 1.1],
  echo: ["Ехо", 0, .5, .01, .08], shift: ["Гласът идва", -.4, .4, .01, 0] };
const settings = Object.fromEntries(Object.entries(KNOBS).map(([k, v]) => [k, v[4]]));
const show = (k, v) => k === "shift" ? (v ? `${Math.abs(v * 1000).toFixed(0)} мс ${v < 0 ? "по-рано" : "по-късно"}` : "точно") : `${Math.round(v * 100)}%`;

let context, lag = 0, track, stems, takes = [], run = null, loading = 0, count = 0;
const trouble = (e) => { $("#trouble").textContent = e?.message ?? e ?? ""; };

// --- пускане и запис ---
const position = () => run ? Math.min(stems.music.duration, Math.max(run.from, run.from + context.currentTime - run.when)) : Number($("#place").value);
async function start(singing) {
  trouble("");
  await context.resume();
  const mic = singing ? await Capture.open(context) : null;
  let from = Number($("#place").value);
  if (from > stems.music.duration - 1) from = 0;
  const mix = new KaraokeMix(context, stems, takes, settings), when = context.currentTime + .15;
  mix.start(when, from, settings.shift);
  run = { mix, mic, from, when };
  buttons();
  requestAnimationFrame(tick);
}
function stop() {
  if (!run) return;
  const { mix, mic, from, when } = run, at = position();
  const sung = mic?.stop(), delay = (mic?.delay ?? 0) + lag;
  mix.stop();
  run = null;
  if (sung && at - from > .5) {
    // Отмерено спрямо оригиналния глас: тих микрофон не значи тих запис.
    const target = rms(stems.vocal, .01) || .1, gain = Math.min(12, Math.max(.2, target / (rms(sung.buffer, .01) || target)));
    takes.push({ name: `Запис ${++count}`, buffer: sung.buffer, at: from + sung.start - when - delay, gain, volume: 1, on: true });
    drawTakes();
    $("#place").value = from;
  } else $("#place").value = at >= stems.music.duration - .1 ? 0 : at;
  buttons();
  draw();
}
function tick() {
  if (!run) return;
  $("#place").value = position();
  if (run.mic) $("#level").value = Math.min(1, run.mic.level * 4);
  draw();
  if (position() >= stems.music.duration - .02) stop(); else requestAnimationFrame(tick);
}
function buttons() {
  const singing = Boolean(run?.mic);
  $("#play").textContent = run && !singing ? "■ Спри" : "▶ Слушай";
  $("#sing").textContent = singing ? "■ Спри записа" : "● Пей";
  $("#sing").setAttribute("aria-pressed", singing);
  $("#play").disabled = singing;
  $("#sing").disabled = Boolean(run) && !singing;
  $("#place").disabled = Boolean(run);
  $("#level").hidden = !singing;
  $("#save .main").disabled = Boolean(run) || !takes.length;
}
function press(singing) {
  const button = singing ? $("#sing") : $("#play");
  return async () => {
    if (run) return stop();
    button.disabled = true;
    try { await start(singing); } catch (e) { trouble(e); } finally { buttons(); }
  };
}

// --- екран ---
function draw() {
  const at = position(), lines = track.lines, next = lines.findIndex((l) => l.end > at), now = lines[next];
  const [a, b] = document.querySelectorAll("#words .line");
  a.textContent = now ? now.text : lines.length ? "♪" : "Няма разпознати думи";
  a.classList.toggle("soon", Boolean(now) && now.start > at + .15);
  b.textContent = lines[next + 1] && now ? lines[next + 1].text : "";
  $("#time").textContent = clock(at);
}
function drawTakes() {
  $("#takes").replaceChildren(...takes.map((take) => {
    const on = el("input", { type: "checkbox", checked: take.on }), volume = el("input", { type: "range", min: 0, max: 2, step: .01, value: take.volume });
    volume.setAttribute("aria-label", `Сила на ${take.name}`);
    on.onchange = () => { take.on = on.checked; };
    volume.oninput = () => { take.volume = Number(volume.value); };
    const drop = el("button", { type: "button", className: "quiet", textContent: "Изтрий" });
    drop.setAttribute("aria-label", `Изтрий ${take.name}`);
    drop.onclick = () => { takes = takes.filter((t) => t !== take); drawTakes(); buttons(); };
    return el("li", {}, el("label", { className: "chip" }, on, take.name), volume, drop);
  }));
}
const knobs = {};
for (const [key, [label, min, max, step, value]] of Object.entries(KNOBS)) {
  const input = el("input", { type: "range", min, max, step, value }), out = el("output", { textContent: show(key, value) });
  input.oninput = () => { settings[key] = Number(input.value); out.textContent = show(key, settings[key]); run?.mix.set(settings); };
  input.defaultValue = value;
  knobs[key] = input;
  $("#knobs").append(el("label", {}, label, input, out));
}

// --- избор и запазване ---
async function sound() {
  if (!context) { const made = new AudioContext({ latencyHint: "interactive" }); lag = await pathDelay(made.sampleRate); context ??= made; }
  return context;
}
function setTakes(list) { takes = list; count = 0; drawTakes(); buttons(); }
function put(next, loaded) {
  loading++; // отказва песен, която още се отваря
  stop();
  track = next; stems = loaded;
  setTakes([]);
  $("#now-h").textContent = track.title;
  $("#place").max = stems.music.duration; $("#place").value = 0; $("#length").textContent = clock(stems.music.duration);
  $("#fix-text").value = track.lines.map((l) => l.text).join("\n"); $("#fix").hidden = !track.lines.length;
  $("#mix-title").value = track.title.slice(0, 70) + " караоке";
  $("#empty").hidden = true; $("#singing").hidden = false;
  trouble(""); draw();
}
async function choose(next) {
  if (takes.length && !confirm("Незапазените записи ще се изгубят. Да сменя ли песента?")) return;
  const mine = ++loading;
  stop();
  setTakes([]);
  $("#singing").hidden = true; $("#empty").hidden = false;
  $("#now-h").textContent = next.title; $("#empty").textContent = "Отварям…";
  try {
    const loaded = await loadStems(await sound(), next.id);
    if (mine === loading) put(next, loaded);
  } catch (e) { if (mine === loading) $("#empty").textContent = e.message; }
}
$("#play").onclick = press(false);
$("#sing").onclick = press(true);
$("#place").oninput = draw;
onSubmit($("#fix-form"), async () => {
  const lines = $("#fix-text").value.replace(/\n+$/, "").split("\n");
  await api(`parcheta/${track.id}/dumi`, { method: "POST", body: { lines } });
  track.lines = track.lines.map((l, i) => ({ ...l, text: lines[i] }));
  draw();
  $("#fix").open = false;
});
const library = new Library({ root: $("#library"), mixes: $("#mixes"), place: "karaoke", actions: [["Пей това", choose]], sources: SONG_SOURCES });
onSubmit($("#save"), async () => {
  if (run) throw new Error("Първо спри");
  await saveMix($("#mix-title").value, "karaoke", wav(await render(stems, takes, settings)));
  await library.refresh();
  $("#mixes-h").scrollIntoView({ block: "nearest" });
});
new Guide({ steps: KARAOKE_STEPS, stage: karaokeStage({ knobs, context: sound, put, stop, takes: setTakes, busy: () => Boolean(takes.length || run?.mic), current: () => ({ track, stems }),
  play: (from) => { stop(); $("#place").value = from; return start(false); }, result: async () => wav(await render(stems, takes, settings)) }) }).mount($("header"));
addEventListener("beforeunload", (e) => { if (takes.length) e.preventDefault(); });
