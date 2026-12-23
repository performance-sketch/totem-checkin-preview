// Memória permanente das posições da câmera: toda posição em que o visor foi lido fica guardada neste aparelho.
// Se a câmera mudar de lugar e voltar, ou o visor ficar difícil (reflexo, luz apagada), o totem testa todas elas antes
// de procurar de novo. Só guarda as coordenadas dos dígitos na imagem: nenhuma foto e nenhum peso.
import { cantosValidos } from './visor.js?v=202612231532';

const CHAVE = 'totemPosicoes', MAXIMO = 20, PERTO = 0.012; // PERTO: fração do quadro; abaixo disso é a mesma posição

/** Posições que já vêm com o totem (câmera instalada na balança). */
export const POSICOES_INICIAIS = [
  { cantos: [[0.2174, 0.3922], [0.6435, 0.3981], [0.635, 0.6308], [0.2089, 0.6249]], visorEspaco: 55.8 }, // 23/12/2026
];

export class Posicoes {
  constructor(armazem = globalThis.localStorage) {
    this.armazem = armazem;
    let salvas = [];
    try { salvas = JSON.parse(armazem?.getItem(CHAVE)) || []; } catch {}
    this.salvas = (Array.isArray(salvas) ? salvas : []).filter((p) => cantosValidos(p?.cantos) && Number.isFinite(p.visorEspaco));
  }
  /** Da usada há menos tempo para a mais antiga; as que vêm com o totem ficam por último. */
  lista() { return [...[...this.salvas].sort((a, b) => b.em - a.em), ...POSICOES_INICIAIS]; }
  guardar({ cantos, visorEspaco }, em = Date.now()) {
    const igual = this.salvas.find((p) => p.cantos.every(([x, y], i) => Math.hypot(x - cantos[i][0], y - cantos[i][1]) < PERTO));
    if (igual) Object.assign(igual, { em, usos: igual.usos + 1 });
    else this.salvas.push({ cantos, visorEspaco, em, usos: 1 });
    this.salvas = this.salvas.sort((a, b) => b.em - a.em).slice(0, MAXIMO); // cheia: sai a que não é usada há mais tempo
    try { this.armazem?.setItem(CHAVE, JSON.stringify(this.salvas)); } catch {}
    globalThis.navigator?.storage?.persist?.().catch(() => {}); // pede ao navegador para não apagar
  }
}
