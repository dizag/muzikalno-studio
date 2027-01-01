// node --test tests/mixer.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { Transport } from "../static/transport.js";
import { beatsAt, inStep, loopAt, matchPhase, matchTempo, nearest, untilBeat } from "../static/grid.js";
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const phase = (x) => Math.abs(x - Math.round(x));

test("мястото следва скоростта и не скача при смяна", () => {
  const t = new Transport(100);
  t.play(10); near(t.position(12), 2);
  t.setRate(1.5, 12); near(t.position(12), 2); near(t.position(14), 5);
  t.pause(14); near(t.position(99), 5);
});
test("повтарянето се върти, а излизането от него го спира", () => {
  const t = new Transport(100);
  t.play(0); t.setLoop({ start: 1, end: 3 }, 1.5); near(t.position(3.5), 1.5); near(t.position(9.25), 1.25);
  t.setLoop(null, 3.5); near(t.position(6.5), 4.5);
  t.setLoop({ start: 4, end: 6 }, 6.5); t.move(50, 6.5); assert.equal(t.loop, null);
  assert.ok(!t.ended(50)); assert.ok(t.ended(60)); near(t.position(99), 100);
});
test("скокът пази ритъма", () => {
  const g = { bpm: 120, first: .1 };
  for (const [from, to] of [[3.27, 20.1], [7.9, 0], [50.01, .1]]) { const at = inStep(g, from, to); assert.ok(at >= 0); near(phase(beatsAt(g, at) - beatsAt(g, from)), 0); assert.ok(Math.abs(at - to) <= .5); }
  near(nearest(g, 1.3), 1.1);
});
test("повтарянето започва на удар и обхваща мястото", () => {
  const g = { bpm: 100, first: .2 };
  for (const beats of [1, 4, 16]) { const l = loopAt(g, 9.99, beats); near(phase(beatsAt(g, l.start)), 0); near(l.end - l.start, beats * .6); assert.ok(l.start <= 9.99 && l.end > 9.99); }
});
test("синхронът изравнява темпо и удари, и при двойно темпо", () => {
  for (const [mine, main, rate] of [[128, 124, 1], [70, 138, 1.05], [172, 88, 1], [90, 90, .9]]) {
    const g = { bpm: mine, first: .3 }, m = { bpm: main, first: .05 }, { rate: r, fold } = matchTempo(g, m, rate);
    assert.ok(r > .7 && r < 1.42); near(mine * r, main * rate * fold);
    const at = matchPhase(g, 33.3, m, 12.34, fold);
    for (const later of [0, 7.7]) near(phase((beatsAt(g, at + later * r) - fold * beatsAt(m, 12.34 + later * rate)) / Math.min(1, fold)), 0);
  }
});
test("звукът на бутона чака следващия удар", () => {
  const g = { bpm: 120, first: .1 };
  near(untilBeat(g, 1.3, 1), .3); near(untilBeat(g, 1.3, 1.5), .2); near(untilBeat(g, 1.62, 1), 0); near(untilBeat(g, 1.6, 1), 0);
});
