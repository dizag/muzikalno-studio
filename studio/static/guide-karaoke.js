// Гайдът на караокето: сцената с примерната песен и стъпките.
import { $ } from "./common.js";
import { examples, openExample } from "./examples.js";
import { glide, keep, set } from "./guide-hands.js";
import { listen } from "./guide-result.js";

// booth: { context(), busy(), current(), put(песен, звуци), takes(списък), play(от), stop(), result(), knobs }
export function karaokeStage(booth) {
  let before = null, ours = null, knobs = [];
  return {
    async open() {
      if (booth.busy()) throw new Error("Имаш незапазени записи. Първо запази караокето или изтрий записите.");
      const song = (await examples()).zaedno, sounds = await openExample(await booth.context(), song.id);
      before = booth.current(); ours = sounds;
      knobs = Object.values(booth.knobs).map((input) => [input, input.value]);
      for (const [input] of knobs) set(input, input.defaultValue);
      booth.put(song, sounds);
      $("#fix").hidden = true; // думите на примера не се поправят
      // Вместо микрофон: гласът от примера влиза като запис, за да се чуе какво правят копчетата.
      return { ...booth, sing: () => booth.takes([{ name: "Примерен запис", buffer: sounds.vocal, at: 0, gain: 1, volume: 1, on: true }]) };
    },
    close() {
      booth.stop();
      for (const [input, value] of knobs) set(input, value);
      if (booth.current().stems !== ours) return; // междувременно е избрана друга песен
      booth.takes([]);
      if (before.stems) booth.put(before.track, before.stems); // иначе примерът остава, за да може да се пее
      before = ours = null;
    },
  };
}

const row = (input) => input.closest("label");
const play = (s, scene, from) => { scene.undo(() => s.stop()); return scene.until(s.play(from)); };
const withTake = (s, scene) => { s.sing(); scene.undo(() => s.takes([])); };

export const KARAOKE_STEPS = [
  { target: "#library", title: "Избери песен", text: "Качи песен, вземи някоя от вашите или потърси безплатна. Студиото само маха гласа и записва думите. После натисни „Пей това“. Сега отворих една примерна песен." },
  { target: "#words", title: "Думите са на екрана", text: "Големият ред се пее сега, малкият е следващият. Когато големият ред е блед, още не е дошло времето му. Гласът е махнат, чува се само музиката.",
    async run(s, scene) { await play(s, scene, 0); scene.say("Опитай да пееш с нея!"); } },
  { target: "#place", title: "Откъде да започне", text: "Плъзни, за да започнеш от друго място. „▶ Слушай“ пуска песента и записите ти, без да записва.",
    async run(s, scene) { scene.say("Ето припева."); await play(s, scene, 38); } },
  { target: (s) => row(s.knobs.guide), title: "Оригиналният глас помага", text: "Не знаеш мелодията? Усили „Оригинален глас“ и пей с него. Когато я научиш, го махни.",
    async run(s, scene) {
      keep(scene, s.knobs.guide); await play(s, scene, 4.5); scene.say("Без певеца"); await scene.wait(4);
      scene.say("Певецът се появява…"); await glide(scene, s.knobs.guide, 1, 1.5); await scene.wait(5); scene.say("…и изчезва"); await glide(scene, s.knobs.guide, 0, 1.5);
    } },
  { target: "#sing", title: "Пей!", text: "Сложи слушалки и натисни „● Пей“. Браузърът ще попита за микрофона, разреши го. Пееш, докато не спреш записа или песента не свърши. Гайдът не включва микрофона." },
  { target: "#takes", title: "Твоите записи", text: "Всеки запис се появява тук. Може да го изключиш, да го усилиш или да го изтриеш. Запиши още веднъж и ставаш на два гласа. Тук вместо теб пее гласът от примера.",
    async run(s, scene) {
      withTake(s, scene); await play(s, scene, 17.9); scene.say("Записът се чува върху музиката."); await scene.wait(6);
      const volume = $("#takes input[type=range]"); scene.say("„Моят глас“ го прави по-тих…"); scene.point(row(s.knobs.voice)); keep(scene, s.knobs.voice);
      await glide(scene, s.knobs.voice, .4, 1.5); await scene.wait(2.5); scene.say("…или по-силен"); await glide(scene, s.knobs.voice, 1.5, 1.5); await scene.wait(2); scene.point(volume?.closest("li") ?? $("#takes"));
    } },
  { target: (s) => row(s.knobs.echo), title: "Ехо", text: "Малко ехо прави гласа по-плътен, сякаш пееш в зала. Много ехо го размазва.",
    async run(s, scene) {
      withTake(s, scene); keep(scene, s.knobs.echo); set(s.knobs.echo, 0); await play(s, scene, 38.6); scene.say("Без ехо"); await scene.wait(4);
      scene.say("Усилвам ехото…"); await glide(scene, s.knobs.echo, .5, 2); await scene.wait(4); scene.say("Малко ехо"); await glide(scene, s.knobs.echo, .1, 1.5);
    } },
  { target: (s) => row(s.knobs.shift), title: "Гласът закъснява ли?", text: "Ако в записа гласът ти не съвпада с музиката, премести го по-рано или по-късно. Чува се при следващото пускане.",
    async run(s, scene) {
      withTake(s, scene); keep(scene, s.knobs.shift); set(s.knobs.shift, .35); scene.say("Тук гласът закъснява нарочно"); await play(s, scene, 26.6); await scene.wait(6);
      s.stop(); set(s.knobs.shift, 0); scene.say("А сега е точно"); await play(s, scene, 26.6);
    } },
  { target: "#save", title: "Готовият запис", text: "Дай му име и натисни „Запази караокето“. То влиза в „Нашите записи“ най-долу, откъдето може да го свалиш или да го вземеш в миксера. Ето как звучи примерът:",
    async run(s, scene) { withTake(s, scene); scene.say("Смесвам…"); const mix = await scene.until(s.result()); scene.say("Готово! Сега е твой ред."); listen(scene, mix, "Караокето от гайда"); } },
];
