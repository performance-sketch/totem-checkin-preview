// Procura a fileira de dígitos do visor numa área grande da imagem, sem marcação prévia.
// 1) separa os traços do fundo; 2) agrupa manchas de mesma altura lado a lado (os dígitos);
// 3) calcula a posição das 5 casas e só aceita se o leitor (visor.js) conseguir ler sem dúvida nenhuma.
import { lerVisor, VISOR_PADRAO } from './visor.js?v=202612231433';

/**
 * Leitura que serve para confirmar uma posição: ponto decimal no lugar certo (senão o número pode estar deslocado) e
 * todos os dígitos lidos; um centésimo encoberto por reflexo passa se o ponto estiver bem visível.
 */
export function leituraSegura(l) {
  if (l.kg == null) return false;
  if (!l.incerto) return !l.parcial && l.ponto >= 0.2;
  return l.ponto >= 0.35 && l.texto.split('?').length === 2;
}

/** Manchas ligadas (retângulos) dos pontos que se destacam do fundo em volta. */
function manchas(cinza, w, h, integral, { janela, corte, relativo = 0, uniao, sinal }) {
  const W = w + 1, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - janela), y1 = Math.min(h, y + janela + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - janela), x1 = Math.min(w, x + janela + 1);
      const media = (integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
      if (sinal * (cinza[y * w + x] - media) > Math.max(corte, media * relativo)) m[y * w + x] = 1;
    }
  }
  // junta os segmentos do mesmo dígito: a vizinhança alcança `uniao` pixels além do contato
  const caixas = [], pilha = new Int32Array(w * h), alcance = uniao + 1;
  for (let i = 0; i < m.length; i++) {
    if (m[i] !== 1) continue;
    let n = 0, area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    pilha[n++] = i; m[i] = 2;
    while (n) {
      const j = pilha[--n], x = j % w, y = (j - x) / w;
      area++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let b = Math.max(0, y - alcance); b <= Math.min(h - 1, y + alcance); b++) {
        for (let a = Math.max(0, x - alcance); a <= Math.min(w - 1, x + alcance); a++) {
          if (Math.abs(a - x) + Math.abs(b - y) <= alcance && m[b * w + a] === 1) { m[b * w + a] = 2; pilha[n++] = b * w + a; }
        }
      }
    }
    const alt = y1 - y0 + 1, larg = x1 - x0 + 1;
    if (alt >= 7 && alt < h * 0.8 && larg < h * 0.8 && area > alt * 1.2) caixas.push({ x0, x1: x1 + 1, y0, y1: y1 + 1, alt, larg });
  }
  // 0, 1, 4 e 7 aparecem em duas metades, uma em cima da outra: junta
  const pares = [];
  if (caixas.length <= 250) for (const a of caixas) for (const b of caixas) {
    const vao = b.y0 - a.y1, x0 = Math.min(a.x0, b.x0), x1 = Math.max(a.x1, b.x1), alt = b.y1 - a.y0;
    if (vao < -3 || vao > alt * 0.14 || a.alt > b.alt * 1.7 || b.alt > a.alt * 1.7) continue;
    if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) < Math.min(a.larg, b.larg) * 0.4) continue;
    pares.push({ x0, x1, y0: a.y0, y1: b.y1, alt, larg: x1 - x0 });
  }
  return [...caixas, ...pares].filter((c) => c.alt >= 16 && c.larg < c.alt * 1.1 && c.larg > c.alt * 0.05);
}

/** Reta y = a·x + b pelos mínimos quadrados. */
function reta(p) {
  const n = p.length, mx = p.reduce((s, q) => s + q[0], 0) / n, my = p.reduce((s, q) => s + q[1], 0) / n;
  const a = p.reduce((s, q) => s + (q[0] - mx) * (q[1] - my), 0) / (p.reduce((s, q) => s + (q[0] - mx) ** 2, 0) || 1);
  return { a, b: my - a * mx, erro: Math.max(...p.map((q) => Math.abs(a * q[0] + my - a * mx - q[1]))) };
}

function fileiras(caixas, minimo, maximo) {
  const ord = [...caixas].sort((p, q) => p.x0 - q.x0), saida = [];
  for (const inicio of ord) {
    const g = [inicio];
    for (const c of ord) {
      const u = g[g.length - 1];
      if (c.x0 < u.x1 - u.alt * 0.1 || c === u) continue;
      if (c.x1 - u.x1 > u.alt * 1.3) break;
      if (Math.abs(c.alt - u.alt) < u.alt * 0.24 && Math.abs(c.y0 - u.y0) < u.alt * 0.25) g.push(c);
    }
    if (g.length >= minimo && g.length <= maximo) saida.push(g);
  }
  return saida.sort((p, q) => q.length * q[0].alt - p.length * p[0].alt).slice(0, 6);
}

