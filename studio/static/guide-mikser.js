// Стъпките на гайда в миксера. Само думи и движения; песните и връщането са в guide-mikser-stage.js.
import { glide, hold, keep, set } from "./guide-hands.js";
import { listen } from "./guide-result.js";

const within = (side, selector) => side.view.near.closest(".deck").querySelector(selector);
const channel = ({ name }) => document.querySelector(`#channel-${name.toLowerCase()}`);
const [VOICE, MUSIC] = [0, 1], stem = (side, i) => channel(side).querySelectorAll(".stems button")[i];
const [HIGH, MID, LOW] = [0, 1, 2], kill = (side, i) => channel(side).querySelectorAll(".band button")[i];
const filter = (side) => channel(side).querySelector(":scope > .dial input");
const BAND = 4.73; // преди това в песента на дек A има само глас
const KICK = 0, SNARE = 1, HAT = 2, CLAP = 3, SCRATCH = 13, BOOM = 15;

// Звуков фон за едно показване: само A, само B или двата.
function onlyA(s, scene) { keep(scene, s.cross); set(s.cross, 0); s.playing(true); }
function synced(s, scene, { from } = {}) {
  hold(scene, s.B.view.sync, true);
  keep(scene, s.cross);
  if (from !== undefined) s.B.deck.jump(from);
  s.playing(true, true);
}
// Повторения от едно показване не бива да остават за следващото.
function loops(scene, deck) { scene.undo(() => { if (deck.loopBeats) deck.setLoop(deck.loopBeats); }); }

