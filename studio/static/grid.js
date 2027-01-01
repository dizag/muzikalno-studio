// Сметки с ударите на една песен. grid = {bpm, first}: темпо и секунда на първия удар.
const wrap = (x, step) => x - step * Math.round(x / step);
export const beatsAt = ({ bpm, first }, at) => (at - first) * bpm / 60;
export const timeOf = ({ bpm, first }, beats) => first + beats * 60 / bpm;
export const nearest = (grid, at) => Math.max(0, timeOf(grid, Math.round(beatsAt(grid, at))));
// След колко секунди слушане е следващият удар. Току-що минал удар се брои за сега.
export function untilBeat(grid, at, rate) {
  const left = Math.ceil(beatsAt(grid, at)) - beatsAt(grid, at);
  return left > .88 ? 0 : left * 60 / grid.bpm / rate;
}
// Скок от from към to, без ритъмът да се счупи.
export function inStep(grid, from, to) {
  const beat = 60 / grid.bpm, landed = to + wrap(from - to, beat);
  return landed < 0 ? landed + beat : landed;
}
export function loopAt(grid, at, beats) {
  const step = Math.min(1, beats), start = Math.floor(beatsAt(grid, at) / step + 1e-6) * step;
  const from = timeOf(grid, start) < 0 ? start + step : start;
  return { start: timeOf(grid, from), end: timeOf(grid, from + beats) };
}
// Скорост, при която grid върви с главния дек. fold: половин, същото или двойно темпо – което иска най-малка промяна.
export function matchTempo(grid, master, masterRate) {
  const options = [.5, 1, 2].map((fold) => ({ fold, rate: master.bpm * masterRate * fold / grid.bpm }));
  return options.sort((a, b) => Math.abs(Math.log(a.rate)) - Math.abs(Math.log(b.rate)))[0];
}
// Най-близкото място, на което ударите съвпадат с тези на главния дек.
export function matchPhase(grid, at, master, masterAt, fold) {
  const step = Math.min(1, fold), off = wrap(fold * beatsAt(master, masterAt) - beatsAt(grid, at), step);
  const landed = at + off * 60 / grid.bpm;
  return landed < 0 ? landed + step * 60 / grid.bpm : landed;
}
