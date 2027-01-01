// Чуваемият резултат накрая: плейър, който спира и се чисти заедно с показването.
import { el } from "./common.js";
export function listen(scene, sound, label) {
  const own = sound instanceof Blob, src = own ? URL.createObjectURL(sound) : sound, player = el("audio", { controls: true, src });
  player.setAttribute("aria-label", label);
  scene.undo(() => { player.pause(); player.removeAttribute("src"); if (own) URL.revokeObjectURL(src); });
  scene.show(player);
  player.play().catch(() => {}); // ако браузърът не пусне сам, остава бутонът
  return player;
}
