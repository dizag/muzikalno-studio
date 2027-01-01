// Търсене в безплатна музика: избор на източник, слушане и вземане. Какво става после, решава take({id, name}).
import { el, api, onSubmit, clock } from "./common.js";
let sources; // едно питане за цялата страница

export class FreeMusic {
  constructor({ root, use, label, take }) {
    Object.assign(this, { use, label, take });
    this.from = el("select", {});
    this.words = el("input", { type: "search", required: true, maxLength: 60, lang: "en", placeholder: use === "zvuk" ? "air horn, scratch, clap…" : "funk, hip hop, salsa…", autocomplete: "off" });
    this.state = el("p", { className: "hint" }); this.state.setAttribute("role", "status");
    this.list = el("ul", { className: "found" });
    this.player = el("audio", { controls: true, hidden: true });
    this.error = el("p", { className: "error" }); this.error.setAttribute("role", "alert");
    const form = el("form", {}, el("label", {}, "Къде", this.from), el("label", {}, "Какво търсиш, на английски", this.words), this.error, el("button", { className: "main", textContent: "Търси" }));
    onSubmit(form, () => this.search());
    root.append(form, this.state, this.player, this.list);
    (sources ??= api("katalog")).then(({ sources: all }) => this.from.replaceChildren(...all.filter((s) => s.use === use).map((s) => new Option(s.label, s.name))), (e) => { sources = null; this.error.textContent = e.message; });
  }
  async search() {
    this.state.textContent = "Търся…";
    this.list.replaceChildren();
    try {
      const { items } = await api(`katalog/${this.from.value}?q=${encodeURIComponent(this.words.value)}`);
      this.state.textContent = items.length ? `Намерени: ${items.length}` : "Нищо не намерих. Опитай с една по-обща дума.";
      this.list.replaceChildren(...items.map((i) => this.#row(i)));
    } catch (e) { this.state.textContent = ""; throw e; }
  }
  #row(item) {
    const hear = el("button", { type: "button", textContent: "▶" }), get = el("button", { type: "button", textContent: this.label });
    hear.setAttribute("aria-label", `Чуй ${item.title}`); get.setAttribute("aria-label", `${this.label}: ${item.title}`);
    hear.onclick = () => { this.error.textContent = ""; this.player.hidden = false; this.player.src = `/api/katalog/${item.id}/zvuk`; this.player.play().catch((e) => { if (e.name !== "AbortError") this.error.textContent = "Не успях да го пусна. Опитай друго."; }); };
    get.onclick = async () => {
      get.disabled = true; this.error.textContent = ""; this.state.textContent = `Вземам „${item.title}“…`; this.player.pause();
      try { const { id } = await api(`katalog/${item.id}/vzemi`, { method: "POST", body: { for: this.use } }); await this.take({ id, name: item.title }); this.state.textContent = `„${item.title}“ е взета.`; }
      catch (e) { this.state.textContent = ""; this.error.textContent = e.message; } finally { get.disabled = false; }
    };
    const by = el("a", { href: item.page, target: "_blank", rel: "noreferrer", textContent: item.author || "страница" });
    return el("li", {}, hear, el("span", { className: "what" }, el("b", { textContent: item.title }), el("span", { className: "hint" }, by, ` · ${clock(item.seconds)}${item.license ? ` · ${item.license}` : ""}`)), get);
  }
}
