// Общото за всички страници: елементи, заявки, форми.
export const $ = (s, root = document) => root.querySelector(s);
// Без код другите страници водят към входа; страницата с входа слага свое поведение.
let locked = () => location.assign("/");
export const onLocked = (action) => { locked = action; };
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in node && k !== "list" ? (node[k] = v) : node.setAttribute(k, v);
  node.append(...children);
  return node;
}
export async function api(path, { method = "GET", body, headers = {} } = {}) {
  const json = body && !(body instanceof Blob);
  const reply = await fetch("/api/" + path, { method, headers: { "X-Studio": "1", ...headers }, body: json ? JSON.stringify(body) : body })
    .catch(() => { throw new Error("Няма връзка със студиото. Включен ли е големият компютър?"); });
  const data = await reply.json();
  if (reply.status === 401) locked();
  if (!reply.ok) throw new Error(data.error);
  return data;
}
export function onSubmit(form, action) {
  const error = $(":scope > .error", form), button = $("button.main", form);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    button.disabled = true;
    try { await action(); } catch (e) { error.textContent = e.message; } finally { button.disabled = false; }
  });
}
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const fileTitle = (file) => file.name.replace(/\.[^.]+$/, "");
export const named = (title) => ({ "X-Name": encodeURIComponent(title) });
