// Procura a fileira de dígitos do visor numa área grande da imagem, sem marcação prévia.
// 1) separa os traços do fundo; 2) agrupa manchas de mesma altura lado a lado (os dígitos);
// 3) calcula a posição das 5 casas e só aceita se o leitor (visor.js) conseguir ler sem dúvida nenhuma.
import { lerVisor, VISOR_PADRAO } from './visor.js?v=202612231349';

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
function manchas(cinza, w, h, integral, { janela, corte, uniao, sinal }) {
  const W = w + 1, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - janela), y1 = Math.min(h, y + janela + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - janela), x1 = Math.min(w, x + janela + 1);
      const media = (integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
      if (sinal * (cinza[y * w + x] - media) > corte) m[y * w + x] = 1;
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
  for (const [uniao, corte, fracao] of [[1, 18, 5], [0, 18, 9], [2, 30, 5]]) {
    const caixas = manchas(cinza, w, h, integral, { janela: Math.round(h / fracao), corte, uniao, sinal });
    for (const g of fileiras(caixas, minimo, n)) {
      // a borda direita de todo dígito (0 a 9) está acesa: elas ficam a passos iguais
      const passo = reta(g.map((c, i) => [i, c.x1]));
      const alt = g.reduce((s, c) => s + c.alt, 0) / g.length;
      if (passo.erro > passo.a * 0.14 || passo.a < alt * 0.4 || passo.a > alt * 1.3) continue;
      const cima = reta(g.map((c) => [(c.x0 + c.x1) / 2, c.y0])), baixo = reta(g.map((c) => [(c.x0 + c.x1) / 2, c.y1]));
      if (Math.max(cima.erro, baixo.erro) > alt * 0.12 || Math.abs(cima.a) > 0.35) continue;
      // 1, 4 e 7 são mais baixos: as retas passam pelos dígitos mais altos, e a inclinação medida pode enganar
      // (por isso testa também a fileira reta)
      const retas = (ac, ab) => [{ a: ac, b: Math.min(...g.map((c) => c.y0 - ac * (c.x0 + c.x1) / 2)) }, { a: ab, b: Math.max(...g.map((c) => c.y1 - ab * (c.x0 + c.x1) / 2)) }];
      const medio = (cima.a + baixo.a) / 2;
      const hipoteses = [retas(cima.a, baixo.a), ...(Math.abs(medio) < 0.12 ? [retas(0, 0)] : []), retas(medio, medio)];
      const medida = Math.max(...g.map((c) => c.larg));
      let melhor = null;
      // o último dígito pode estar grudado na borda escura do visor e não aparecer no grupo: tenta uma casa a mais
      for (const [cima, baixo] of hipoteses) if (!(melhor?.nota > 0.5) && performance.now() < fim) for (const extra of g.length < n ? [0, 1] : [0]) for (const aj of [1, 1.03]) for (const folga of [0, 0.04]) for (const incl of [0, 0.06, 0.12, 0.18]) {
        const p = passo.a * aj, meio = (g.length - 1) / 2;
        const direita = passo.a * meio + passo.b + p * (g.length - 1 + extra - meio) + folga * alt;
        const desvio = (incl + cima.a) * alt; // itálico do visor + giro da câmera
        const base = Math.min(medida, p * 0.92) - Math.abs(desvio);
        for (const larg of [base, base * 0.93, base * 1.07, alt * 0.43, alt * 0.5, alt * 0.58]) {
          if (larg < alt * 0.3 || larg > p * 0.95) continue;
          const esq = direita - Math.abs(desvio) - p * (n - 1) - larg, dir = direita - Math.abs(desvio);
          const sup = Math.max(0, desvio), inf = Math.max(0, -desvio);
          const P = (x, r) => [x, r.a * x + r.b];
          const cantos = [P(esq + sup, cima), P(dir + sup, cima), P(dir + inf, baixo), P(esq + inf, baixo)];
          const visorEspaco = (p / larg - 1) * 100;
          const leitura = lerVisor({ cinza, w, h }, cantos, { ...o, visorEspaco });
          if (!leituraSegura(leitura)) continue;
          // nenhum dígito encontrado pode ficar sem ser lido (ler mais do que o grupo achado é seguro)
          if (leitura.texto.trim().length < g.length + extra) continue;
          if (leitura.incerto && visorEspaco > 70) continue; // casas estreitas demais leem só metade do dígito
          const nota = leitura.nitidez - (leitura.incerto ? 1 : 0); // prefere todos os dígitos lidos
          if (!melhor || nota > melhor.nota) melhor = { cantos, visorEspaco, leitura, nota };
        }
      }
      if (melhor) return melhor;
    }
  }
  return null;
}
