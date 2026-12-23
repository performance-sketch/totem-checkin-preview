// Leitura do visor da balança (dígitos de 7 segmentos) pela câmera.
// Só a área marcada na configuração é analisada; nada é gravado nem enviado.
//
// Como lê: a pessoa marca os 4 cantos da fileira de dígitos. Cada dígito tem posição fixa ali dentro, então
// basta medir se cada um dos 7 segmentos está aceso, comparando com o fundo logo ao lado (o miolo do dígito).
// Na dúvida (reflexo, mão na frente, dígito mudando) devolve motivo e nenhum peso: nunca adivinha.

export const VISOR_PADRAO = {
  visorDigitos: 5, visorCasas: 2,   // UPX Blue One 300: 5 dígitos; divisão de 50 g = duas casas
  visorCor: 'auto',                 // 'escuro' = dígito escuro; 'claro' = dígito claro; 'auto' tenta os dois (a luz azul muda o visor)
  visorEspaco: 30,                  // espaço entre dígitos, em % da largura do dígito
  visorMaxKg: 300, visorDivisao: 50, // divisão em gramas até metade da carga; acima, o dobro (0 = não conferir)
  visorCantos: null,                // [[x,y] ×4], de 0 a 1 no quadro: sup. esq., sup. dir., inf. dir., inf. esq.
};

const CONTRASTE_MIN = 8;            // de 0 a 255; abaixo disso o visor está apagado (no escuro, os traços mal se destacam)
const LIGADO = 0.6, DESLIGADO = 0.38; // fração do contraste de referência; entre os dois = dúvida

// segmentos na ordem a b c d e f g
//   posição no dígito (0–1), direção do traço e qual miolo serve de fundo
const SEGMENTOS = [
  { x: 0.5, y: 0.06, h: true, fundo: [0] },      // a
  { x: 0.89, y: 0.27, h: false, fundo: [0] },    // b
  { x: 0.89, y: 0.73, h: false, fundo: [1] },    // c
  { x: 0.5, y: 0.94, h: true, fundo: [1] },      // d
  { x: 0.11, y: 0.73, h: false, fundo: [1] },    // e
  { x: 0.11, y: 0.27, h: false, fundo: [0] },    // f
  { x: 0.5, y: 0.5, h: true, fundo: [0, 1] },    // g
];
const MIOLOS = [[0.5, 0.28], [0.5, 0.72]];
const PADROES = {
  1111110: '0', '0110000': '1', 1101101: '2', 1111001: '3', '0110011': '4', 1011011: '5',
  1011111: '6', '0011111': '6', 1110000: '7', 1110010: '7', 1111111: '8', 1111011: '9', 1110011: '9',
  '0000001': '-', '0000000': ' ',
};

/** Homografia do quadrado unitário para 4 cantos (em pixels). Corrige câmera torta ou inclinada. */
export function homografia([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w]; };
}

/** Os 4 cantos formam um quadrilátero convexo com tamanho útil? (evita cantos cruzados na marcação) */
export function cantosValidos(c) {
  if (!Array.isArray(c) || c.length !== 4 || !c.every((p) => Array.isArray(p) && p.every(Number.isFinite))) return false;
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const [p, q, r] = [c[i], c[(i + 1) % 4], c[(i + 2) % 4]];
    if ((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) <= 0) return false;
    area += p[0] * q[1] - q[0] * p[1];
  }
  return area / 2 > 0.0005;
}

const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/**
 * @param img { cinza, w, h }: imagem em tons de cinza
 * @param cantos 4 cantos em pixels dessa imagem
 * @returns { kg, texto, motivo, pontos, parcial }: kg é null se houver dúvida nos quilos. Dúvida só depois da
 * vírgula (dígito trocando enquanto a pessoa oscila) não impede: vale o quilo lido + 0,5 e parcial = true
 * (incerto = true quando há dígito ilegível)
 */