export const MIXER_STEPS = [
  { target: ".decks", title: "Това е твоят DJ пулт", text: "Вляво е дек A, вдясно е дек B. На всеки има по една песен, а в средата ги смесваш. Заредих две примерни песни. Гайдът сам ще движи копчетата, а ти слушай. Може и ти да пипаш." },
  { target: (s) => s.A.view.play, title: "Пусни и спри", text: "Големият бутон ▶ пуска песента. Второ натискане я спира.",
    async run(s, scene) { onlyA(s, scene); scene.say("Сега свири дек A."); } },
  { target: (s) => within(s.A, ".screen"), title: "Екранът", text: "Вълната показва музиката. Високите места са силните удари. Голямото число е темпото: колко удара има в минута. На тънката лента отдолу се вижда цялата песен. Щракни някъде по нея, за да скочиш там.",
    async run(s, scene) { onlyA(s, scene); await scene.wait(3); scene.point(s.A.view.far); scene.say("Скачам напред…"); s.A.deck.jump(36.8); } },
  { target: (s) => s.A.view.cue, title: "CUE: твоето начало", text: "Спри песента и натисни CUE, за да запомниш мястото. Докато песента свири, CUE я връща точно там и я спира. Така винаги тръгваш от правилния удар.",
    async run(s, scene) {
      onlyA(s, scene); s.playing(false); s.A.deck.jump(8.7); s.A.view.cue.click(); scene.say("Запомних мястото."); await scene.wait(1.5);
      s.playing(true); scene.say("Свири…"); await scene.wait(4); s.A.view.cue.click(); scene.say("CUE: пак сме в началото."); await scene.wait(1.5);
      s.playing(true); scene.say("И пак от същото място.");
    } },
  { target: (s) => channel(s.A).querySelector(".stems"), title: "Глас и музика поотделно", text: "Всяка песен е разделена на две. С „Глас“ махаш певеца и пееш ти. С „Музика“ оставяш само гласа.",
    async run(s, scene) {
      onlyA(s, scene); scene.say("Цялата песен"); await scene.wait(3.5);
      hold(scene, stem(s.A, VOICE), false); scene.say("Без глас"); await scene.wait(5);
      stem(s.A, VOICE).click(); hold(scene, stem(s.A, MUSIC), false); scene.say("Само гласът"); await scene.wait(5);
      stem(s.A, MUSIC).click(); scene.say("Пак заедно");
    } },
  { target: (s) => kill(s.A, LOW).closest(".band"), title: "Високи, средни, ниски", text: "Копчетата правят тези звуци по-силни или по-тихи: влачи нагоре и надолу. „Махни“ ги изключва съвсем. Диджеите махат ниските и после ги връщат, за да скочат всички.",
    async run(s, scene) {
      onlyA(s, scene); await scene.wait(2.5);
      hold(scene, kill(s.A, LOW), true); scene.say("Без ниски: няма бас"); await scene.wait(4.5);
      kill(s.A, LOW).click(); scene.say("Басът се връща!"); await scene.wait(3.5);
      scene.point(kill(s.A, HIGH).closest(".band")); hold(scene, kill(s.A, HIGH), true); hold(scene, kill(s.A, MID), true); scene.say("А сега само ниските"); await scene.wait(4);
      kill(s.A, HIGH).click(); kill(s.A, MID).click(); scene.say("Всичко е на място");
    } },
  { target: (s) => filter(s.A).closest(".dial"), title: "Филтър", text: "Наляво музиката звучи като зад стена. Надясно остава само тънкият звук, като от телефон. В средата няма филтър. Двоен клик върху копче го връща в началото.",
    async run(s, scene) {
      onlyA(s, scene); keep(scene, filter(s.A)); await scene.wait(1.5);
      scene.say("Зад стената…"); await glide(scene, filter(s.A), -.75, 2.5); await scene.wait(1.5); await glide(scene, filter(s.A), 0, 1.5);
      scene.say("По телефона…"); await glide(scene, filter(s.A), .75, 2.5); await scene.wait(1.5); await glide(scene, filter(s.A), 0, 1.5); scene.say("Без филтър");
    } },
  { target: (s) => within(s.A, ".hot"), title: "Точки за скок", text: "Първото натискане запомня мястото, което свири в момента. Всяко следващо скача там, точно в ритъма. Имаш четири точки за всяка песен.",
    async run(s, scene) {
      onlyA(s, scene); s.A.deck.jump(17.65); s.A.deck.clearHot(0); scene.undo(() => s.A.deck.clearHot(0)); await scene.wait(.5);
      s.A.view.hot[0].click(); scene.say("Запомних точка 1."); await scene.wait(4.5);
      for (const text of ["Скок!", "И пак!"]) { s.A.view.hot[0].click(); scene.say(text); await scene.wait(2.5); }
      scene.say("Песента продължава.");
    } },
  { target: (s) => within(s.A, ".loops"), title: "Повтаряне", text: "Числото казва колко удара да се въртят в кръг. Същият бутон спира повтарянето. Колкото по-малко е числото, толкова по-напрегнато става.",
    async run(s, scene) {
      const [one, two, four] = s.A.view.loops; onlyA(s, scene); loops(scene, s.A.deck); await scene.wait(1);
      four.click(); scene.say("4 удара"); await scene.wait(5); two.click(); scene.say("2 удара"); await scene.wait(2.5); one.click(); scene.say("1 удар"); await scene.wait(1.7);
      one.click(); scene.say("И продължаваме!");
    } },
  { target: (s) => s.A.view.tempo.row, title: "Темпо", text: "Нагоре песента става по-бърза и по-висока, надолу по-бавна и по-ниска, като на стар грамофон.",
    async run(s, scene) {
      const { input } = s.A.view.tempo; onlyA(s, scene); keep(scene, input); await scene.wait(1);
      scene.say("По-бързо…"); await glide(scene, input, 1.25, 2); await scene.wait(1.5); scene.say("По-бавно…"); await glide(scene, input, .75, 3); await scene.wait(1.5); await glide(scene, input, 1, 1.5); scene.say("Както беше");
    } },
  { target: (s) => s.B.view.sync, title: "SYNC: в един ритъм", text: "Натисни SYNC и тази песен тръгва със същото темпо и ударите ѝ съвпадат с другата. Тук музиката е от дек A, а гласът е от дек B.",
    async run(s, scene) {
      hold(scene, stem(s.A, VOICE), false); hold(scene, stem(s.B, MUSIC), false); synced(s, scene, { from: 0 });
      scene.say("Гласът от едната песен пее върху музиката на другата.");
    } },
  { target: (s) => s.B.view.jog.node, title: "Колелото", text: "Ако песента е спряла, въртенето те мести напред и назад. Ако свири, само я побутва леко. Бутоните − и + правят същото. Ползвай ги, когато ударите на двете песни се разминават." },
  { target: (s) => s.cross.closest(".cross"), title: "Преход", text: "Наляво се чува само дек A, надясно само дек B, а в средата и двата. Така минаваш от една песен в друга без пауза.",
    async run(s, scene) {
      synced(s, scene); set(s.cross, 0); scene.say("Само дек A"); await scene.wait(3); scene.say("Минавам към B…"); await glide(scene, s.cross, 1, 5); scene.say("Само дек B"); await scene.wait(3); scene.say("И обратно…"); await glide(scene, s.cross, 0, 3); scene.say("Пак дек A");
    } },
  { target: "#sampler", title: "Квадратните бутони", text: "Всеки бутон пуска къс звук: барабани, бас, клаксон, скрач. Свири с мишката, с пръст или с буквата върху бутона. „Смени звук“ слага твой: файл, микрофон, парче от песен или нещо безплатно от интернет. „В ритъма“ изчаква следващия удар.",
    async run(s, scene) {
      s.quiet(); const beat = .27;
      scene.say("Първо само барабани"); await scene.wait(.5);
      for (const i of [KICK, HAT, SNARE, HAT, KICK, KICK, SNARE, CLAP, KICK, HAT, SNARE, HAT, KICK, KICK, SNARE, BOOM]) { s.pads.hit(i); await scene.wait(beat); }
      await scene.wait(1); onlyA(s, scene); hold(scene, s.beat, true); scene.say("А сега върху песента, с „В ритъма“");
      for (const i of [CLAP, CLAP, SCRATCH, CLAP, SCRATCH, BOOM]) { await scene.wait(1.09); s.pads.hit(i); }
    } },
  { target: "#library", title: "Твоите песни", text: "Тук качваш песен от компютъра, взимаш някоя от вашите или търсиш безплатна. Студиото само я разделя на глас и музика. После натисни „Към A“ или „Към B“." },
  { target: "#rec", title: "Запис на микса", text: "Натисни „Запиши микса“, прави каквото искаш, после спри записа, дай му име и го запази. Готовите миксове са най-долу и може да ги свалиш." },
  { target: ".decks", title: "А сега всичко заедно", text: "Гайдът ще направи кратък микс с това, което видя, и ще го запише. Следи рамката. Накрая ще чуеш резултата.", run: perform },
];

