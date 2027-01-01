// Сцената на гайда в миксера: слага двете примерни песни и после връща онова, което е било на пулта.
import { $ } from "./common.js";
import { examples, openExample } from "./examples.js";
import { isOn, set, turn } from "./guide-hands.js";
import { MixRecorder } from "./mix-recorder.js";

const TAIL = 30; // толкова секунди трябва да остават до края, за да стигне песента за едно показване
const ranges = () => document.querySelectorAll(".mixer input[type=range]");
const switches = () => document.querySelectorAll(".channel button[aria-pressed]");

// desk: { context, out, sides, put(side, title, buffers, grid), pads, beat, busy() }
export function mixerStage(desk) {
  const [A, B] = desk.sides, recorder = new MixRecorder(desk.context, desk.out);
  let before = null, ours = null;

  const quiet = () => desk.sides.forEach(({ deck }) => { if (deck.playing) deck.toggle(); });
  function neutral() {
    document.querySelectorAll(".mixer input[type=range]:not(#master)").forEach((input) => input.dispatchEvent(new Event("dblclick", { bubbles: true })));
    document.querySelectorAll(".stems button").forEach((b) => turn(b, true));
    document.querySelectorAll(".band button").forEach((b) => turn(b, false));
    for (const { deck } of desk.sides) { if (deck.master) deck.setMaster(null); if (deck.buffers) deck.setRate(1); if (deck.loopBeats) deck.setLoop(deck.loopBeats); }
  }
  // Пуска само исканите декове; който вече свири, не се прекъсва.
  function playing(a, b = false) {
    [[A, a], [B, b]].forEach(([{ deck }, on]) => {
      if (on && deck.position() > deck.transport.duration - TAIL) deck.jump(0);
      if (deck.playing !== on) deck.toggle();
    });
  }
  return {
    async open() {
      if (desk.busy()) throw new Error("Имаш незапазен запис. Първо го запази или го изхвърли.");
      const all = await examples(), two = [all.trompet, all.zaedno];
      const sounds = await Promise.all(two.map((e) => openExample(desk.context, e.id)));
      before = {
        knobs: [...ranges()].map((i) => [i, i.value]), presses: [...switches()].map((b) => [b, isOn(b)]),
        decks: desk.sides.map(({ deck, title }) => ({ title, buffers: deck.buffers, grid: deck.grid, cue: deck.cue, hot: deck.hot, rate: deck.rate, master: deck.master, at: deck.position() })) };
      quiet(); neutral(); desk.pads.edit(false);
      desk.sides.forEach((side, i) => desk.put(side, two[i].title, sounds[i], { bpm: two[i].bpm, first: two[i].first }));
      ours = sounds;
      return { A, B, cross: $("#cross"), pads: desk.pads, beat: desk.beat, recorder, playing, quiet };
    },
    close() {
      quiet(); neutral();
      desk.sides.forEach((side, i) => {
        const { deck } = side, old = before.decks[i];
        if (deck.buffers !== ours[i]) return; // междувременно е избрана друга песен
        if (!old.buffers) { deck.jump(0); deck.hot.forEach((_, n) => deck.clearHot(n)); return; } // примерът остава за свободна игра
        desk.put(side, old.title, old.buffers, old.grid);
        Object.assign(deck, { cue: old.cue, hot: old.hot });
        deck.setRate(old.rate); deck.jump(old.at);
      });
      desk.sides.forEach(({ deck }, i) => { if (before.decks[i].buffers && before.decks[i].master) deck.setMaster(before.decks[i].master); });
      before.knobs.forEach(([input, value]) => set(input, value));
      before.presses.forEach(([b, on]) => turn(b, on));
      before = ours = null;
    },
  };
}
