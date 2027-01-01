// Картината на звука: смятане на върховете и рисуване.
const PER = 150;
function tops(buffer) {
  const size = buffer.sampleRate / PER, n = Math.ceil(buffer.length / size), out = new Float32Array(n), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * size), e = Math.min(data.length, (i + 1) * size); j < e; j += 4) m = Math.max(m, Math.abs(data[j])); out[i] = m; }
  return out;
}
export const peaks = ({ music, vocal }) => ({ music: tops(music), vocal: tops(vocal) });

function prepare(canvas) {
  const ratio = devicePixelRatio || 1, w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const pen = canvas.getContext("2d"), style = getComputedStyle(canvas);
  pen.clearRect(0, 0, w, h);
  return { pen, w, h, ratio, colors: { music: style.color, vocal: style.borderTopColor, mark: style.outlineColor } };
}
// from и to са секунди от песента
function shape({ pen, w, h, colors }, data, from, to) {
  for (const name of ["music", "vocal"]) {
    pen.fillStyle = colors[name];
    for (let x = 0; x < w; x++) {
      const a = Math.floor((from + (to - from) * x / w) * PER), b = Math.max(a + 1, Math.floor((from + (to - from) * (x + 1) / w) * PER));
      let m = 0;
      for (let i = Math.max(0, a); i < b && i < data[name].length; i++) m = Math.max(m, data[name][i]);
      if (m) pen.fillRect(x, h / 2 * (1 - m), 1, Math.max(1, h * m));
    }
  }
}
function lines({ pen, h, ratio, colors, w }, from, to, marks) {
  pen.fillStyle = colors.mark;
  for (const [at, thick, alpha] of marks) if (at >= from && at <= to) { pen.globalAlpha = alpha; pen.fillRect((at - from) / (to - from) * w - thick * ratio / 2, 0, thick * ratio, h); }
  pen.globalAlpha = 1;
}
function shade({ pen, h, colors, w }, from, to, loop) {
  if (!loop) return;
  pen.globalAlpha = .18; pen.fillStyle = colors.mark;
  pen.fillRect((loop.start - from) / (to - from) * w, 0, (loop.end - loop.start) / (to - from) * w, h);
  pen.globalAlpha = 1;
}
// Отблизо: шест секунди слушане, с ударите. При еднакво темпо чертите на двата дека са на еднакво разстояние.
export function drawNear(canvas, data, { at, rate, grid, loop, hot }) {
  const face = prepare(canvas), from = at - 2 * rate, to = at + 4 * rate, marks = [[at, 3, 1]];
  if (grid) for (let b = Math.ceil((Math.max(0, from) - grid.first) * grid.bpm / 60); ; b++) { const t = grid.first + b * 60 / grid.bpm; if (t > to) break; marks.push([t, 1, .45]); }
  for (const t of hot) if (t !== null) marks.push([t, 2, .8]);
  shape(face, data, from, to); shade(face, from, to, loop); lines(face, from, to, marks);
}
// Цялата песен. Формата се пази нарисувана, защото не се мени.
export function farView(data, duration) {
  const still = document.createElement("canvas");
  let key = "";
  return (canvas, { at, loop, hot }) => {
    const face = prepare(canvas), now = [face.w, face.h, face.colors.music].join();
    if (key !== now && face.w) { key = now; still.width = face.w; still.height = face.h; shape({ ...face, pen: still.getContext("2d") }, data, 0, duration); }
    if (face.w) face.pen.drawImage(still, 0, 0);
    shade(face, 0, duration, loop);
    lines(face, 0, duration, [[at, 2, 1], ...hot.filter((t) => t !== null).map((t) => [t, 2, .6])]);
  };
}
