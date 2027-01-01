// Звукът на квадратните бутони. Не знае за екран, за клавиши и откъде идват звуците.
const FADE = .006;
export class Sampler {
  // soon(now): кога да тръгне звукът; така може да изчака следващия удар.
  constructor(context, out, count, soon = (now) => now) {
    Object.assign(this, { context, soon, changed: () => {} });
    this.out = new GainNode(context, { gain: .9 });
    this.out.connect(out);
    this.pads = Array.from({ length: count }, () => ({ buffer: null, loop: false, volume: 1, voice: null }));
  }
  set volume(value) { this.out.gain.setTargetAtTime(value, this.context.currentTime, .012); }
  put(i, { buffer, loop = false, volume = 1 }) { this.stop(i); Object.assign(this.pads[i], { buffer, loop, volume }); this.changed(i); }
  tune(i, { loop, volume }) {
    const pad = this.pads[i];
    if (loop !== pad.loop) this.stop(i);
    Object.assign(pad, { loop, volume });
    pad.voice?.gain.gain.setTargetAtTime(volume, this.context.currentTime, .012);
  }
  playing(i) { return Boolean(this.pads[i].voice); }
  // Повтарящ се звук: второто натискане го спира. Обикновен: тръгва отначало.
  press(i) {
    const pad = this.pads[i];
    if (!pad.buffer) return;
    if (pad.voice && pad.loop) return this.stop(i);
    const when = Math.max(this.context.currentTime, this.soon(this.context.currentTime));
    this.#end(pad, when);
    const node = new AudioBufferSourceNode(this.context, { buffer: pad.buffer, loop: pad.loop }), gain = new GainNode(this.context, { gain: pad.volume }), voice = { node, gain };
    node.connect(gain).connect(this.out);
    node.onended = () => { gain.disconnect(); if (pad.voice === voice) { pad.voice = null; this.changed(i); } };
    node.start(when);
    pad.voice = voice;
    this.changed(i);
  }
  stop(i) { this.#end(this.pads[i], this.context.currentTime); this.changed(i); }
  stopAll() { this.pads.forEach((_, i) => this.stop(i)); }
  #end(pad, when) {
    if (!pad.voice) return;
    const { node, gain } = pad.voice;
    gain.gain.setTargetAtTime(0, when, FADE / 3);
    node.stop(when + FADE * 2);
    pad.voice = null;
  }
}
