// Ръцете на гайда: пипат истинските копчета на страницата, а след показването ги връщат.
const STEP = .05;
export const set = (input, value) => { input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); };
export const isOn = (button) => button.getAttribute("aria-pressed") === "true";
export const turn = (button, on) => { if (isOn(button) !== on) button.click(); };

export function hold(scene, button, on) {
  const before = isOn(button);
  scene.undo(() => turn(button, before));
  turn(button, on);
}
export function keep(scene, input) { const before = input.value; scene.undo(() => set(input, before)); }
export async function glide(scene, input, to, seconds) {
  const from = Number(input.value), steps = Math.max(1, Math.round(seconds / STEP));
  for (let i = 1; i <= steps; i++) { await scene.wait(STEP); set(input, from + (to - from) * i / steps); }
}
export async function type(scene, field, text, seconds) {
  const steps = Math.max(1, Math.round(seconds / STEP));
  for (let i = 1; i <= steps; i++) { field.value = text.slice(0, Math.ceil(text.length * i / steps)); await scene.wait(STEP); }
}
