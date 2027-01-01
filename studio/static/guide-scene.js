// Едно показване от гайда: чака, помни какво е пипнало и го връща. Не знае за екран и за звук.
export class Over extends Error {}
export class Scene {
  #undo = []; #over = false; #stop;
  #gone = new Promise((_, no) => { this.#stop = no; });
  constructor() { this.#gone.catch(() => {}); }
  // Чака обещание, но се отказва веднага щом показването свърши.
  until(promise) { return Promise.race([this.#gone, promise]); }
  async wait(seconds) {
    let timer;
    try { await this.until(new Promise((yes) => { timer = setTimeout(yes, seconds * 1000); })); } finally { clearTimeout(timer); }
  }
  undo(action) {
    if (this.#over) { action(); throw new Over(); }
    this.#undo.push(action);
  }
  end() {
    if (this.#over) return;
    this.#over = true;
    this.#stop(new Over());
    while (this.#undo.length) this.#undo.pop()();
  }
}
