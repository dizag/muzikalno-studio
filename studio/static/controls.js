// Малките части на пулта: бутон и плъзгач.
import { el } from "./common.js";
export const button = (text, label, act) => { const b = el("button", { type: "button", textContent: text }); if (label) b.setAttribute("aria-label", label); b.onclick = act; return b; };
export const press = (b, on) => b.setAttribute("aria-pressed", Boolean(on));
// Двойно щракване връща плъзгача в началното му място.
export function slider(label, min, max, step, value, act) {
  const input = el("input", { type: "range", min, max, step, value });
  input.oninput = () => act(Number(input.value));
  input.ondblclick = () => { input.value = value; act(value); };
  return { input, row: el("label", { className: "fader" }, input, el("span", { textContent: label })) };
}
