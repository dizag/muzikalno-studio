import { $, el, api, onSubmit, onLocked, named } from "./common.js";
import { Guide } from "./guide.js";
import { SONG_STEPS, songsStage } from "./guide-songs.js";
const STYLES = { sam: "Опиши сам", pop: "Поп", rok: "Рок", rap: "Рап", elektro: "Електронна", dzhaz: "Джаз", latino: "Латино", narodna: "Фолклор", balada: "Балада" };
const TUNES = { nova: "Нека измисли", hum: "Ще изтананикам", record: "От запис" };
const TEMPOS = { bavno: "Бавно", sredno: "Средно", barzo: "Бързо" };
const KINDS = { kuplet: "Куплет", pripev: "Припев", most: "Мост" };
const COLOURS = [["#5aa2ff", "#04142b"], ["#ff8a4c", "#2b0f00"], ["#b78bff", "#170533"], ["#e8b931", "#231900"], ["#ff7ab3", "#2e0418"], ["#5fd07a", "#04210c"]];

function paint(node, index) {
  const [back, front] = COLOURS[index % COLOURS.length];
  node.style.setProperty("--who", back);
  node.style.setProperty("--on-who", front);
  return node;
}

// --- записвачка: микрофон или файл ---
class Recorder {
  constructor(root) {
    this.goal = Number(root.dataset.goal);
    this.button = el("button", { type: "button", textContent: "● Запиши" });
    this.time = el("span", { className: "hint" });
    this.level = el("meter", { max: 1, value: 0, hidden: true });
    this.level.setAttribute("aria-label", "Сила на звука");
    this.player = el("audio", { controls: true, hidden: true });
    this.file = el("input", { type: "file", accept: "audio/*" });
    this.error = el("p", { className: "error" });
    this.error.setAttribute("role", "alert");
    root.append(el("div", { className: "row" }, this.button, this.time), this.level, this.player, this.error,
      el("label", { className: "hint" }, "или избери готов запис ", this.file));
    this.button.onclick = () => (this.media?.state === "recording" ? this.media.stop() : this.start());
    this.file.onchange = () => this.file.files[0] && this.keep(this.file.files[0]);
  }
  async start() {
    this.error.textContent = "";
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch {
      this.error.textContent = "Няма достъп до микрофона. Разреши го от иконата до адреса и опитай пак.";
      return;
    }
    const chunks = [], began = Date.now(), context = new AudioContext(), ear = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(ear);
    const wave = new Float32Array(ear.fftSize);
    this.media = new MediaRecorder(stream);
    this.media.ondataavailable = (e) => chunks.push(e.data);
    const tick = setInterval(() => {
      ear.getFloatTimeDomainData(wave);
      this.level.value = Math.min(1, 3 * Math.sqrt(wave.reduce((s, x) => s + x * x, 0) / wave.length));
      const s = Math.floor((Date.now() - began) / 1000);
      this.time.textContent = s >= this.goal ? `${s} сек. Стига, може да спреш` : `${s} от ${this.goal} сек`;
      if (s >= 120) this.media.stop();
    }, 100);
    this.media.onstop = () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      context.close();
      this.level.hidden = true;
      this.button.textContent = "● Запиши отново";
      this.keep(new Blob(chunks, { type: this.media.mimeType }));
      this.file.value = "";
    };
    this.media.start();
    this.level.hidden = false;
    this.button.textContent = "■ Спри";
  }
  keep(blob) {
    this.blob = blob;
    URL.revokeObjectURL(this.player.src);
    this.player.src = URL.createObjectURL(blob);
    this.player.hidden = false;
  }
  take() {
    if (this.media?.state === "recording") throw new Error("Първо спри записа");
    return this.blob;
  }
  clear() {
    this.blob = null;
    this.player.hidden = true;
    this.player.removeAttribute("src");
    this.file.value = this.time.textContent = "";
    this.button.textContent = "● Запиши";
  }
}