// ── ajuste fino do encaixe ──
// Segmentos acesos de cada dígito, na ordem a b c d e f g.
const DIGITOS = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'].map((d) => [...d].map(Number));
const TRACOS = [[0.3, 0.06, 0.7, 0.06], [0.89, 0.17, 0.89, 0.38], [0.89, 0.62, 0.89, 0.83], [0.3, 0.94, 0.7, 0.94], [0.11, 0.62, 0.11, 0.83], [0.11, 0.17, 0.11, 0.38], [0.3, 0.5, 0.7, 0.5]];

/** p = [x da direita, passo, largura, y do topo, altura, giro de cima, giro de baixo, itálico]; y medidos na direita da fileira. */
function cantosDe([xd, passo, larg, y, alt, ga, gb, ital], n) {
  const xe = xd - passo * (n - 1) - larg, L = xd - xe;
  return [[xe + ital, y - ga * L], [xd + ital, y], [xd, y + alt], [xe, y + alt - gb * L]];
}
/** Quanto a imagem combina com números de 7 segmentos nesse encaixe (contínuo, para poder subir o morro). */
function encaixe({ cinza, w, h }, p, n, casas, sinal) {
  const [a, b, c, d] = cantosDe(p, n), total = p[1] * (n - 1) + p[2];
  const px = (k, x, y) => {
    const u = (k * p[1] + x * p[2]) / total;
    const X = Math.round((a[0] * (1 - u) + b[0] * u) * (1 - y) + (d[0] * (1 - u) + c[0] * u) * y), Y = Math.round((a[1] * (1 - u) + b[1] * u) * (1 - y) + (d[1] * (1 - u) + c[1] * u) * y);
    return X < 0 || Y < 0 || X >= w || Y >= h ? NaN : sinal * cinza[Y * w + X];
  };
  const cels = [];
  let forte = 0;
  for (let k = 0; k < n; k++) {
    const m = [0.28, 0.72].map((y) => (px(k, 0.38, y) + px(k, 0.5, y) + px(k, 0.62, y)) / 3);
    const f = [m[0], m[0], m[1], m[1], m[1], m[0], (m[0] + m[1]) / 2];
    const v = TRACOS.map(([x0, y0, x1, y1], i) => (px(k, x0, y0) + px(k, (x0 + x1) / 2, (y0 + y1) / 2) + px(k, x1, y1)) / 3 - f[i]);
    if (v.some(Number.isNaN)) return -Infinity;
    cels.push(v); for (const x of v) forte = Math.max(forte, x);
  }
  let nota = 0;
  const meio = forte / 2;
  for (const [k, v] of cels.entries()) {
    let melhor = k < n - casas - 1 ? -v.reduce((t, x) => t + Math.abs(x), 0) * 0.5 : -Infinity; // casa vazia
    for (const dg of DIGITOS) melhor = Math.max(melhor, dg.reduce((t, on, i) => t + (on ? Math.min(v[i], forte * 0.8) - meio : meio * 0.5 - Math.abs(v[i])), 0));
    nota += melhor;
  }
  return nota / (forte + 4);
}
function ajustar(img, p0, n, casas, sinal, fim) {
  const alt = p0[4];
  // o 0 quase não informa largura nem itálico: segura os dois perto do que as manchas mostraram
  const mede = (q) => encaixe(img, q, n, casas, sinal) - 30 * ((q[2] - p0[2]) / alt) ** 2 - 15 * ((q[7] - p0[7]) / alt) ** 2;
  let p = p0, nota = mede(p);
  for (const f of [0.08, 0.04, 0.02, 0.01]) for (let volta = 0; volta < 6 && performance.now() < fim; volta++) {
    const antes = nota;
    const passos = [f * alt, f * alt * 0.35, f * alt, f * alt, f * alt, f * 0.3, f * 0.3, f * alt];
    for (let i = 0; i < 8; i++) for (const s of [1, -1]) for (;;) {
      const q = [...p]; q[i] += s * passos[i];
      if (i === 5) q[6] += s * passos[i]; // gira a fileira inteira; o índice 6 muda só a base (perspectiva)
      if (i === 3) q[4] -= s * passos[i]; // sobe ou desce só o topo; o 4 muda só a base
      if (q[2] < alt * 0.28 || q[2] > q[1] * 0.92 || q[1] > alt * 1.3 || Math.abs(q[5] - q[6]) > 0.12 || Math.abs(q[7]) > alt * 0.45) break;
      const v = mede(q);
      if (v <= nota + 1e-6) break;
      p = q; nota = v;
    }
    if (nota - antes < 1e-3) break;
  }
  return { p, nota };
}

/**
 * @param img { cinza, w, h } só da área de busca
 * @returns { cantos (pixels da imagem), visorEspaco, leitura } ou null
 */
