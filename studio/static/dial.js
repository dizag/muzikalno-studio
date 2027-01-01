// Въртящо се копче. Отдолу е обикновен плъзгач, затова работи и с клавиатура; с мишка и пръст се влачи нагоре и надолу.
import { el } from "./common.js";
const TRAVEL = 160; // толкова пиксела е целият ход
export function dial(label, min, max, step, value, act) {
  const input = el("input", { type: "range", min, max, step, value }), face = el("span", { className: "dial-face" });
  face.setAttribute("aria-hidden", "true");
  const row = el("label", { className: "dial" }, face, input, el("span", { textContent: label }));
  const show = () => row.style.setProperty("--v", (input.value - min) / (max - min));
  const set = (v) => { input.value = v; show(); act(Number(input.value)); };
  let from = null;
  row.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    input.focus({ focusVisible: false });
    from = { y: e.clientY, value: Number(input.value) };
    row.setPointerCapture(e.pointerId);
  };
  row.onpointermove = (e) => { if (from) set(from.value + (from.y - e.clientY) / TRAVEL * (max - min)); };
  row.onpointerup = row.onpointercancel = () => { from = null; };
  row.ondblclick = () => set(value);
  input.oninput = () => set(input.value);
  show();
  return { input, row };
}
