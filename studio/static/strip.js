// Звуковият път на един дек: музика и глас -> еквалайзер -> филтър -> сила. Не знае за ритъм и за екран.
const FADE = .005, KILLED = -40;
export class Strip {
  constructor(context, out) {
    this.context = context;
    this.stems = { music: context.createGain(), vocal: context.createGain() };
    this.bands = {
      low: new BiquadFilterNode(context, { type: "lowshelf", frequency: 220 }),
      mid: new BiquadFilterNode(context, { type: "peaking", frequency: 900, Q: .6 }),
      high: new BiquadFilterNode(context, { type: "highshelf", frequency: 3500 }) };
    this.lowpass = new BiquadFilterNode(context, { type: "lowpass", frequency: 20000 });
    this.highpass = new BiquadFilterNode(context, { type: "highpass", frequency: 10 });
    this.volume = context.createGain();
    this.side = context.createGain(); // тук действа преходът между двата дека
    const { low, mid, high } = this.bands;
    for (const stem of Object.values(this.stems)) stem.connect(low);
    low.connect(mid).connect(high).connect(this.lowpass).connect(this.highpass).connect(this.volume).connect(this.side).connect(out);
    this.now = null;
  }
  glide(param, value) { param.setTargetAtTime(value, this.context.currentTime, .012); }
  setStem(name, on) { this.glide(this.stems[name].gain, on ? 1 : 0); }
  setBand(name, db, killed) { this.glide(this.bands[name].gain, killed ? KILLED : db); }
  setVolume(value) { this.glide(this.volume.gain, value); }
  setSide(value) { this.glide(this.side.gain, value); }
  // -1: само ниските, 0: без филтър, 1: само високите
  setFilter(x) {
    this.glide(this.lowpass.frequency, x < 0 ? 20000 * .006 ** -x : 20000);
    this.glide(this.highpass.frequency, x > 0 ? 10 * 700 ** x : 10);
  }
  // Сменя свиренето в точен миг с кратко преливане, за да не пука.
  start(buffers, { at, rate, loop }, when) {
    this.stop(when);
    this.now = Object.entries(this.stems).map(([name, stem]) => {
      const node = new AudioBufferSourceNode(this.context, { buffer: buffers[name], playbackRate: rate, loop: Boolean(loop), loopStart: loop?.start ?? 0, loopEnd: loop?.end ?? 0 });
      const own = new GainNode(this.context, { gain: 0 });
      own.gain.setValueAtTime(0, when);
      own.gain.linearRampToValueAtTime(1, when + FADE);
      node.connect(own).connect(stem);
      node.start(when, at);
      return { node, own };
    });
  }
  stop(when) {
    for (const { node, own } of this.now ?? []) {
      own.gain.cancelScheduledValues(when);
      own.gain.setValueAtTime(1, when);
      own.gain.linearRampToValueAtTime(0, when + FADE);
      node.stop(when + FADE);
      node.onended = () => own.disconnect();
    }
    this.now = null;
  }
  setRate(rate, when) { for (const { node } of this.now ?? []) node.playbackRate.setValueAtTime(rate, when); }
}