export function localizar({ cinza, w, h }, opcoes = {}) {
  const o = { ...VISOR_PADRAO, ...opcoes }, n = Number(o.visorDigitos), minimo = Number(o.visorCasas) + 1;
  const fim = performance.now() + (o.limiteMs || Infinity); // não segura a tela: o resto fica para o próximo quadro
  const sinal = o.visorCor === 'claro' ? 1 : -1, W = w + 1;
  const integral = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += cinza[y * w + x]; integral[(y + 1) * W + x + 1] = integral[y * W + x + 1] + s; } }
  // [junção, corte mínimo, tamanho da janela, corte em relação ao brilho do lugar]: as 4 primeiras leram as fotos reais
  // da balança com até 20% da luz e a câmera girada; as outras cobrem visor grande na imagem
  for (const [uniao, corte, fracao, relativo] of [[0, 2, 20, 0.05], [0, 2, 14, 0.35], [0, 2, 14, 0.18], [0, 2, 9, 0.08], [1, 18, 5, 0], [0, 18, 9, 0]]) {
    if (performance.now() > fim) break;
    const caixas = manchas(cinza, w, h, integral, { janela: Math.round(h / fracao), corte, relativo, uniao, sinal });
    for (const g of fileiras(caixas, minimo, n)) {
      // a borda direita de todo dígito (0 a 9) está acesa: elas ficam a passos iguais
      const passo = reta(g.map((c, i) => [i, c.x1]));
      const alt = g.reduce((s, c) => s + c.alt, 0) / g.length;
      if (passo.erro > passo.a * 0.14 || passo.a < alt * 0.4 || passo.a > alt * 1.3) continue;
      const cima = reta(g.map((c) => [(c.x0 + c.x1) / 2, c.y0])), baixo = reta(g.map((c) => [(c.x0 + c.x1) / 2, c.y1]));
      if (Math.max(cima.erro, baixo.erro) > alt * 0.12 || Math.abs(cima.a) > 0.35) continue;
      const medida = Math.max(...g.map((c) => c.larg)), giro = (cima.a + baixo.a) / 2, casas = Number(o.visorCasas);
      const base = Math.max(...g.map((c) => c.y1 - giro * ((c.x0 + c.x1) / 2)));
      const sup = Math.min(...g.map((c) => c.y0 - giro * ((c.x0 + c.x1) / 2)));
      let melhor = null;
      // o último dígito pode estar grudado na borda escura do visor e não aparecer no grupo: tenta uma casa a mais
      for (const extra of g.length < n ? [0, 1] : [0]) for (const incl of [0.03, 0.12]) {
        if (performance.now() > fim) break;
        const ital = (incl + giro) * alt, xd = passo.a * (g.length - 1 + extra) + passo.b - Math.max(0, ital);
        const larg = Math.max(alt * 0.36, Math.min(medida - Math.abs(ital) * 0.8, passo.a * 0.82, alt * 0.6));
        const y = sup + giro * xd;
        const fino = ajustar({ cinza, w, h }, [xd, passo.a, larg, y, base - sup, giro, giro, ital], n, casas, sinal, fim);
        // o encaixe tem de continuar bom com pequenas mudanças, e todas as leituras precisam concordar nos quilos
        let achado = null; const lidos = new Set();
        for (const [dx, dl, dy] of [[0, 0, 0], [0, 0.04, 0], [0, -0.04, 0], [0.03, 0, 0], [-0.03, 0, 0], [0, 0, 0.02], [0, 0, -0.02]]) {
          const q = [...fino.p]; q[0] += dx * alt; q[2] *= 1 + dl; q[3] -= dy * alt; q[4] += 2 * dy * alt;
          const cantos = cantosDe(q, n), visorEspaco = (q[1] / q[2] - 1) * 100;
          const leitura = lerVisor({ cinza, w, h }, cantos, { ...o, visorEspaco });
          if (!leituraSegura(leitura)) continue;
          if (leitura.texto.trim().length < g.length + extra) continue; // nenhum dígito encontrado pode ficar sem ser lido
          if (leitura.incerto && visorEspaco > 70) continue; // casas estreitas demais leem só metade do dígito
          // mancha larga lida como "1": é outro dígito com um traço perdido (7 → 1)
          const digitos = leitura.texto.trim(), ini = digitos.length - g.length - extra;
          if (g.some((c, i) => digitos[ini + i] === '1' && c.larg > alt * 0.36 + Math.abs(ital))) continue;
          lidos.add(Math.floor(leitura.kg));
          const nota = leitura.nitidez - (leitura.incerto ? 1 : 0); // prefere todos os dígitos lidos
          if (!achado || nota > achado.nota) achado = { cantos, visorEspaco, leitura, nota };
        }
        if (achado && lidos.size === 1 && (!melhor || achado.nota > melhor.nota)) melhor = achado;
      }
      if (melhor) return melhor;
    }
  }
  return null;
}
