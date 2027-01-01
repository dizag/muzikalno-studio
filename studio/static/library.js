// Списък с песни за караоке и миксер: качване, напредък, избор. Не знае какво става с избраната песен.
import { $, el, api, onSubmit, named, clock } from "./common.js";

const busy = (t) => t.status === "chaka" || t.status === "raboti";

function remover(path, what, after) {
  const button = el("button", { type: "button", className: "quiet", textContent: "Изтрий" });
  button.setAttribute("aria-label", `Изтрий ${what}`);
  button.onclick = async () => {
    if (!confirm(`Да изтрия ли „${what}“?`)) return;
    try { await api(path, { method: "DELETE" }); await after(); } catch (e) { alert(e.message); }
  };
  return button;
}

export class Library {
  // actions: [[надпис, действие(песен)]]; place: чии готови записи да покаже; sources: [(списък) => елемент], откъде още идват песни
  constructor({ root, mixes, place, actions, sources = [] }) {
    Object.assign(this, { mixes, place, actions, tracks: [], drawn: "" });
    this.list = el("ul", { className: "tracks" });
    this.file = el("input", { type: "file", accept: "audio/*,.mp3,.m4a,.wav,.flac,.ogg", required: true });
    this.language = el("select", {}, new Option("Разпознай сам", ""), new Option("Български", "bg"), new Option("Английски", "en"));
    this.ours = el("select", {});
    this.ours.onchange = () => this.takeOurs();
    this.error = el("p", { className: "error" });
    this.error.setAttribute("role", "alert");
    const form = el("form", {}, el("label", {}, "Качи песен от компютъра", this.file), el("label", {}, "На какъв език се пее", this.language), el("p", { className: "error", role: "alert" }),
      el("button", { className: "main", textContent: "Качи песента" }));
    onSubmit(form, async () => {
      const file = this.file.files[0];
      await this.upload(file, file.name.replace(/\.[^.]+$/, ""));
      form.reset();
    });
    root.append(this.list, form, el("label", {}, "Или вземи наша", this.ours), this.error, ...sources.map((make) => make(this)));
    this.loop();
  }
  async upload(blob, title) {
    await api("parcheta", { method: "POST", body: blob, headers: { ...named(title.slice(0, 80) || "Песен"), "X-Language": this.language.value } });
    await this.refresh();
  }
  async takeOurs() {
    const [kind, id] = this.ours.value.split("/");
    this.ours.value = "";
    this.error.textContent = "";
    try { await api("parcheta/ot", { method: "POST", body: { kind, id } }); await this.refresh(); } catch (e) { this.error.textContent = e.message; }
  }
  async loop() {
    let wait = 5000;
    try { await this.refresh(); wait = this.tracks.some(busy) ? 1500 : 8000; } catch (e) { this.error.textContent = e.message; }
    setTimeout(() => this.loop(), wait);
  }
  async refresh() {
    const { tracks, mixes, songs } = await api("library");
    this.error.textContent = "";
    this.tracks = tracks;
    const key = JSON.stringify([tracks.map((t) => [t.id, t.status, t.title]), mixes, songs]);
    if (key !== this.drawn) { this.drawn = key; this.draw(tracks, mixes, songs); }
    for (const t of tracks.filter(busy)) {
      const item = $(`[data-id="${t.id}"]`, this.list), bar = $("progress", item);
      $(".step", item).textContent = t.status === "chaka" ? "Чака реда си" : t.step;
      bar.setAttribute("aria-label", t.step || "Чака реда си");
      t.fraction ? (bar.value = t.fraction) : bar.removeAttribute("value");
    }
  }
  draw(tracks, mixes, songs) {
    const again = () => this.refresh();
    this.list.replaceChildren(...(tracks.length ? tracks.map((t) => {
      const item = el("li", {}, el("div", { className: "row" }, el("b", { className: "grow", textContent: t.title }), ...(t.status === "raboti" ? [] : [remover(`parcheta/${t.id}`, t.title, again)])));
      item.dataset.id = t.id;
      if (busy(t)) item.append(el("span", { className: "hint step" }), el("progress", { max: 1 }));
      else if (t.status === "greshka") item.append(el("p", { className: "error", textContent: `Не стана: ${t.step}` }));
      else item.append(el("span", { className: "hint", textContent: [clock(t.seconds), t.bpm && `${Math.round(t.bpm)} удара/мин`, t.credit].filter(Boolean).join(" · ") }),
        el("div", { className: "row" }, ...this.actions.map(([label, act]) => {
          const button = el("button", { type: "button", textContent: label });
          button.setAttribute("aria-label", `${label}: ${t.title}`);
          button.onclick = () => act(t);
          return button;
        })));
      return item;
    }) : [el("li", { className: "hint", textContent: "Още няма песни." })]));
    const group = (label, kind, items) => items.length ? [el("optgroup", { label }, ...items.map((i) => new Option(i.title, `${kind}/${i.id}`)))] : [];
    this.ours.replaceChildren(new Option("Избери…", ""), ...group("Нашите песни", "pesni", songs), ...group("Готови записи и миксове", "miksove", mixes));
    const mine = mixes.filter((m) => m.place === this.place);
    this.mixes.replaceChildren(...(mine.length ? mine.map((m) => {
      const src = `/api/miksove/${m.id}/miks.mp3`;
      return el("li", {}, el("div", { className: "row" }, el("b", { className: "grow", textContent: m.title }), remover(`miksove/${m.id}`, m.title, again)),
        el("audio", { controls: true, preload: "none", src }), el("a", { href: src, download: `${m.title}.mp3`, textContent: "Свали" }));
    }) : [el("li", { className: "hint", textContent: "Тук ще се появят готовите записи." })]));
  }
}

export const saveMix = (title, place, blob) => api("miksove", { method: "POST", body: blob, headers: { ...named(title), "X-Place": place } });
