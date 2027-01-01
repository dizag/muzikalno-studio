// Страницата за песни: свързва входа, гласовете, формата и списъка с песни.
import { $, api, onSubmit, onLocked, named } from "./common.js";
import { Guide } from "./guide.js";
import { SONG_STEPS, songsStage } from "./guide-songs.js";
import { isBusy } from "./progress.js";
import { Recorder } from "./recorder.js";
import { SongForm } from "./song-form.js";
import { SongParts } from "./song-parts.js";
import { SongList } from "./songs.js";
import { VoiceList } from "./voices.js";

const voices = new VoiceList($("#voices"), refresh), songs = new SongList($("#songs"), { news: $("#news"), refresh });
const voiceRecorder = new Recorder($("#voice .recorder")), parts = new SongParts($("#parts"));
const form = new SongForm($("#song"), { hum: new Recorder($("#hum .recorder")), parts });

// --- опресняване и вход ---
let timer;
async function refresh() {
  const state = await api("state");
  gate(false);
  if (voices.show(state.voices)) parts.setVoices(state.voices);
  songs.show(state.songs, state.voices);
  clearTimeout(timer);
  timer = setTimeout(loop, state.songs.some(isBusy) ? 1500 : 6000);
}
const loop = () => refresh().catch(() => { if ($("#gate").hidden) timer = setTimeout(loop, 5000); });
function gate(closed) {
  if (closed) clearTimeout(timer);
  $("#gate").hidden = !closed;
  $("#studio").hidden = closed;
}
onLocked(() => gate(true));

// --- форми ---
["kuplet", "pripev"].forEach((kind) => parts.add(kind));
$("#add").onclick = (e) => e.target.dataset.kind && parts.add(e.target.dataset.kind).focus();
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
  await form.send();
  await refresh();
  $("#songs-h").scrollIntoView({ block: "nearest" });
});

new Guide({ steps: SONG_STEPS, stage: songsStage({ choices: () => form.showChoices(), words: {
  add: (kind) => parts.add(kind), take: () => parts.take(), put: (kept) => parts.put(kept) } }) }).mount($("#studio header"));
loop();
