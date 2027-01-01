// Голямото колело. Показва докъде е песента и превръща въртенето в секунди. Не знае какво прави дека с тях.
import { el } from "./common.js";
const TURN = 1.8, EVERY = 60; // една обиколка е 1,8 секунди, като плоча на 33 оборота
export class Jog {
  constructor(act) {
    this.act = act;
    this.node = el("div", { className: "jog" }, el("span", { className: "jog-mark" }));
    this.node.setAttribute("aria-hidden", "true"); // за клавиатура има плъзгач за мястото и бутони за побутване
    let last = null, owed = 0, sent = 0;
    const angle = (e) => { const r = this.node.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    const send = () => { if (owed) this.act(owed); owed = 0; sent = performance.now(); };
    this.node.onpointerdown = (e) => { if (e.button === 0) { last = angle(e); this.node.setPointerCapture(e.pointerId); } };
    this.node.onpointermove = (e) => {
      if (last === null) return;
      const now = angle(e), by = Math.atan2(Math.sin(now - last), Math.cos(now - last));
      last = now; owed += by / (2 * Math.PI) * TURN;
      if (performance.now() - sent > EVERY) send();
    };
    this.node.onpointerup = this.node.onpointercancel = () => { if (last !== null) send(); last = null; };
  }
  show(seconds) { this.node.style.setProperty("--turn", `${(seconds / TURN * 360 % 360).toFixed(1)}deg`); }
}
