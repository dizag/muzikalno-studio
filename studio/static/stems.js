// Чете музиката и гласа на една песен като готови за свирене звуци. place: нашите песни или примерите.
export async function loadStems(context, id, place = "parcheta") {
  const read = async (name) => {
    const reply = await fetch(`/api/${place}/${id}/${name}.mp3`);
    if (!reply.ok) throw new Error("Песента не може да се отвори");
    return context.decodeAudioData(await reply.arrayBuffer());
  };
  const [music, vocal] = await Promise.all([read("muzika"), read("glas")]);
  return { music, vocal };
}
export function rms(buffer, floor = 0) {
  const data = buffer.getChannelData(0);
  let sum = 0, n = 0;
  for (let i = 0; i < data.length; i += 7) if (Math.abs(data[i]) > floor) { sum += data[i] ** 2; n++; }
  return n ? Math.sqrt(sum / n) : 0;
}
