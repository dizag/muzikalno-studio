// Каналът на един дек в миксера: тембър, филтър, глас и музика, сила. Познава само звуковия път.
import { el } from "./common.js";
import { button, press, slider } from "./controls.js";
import { dial } from "./dial.js";
import { Level } from "./level.js";
const BANDS = { high: "Високи", mid: "Средни", low: "Ниски" };

export class ChannelView {
  constructor(root, name, context, strip) {
    const bands = Object.entries(BANDS).map(([band, label]) => {
      let db = 0, killed = false;
      const knob = dial(label, -24, 6, .5, 0, (v) => { db = v; strip.setBand(band, db, killed); });
      const kill = button("Махни", `Махни: ${label.toLowerCase()}, дек ${name}`, () => { killed = !killed; press(kill, killed); strip.setBand(band, db, killed); });
      press(kill, false);
      return el("div", { className: "band" }, knob.row, kill);
    });
    const stems = Object.entries({ vocal: "Глас", music: "Музика" }).map(([stem, label]) => {
      const b = button(label, "", () => { const on = b.getAttribute("aria-pressed") !== "true"; press(b, on); strip.setStem(stem, on); });
      press(b, true);
      return b;
    });
    this.level = new Level(context, strip.volume);
    root.append(el("h3", { textContent: name }), ...bands, dial("Филтър", -1, 1, .01, 0, (v) => strip.setFilter(v)).row,
      el("fieldset", { className: "stems" }, el("legend", { className: "sr", textContent: `Чува се от дек ${name}` }), ...stems),
      el("div", { className: "volume" }, slider("Сила", 0, 1.2, .01, 1, (v) => strip.setVolume(v)).row, this.level.node));
  }
  draw() { this.level.draw(); }
}