export function lerVisor({ cinza, w, h }, cantos, opcoes = {}) {
  const o = { ...VISOR_PADRAO, ...opcoes };
  const n = Number(o.visorDigitos), casas = Number(o.visorCasas), esp = Number(o.visorEspaco) / 100;
  const proj = homografia(cantos);
  const largura = n + (n - 1) * esp;
  let fora = false;
  const px = (d, x, y) => {
    const [X, Y] = proj((d * (1 + esp) + x) / largura, y);
    const xi = Math.floor(X), yi = Math.floor(Y);
    if (!(xi >= 0 && yi >= 0 && xi < w - 1 && yi < h - 1)) { fora = true; return 0; }
    const fx = X - xi, fy = Y - yi, i = yi * w + xi;
    return (cinza[i] * (1 - fx) + cinza[i + 1] * fx) * (1 - fy) + (cinza[i + w] * (1 - fx) + cinza[i + w + 1] * fx) * fy;
  };
  const sinal = o.visorCor === 'claro' ? 1 : -1;
  const passos = [-1, -0.5, 0, 0.5, 1];

  const fundos = [];
  for (let d = 0; d < n; d++) {
    fundos.push(MIOLOS.map(([x, y]) => mediana(passos.flatMap((a) => passos.map((b) => px(d, x + a * 0.09, y + b * 0.06))))));
  }
  // contraste do segmento: procura o traço um pouco para os lados, para tolerar marcação imperfeita
  const contrastes = [];
  for (let d = 0; d < n; d++) {
    contrastes.push(SEGMENTOS.map((s) => {
      const fundo = s.fundo.reduce((t, i) => t + fundos[d][i], 0) / s.fundo.length;
      let melhor = { media: -Infinity }, brilho = Infinity; // brilho: ponto mais distante do traço em toda a faixa (reflexo)
      for (let k = -2; k <= 2; k++) {
        const v = passos.map((a) => sinal * ((s.h ? px(d, s.x + a * 0.2, s.y + k * 0.02) : px(d, s.x + k * 0.04, s.y + a * 0.1)) - fundo));
        const media = v.reduce((t, x) => t + x, 0) / v.length;
        brilho = Math.min(brilho, ...v);
        if (media > melhor.media) melhor = { media, min: Math.min(...v), max: Math.max(...v) };
      }
      return { ...melhor, brilho };
    }));
  }
  // fundo encostado em cada segmento: um reflexo ou dedo é mais largo que o traço e aparece aqui
  const vizinhos = [];
  for (let d = 0; d < n; d++) {
    vizinhos.push([]);
    for (const y of [0.19, 0.27, 0.35, 0.65, 0.73, 0.81]) for (const x of [0.37, 0.63, -esp / 2, 1 + esp / 2]) {
      if ((d === 0 && x < 0) || (d === n - 1 && x > 1)) continue; // fora da marcação: pode ser a moldura
      vizinhos[d].push({ f: px(d, x, y), cima: y < 0.5 });
    }
    for (const y of [0.2, 0.39, 0.61, 0.8]) for (const x of [0.42, 0.5, 0.58]) vizinhos[d].push({ f: px(d, x, y), cima: y < 0.5 });
  }
  const pontos = (estado) => contrastes.flatMap((c, d) => SEGMENTOS.map((s, i) => ({ p: proj((d * (1 + esp) + s.x) / largura, s.y), estado: estado(c[i]) })));
  const nada = (motivo, texto = '', est = () => 'duvida') => ({ kg: null, texto, motivo, pontos: pontos(est) });
  if (fora) return nada('fora');

  // contraste de um traço aceso: mediana dos acesos, para um reflexo num ponto não inflar a referência
  const medias = contrastes.flat().map((c) => c.media);
  const topo = [...medias].sort((a, b) => b - a)[2]; // todo peso acende bem mais de 3 segmentos
  const ref = mediana(medias.filter((c) => c >= topo / 2));
  if (ref < CONTRASTE_MIN) return nada('apagado');
  const estado = ({ media, min, max, brilho }) => {
    if (media >= LIGADO * ref && min >= 0.4 * ref) return 'ligado';       // aceso no traço inteiro
    if (media <= DESLIGADO * ref && max <= 0.5 * ref && brilho > -0.35 * ref) return 'desligado';
    return 'duvida';
  };
  // fundo muito diferente do resto = reflexo ou alguma coisa na frente
  // (o desfoque espalha um pouco a cor do traço: a tolerância é maior nesse sentido)
  // (por dígito: a iluminação pode variar aos poucos de um lado para o outro do visor)
  // Casa vazia à esquerda: todo dígito acende a, b ou f (metade de cima). Se os três estão visíveis e apagados, não há
  // dígito ali, e um reflexo claro na metade de baixo não atrapalha. Nas decimais, que não contam, reflexo também não impede.
  const inteiras = n - casas, semTraco = (s) => s.media <= DESLIGADO * ref && s.max <= 0.5 * ref;
  let vazias = 0;
  while (vazias < inteiras - 1 && contrastes[vazias].every((s, i) => ([0, 1, 5].includes(i) ? estado(s) === 'desligado' : semTraco(s)))) vazias++;
  const locais = fundos.map((f, d) => [{ f: f[0], cima: true }, { f: f[1] }, ...vizinhos[d]]);
  const gerais = locais.map((l, d) => mediana(l.filter((p) => d >= vazias || p.cima).map((p) => p.f))).slice(0, inteiras), geral = mediana(gerais);
  if (gerais.some((g, d) => locais[d].some((p) => { const k = sinal * (p.f - g) / ref; return k > 0.58 || (k < -0.42 && (d >= vazias || p.cima)); }))) return nada('reflexo', '', estado);
  if (gerais.some((g, d) => Math.abs(g - geral) > ref || (d && Math.abs(g - gerais[d - 1]) > 0.7 * ref))) return nada('reflexo', '', estado);

  // ponto decimal: em qual vão entre dígitos há uma marca embaixo
  const vaos = [];
  for (let d = 0; d < n - 1; d++) {
    let m = -Infinity;
    // compara com a mesma coluna mais acima: assim o borrão do traço vizinho não passa por ponto
    for (let x = 1.06; x <= 1 + esp * 0.75; x += 0.05) for (let y = 0.88; y <= 0.97; y += 0.03) m = Math.max(m, sinal * ((px(d, x, y) + px(d, x + 0.05, y)) - (px(d, x, 0.72) + px(d, x + 0.05, 0.72))) / 2);
    vaos.push(m);
  }
  const doPonto = vaos[n - 1 - casas] ?? 0, outros = Math.max(0, ...vaos.filter((_, d) => d !== n - 1 - casas));
  const ponto = casas ? (doPonto - outros) / ref : 1; // > 0: ponto onde deveria estar; < 0: em outro lugar
  if (ponto < -0.4) return nada('duvida', '', estado); // número deslocado

  let texto = '';
  for (const [d, c] of contrastes.entries()) {
    if (d < vazias) { texto += ' '; continue; }
    const e = c.map(estado);
    const ch = e.includes('duvida') ? undefined : PADROES[e.map((x) => (x === 'ligado' ? 1 : 0)).join('')];
    texto += ch ?? '?';
  }
  const m = texto.match(new RegExp(`^ *(-?) *(\\d+[\\d?]{${casas}})$`)); // quilos sempre certos; '?' só nas decimais
  if (!m || m[2].length <= casas) return nada('duvida', texto, estado);
  // zero sobrando à esquerda (ex.: "02,50") = provável dígito encoberto
  if (m[2].length > casas + 1 && m[2][0] === '0' && !/^0+$/.test(m[2])) return nada('duvida', texto, estado);
  if (m[1]) return nada('duvida', texto, estado); // negativo (tara): não é peso de ninguém
  const quilos = Number(m[2].slice(0, m[2].length - casas));
  let parcial = m[2].includes('?');
  let kg = (parcial ? quilos + 0.5 : Number(m[2]) / 10 ** casas);
  if (kg > Number(o.visorMaxKg)) return nada('limite', texto, estado); // inclui o "88888" de quando a balança liga
  // a balança só mostra múltiplos da divisão: "72,57" com divisão de 50 g é erro nas decimais
  const div = Number(o.visorDivisao) * (Math.abs(kg) > Number(o.visorMaxKg) / 2 ? 2 : 1);
  if (div > 0 && !parcial) {
    const g = Math.round(Math.abs(kg) * 1000), casa = 1000 / 10 ** casas;
    if (div >= casa && g % div !== 0) { parcial = true; kg = quilos + 0.5; }
  }
  // folga entre o traço aceso mais fraco e o apagado mais forte: compara marcações na busca automática
  const lig = contrastes.flat().filter((c) => estado(c) === 'ligado'), des = contrastes.flat().filter((c) => estado(c) === 'desligado');
  const nitidez = (Math.min(...lig.map((c) => c.min)) - Math.max(0, ...des.map((c) => c.max))) / ref;
  return { kg, parcial, nitidez, ponto, incerto: texto.includes('?'), texto, motivo: '', pontos: pontos(estado) };
}

