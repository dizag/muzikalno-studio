// Бутон „Изтрий“. what: какво се изтрива, с думи.
import { el, api } from "./common.js";

export function deleteButton(what, action) {
  const button = el("button", { type: "button", className: "quiet", textContent: "Изтрий" });
  button.setAttribute("aria-label", `Изтрий ${what}`);
  button.onclick = action;
  return button;
}
// Пита и трие от студиото. asked: как се казва нещото във въпроса.
export const removeButton = (path, what, after, asked = what) => deleteButton(what, async () => {
  if (!confirm(`Да изтрия ли ${asked}?`)) return;
  try { await api(path, { method: "DELETE" }); await after(); } catch (e) { alert(e.message); }
});
