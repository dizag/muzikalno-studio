// Екранът на един дек: вълна, колело, темпо и квадратни бутони. Само показва и предава натисканията.
import { el, clock } from "./common.js";
import { drawNear, farView, peaks } from "./wave.js";
import { button, press, slider } from "./controls.js";
import { Jog } from "./jog.js";

const LOOPS = [1, 2, 4, 8, 16], NUDGE = .01, JOG_PUSH = .1;

export class DeckView {
  constructor(root, name, deck, { sync }) {
    Object.assign(this, { deck, name, data: null });
    const near = el("canvas", { className: "near" }), far = el("canvas", { className: "far" });
    near.setAttribute("aria-hidden", "true"); far.setAttribute("aria-hidden", "true");
    Object.assign(this, { near, far, title: el("h2", { id: `${root.id.slice(-1)}-h`, textContent: `Дек ${name}` }), info: el("p", { className: "hint", textContent: "Избери песен от списъка долу" }),
      bpm: el("output", { className: "bpm", textContent: "–" }), note: el("p", { className: "error" }) });
    this.bpm.setAttribute("aria-label", `Удари в минута, дек ${name}`);
    this.bpm.setAttribute("aria-live", "off");
    this.note.setAttribute("role", "alert");
    this.place = el("input", { type: "range", min: 0, max: 1, step: .1, value: 0 });
    this.place.setAttribute("aria-label", `Място в песента, дек ${name}`);
    this.place.onchange = () => deck.jump(Number(this.place.value));
    // Свири ли, колелото само побутва; спряло ли е, мести песента.
    this.jog = new Jog((seconds) => deck.playing ? deck.nudge(seconds * JOG_PUSH) : deck.jump(Math.max(0, deck.position() + seconds)));
    this.play = button("▶", `Пусни дек ${name}`, () => deck.toggle());
    this.cue = button("CUE", "", () => deck.pressCue());
    this.sync = button("SYNC", "", sync);
    this.play.className = "round play"; this.cue.className = "round cue"; this.sync.className = "sync";
    this.hot = [0, 1, 2, 3].map((i) => { const b = button(String(i + 1), "", (e) => e.shiftKey ? deck.clearHot(i) : deck.pressHot(i)); b.className = "pad"; return b; });
    this.clear = button("Изчисти точките", `Изчисти точките на дек ${name}`, () => this.hot.forEach((_, i) => deck.clearHot(i)));
    this.clear.className = "quiet";
    this.loops = LOOPS.map((n) => button(String(n), `Повтаряй ${n} ${n === 1 ? "удар" : "удара"}`, () => deck.setLoop(n)));
    this.tempo = slider("Темпо", .6, 1.5, .001, 1, (v) => deck.setRate(v));
    const set = (legend, className, ...items) => el("fieldset", { className }, el("legend", { textContent: legend }), ...items);
    root.append(
      el("div", { className: "screen" }, el("div", { className: "now" }, this.title, this.info), this.bpm, near, el("div", { className: "whole" }, far, this.place)), this.note,
      el("div", { className: "surface" },
        el("div", { className: "platter" }, this.jog.node, el("div", { className: "transport" }, this.cue, this.play)),
        el("div", { className: "performance" }, set("Точки за скок", "hot", ...this.hot), this.clear, set("Повтаряне, удари", "loops", ...this.loops)),
        el("div", { className: "pitch" }, this.sync, this.tempo.row, el("div", { className: "bend" }, button("−", `Побутни назад дек ${name}`, () => deck.nudge(-NUDGE)), button("+", `Побутни напред дек ${name}`, () => deck.nudge(NUDGE))))));
    deck.changed = () => this.refresh();
    this.refresh();
  }
  say(text) { this.note.textContent = text; }
  show(title, buffers) {
    this.data = peaks(buffers);
    this.whole = farView(this.data, buffers.music.duration);
    this.place.max = buffers.music.duration;
    this.title.textContent = `${this.name}: ${title}`;
    this.refresh();
  }
  refresh() {
    const { deck } = this, empty = !deck.buffers;
    for (const b of [this.play, this.cue, this.place, this.clear, ...this.hot]) b.disabled = empty;
    for (const b of [this.sync, ...this.loops]) b.disabled = !deck.grid;
    this.play.textContent = deck.playing ? "❚❚" : "▶";
    this.play.setAttribute("aria-label", `${deck.playing ? "Спри" : "Пусни"} дек ${this.name}`);
    press(this.play, deck.playing);
    press(this.sync, deck.master);
    this.hot.forEach((b, i) => { const at = deck.hot[i]; press(b, at !== null); b.setAttribute("aria-label", at === null ? `Запомни точка ${i + 1}` : `Скочи на точка ${i + 1}, ${clock(at)}`); });
    this.loops.forEach((b, i) => press(b, deck.loopBeats === LOOPS[i]));
    this.tempo.input.value = deck.rate;
  }
  draw() {
    const { deck } = this;
    if (!this.data) return;
    const state = { at: deck.position(), rate: deck.rate, grid: deck.grid, loop: deck.transport.loop, hot: deck.hot };
    drawNear(this.near, this.data, state);
    this.whole(this.far, state);
    this.jog.show(state.at);
    if (!this.place.matches(":active")) this.place.value = state.at;
    const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    put(this.info, `${clock(state.at)} / ${clock(deck.transport.duration)}${deck.bpm ? "" : " · няма ясен ритъм"}`);
    put(this.bpm, deck.bpm ? deck.bpm.toFixed(1) : "–");
  }
}
