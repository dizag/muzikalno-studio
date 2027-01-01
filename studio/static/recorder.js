// Записвачка: микрофон или готов файл.
import { el } from "./common.js";
import { openMicrophone } from "./microphone.js";

export class Recorder {
  constructor(root) {
    this.goal = Number(root.dataset.goal);
    this.button = el("button", { type: "button", textContent: "● Запиши" });
    this.time = el("span", { className: "hint" });
    this.level = el("meter", { max: 1, value: 0, hidden: true });
    this.level.setAttribute("aria-label", "Сила на звука");
    this.player = el("audio", { controls: true, hidden: true });
    this.file = el("input", { type: "file", accept: "audio/*" });
    this.error = el("p", { className: "error" });
    this.error.setAttribute("role", "alert");
    root.append(el("div", { className: "row" }, this.button, this.time), this.level, this.player, this.error,
      el("label", { className: "hint" }, "или избери готов запис ", this.file));
    this.button.onclick = () => (this.media?.state === "recording" ? this.media.stop() : this.start());
    this.file.onchange = () => this.file.files[0] && this.keep(this.file.files[0]);
  }
  async start() {
    this.error.textContent = "";
    let stream;
    try { stream = await openMicrophone(); } catch (e) { this.error.textContent = e.message; return; }
    const chunks = [], began = Date.now(), context = new AudioContext(), ear = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(ear);
    const wave = new Float32Array(ear.fftSize);
    this.media = new MediaRecorder(stream);
    this.media.ondataavailable = (e) => chunks.push(e.data);
    const tick = setInterval(() => {
      ear.getFloatTimeDomainData(wave);
      this.level.value = Math.min(1, 3 * Math.sqrt(wave.reduce((s, x) => s + x * x, 0) / wave.length));
      const s = Math.floor((Date.now() - began) / 1000);
      this.time.textContent = s >= this.goal ? `${s} сек. Стига, може да спреш` : `${s} от ${this.goal} сек`;
      if (s >= 120) this.media.stop();
    }, 100);
    this.media.onstop = () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      context.close();
      this.level.hidden = true;
      this.button.textContent = "● Запиши отново";
      this.keep(new Blob(chunks, { type: this.media.mimeType }));
      this.file.value = "";
    };
    this.media.start();
    this.level.hidden = false;
    this.button.textContent = "■ Спри";
  }
  keep(blob) {
    this.blob = blob;
    URL.revokeObjectURL(this.player.src);
    this.player.src = URL.createObjectURL(blob);
    this.player.hidden = false;
  }
  take() {
    if (this.media?.state === "recording") throw new Error("Първо спри записа");
    return this.blob;
  }
  clear() {
    this.blob = null;
    this.player.hidden = true;
    this.player.removeAttribute("src");
    this.file.value = this.time.textContent = "";
    this.button.textContent = "● Запиши";
  }
}