/** Só libera o peso depois de N quadros seguidos próximos (até 1 kg): descarta leitura solta sem exigir decimais iguais. */
export class Repeticao {
  constructor(n = 3, tolerancia = 1) { this.n = n; this.tolerancia = tolerancia; this.limpar(); }
  limpar() { this.lista = []; }
  adicionar(kg) {
    if (kg == null) { this.limpar(); return null; }
    this.lista = [...this.lista, kg].slice(-this.n);
    return this.lista.length === this.n && Math.max(...this.lista) - Math.min(...this.lista) <= this.tolerancia ? kg : null;
  }
}

/** Retângulo (em pixels) em volta dos cantos, com folga; é só isso que sai do quadro da câmera. */
export function recorte(cantos, W, H, folga = 0.2) {
  const xs = cantos.map((c) => c[0] * W), ys = cantos.map((c) => c[1] * H);
  const fx = (Math.max(...xs) - Math.min(...xs)) * folga / 2, fy = (Math.max(...ys) - Math.min(...ys)) * folga;
  const x = Math.max(0, Math.floor(Math.min(...xs) - fx)), y = Math.max(0, Math.floor(Math.min(...ys) - fy));
  return { x, y, w: Math.min(W, Math.ceil(Math.max(...xs) + fx)) - x, h: Math.min(H, Math.ceil(Math.max(...ys) + fy)) - y };
}

