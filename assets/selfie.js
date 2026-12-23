// Câmera da selfie. A câmera que lê o visor da balança não serve para o rosto: procura outra;
// se o aparelho só tiver aquela, usa ela mesma.
// Celular e tablet costumam permitir uma câmera por vez: neles a da balança é desligada antes.
export const umaCameraPorVez = () => /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** @param faixaBalanca MediaStreamTrack em uso pela balança (ou undefined) */
export async function abrirCameraSelfie(preferida, faixaBalanca) {
  const evitar = faixaBalanca?.getSettings().deviceId, viva = faixaBalanca?.readyState === 'live';
  const abrir = (filtro) => navigator.mediaDevices.getUserMedia({ video: { ...filtro, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.deviceId);
  if (preferida && cams.some((d) => d.deviceId === preferida)) {
    if (preferida === evitar && viva) return new MediaStream([faixaBalanca.clone()]);
    return abrir({ deviceId: { exact: preferida } });
  }
  const outras = cams.filter((d) => d.deviceId !== evitar);
  if (viva && !outras.length) return new MediaStream([faixaBalanca.clone()]);
  const s = await abrir({ facingMode: 'user' });
  if (!evitar || !outras.length || s.getVideoTracks()[0].getSettings().deviceId !== evitar || umaCameraPorVez()) return s;
  s.getTracks().forEach((x) => x.stop());
  return abrir({ deviceId: { exact: outras[0].deviceId } });
}

/** Recorta o centro em 3:4 e devolve um JPEG pequeno. */
export function tirarFoto(video, larg = 480) {
  const alt = Math.round(larg * 4 / 3), k = Math.max(larg / video.videoWidth, alt / video.videoHeight), w = video.videoWidth * k, h = video.videoHeight * k;
  const c = Object.assign(document.createElement('canvas'), { width: larg, height: alt });
  c.getContext('2d').drawImage(video, (larg - w) / 2, (alt - h) / 2, w, h);
  return c.toDataURL('image/jpeg', 0.82);
}
