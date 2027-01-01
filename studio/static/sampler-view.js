// Шестнайсетте бутона и смяната на звука им. Звукът е в sampler.js, източниците идват отвън.
import { el } from "./common.js";
import { KIT, synth } from "./synth.js";

export class SamplerView {
  // letters: надпис на клавиша за всеки бутон; sources: [(give, fail) => елемент]
  constructor({ root, context, sampler, store, letters, sources }) {
    Object.assign(this, { root, context, sampler, store, chosen: null, names: [...KIT] });
    this.editing = el("button", { type: "button", textContent: "Смени звук" });
    this.editing.setAttribute("aria-pressed", false);
    this.editing.onclick = () => this.edit(this.editing.getAttribute("aria-pressed") !== "true");
    const hush = el("button", { type: "button", textContent: "■ Спри всички" }), level = el("input", { type: "range", min: 0, max: 1.5, step: .01, value: .9 });
    hush.onclick = () => sampler.stopAll();
    level.oninput = () => { sampler.volume = Number(level.value); };
    this.bar = el("div", { className: "bank-bar" }, this.editing, hush, el("label", {}, "Сила", level));
    this.pads = letters.map((letter, i) => {
      const pad = el("button", { type: "button", className: "pad" }, el("span", { className: "pad-name" }), el("kbd", { textContent: letter }));
      pad.setAttribute("aria-keyshortcuts", letter);
      // Звукът тръгва при допира. Щракване без допир идва от клавиатурата.
      pad.onpointerdown = (e) => { if (e.button === 0) this.hit(i); };
      pad.onclick = (e) => { if (e.detail === 0) this.hit(i); };
      return pad;
    });
    this.editor = this.#editor(sources);
    root.append(this.bar, el("div", { className: "bank" }, ...this.pads), this.editor);
    sampler.changed = (i) => this.pads[i].classList.toggle("lit", sampler.playing(i));
    this.pads.forEach((_, i) => this.#fill(i));
  }
  addTool(node) { this.bar.append(node); }
  hit(i) { this.editing.getAttribute("aria-pressed") === "true" ? this.#choose(i) : this.sampler.press(i); }
  edit(on) {
    this.editing.setAttribute("aria-pressed", on);
    this.editor.hidden = !on;
    this.root.classList.toggle("editing", on);
    on ? this.#choose(this.chosen ?? 0) : this.pads.forEach((p) => p.removeAttribute("aria-current"));
  }
  #editor(sources) {
    this.head = el("h3", {}); this.error = el("p", { className: "error" }); this.error.setAttribute("role", "alert");
    this.loop = el("input", { type: "checkbox" }); this.volume = el("input", { type: "range", min: 0, max: 2, step: .01 });
    this.saved = el("select", {});
    this.loop.onchange = this.volume.oninput = () => this.#tune();
    this.saved.onchange = () => { const o = this.saved.selectedOptions[0]; if (o.value) this.#give({ id: o.value, name: o.textContent }); };
    const test = el("button", { type: "button", textContent: "▶ Чуй" }), back = el("button", { type: "button", className: "quiet", textContent: "Върни готовия звук" }), fail = (e) => { this.error.textContent = e.message; };
    test.onclick = () => this.sampler.press(this.chosen);
    back.onclick = () => { this.store.set(this.chosen, { id: null, name: null, loop: false, volume: 1 }); this.#fill(this.chosen).then(() => this.#choose(this.chosen)); };
    const box = el("div", { className: "pad-editor", hidden: true }, el("div", { className: "pad-now" }, this.head, el("div", { className: "row" }, test, el("label", { className: "chip" }, this.loop, "Повтаря се"), back), el("label", {}, "Сила на бутона", this.volume), this.error),
      el("div", { className: "pad-from" }, el("label", {}, "Наши звуци", this.saved), ...sources.map((make) => make((found) => this.#give(found), fail))));
    return box;
  }
  async #choose(i) {
    this.chosen = i;
    this.pads.forEach((p, n) => n === i ? p.setAttribute("aria-current", "true") : p.removeAttribute("aria-current"));
    const pad = this.sampler.pads[i];
    this.head.textContent = `Бутон ${i + 1}: ${this.names[i]}`; this.loop.checked = pad.loop; this.volume.value = pad.volume; this.error.textContent = "";
    try { const all = await this.store.list(); this.saved.replaceChildren(new Option(all.length ? "Избери…" : "Още няма", ""), ...all.map((s) => new Option(s.title, s.id))); } catch (e) { this.error.textContent = e.message; }
  }
  #tune() {
    const how = { loop: this.loop.checked, volume: Number(this.volume.value) };
    this.sampler.tune(this.chosen, how); this.store.set(this.chosen, how);
  }
  async #give({ blob, id, name, loop = false }) {
    const i = this.chosen; // докато се качва, може да изберат друг бутон
    this.error.textContent = "";
    try {
      this.store.set(i, { id: id ?? await this.store.upload(blob, name), name, loop, volume: 1 });
      await this.#fill(i);
      if (this.chosen === i) await this.#choose(i);
    } catch (e) { this.error.textContent = e.message; }
  }
  async #fill(i) {
    const { id, name, loop, volume } = this.store.get(i);
    let buffer;
    try { if (id) buffer = await this.store.load(this.context, id); } catch { /* изтрит звук: връща се готовият */ }
    this.names[i] = buffer ? name : KIT[i];
    if (!buffer) { const data = synth(i, this.context.sampleRate); buffer = this.context.createBuffer(1, data.length, this.context.sampleRate); buffer.copyToChannel(data, 0); }
    this.sampler.put(i, { buffer, loop, volume });
    this.pads[i].firstChild.textContent = this.names[i];
  }
}
