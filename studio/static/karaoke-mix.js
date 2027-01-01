// Смесването на караокето. Един и същ път за слушане и за готовия файл, затова се чува същото, което се записва.
function room(context) {
  const n = Math.floor(context.sampleRate * 1.6), buffer = context.createBuffer(2, n, context.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  return buffer;
}
// Пуска buffer така, че мястото at от песента да съвпадне с неговото начало.
function place(context, buffer, out, at, when, from) {
  const node = new AudioBufferSourceNode(context, { buffer }), gap = at - from;
  node.connect(out);
  if (gap >= 0) node.start(when + gap); else if (-gap < buffer.duration) node.start(when, -gap);
  return node;
}
export class KaraokeMix {
  constructor(context, { music, vocal }, takes, settings) {
    Object.assign(this, { context, music, vocal, takes, nodes: [] });
    const gain = () => context.createGain(), limit = new DynamicsCompressorNode(context, { threshold: -2, knee: 0, ratio: 20, attack: .002, release: .1 });
    this.musicGain = gain(); this.guideGain = gain(); this.voiceGain = gain(); this.echoGain = gain();
    const low = new BiquadFilterNode(context, { type: "highpass", frequency: 90 }), clear = new BiquadFilterNode(context, { type: "peaking", frequency: 3200, Q: .8, gain: 2.5 });
    const even = new DynamicsCompressorNode(context, { threshold: -24, ratio: 3, attack: .005, release: .15 }), echo = new ConvolverNode(context, { buffer: room(context) });
    this.voiceIn = low;
    low.connect(clear).connect(even).connect(this.voiceGain).connect(limit);
    this.voiceGain.connect(echo).connect(this.echoGain).connect(limit);
    // Компресорът забавя звука малко. Музиката минава през същия, но изключен, за да останат заедно.
    const pair = new DynamicsCompressorNode(context, { threshold: 0, knee: 0, ratio: 1 });
    this.musicGain.connect(pair); this.guideGain.connect(pair); pair.connect(limit);
    limit.connect(context.destination);
    this.out = limit;
    this.set(settings);
  }
  set({ music, guide, voice, echo }) {
    this.musicGain.gain.value = music; this.guideGain.gain.value = guide; this.voiceGain.gain.value = voice; this.echoGain.gain.value = echo;
  }
  start(when, from, shift) {
    this.nodes = [place(this.context, this.music, this.musicGain, 0, when, from), place(this.context, this.vocal, this.guideGain, 0, when, from)];
    for (const take of this.takes.filter((t) => t.on)) {
      const level = new GainNode(this.context, { gain: take.gain * take.volume });
      level.connect(this.voiceIn);
      this.nodes.push(place(this.context, take.buffer, level, take.at + shift, when, from));
    }
  }
  stop() { this.nodes.forEach((n) => { try { n.stop(); } catch {} n.disconnect(); }); this.nodes = []; this.out.disconnect(); }
}
export async function render(stems, takes, settings) {
  const rate = stems.music.sampleRate, context = new OfflineAudioContext(2, stems.music.length, rate);
  new KaraokeMix(context, stems, takes, settings).start(0, 0, settings.shift);
  return context.startRendering();
}
// Колко секунди по-късно излиза музиката от този път. Различно е в различните браузъри, затова се мери.
export async function pathDelay(rate) {
  const context = new OfflineAudioContext(2, rate / 4, rate), click = context.createBuffer(1, rate / 4, rate), none = context.createBuffer(1, 1, rate);
  click.getChannelData(0)[0] = .5;
  new KaraokeMix(context, { music: click, vocal: none }, [], { music: 1, guide: 0, voice: 0, echo: 0 }).start(0, 0, 0);
  const heard = (await context.startRendering()).getChannelData(0);
  let top = 0;
  for (let i = 0; i < heard.length; i++) if (Math.abs(heard[i]) > Math.abs(heard[top])) top = i;
  return top / rate;
}
