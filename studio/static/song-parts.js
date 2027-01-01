// Частите на песента: думи и кой ги пее.
import { $, el } from "./common.js";
import { paint } from "./singer-colours.js";

const KINDS = { kuplet: "Куплет", pripev: "Припев", most: "Мост" };
const singers = (part) => [...part.querySelectorAll("fieldset input:checked")].map((i) => i.value);

export class SongParts {
  constructor(root) { Object.assign(this, { root, voices: [], made: 0 }); }
  add(kind) {
    const id = `part${this.made++}`;
    const words = el("textarea", { id, required: true, maxLength: 1500, placeholder: "Всеки ред е една фраза" });
    const drop = el("button", { type: "button", className: "quiet", textContent: "Махни" });
    const who = el("fieldset", {}, el("legend", { textContent: "Кой пее" }));
    const part = el("div", { className: "part" }, el("div", { className: "row" }, el("label", { className: "grow", htmlFor: id, textContent: KINDS[kind] }), drop), words, who);
    part.dataset.kind = kind;
    drop.onclick = () => part.remove();
    this.root.append(part);
    this.showSingers(part);
    return words;
  }
  // Прибира частите настрана и после ги връща, без да се губи написаното.
  take() {
    const parts = [...this.root.children];
    this.root.replaceChildren();
    return parts;
  }
  put(parts) {
    this.root.replaceChildren(...parts);
    parts.forEach((part) => this.showSingers(part));
  }
  setVoices(voices) {
    this.voices = voices;
    [...this.root.children].forEach((part) => this.showSingers(part));
  }
  values() {
    return [...this.root.children].map((p) => ({ kind: p.dataset.kind, text: $("textarea", p).value, who: singers(p) }));
  }
  // Първия път куплетите се редуват между гласовете, а останалото пеят всички.
  showSingers(part) {
    const { voices } = this, box = $("fieldset", part), fresh = !box.dataset.ready && voices.length, chosen = singers(part);
    const verses = [...this.root.querySelectorAll('.part[data-kind="kuplet"]')].indexOf(part);
    if (voices.length) box.dataset.ready = 1;
    box.replaceChildren($("legend", box), ...(voices.length ? voices.map((v, i) => {
      const checked = fresh ? part.dataset.kind !== "kuplet" || verses % voices.length === i : chosen.includes(v.id);
      return paint(el("label", { className: "chip" }, el("input", { type: "checkbox", value: v.id, checked }), v.name), i);
    }) : [el("span", { className: "hint", textContent: "Измислен певец, докато не запишеш глас" })]));
  }
}
