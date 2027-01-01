// Микрофон -> звук с известно начало. Така записът ляга точно върху музиката.
export class Capture {
  static async open(context) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      .catch(() => { throw new Error("Няма достъп до микрофона. Разреши го от иконата до адреса и опитай пак."); });
    try {
      await context.audioWorklet.addModule("/capture-worklet.js");
      return new Capture(context, stream);
    } catch (e) { stream.getTracks().forEach((t) => t.stop()); throw e; }
  }
  constructor(context, stream) {
    Object.assign(this, { context, stream, chunks: [], level: 0 });
    this.source = context.createMediaStreamSource(stream);
    this.node = new AudioWorkletNode(context, "capture", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
    this.node.port.onmessage = ({ data }) => {
      this.chunks.push(data);
      let sum = 0;
      for (const x of data.data) sum += x * x;
      this.level = Math.max(this.level * .95, Math.sqrt(sum / data.data.length));
    };
    this.source.connect(this.node);
  }
  // Закъснение на слушалките и микрофона, доколкото браузърът го знае.
  get delay() {
    return (this.context.outputLatency || this.context.baseLatency || 0) + (this.stream.getAudioTracks()[0].getSettings().latency || 0);
  }
  // Връща {buffer, start}: start е моментът на първата проба по часовника на контекста.
  stop() {
    this.source.disconnect();
    this.node.port.onmessage = null;
    this.stream.getTracks().forEach((t) => t.stop());
    if (!this.chunks.length) return null;
    const rate = this.context.sampleRate, first = this.chunks[0].frame, last = this.chunks.at(-1);
    const buffer = this.context.createBuffer(1, last.frame - first + last.data.length, rate), out = buffer.getChannelData(0);
    for (const { frame, data } of this.chunks) out.set(data, frame - first);
    return { buffer, start: first / rate };
  }
}