async function perform(s, scene) {
  const { A, B } = s, act = (node, text) => { scene.point(node); scene.say(text); };
  s.quiet(); await scene.wait(1.5);
  hold(scene, stem(A, VOICE), false); keep(scene, s.cross); keep(scene, filter(A)); loops(scene, B.deck);
  set(s.cross, 0); A.deck.jump(BAND);
  let taping = true;
  s.recorder.start(); scene.undo(() => { if (taping) s.recorder.stop(); });
  s.playing(true); act(stem(A, VOICE), "Започваме само с музиката…"); await scene.wait(6.5);
  act(kill(A, LOW), "Басът изчезва…"); hold(scene, kill(A, LOW), true); await scene.wait(2.2);
  scene.say("…и се връща!"); kill(A, LOW).click(); s.pads.hit(BOOM); await scene.wait(4.4);
  hold(scene, stem(B, MUSIC), false); hold(scene, B.view.sync, true); B.deck.jump(0); s.playing(true, true); set(s.cross, .5);
  act(B.view.sync, "SYNC: гласът от дек B запява отгоре"); await scene.wait(9);
  act(filter(A).closest(".dial"), "Филтър върху музиката…"); await glide(scene, filter(A), .6, 3); await glide(scene, filter(A), 0, .5);
  act(stem(B, MUSIC), "Включвам и музиката на дек B"); stem(B, MUSIC).click();
  act(s.cross.closest(".cross"), "Преход към дек B…"); await glide(scene, s.cross, 1, 4); await scene.wait(4);
  const [one, , four] = B.view.loops, loop = B.view.loops[0].parentElement;
  act(loop, "Повтарям 4 удара…"); four.click(); await scene.wait(4.4); act(loop, "…и 1 удар…"); one.click(); await scene.wait(1.6);
  act(s.pads.pads[BOOM], "Край!"); s.pads.hit(BOOM); s.quiet(); await scene.wait(1.6);
  taping = false;
  const mix = await scene.until(s.recorder.stop());
  scene.point(document.querySelector("#rec"));
  scene.say("Готово! Това е миксът, който току-що направихме. Сега опитай ти.");
  listen(scene, mix, "Миксът от гайда");
}
