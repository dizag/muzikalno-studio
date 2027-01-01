// Готовите примерни песни. Отделни са от песните на децата и само се слушат.
import { api } from "./common.js";
import { loadStems } from "./stems.js";
export async function examples() { return Object.fromEntries((await api("primeri")).examples.map((e) => [e.id, e])); }
export const openExample = (context, id) => loadStems(context, id, "primeri");
export const wholeExample = (id) => `/api/primeri/${id}/pesen.mp3`;
