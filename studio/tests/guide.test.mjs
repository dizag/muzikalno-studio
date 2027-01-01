// Показването от гайда: връща пипнатото в обратен ред и спира веднага.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Over, Scene } from "../static/guide-scene.js";

test("ending a scene undoes everything once, newest first", () => {
  const scene = new Scene(), done = [];
  for (const i of [1, 2, 3]) scene.undo(() => done.push(i));
  scene.end(); scene.end();
  assert.deepEqual(done, [3, 2, 1]);
});
test("a waiting scene stops at once when it is left", async () => {
  const scene = new Scene(), waiting = scene.wait(60);
  scene.end();
  await assert.rejects(waiting, Over);
  await assert.rejects(scene.wait(0), Over);
});
test("a change made after the end is taken back immediately", () => {
  const scene = new Scene(); let undone = false;
  scene.end();
  assert.throws(() => scene.undo(() => { undone = true; }), Over);
  assert.ok(undone);
});
