// Светещ показател за силата на един звук.
import { el } from "./common.js";
export class Level {
  constructor(context, source) {
    this.ear = new AnalyserNode(context, { fftSize: 1024 });
    source.connect(this.ear);
    this.data = new Float32Array(this.ear.fftSize);
    this.node = el("span", { className: "level" });
    this.node.setAttribute("aria-hidden", "true");
    this.value = 0;
  }
  draw() {
    this.ear.getFloatTimeDomainData(this.data);
    let peak = 0;
    for (const x of this.data) peak = Math.max(peak, Math.abs(x));
    const db = peak > 0 ? 20 * Math.log10(peak) : -60;
    this.value = Math.max(Math.min(1, Math.max(0, (db + 42) / 42)), this.value - .02);
    this.node.style.setProperty("--level", this.value.toFixed(2));
  }
}
