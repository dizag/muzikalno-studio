// Праща суровия звук от микрофона заедно с точния му момент по часовника на музиката.
registerProcessor("capture", class extends AudioWorkletProcessor {
  process([input]) {
    if (input[0]?.length) this.port.postMessage({ frame: currentFrame, data: input[0].slice() });
    return true;
  }
});
