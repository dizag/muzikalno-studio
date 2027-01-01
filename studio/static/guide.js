// Гайдът върху страницата: карта с обяснение и светеща рамка. Не знае нищо за страницата, в която е.
// stage: { open() -> това, с което работят стъпките; close() }
// step: { target, title, text, run?(stage, scene) }; target е селектор или функция; scene има wait, until, undo, say, point и show.
import { $, el } from "./common.js";
import { Over, Scene } from "./guide-scene.js";

const GAP = 6, EDGE = 12;
const button = (text, act, className = "") => el("button", { type: "button", textContent: text, className, onclick: act });

export class Guide {
  #at = 0; #scene = null; #running = Promise.resolve(); #visit = 0; #target = null;
  constructor({ stage, steps }) {
    Object.assign(this, { stage, steps });
    this.opener = button("▶ Покажи ми", () => this.open(), "guide-open");
    this.opener.setAttribute("aria-haspopup", "dialog");
    this.count = el("p", { className: "guide-count" }); this.title = el("h2", { id: "guide-title" }); this.text = el("p", { id: "guide-text" });
    this.live = el("p", { className: "guide-live" }); this.slot = el("div", { className: "guide-slot" });
    this.live.setAttribute("role", "status");
    this.back = button("Назад", () => this.#go(this.#at - 1)); this.again = button("↻ Още веднъж", () => this.#go(this.#at));
    this.next = button("Напред", () => this.#at + 1 < this.steps.length ? this.#go(this.#at + 1) : this.close(), "guide-next");
    this.stop = button("Спри гайда", () => this.close(), "quiet");
    const words = el("div", { className: "guide-words" }, this.count, this.title, this.text);
    words.setAttribute("aria-live", "polite");
    this.card = el("div", { className: "guide" }, words, this.live, this.slot, el("div", { className: "guide-row" }, this.stop, this.again, this.back, this.next));
    for (const [k, v] of Object.entries({ popover: "manual", role: "dialog", "aria-labelledby": "guide-title", "aria-describedby": "guide-text" })) this.card.setAttribute(k, v);
    this.ring = el("div", { className: "guide-ring", hidden: true });
    this.ring.setAttribute("aria-hidden", "true");
    this.onkey = (e) => { if (e.key === "Escape" && !e.defaultPrevented) this.close(); };
  }
  mount(place) { place.append(this.opener); document.body.append(this.ring, this.card); }
  async open() {
    const visit = ++this.#visit;
    this.opener.disabled = true;
    this.#say({ title: "Отварям примера…", text: "" }, "");
    this.card.showPopover();
    document.documentElement.classList.add("guiding");
    addEventListener("keydown", this.onkey);
    this.back.disabled = this.next.disabled = true; this.again.hidden = true;
    this.stop.focus();
    try { this.actors = await this.stage.open(); } catch (e) {
      if (visit === this.#visit) this.#say({ title: "Гайдът не може да тръгне", text: e.message }, "");
      return;
    }
    if (visit !== this.#visit) return this.stage.close();
    this.ready = true;
    this.next.disabled = false;
    this.next.focus();
    this.#follow();
    this.#go(0);
  }
  async close() {
    if (!this.card.matches(":popover-open")) return;
    this.#visit++;
    this.#scene?.end();
    this.#target = null;
    this.ring.hidden = true;
    this.card.hidePopover();
    document.documentElement.classList.remove("guiding");
    removeEventListener("keydown", this.onkey);
    await this.#running;
    if (this.ready) this.stage.close();
    this.ready = false;
    this.opener.disabled = false;
    this.opener.focus({ preventScroll: true });
  }
  #say({ title, text }, count) { this.title.textContent = title; this.text.textContent = text; this.count.textContent = count; this.live.textContent = ""; this.slot.replaceChildren(); }
  async #go(i) {
    const step = this.steps[i], scene = new Scene(), before = this.#running;
    this.#scene?.end();
    this.#scene = scene; this.#at = i;
    this.#say(step, `Стъпка ${i + 1} от ${this.steps.length}`);
    this.next.textContent = i + 1 < this.steps.length ? "Напред" : "Готово";
    this.again.hidden = !step.run;
    if (!i && document.activeElement === this.back) this.next.focus();
    this.back.disabled = !i;
    Object.assign(scene, { say: (text) => { this.live.textContent = text; }, point: (node) => this.#point(node), show: (node) => { this.slot.replaceChildren(node); this.#point(this.#target); } });
    this.#point(typeof step.target === "function" ? step.target(this.actors) : $(step.target));
    // Предишното показване първо си връща копчетата и чак тогава започва новото.
    this.#running = before.then(() => this.#scene === scene ? step.run?.(this.actors, scene) : null)
      .catch((e) => { if (!(e instanceof Over)) scene.say(e.message); });
  }
  // Показва мястото в свободната част над картата.
  #point(node) {
    this.#target = node;
    if (!node) return;
    const box = node.getBoundingClientRect(), free = this.card.getBoundingClientRect().top - 2 * EDGE;
    if (box.top >= EDGE && box.bottom <= free + EDGE) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollBy({ top: box.top - EDGE - Math.max(0, (free - box.height) / 2), behavior: calm ? "instant" : "smooth" });
  }
  #follow() {
    if (!this.ready || !this.card.matches(":popover-open")) return;
    const box = this.#target?.getBoundingClientRect(), { ring } = this;
    ring.hidden = !box?.width;
    if (box) for (const [k, v] of Object.entries({ left: box.left - GAP, top: box.top - GAP, width: box.width + 2 * GAP, height: box.height + 2 * GAP })) ring.style.setProperty(k, `${v}px`);
    requestAnimationFrame(() => this.#follow());
  }
}
