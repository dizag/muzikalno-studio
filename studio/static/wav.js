// Звук -> wav файл, 16 бита.
export function wav(buffer) {
  const n = buffer.length, channels = [buffer.getChannelData(0), buffer.getChannelData(buffer.numberOfChannels - 1)], view = new DataView(new ArrayBuffer(44 + n * 4));
  const word = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); view.setUint32(4, 36 + n * 4, true); word(8, "WAVEfmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true); word(36, "data"); view.setUint32(40, n * 4, true);
  let peak = 0;
  for (const c of channels) for (const x of c) peak = Math.max(peak, Math.abs(x));
  const scale = 32767 * Math.min(1, .97 / (peak || 1));
  for (let i = 0, at = 44; i < n; i++) for (const c of channels) { view.setInt16(at, c[i] * scale, true); at += 2; }
  return new Blob([view], { type: "audio/wav" });
}
