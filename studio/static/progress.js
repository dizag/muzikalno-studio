// Докъде е стигнала една дълга задача. Състоянията са тези от states.py.
import { $, el } from "./common.js";

const WAITING = "chaka", RUNNING = "raboti", READY = "gotova", FAILED = "greshka";
export const isRunning = (job) => job.status === RUNNING;
export const isBusy = (job) => job.status === WAITING || isRunning(job);
export const isReady = (job) => job.status === READY;
export const isFailed = (job) => job.status === FAILED;

export const failure = (job) => el("p", { className: "error", textContent: `Не стана: ${job.step}` });
export const progress = () => [el("span", { className: "hint step" }), el("progress", { max: 1 })];
// item: елементът, в който е сложено progress()
export function showProgress(item, job) {
  const bar = $("progress", item);
  $(".step", item).textContent = job.status === WAITING ? "Чака реда си" : job.step;
  bar.setAttribute("aria-label", job.step || "Чака реда си");
  job.fraction ? (bar.value = job.fraction) : bar.removeAttribute("value");
}
