// Списъкът с песни. news: къде се съобщава, че песен е готова; refresh: какво да стане след изтриване.
import { $, el } from "./common.js";
import { removeButton } from "./delete-button.js";
import { failure, isBusy, isFailed, isReady, isRunning, progress, showProgress } from "./progress.js";

export class SongList {
  constructor(root, { news, refresh }) { Object.assign(this, { root, news, refresh, drawn: "", seen: {} }); }
  show(songs, voices) {
    this.announce(songs);
    const key = JSON.stringify(songs.map((s) => [s.id, s.status]));
    if (key !== this.drawn) { this.drawn = key; this.draw(songs, voices); }
    for (const s of songs.filter(isBusy)) showProgress($(`#s${s.id}`, this.root), s);
  }
  announce(songs) {
    for (const s of songs) {
      if (this.seen[s.id] && this.seen[s.id] !== s.status && isReady(s)) this.news.textContent = `Песента „${s.title}“ е готова`;
      this.seen[s.id] = s.status;
    }
  }
  draw(songs, voices) {
    const names = Object.fromEntries(voices.map((v) => [v.id, v.name]));
    this.root.replaceChildren(...(songs.length ? songs.map((s) => this.item(s, names))
      : [el("li", { className: "hint", textContent: "Тук ще се появят песните." })]));
  }
  item(s, names) {
    const who = [...new Set(s.parts.flatMap((p) => p.who))].map((v) => names[v]).filter(Boolean).join(", ");
    const item = el("li", { id: `s${s.id}` }, el("div", { className: "row" }, el("b", { className: "grow", textContent: s.title }),
      ...(isRunning(s) ? [] : [removeButton(`pesni/${s.id}`, `песента „${s.title}“`, this.refresh)])));
    if (who) item.append(el("span", { className: "hint", textContent: `Пеят: ${who}` }));
    const file = `/api/pesni/${s.id}/pesen.mp3`;
    if (isReady(s)) item.append(el("audio", { controls: true, preload: "none", src: file }), el("a", { href: file, download: `${s.title}.mp3`, textContent: "Свали песента" }));
    else item.append(...(isFailed(s) ? [failure(s)] : progress()));
    return item;
  }
}
