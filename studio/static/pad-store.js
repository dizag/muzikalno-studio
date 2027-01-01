// Кой звук на кой бутон е. Звуците са в студиото, подредбата е на този компютър.
import { api, named } from "./common.js";
const KEY = "butoni";
export class PadStore {
  constructor() { try { this.plan = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { this.plan = {}; } }
  get(i) { return this.plan[i] ?? {}; }
  set(i, fields) {
    this.plan[i] = { ...this.plan[i], ...fields };
    try { localStorage.setItem(KEY, JSON.stringify(this.plan)); } catch { /* подредбата важи до затварянето */ }
  }
  list() { return api("proby").then(({ samples }) => samples); }
  upload(blob, name) { return api("proby", { method: "POST", body: blob, headers: named(name.slice(0, 80) || "Звук") }).then(({ id }) => id); }
  remove(id) { return api(`proby/${id}`, { method: "DELETE" }); }
  async load(context, id) {
    const reply = await fetch(`/api/proby/${id}/zvuk.wav`);
    if (!reply.ok) throw new Error("Този звук вече го няма");
    return context.decodeAudioData(await reply.arrayBuffer());
  }
}