// --- гласове ---
let voices = [];
const SHIFTS = { "-12": "Октава надолу", "-5": "Доста по-ниско", "-2": "Малко по-ниско", 0: "Както е", 2: "Малко по-високо", 5: "Доста по-високо", 12: "Октава нагоре" };
function showVoices(next) {
  if (JSON.stringify(next) === JSON.stringify(voices) && $("#voices").children.length) return;
  voices = next;
  $("#voices").replaceChildren(...(voices.length ? voices.map((v, i) => {
    const shift = el("select", {}, ...Object.entries(SHIFTS).sort((a, b) => a[0] - b[0]).map(([value, label]) => new Option(label, value)));
    shift.value = v.shift;
    shift.onchange = () => api(`glasove/${v.id}`, { method: "POST", body: { shift: Number(shift.value) } }).then(refresh, (e) => alert(e.message));
    return paint(el("li", { className: "voice" },
      el("div", { className: "row" }, el("b", { className: "grow", textContent: v.name }), remover(`glasove/${v.id}`, `гласа на ${v.name}`)),
      el("audio", { controls: true, preload: "none", src: `/api/glasove/${v.id}/glas.wav` }),
      el("label", {}, "Пее ", shift)), i);
  }) : [el("li", { className: "hint", textContent: "Още няма гласове. Запиши първия по-долу." })]));
  document.querySelectorAll(".part").forEach(showSingers);
}
function remover(path, what) {
  const button = el("button", { type: "button", className: "quiet", textContent: "Изтрий" });
  button.setAttribute("aria-label", `Изтрий ${what}`);
  button.onclick = async () => {
    if (!confirm(`Да изтрия ли ${what}?`)) return;
    try { await api(path, { method: "DELETE" }); await refresh(); } catch (e) { alert(e.message); }
  };
  return button;
}

// --- части на песента ---
let partId = 0;
function addPart(kind) {
  const id = `part${partId++}`;
  const words = el("textarea", { id, required: true, maxLength: 1500, placeholder: "Всеки ред е една фраза" });
  const drop = el("button", { type: "button", className: "quiet", textContent: "Махни" });
  const who = el("fieldset", {}, el("legend", { textContent: "Кой пее" }));
  const part = el("div", { className: "part" }, el("div", { className: "row" }, el("label", { className: "grow", htmlFor: id, textContent: KINDS[kind] }), drop), words, who);
  part.dataset.kind = kind;
  drop.onclick = () => part.remove();
  $("#parts").append(part);
  showSingers(part);
  return words;
}
const singers = (part) => [...part.querySelectorAll("fieldset input:checked")].map((i) => i.value);
function showSingers(part) {
  const box = $("fieldset", part), fresh = !box.dataset.ready && voices.length, chosen = singers(part);
  const verses = [...document.querySelectorAll('.part[data-kind="kuplet"]')].indexOf(part);
  if (voices.length) box.dataset.ready = 1;
  box.replaceChildren($("legend", box), ...(voices.length ? voices.map((v, i) => {
    const checked = fresh ? part.dataset.kind !== "kuplet" || verses % voices.length === i : chosen.includes(v.id);
    return paint(el("label", { className: "chip" }, el("input", { type: "checkbox", value: v.id, checked }), v.name), i);
  }) : [el("span", { className: "hint", textContent: "Измислен певец, докато не запишеш глас" })]));
}
function radios(box, options, name) {
  box.append(...Object.entries(options).map(([value, label], i) =>
    el("label", { className: "chip" }, el("input", { type: "radio", name, value, checked: value === "sredno" || (name !== "tempo" && !i) }), label)));
}

// --- песни ---
let shown = "", states = {};
function showSongs(songs) {
  for (const s of songs) {
    if (states[s.id] && states[s.id] !== s.status && s.status === "gotova") $("#news").textContent = `Песента „${s.title}“ е готова`;
    states[s.id] = s.status;
  }
  const names = Object.fromEntries(voices.map((v) => [v.id, v.name]));
  const key = JSON.stringify(songs.map((s) => [s.id, s.status]));
  if (key !== shown) {
    shown = key;
    $("#songs").replaceChildren(...(songs.length ? songs.map((s) => {
      const who = [...new Set(s.parts.flatMap((p) => p.who))].map((v) => names[v]).filter(Boolean).join(", ");
      const item = el("li", { id: `s${s.id}` }, el("div", { className: "row" }, el("b", { className: "grow", textContent: s.title }),
        ...(s.status === "raboti" ? [] : [remover(`pesni/${s.id}`, `песента „${s.title}“`)])));
      if (who) item.append(el("span", { className: "hint", textContent: `Пеят: ${who}` }));
      const file = `/api/pesni/${s.id}/pesen.mp3`;
      if (s.status === "gotova") item.append(el("audio", { controls: true, preload: "none", src: file }), el("a", { href: file, download: `${s.title}.mp3`, textContent: "Свали песента" }));
      else if (s.status === "greshka") item.append(el("p", { className: "error" }));
      else item.append(el("span", { className: "hint step" }), el("progress", { max: 1 }));
      return item;
    }) : [el("li", { className: "hint", textContent: "Тук ще се появят песните." })]));
  }
  for (const s of songs) {
    const item = $(`#s${s.id}`), bar = $("progress", item);
    if (s.status === "greshka") $(".error", item).textContent = `Не стана: ${s.step}`;
    if (!bar) continue;
    $(".step", item).textContent = s.status === "chaka" ? "Чака реда си" : s.step;
    bar.setAttribute("aria-label", s.step || "Чака реда си");
    s.fraction ? (bar.value = s.fraction) : bar.removeAttribute("value");
  }
}

