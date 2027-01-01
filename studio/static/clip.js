// Рязане на звук. slice: парче от песен; trim: маха тишината в началото и края.
const MAX = 30;
export function slice(context, buffers, start, end) {
  const rate = buffers[0].sampleRate, from = Math.round(start * rate), n = Math.round(Math.min(MAX, end - start) * rate);
  const out = context.createBuffer(2, Math.max(1, Math.min(n, buffers[0].length - from)), rate);
  for (const buffer of buffers) for (let c = 0; c < 2; c++) {
    const source = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)), to = out.getChannelData(c);
    for (let i = 0; i < to.length; i++) to[i] += source[from + i] ?? 0;
  }
  return out;
}
export function bounds(data, rate) {
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  const loud = (x) => Math.abs(x) > peak * .08, a = data.findIndex(loud), b = data.findLastIndex(loud);
  return peak < .003 ? null : [Math.max(0, a / rate - .01), Math.min(data.length / rate, b / rate + .08)];
}
export function trim(context, buffer) {
  const edges = bounds(buffer.getChannelData(0), buffer.sampleRate);
  if (!edges) throw new Error("Почти нищо не се чува. Провери микрофона и опитай пак");
  return slice(context, [buffer], ...edges);
}
