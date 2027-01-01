// Записва това, което се чува от миксера.
export class MixRecorder {
  constructor(context, source) { this.tap = context.createMediaStreamDestination(); source.connect(this.tap); }
  start() {
    const chunks = [];
    this.recorder = new MediaRecorder(this.tap.stream, { audioBitsPerSecond: 256000 });
    this.recorder.ondataavailable = (e) => chunks.push(e.data);
    this.done = new Promise((resolve) => { this.recorder.onstop = () => resolve(new Blob(chunks, { type: this.recorder.mimeType })); });
    this.recorder.start(1000);
  }
  stop() { this.recorder.stop(); return this.done; }
}