/**
 * Tons de cinza a partir de um canal de cor. Com a luz azul acesa o canal azul da câmera estoura (tudo 255) e os
 * dígitos somem nele; no verde e no vermelho eles aparecem. O verde ainda apaga reflexos brancos sobre o fundo claro.
 */
export function paraCinza({ data, width: w, height: h }, canal = 'verde') {
  const cinza = new Uint8ClampedArray(w * h), k = canal === 'vermelho' ? 0 : 1;
  for (let i = 0, j = 0; i < cinza.length; i++, j += 4) cinza[i] = canal === 'min' ? Math.min(data[j], data[j + 1], data[j + 2]) : data[j + k];
  return { cinza, w, h };
}
/** Jeitos de olhar o visor, do mais provável ao menos provável. */
export const olhares = (cor) => [{ canal: 'verde', cor: 'escuro' }, { canal: 'vermelho', cor: 'escuro' }, { canal: 'min', cor: 'claro' }].filter((o) => !cor || cor === 'auto' || o.cor === cor);

/**
 * Casas vazias à esquerda precisam estar visíveis: com o canal vermelho estourado por um reflexo, um "1" ali
 * sumiria e 176 seria lido como 76. Confere onde ficaria o traço de cima do 1.
 */
export function vaziasVisiveis({ data, width: w }, leitura) {
  const vazias = leitura.texto.length - leitura.texto.trimStart().length;
  for (let d = 0; d < vazias; d++) {
    const [x, y] = leitura.pontos[d * 7 + 1].p;
    if (data[(Math.round(y) * w + Math.round(x)) * 4] >= 248) return false;
  }
  return true;
}

/** A luz azul do visor está acesa? (a balança acende quando alguém sobe) */
export function visorAzul({ data, width: w, height: h }) {
  let azuis = 0;
  for (let j = 0; j < data.length; j += 4) if (data[j + 2] > 80 && data[j + 2] - data[j] > 45 && data[j + 2] >= data[j + 1] - 5) azuis++; // inclui o azul-claro estourado
  return azuis / (w * h) > 0.3;
}
