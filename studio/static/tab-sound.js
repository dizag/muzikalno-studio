// Звукът на друг раздел на браузъра. Човекът сам избира раздела и пуска звука в него.
export const canHearTabs = () => Boolean(navigator.mediaDevices?.getDisplayMedia) && !/Mobi|Firefox/.test(navigator.userAgent);
export class TabSound {
  static async open() {
    let stream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch { throw new Error("Не беше избран раздел"); }
    if (!stream.getAudioTracks().length) { stream.getTracks().forEach((t) => t.stop()); throw new Error("Няма звук. Избери раздел и включи „Сподели и звука на раздела“."); }
    return new TabSound(stream);
  }
  constructor(stream) {
    const chunks = [];
    this.stream = stream;
    this.recorder = new MediaRecorder(new MediaStream(stream.getAudioTracks()), { audioBitsPerSecond: 256000 });
    this.recorder.ondataavailable = (e) => chunks.push(e.data);
    // Спира и когато човекът натисне „Спри споделянето“ в браузъра.
    this.done = new Promise((resolve) => { this.recorder.onstop = () => { stream.getTracks().forEach((t) => t.stop()); resolve(new Blob(chunks, { type: this.recorder.mimeType })); }; });
    this.recorder.start(1000);
  }
  stop() { if (this.recorder.state !== "inactive") this.recorder.stop(); }
}
