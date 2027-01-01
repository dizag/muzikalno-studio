// Къде в песента сме. Чиста сметка: без звук и без екран. Времената са по часовника на звука.
export class Transport {
  constructor(duration = 0) { Object.assign(this, { duration, at: 0, since: 0, rate: 1, playing: false, loop: null }); }
  position(now) {
    if (!this.playing) return this.at;
    let p = this.at + (now - this.since) * this.rate;
    if (this.loop && p >= this.loop.end) p = this.loop.start + (p - this.loop.start) % (this.loop.end - this.loop.start);
    return Math.min(this.duration, Math.max(0, p));
  }
  ended(now) { return this.playing && !this.loop && this.position(now) >= this.duration; }
  // Всяка промяна първо закрепва мястото, където сме в този миг.
  #pin(now, at = this.position(now)) { this.at = Math.min(this.duration, Math.max(0, at)); this.since = now; }
  play(now) { this.#pin(now); this.playing = true; }
  pause(now) { this.#pin(now); this.playing = false; }
  setRate(rate, now) { this.#pin(now); this.rate = rate; }
  setLoop(loop, now) { this.#pin(now); this.loop = loop; }
  move(to, now) {
    if (this.loop && (to < this.loop.start || to >= this.loop.end)) this.loop = null;
    this.#pin(now, to);
  }
}
