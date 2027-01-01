// Един дек: свързва мястото в песента, ударите и звука. Другия дек познава само като „главен“ с grid, rate и position().
import { Transport } from "./transport.js";
import { inStep, loopAt, matchPhase, matchTempo, nearest } from "./grid.js";

const AHEAD = .03; // малко напред, за да стане всичко в точния миг
export class Deck {
  constructor(context, strip) {
    Object.assign(this, { context, strip, buffers: null, transport: new Transport(), grid: null, cue: 0, hot: [null, null, null, null], master: null, fold: 1, loopBeats: 0, changed: () => {}, retimed: () => {} });
  }
  get rate() { return this.transport.rate; }
  get playing() { return this.transport.playing; }
  get bpm() { return this.grid && this.grid.bpm * this.rate; }
  position(now = this.context.currentTime) { return this.transport.position(now); }
  load(buffers, grid) {
    Object.assign(this, { buffers, grid, cue: 0, hot: [null, null, null, null], loopBeats: 0 });
    this.transport = new Transport(buffers.music.duration);
    this.follow();
    this.retimed();
    this.changed();
  }
  #when() { return this.context.currentTime + AHEAD; }
  // Една промяна на мястото: сметката и звукът се сменят в един и същ миг.
  #apply(change) {
    const when = this.#when();
    change(when);
    if (!this.transport.loop) this.loopBeats = 0;
    if (this.playing) this.strip.start(this.buffers, { at: this.transport.position(when), rate: this.rate, loop: this.transport.loop }, when);
    else this.strip.stop(when);
    this.changed();
  }
  toggle() {
    if (!this.buffers) return;
    this.#apply((when) => {
      if (this.playing) return this.transport.pause(when);
      if (this.position(when) >= this.transport.duration - .05) this.transport.move(0, when);
      this.transport.play(when);
      this.#align(when);
    });
  }
  // Свири: връща се на точката и спира. Спрял: запомня точката.
  pressCue() {
    if (!this.buffers) return;
    if (!this.playing) { this.cue = this.#snap(this.position()); this.transport.move(this.cue, 0); return this.changed(); }
    this.#apply((when) => { this.transport.pause(when); this.transport.move(this.cue, when); });
  }
  #snap(at) { return this.grid ? nearest(this.grid, at) : at; }
  jump(to) {
    if (!this.buffers) return;
    this.#apply((when) => this.transport.move(this.playing && this.grid ? inStep(this.grid, this.position(when), to) : to, when));
  }
  pressHot(i) {
    if (!this.buffers) return;
    if (this.hot[i] !== null) return this.jump(this.hot[i]);
    this.hot[i] = this.#snap(this.position());
    this.changed();
  }
  clearHot(i) { this.hot[i] = null; this.changed(); }
  setLoop(beats) {
    if (!this.grid) return;
    const off = this.loopBeats === beats;
    this.#apply((when) => {
      const loop = off ? null : loopAt(this.grid, this.position(when), beats);
      this.loopBeats = off || loop.end > this.transport.duration ? 0 : beats;
      this.transport.setLoop(this.loopBeats ? loop : null, when);
    });
  }
  // Ръчно темпо: човекът решава, затова синхронът се изключва.
  setRate(rate) { this.master = null; this.#retime(rate); }
  #retime(rate) {
    const when = this.#when();
    this.transport.setRate(rate, when);
    this.strip.setRate(rate, when);
    this.retimed();
    this.changed();
  }
  setMaster(master) { this.master = master; this.follow(); this.changed(); }
  get canFollow() { return Boolean(this.master?.grid && this.grid); }
  follow() {
    if (!this.canFollow) return;
    const { rate, fold } = matchTempo(this.grid, this.master.grid, this.master.rate);
    this.fold = fold;
    this.#retime(rate);
    if (this.playing && this.master.playing) this.#apply((when) => this.#align(when));
  }
  #align(when) {
    if (this.canFollow && this.master.playing) this.transport.move(matchPhase(this.grid, this.position(when), this.master.grid, this.master.position(when), this.fold), when);
  }
  // Побутване на ухо. При синхрон поправката се помни: мести се и мрежата на ударите.
  nudge(seconds) {
    if (!this.playing) return;
    if (this.canFollow) this.grid = { ...this.grid, first: this.grid.first + seconds };
    this.#apply((when) => this.transport.move(this.position(when) + seconds, when));
  }
  checkEnd() { if (this.transport.ended(this.context.currentTime)) { this.#apply((when) => { this.transport.pause(when); this.transport.move(0, when); }); } }
}
