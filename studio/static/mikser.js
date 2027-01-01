import { $, onSubmit, clock } from "./common.js";
import { Library, saveMix } from "./library.js";
import { loadStems } from "./stems.js";
import { Strip } from "./strip.js";
import { Deck } from "./deck.js";
import { DeckView } from "./deck-view.js";
import { ChannelView } from "./channel-view.js";
import { untilBeat } from "./grid.js";
import { Sampler } from "./sampler.js";
import { SamplerView } from "./sampler-view.js";
import { PadStore } from "./pad-store.js";
import { fromDeck, fromFile, fromFree, fromMic } from "./pad-sources.js";
import { SONG_SOURCES } from "./song-sources.js";
import { button, press } from "./controls.js";
import { MixRecorder } from "./mix-recorder.js";
import { Guide } from "./guide.js";
import { mixerStage } from "./guide-mikser-stage.js";
import { MIXER_STEPS } from "./guide-mikser.js";

const LIMIT = 1800; // сървърът пази до 30 минути
const context = new AudioContext({ latencyHint: "interactive" });
const master = new GainNode(context, { gain: .9 }), limit = new DynamicsCompressorNode(context, { threshold: -2, knee: 0, ratio: 20, attack: .002, release: .1 });
master.connect(limit).connect(context.destination);
const recorder = new MixRecorder(context, limit);

// --- двата дека ---
const sides = ["A", "B"].map((name) => { const strip = new Strip(context, master); return { name, strip, deck: new Deck(context, strip), turn: 0 }; });
sides.forEach((side, i) => {
  const other = sides[1 - i].deck;
  side.view = new DeckView($(`#deck-${side.name.toLowerCase()}`), side.name, side.deck, { sync: () => sync(side.deck, other) });
  side.channel = new ChannelView($(`#channel-${side.name.toLowerCase()}`), side.name, context, side.strip);
  side.deck.retimed = () => { if (other.master === side.deck) other.follow(); };
});
function sync(deck, other) {
  if (!deck.grid) return;
  if (!deck.master && other.master) other.setMaster(null);
  deck.setMaster(deck.master ? null : other);
}
function put(side, title, buffers, grid) {
  side.turn++; // отказва песен, която още се отваря
  side.title = title;
  side.deck.load(buffers, grid);
  side.view.say("");
  side.view.show(title, buffers);
}
async function load(side, track) {
  const { deck, view } = side;
  if (deck.playing) return view.say(`Първо спри дек ${side.name}`);
  const turn = ++side.turn;
  view.say("");
  view.info.textContent = "Отварям…";
  try {
    const buffers = await loadStems(context, track.id);
    if (turn !== side.turn || deck.playing) return;
    put(side, track.title, buffers, track.bpm ? { bpm: track.bpm, first: track.first } : null);
  } catch (e) { if (turn === side.turn) view.say(e.message); }
}
(function frame() {
  for (const { deck, view, channel } of sides) { deck.checkEnd(); view.draw(); channel.draw(); }
  requestAnimationFrame(frame);
})();
// Браузърът пуска звук едва след първото докосване.
for (const event of ["pointerdown", "keydown"]) addEventListener(event, () => context.resume(), true);

// --- среда ---
function cross() {
  const x = Number($("#cross").value) * Math.PI / 2;
  sides[0].strip.setSide(Math.cos(x)); sides[1].strip.setSide(Math.sin(x));
}
$("#cross").oninput = cross;
$("#cross").ondblclick = () => { $("#cross").value = .5; cross(); };
$("#master").oninput = () => master.gain.setTargetAtTime(Number($("#master").value), context.currentTime, .012);
cross();

// --- квадратните бутони ---
const PADS = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyR", "KeyT", "KeyY", "KeyP", "KeyV", "KeyB", "KeyN", "KeyM"];
let inBeat = false;
// В ритъма: звукът чака следващия удар на дека, който свири.
const soon = (now) => {
  const lead = sides.map((s) => s.deck).filter((d) => d.playing && d.grid).sort((a, b) => Boolean(a.master) - Boolean(b.master))[0];
  return inBeat && lead ? now + untilBeat(lead.grid, lead.position(now), lead.rate) : now;
};
const sampler = new Sampler(context, master, PADS.length, soon);
const pads = new SamplerView({ root: $("#sampler"), context, sampler, store: new PadStore(), letters: PADS.map((code) => code.slice(3)),
  sources: [fromFile(), fromMic(context), ...sides.map(({ deck, name }) => fromDeck(context, deck, name)), fromFree()] });
const beat = button("В ритъма", "", () => { inBeat = !inBeat; press(beat, inBeat); });
press(beat, false);
pads.addTool(beat);

// --- запис ---
let recording = null, mix = null;
async function stopRecording() {
  clearInterval(recording);
  recording = null;
  mix = await recorder.stop();
  $("#rec").textContent = "● Запиши микса"; $("#rec").setAttribute("aria-pressed", false); $("#rec").disabled = true;
  $("#rec-state").textContent = "Дай му име и го запази.";
  $("#save").hidden = false;
  $("#mix-title").focus();
}
$("#rec").onclick = () => {
  if (recording) return stopRecording();
  recorder.start();
  const since = context.currentTime, show = () => { const s = context.currentTime - since; $("#rec").textContent = `■ Спри записа ${clock(s)}`; if (s > LIMIT - 5) stopRecording(); };
  $("#rec").setAttribute("aria-pressed", true); $("#rec-state").textContent = "";
  recording = setInterval(show, 500);
  show();
};
function forget() { mix = null; $("#save").hidden = true; $("#save").reset(); $("#rec").disabled = false; $("#rec-state").textContent = ""; }
$("#drop").onclick = () => { if (confirm("Да изхвърля ли този запис?")) forget(); };
const library = new Library({ root: $("#library"), mixes: $("#mixes"), place: "mikser", actions: sides.map((side) => [`Към ${side.name}`, (track) => load(side, track)]), sources: SONG_SOURCES });
onSubmit($("#save"), async () => {
  await saveMix($("#mix-title").value, "mikser", mix);
  forget();
  $("#rec-state").textContent = "Запазен е.";
  await library.refresh();
});
new Guide({ stage: mixerStage({ context, out: limit, sides, put, pads, beat, busy: () => Boolean(recording || mix) }), steps: MIXER_STEPS }).mount($("header"));
addEventListener("beforeunload", (e) => { if (mix || recording) e.preventDefault(); });

// --- клавиши: по място на клавиатурата, за да работят и на кирилица ---
const fade = (v) => () => { $("#cross").value = v; cross(); };
const keys = { KeyZ: fade(0), KeyX: fade(.5), KeyC: fade(1) };
[["KeyQ", "KeyW", "KeyE", "Digit1", "Digit2", "Digit3", "Digit4"], ["KeyU", "KeyI", "KeyO", "Digit7", "Digit8", "Digit9", "Digit0"]].forEach(([play, cue, match, ...hot], i) => {
  const { deck } = sides[i];
  keys[play] = () => deck.toggle(); keys[cue] = () => deck.pressCue(); keys[match] = () => sync(deck, sides[1 - i].deck);
  hot.forEach((code, n) => { keys[code] = () => deck.pressHot(n); });
});
PADS.forEach((code, i) => { keys[code] = () => pads.hit(i); });
addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input:not([type=range]), textarea, select") || !keys[e.code]) return;
  e.preventDefault();
  keys[e.code]();
});
