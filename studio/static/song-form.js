// Формата за нова песен: стил, темпо, свое описание и мелодия.
import { $, el, api } from "./common.js";

const STYLES = { sam: "Опиши сам", pop: "Поп", rok: "Рок", rap: "Рап", elektro: "Електронна", dzhaz: "Джаз", latino: "Латино", narodna: "Фолклор", balada: "Балада" };
const TUNES = { nova: "Нека измисли", hum: "Ще изтананикам", record: "От запис" };
const TEMPOS = { bavno: "Бавно", sredno: "Средно", barzo: "Бързо" };

function radios(box, options, name, first = Object.keys(options)[0]) {
  box.append(...Object.entries(options).map(([value, label]) =>
    el("label", { className: "chip" }, el("input", { type: "radio", name, value, checked: value === first }), label)));
}

export class SongForm {
  // hum: записвачката за тананикане; parts: частите на песента
  constructor(form, { hum, parts }) {
    Object.assign(this, { form, hum, parts });
    radios($("#styles"), STYLES, "style");
    radios($("#tempos"), TEMPOS, "tempo", "sredno");
    radios($("#tunes"), TUNES, "tune");
    $("#styles").onchange = $("#tunes").onchange = () => this.showChoices();
    $("#polish").onclick = () => this.polish();
    this.showChoices();
  }
  value(name) { return this.form.elements[name].value; }
  showChoices() {
    const own = this.value("style") === "sam", tune = this.value("tune");
    $("#own").hidden = !own;
    $("#sound").required = own;
    $("#hum").hidden = tune !== "hum";
    $("#record").hidden = tune !== "record";
  }
  async polish() {
    const button = $("#polish"), status = $("#own [role=status]"), error = $("#own .error");
    error.textContent = "";
    if (!$("#sound").value.trim()) { error.textContent = "Първо напиши описание"; return; }
    button.disabled = $("#sound").readOnly = true;
    status.textContent = "Мисля…";
    try { $("#sound").value = (await api("opis", { method: "POST", body: { text: $("#sound").value } })).sound; }
    catch (e) { error.textContent = e.message; }
    finally { button.disabled = $("#sound").readOnly = false; status.textContent = ""; }
  }
  tune() {
    const from = this.value("tune"), blob = from === "hum" ? this.hum.take() : from === "record" ? $("#tune-file").files[0] : null;
    if (from !== "nova" && !blob) throw new Error(from === "hum" ? "Първо изтананикай мелодията" : "Първо избери запис");
    return blob;
  }
  async send() {
    const blob = this.tune();
    const melody = blob ? (await api("melodii", { method: "POST", body: blob })).id : null;
    const [title, sound, style, tempo] = ["title", "sound", "style", "tempo"].map((name) => this.value(name));
    await api("pesni", { method: "POST", body: { title, sound, style, tempo, melody, parts: this.parts.values() } });
    this.hum.clear();
    $("#tune-file").value = "";
  }
}
