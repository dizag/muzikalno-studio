// Готовите звуци на бутоните: смятат се на място, без файлове. Чиста сметка, без звукова карта.
const TAU = Math.PI * 2;
// Един и същ „случаен“ шум всеки път.
function noise(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2147483648 - 1; }; }
const saw = (p) => 2 * (p - Math.floor(p + .5));
const square = (p) => (p % 1 < .5 ? 1 : -1);

// make(t) връща пробата в секунда t; state живее през целия звук.
function render(rate, seconds, make) {
  const n = Math.round(rate * seconds), out = new Float32Array(n), fade = rate * .01;
  let peak = 1e-9;
  for (let i = 0; i < n; i++) { out[i] = make(i / rate) * Math.min(1, (n - i) / fade); peak = Math.max(peak, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= .8 / peak;
  return out;
}
// Тон с плъзгаща се честота: hz(t), форма по фазата.
function sweep(rate, hz, shape = (p) => Math.sin(p * TAU)) { let phase = 0; return (t) => { phase += hz(t) / rate; return shape(phase); }; }
function highpass(next, k) { let low = 0; return () => { const x = next(); low += (x - low) * k; return x - low; }; }
function lowpass(next, k) { let low = 0; return (t) => { low += (next(t) - low) * (typeof k === "function" ? k(t) : k); return low; }; }
const fall = (t, length) => Math.exp(-t / length);

function hat(rate, seconds, length, seed) { const n = highpass(noise(seed), .6); return render(rate, seconds, (t) => n() * fall(t, length)); }
function chord(rate, notes, shape) { const all = notes.map((hz) => sweep(rate, () => hz, shape)); return (t) => all.reduce((sum, v) => sum + v(t), 0); }

const SOUNDS = [
  ["Кик", (r) => { const s = sweep(r, (t) => 48 + 130 * fall(t, .03)); return render(r, .45, (t) => s(t) * fall(t, .13)); }],
  ["Снеър", (r) => { const s = sweep(r, () => 190), n = highpass(noise(3), .25); return render(r, .3, (t) => .5 * s(t) * fall(t, .05) + n() * fall(t, .08)); }],
  ["Хет", (r) => hat(r, .09, .02, 5)],
  ["Пляс", (r) => { const n = highpass(noise(7), .3); return render(r, .35, (t) => n() * (t < .03 ? fall(t % .01, .004) : fall(t - .03, .07))); }],
  ["Том", (r) => { const s = sweep(r, (t) => 95 + 90 * fall(t, .08)); return render(r, .5, (t) => s(t) * fall(t, .16)); }],
  ["Отворен хет", (r) => hat(r, .5, .14, 11)],
  ["Каубел", (r) => { const s = chord(r, [562, 845], square); return render(r, .35, (t) => s(t) * fall(t, .07)); }],
  ["Чинел", (r) => hat(r, 1.8, .55, 13)],
  ["Бас", (r) => { const s = lowpass(sweep(r, () => 55, saw), (t) => .02 + .2 * fall(t, .12)); return render(r, .7, (t) => s(t) * fall(t, .3)); }],
  ["Акорд", (r) => { const s = lowpass(chord(r, [220, 261.6, 329.6, 440], saw), (t) => .05 + .4 * fall(t, .1)); return render(r, .6, (t) => s(t) * fall(t, .18)); }],
  ["Клаксон", (r) => { const s = chord(r, [466, 587, 698], saw); return render(r, 1.3, (t) => s(t) * (t < .95 ? [1, 1, 0, 1, 1, 0, 1, 1, 1, 1][Math.floor(t * 9)] ?? 1 : fall(t - .95, .1))); }],
  ["Сирена", (r) => { const s = sweep(r, (t) => 750 + 350 * Math.sin(TAU * 1.5 * t), square); return render(r, 2, (t) => s(t)); }],
  ["Лазер", (r) => { const s = sweep(r, (t) => 180 + 2800 * fall(t, .07), saw); return render(r, .4, (t) => s(t) * fall(t, .15)); }],
  ["Скрач", (r) => { const n = lowpass(noise(17), .5), s = sweep(r, (t) => 300 + 900 * Math.abs(Math.sin(TAU * 4 * t)), saw); return render(r, .375, (t) => (n(t) + .6 * s(t)) * Math.abs(Math.sin(TAU * 4 * t))); }],
  ["Издигане", (r) => { const n = lowpass(noise(19), (t) => .01 + .5 * (t / 3) ** 2), s = sweep(r, (t) => 110 * 8 ** (t / 3), saw); return render(r, 3, (t) => (n(t) + .15 * s(t)) * (t / 3) ** 1.5); }],
  ["Удар", (r) => { const s = sweep(r, (t) => 32 + 60 * fall(t, .2)), n = lowpass(noise(23), .08); return render(r, 2, (t) => s(t) * fall(t, .6) + n(t) * fall(t, .25)); }],
];
export const KIT = SOUNDS.map(([name]) => name);
export const synth = (index, rate) => SOUNDS[index][1](rate);