// --- начало ---
onLocked(() => gate(true));
let timer;
async function refresh() {
  const state = await api("state");
  gate(false);
  showVoices(state.voices);
  showSongs(state.songs);
  clearTimeout(timer);
  const busy = state.songs.some((s) => s.status === "chaka" || s.status === "raboti");
  timer = setTimeout(loop, busy ? 1500 : 6000);
}
const loop = () => refresh().catch(() => { if ($("#gate").hidden) timer = setTimeout(loop, 5000); });
function gate(closed) {
  if (closed) clearTimeout(timer);
  $("#gate").hidden = !closed;
  $("#studio").hidden = closed;
}

const voiceRecorder = new Recorder($("#voice .recorder")), humRecorder = new Recorder($("#hum .recorder"));
radios($("#styles"), STYLES, "style");
radios($("#tempos"), TEMPOS, "tempo");
radios($("#tunes"), TUNES, "tune");

// --- свое описание и мелодия ---
const picked = (name) => $("#song").elements[name].value;
function showChoices() {
  const own = picked("style") === "sam";
  $("#own").hidden = !own;
  $("#sound").required = own;
  $("#hum").hidden = picked("tune") !== "hum";
  $("#record").hidden = picked("tune") !== "record";
}
$("#styles").onchange = $("#tunes").onchange = showChoices;
showChoices();
$("#polish").onclick = async () => {
  const button = $("#polish"), status = $("#own [role=status]"), error = $("#own .error");
  error.textContent = "";
  if (!$("#sound").value.trim()) { error.textContent = "Първо напиши описание"; return; }
  button.disabled = $("#sound").readOnly = true;
  status.textContent = "Мисля…";
  try { $("#sound").value = (await api("opis", { method: "POST", body: { text: $("#sound").value } })).sound; }
  catch (e) { error.textContent = e.message; }
  finally { button.disabled = $("#sound").readOnly = false; status.textContent = ""; }
};
function tune() {
  const from = picked("tune"), blob = from === "hum" ? humRecorder.take() : from === "record" ? $("#tune-file").files[0] : null;
  if (from !== "nova" && !blob) throw new Error(from === "hum" ? "Първо изтананикай мелодията" : "Първо избери запис");
  return blob;
}
["kuplet", "pripev"].forEach(addPart);
$("#add").onclick = (e) => e.target.dataset.kind && addPart(e.target.dataset.kind).focus();

new Guide({ steps: SONG_STEPS, stage: songsStage({ choices: showChoices, words: {
  add: addPart,
  take: () => { const parts = [...$("#parts").children]; $("#parts").replaceChildren(); return parts; },
  put: (parts) => { $("#parts").replaceChildren(...parts); parts.forEach(showSingers); } } }) }).mount($("#studio header"));
onSubmit($("#enter"), async () => { await api("vhod", { method: "POST", body: { code: $("#code").value } }); await refresh(); });
onSubmit($("#voice"), async () => {
  const blob = voiceRecorder.take();
  if (!blob) throw new Error("Първо запиши гласа");
  await api("glasove", { method: "POST", body: blob, headers: named($("#name").value) });
  $("#voice").reset();
  voiceRecorder.clear();
  await refresh();
});
onSubmit($("#song"), async () => {
  const form = $("#song"), blob = tune();
  const melody = blob ? (await api("melodii", { method: "POST", body: blob })).id : null;
  await api("pesni", { method: "POST", body: {
    title: form.elements.title.value, sound: form.elements.sound.value, style: form.elements.style.value, tempo: form.elements.tempo.value, melody,
    parts: [...document.querySelectorAll(".part")].map((p) => ({ kind: p.dataset.kind, text: $("textarea", p).value, who: singers(p) })) } });
  humRecorder.clear();
  $("#tune-file").value = "";
  await refresh();
  $("#songs-h").scrollIntoView({ block: "nearest" });
});
loop();
