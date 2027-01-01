// Гайдът на страницата за песни: попълва формата с пример, връща написаното от човека и не поръчва песен.
import { $ } from "./common.js";
import { examples, wholeExample } from "./examples.js";
import { type } from "./guide-hands.js";
import { listen } from "./guide-result.js";

const WISH = "When the Saints style brass band, mixed with Buena Vista Social Club";
const form = () => $("#song"), go = () => $("button.main:not(.own *)", form());

// desk: { words: { take() -> части, put(части), add(вид) -> поле }, choices() показва полетата според избора }
export function songsStage(desk) {
  let before = null;
  return {
    async open() {
      const song = (await examples()).trompet, { elements } = form();
      before = { title: elements.title.value, sound: elements.sound.value, style: elements.style.value, tempo: elements.tempo.value, tune: elements.tune.value, parts: desk.words.take() };
      go().disabled = true; // примерът не бива да тръгне като поръчка
      Object.assign(elements.title, { value: "" }); elements.sound.value = ""; elements.tune.value = "nova"; elements.style.value = "pop";
      for (const kind of ["kuplet", "pripev"]) desk.words.add(kind);
      desk.choices();
      return { song, elements, choices: desk.choices };
    },
    close() {
      const { parts, ...values } = before;
      for (const [name, value] of Object.entries(values)) form().elements[name].value = value;
      desk.words.put(parts); desk.choices();
      go().disabled = false;
      before = null;
    },
  };
}

const fill = (s, upTo) => {
  const { elements, song } = s;
  if (upTo > 0) elements.title.value = song.title;
  elements.style.value = upTo > 1 ? "sam" : "pop";
  if (upTo > 2) elements.sound.value = song.sound;
  s.choices();
};

export const SONG_STEPS = [
  { target: (s) => $("#voice").closest("section"), title: "Чий глас ще пее", text: "Запиши се как пееш около 30 секунди, без музика. Студиото запомня гласа ти и после може да изпее с него всяка песен. Записвай само хора, които са съгласни. Без записан глас пее измислен певец." },
  { target: () => $("#title"), title: "Име на песента", text: "Измисли заглавие. Ще попълня формата с пример. Ако вече си писал нещо в нея, ще го върна накрая.",
    async run(s, scene) { await type(scene, s.elements.title, s.song.title, 1.2); } },
  { target: "#styles", title: "Стил", text: "Избери готов стил или „Опиши сам“. С него казваш на английски каква музика искаш.",
    async run(s, scene) {
      fill(s, 1);
      for (const style of ["rok", "latino", "sam"]) { await scene.wait(1); s.elements.style.value = style; s.choices(); }
      scene.say("„Опиши сам“ отваря поле за описание.");
    } },
  { target: "#own", title: "Опиши музиката", text: "Напиши какво си представяш: инструменти, ритъм, настроение, дори имена на групи. „Превърни в музикален език“ го преработва така, че моделът да го разбере.",
    async run(s, scene) {
      fill(s, 2); s.elements.sound.value = ""; scene.say("Пиша желанието…"); await type(scene, s.elements.sound, WISH, 4); await scene.wait(2);
      scene.point($("#polish")); scene.say("Превръщам го…"); await scene.wait(1.5); s.elements.sound.value = s.song.sound; scene.point($("#own")); scene.say("Имената станаха инструменти и ритъм. Може да поправиш каквото искаш.");
    } },
  { target: "#tempos", title: "Темпо", text: "Бавно е за балада, бързо е за танци.", run: async (s) => fill(s, 3) },
  { target: "#tunes", title: "Мелодия", text: "Студиото може да я измисли само. Може и да я изтананикаш или да я вземе от запис на песен. Тогава песента следва твоята мелодия.",
    async run(s, scene) {
      fill(s, 3); scene.undo(() => { s.elements.tune.value = "nova"; s.choices(); });
      for (const [tune, text] of [["hum", "Тананикаш „на-на-на“ в микрофона."], ["record", "Или избираш файл с песен."]]) { await scene.wait(1.5); s.elements.tune.value = tune; s.choices(); scene.say(text); await scene.wait(1.5); }
    } },
  { target: "#parts", title: "Думите и кой ги пее", text: "Всеки ред е една фраза. Под всяка част избираш кой пее: един глас или няколко заедно. Бутоните отдолу добавят куплет, припев и мост.",
    async run(s, scene) {
      fill(s, 3); const fields = document.querySelectorAll("#parts textarea"), { lines } = s.song, half = lines.length / 2;
      for (const [i, part] of [lines.slice(0, half), lines.slice(half)].entries()) if (fields[i]) { if (i) scene.point(fields[i]); await type(scene, fields[i], part.map((l) => l.text).join("\n"), 3); }
    } },
  { target: go, title: "Направи песента", text: "С този бутон поръчваш песента. Става за няколко минути и виждаш докъде е стигнала. Ако има други поръчки, чака реда си. Гайдът няма да го натисне, а ще ти пусне вече готова песен." },
  { target: () => $("#songs").closest("section"), title: "Чуй резултата", text: "Готовите песни излизат тук. Може да ги слушаш, да ги свалиш и да ги вземеш в караокето или в миксера.",
    async run(s, scene) { scene.say(`Това е „${s.song.title}“, направена с описанието от примера.`); listen(scene, wholeExample(s.song.id), `Примерна песен: ${s.song.title}`); } },
];
