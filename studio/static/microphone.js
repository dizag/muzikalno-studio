// Достъп до микрофона: чист звук, без обработките за разговор.
export async function openMicrophone() {
  try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch { throw new Error("Няма достъп до микрофона. Разреши го от иконата до адреса и опитай пак."); }
}
