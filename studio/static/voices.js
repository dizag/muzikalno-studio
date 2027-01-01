// Списъкът с гласове. refresh: какво да стане, след като глас се промени.
import { el, api } from "./common.js";
import { removeButton } from "./delete-button.js";
import { paint } from "./singer-colours.js";

const SHIFTS = { "-12": "Октава надолу", "-5": "Доста по-ниско", "-2": "Малко по-ниско", 0: "Както е", 2: "Малко по-високо", 5: "Доста по-високо", 12: "Октава нагоре" };

export class VoiceList {
  constructor(root, refresh) { Object.assign(this, { root, refresh, voices: [] }); }
  // Връща дали има промяна.
  show(voices) {
    if (JSON.stringify(voices) === JSON.stringify(this.voices) && this.root.children.length) return false;
    this.voices = voices;
    this.root.replaceChildren(...(voices.length ? voices.map((v, i) => paint(this.item(v), i))
      : [el("li", { className: "hint", textContent: "Още няма гласове. Запиши първия по-долу." })]));
    return true;
  }
  item(v) {
    const shift = el("select", {}, ...Object.entries(SHIFTS).sort((a, b) => a[0] - b[0]).map(([value, label]) => new Option(label, value)));
    shift.value = v.shift;
    shift.onchange = () => api(`glasove/${v.id}`, { method: "POST", body: { shift: Number(shift.value) } }).then(this.refresh, (e) => alert(e.message));
    return el("li", { className: "voice" },
      el("div", { className: "row" }, el("b", { className: "grow", textContent: v.name }), removeButton(`glasove/${v.id}`, `гласа на ${v.name}`, this.refresh)),
      el("audio", { controls: true, preload: "none", src: `/api/glasove/${v.id}/glas.wav` }),
      el("label", {}, "Пее ", shift));
  }
}
