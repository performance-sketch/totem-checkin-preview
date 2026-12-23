// Leitura da balança no navegador. Modos:
//  camera    → webcam apontada para o visor da balança: lê os números (visor.js).
//  serial    → Web Serial API (Chrome/Edge): lê direto da porta USB/serial da balança.
//  ponte     → WebSocket local (ws://localhost:8765) servido por ponte-balanca/ponte.mjs.
//  simulador → leituras falsas, para testar o fluxo sem hardware.
// Eventos: 'leitura' {kg, estavelBalanca}, 'status' {status, detalhe} e, no modo câmera, 'quadro' {leitura, recorte, tela}.
import { VISOR_PADRAO, lerVisor, cantosValidos, Repeticao, recorte, paraCinza, olhares, visorAzul, vaziasVisiveis } from './visor.js?v=202612231757';
import { localizar, leituraSegura } from './localizador.js?v=202612231757';
import { Posicoes } from './posicoes.js?v=202612231757';

/** Área da imagem onde o totem procura os números (x0, y0, x1, y1, de 0 a 1). */
export const AREA_BUSCA = [0.04, 0.06, 0.96, 0.94];

export const CFG_PADRAO = {
  modo: 'camera', baud: 9600, dataBits: 8, parity: 'none', stopBits: 1,
  comando: '', intervaloMs: 500,          // algumas balanças só respondem a um pedido (ex.: "P\r\n" ou ENQ = \x05)
  unidade: 'auto', divisor: 1,            // 'auto' usa a unidade da linha (kg/g/lb); divisor para balanças que mandam inteiros
  ponteUrl: 'ws://localhost:8765',
  cameraId: '', ...VISOR_PADRAO,
};

// Ajustes prontos por modelo (aplicados na tela de configuração).
// UPX Blue One (manual rev. 3): saída serial pelo USB; no menu da balança (F1, senha Tara-F1-F2-Tara)
// usar b 9600, PAr 1 (8 bits sem paridade) e trn 2 (transmissão contínua). O manual não descreve o
// formato da linha: confira em "Testar leitura" e ajuste o divisor se o peso vier sem vírgula.
export const MODELOS = {
  'upx-blue-one': { nome: 'UPX Blue One (USB, contínua)', modo: 'serial', baud: 9600, dataBits: 8, parity: 'none', stopBits: 1, comando: '', unidade: 'kg', divisor: 1 },
  'upx-blue-one-demanda': { nome: 'UPX Blue One (USB, sob demanda trn 1)', modo: 'serial', baud: 9600, dataBits: 8, parity: 'none', stopBits: 1, comando: String.raw`\x05`, intervaloMs: 400, unidade: 'kg', divisor: 1 },
};

export function interpretarLinha(linha, cfg = CFG_PADRAO) {
  const t = String(linha).replace(/[\x00-\x08\x0e-\x1f]/g, ' ').trim();
  if (!t) return null;
  const nums = [...t.matchAll(/([-+]?\s*\d+(?:[.,]\d+)?)\s*(kg|g|lb|lbs)?\b/gi)];
  if (!nums.length) return null;
  const m = nums.find((x) => x[2]) || nums[nums.length - 1];
  let kg = parseFloat(m[1].replace(/\s/g, '').replace(',', '.')) / (Number(cfg.divisor) || 1);
  const un = (cfg.unidade === 'auto' ? m[2] || 'kg' : cfg.unidade).toLowerCase();
  if (un === 'g') kg /= 1000;
  if (un.startsWith('lb')) kg *= 0.45359237;
  let estavelBalanca = null;               // muitas balanças marcam ST (estável) / US (instável)
  if (/\b(US|MOTION|UNSTABLE|M)\b/i.test(t)) estavelBalanca = false;
  else if (/\b(ST|STABLE)\b/i.test(t)) estavelBalanca = true;
  return Number.isFinite(kg) ? { kg, estavelBalanca } : null;
}

export class Balanca extends EventTarget {
  constructor(cfg) { super(); this.posicoes = new Posicoes(); this.cfg = { ...CFG_PADRAO, ...cfg }; this.status = 'parada'; this.ultima = null; }

  _status(status, detalhe = '') { this.status = status; this.dispatchEvent(new CustomEvent('status', { detail: { status, detalhe } })); }
  _leitura(l) { if (!l) return; this.ultima = { ...l, em: Date.now() }; this.dispatchEvent(new CustomEvent('leitura', { detail: this.ultima })); }
  _linhas(texto) { this._buf = (this._buf || '') + texto; const partes = this._buf.split(/[\r\n\x02\x03]+/); this._buf = partes.pop().slice(-200); partes.forEach((p) => { if (p.trim()) this.dispatchEvent(new CustomEvent('bruta', { detail: p })); this._leitura(interpretarLinha(p, this.cfg)); }); }

  async iniciar() {
    this.parar(); this._ativo = true;
    const m = this.cfg.modo;
    if (m === 'camera') return this._camera();
    if (m === 'serial') return this._serial();
    if (m === 'ponte') return this._ponte();
    if (m === 'simulador') return this._simulador();
    this._status('desligada');
  }

  parar() {
    this._ativo = false;
    clearInterval(this._timer); clearInterval(this._pedido); clearInterval(this._simulando); this._simulando = null;
    this.stream?.getTracks().forEach((x) => x.stop()); this.stream = null; this.video?.remove();
    try { this._ws?.close(); } catch {}
    try { this._leitor?.cancel(); } catch {}
  }

  // ── Web Serial ──
  static suportaSerial() { return 'serial' in navigator; }
  /** Precisa de um toque do usuário (tela de configuração). Depois disso a porta abre sozinha. */
  static async escolherPorta() { return navigator.serial.requestPort(); }

  async _serial() {
    if (!Balanca.suportaSerial()) return this._status('erro', 'Navegador sem Web Serial (use Chrome ou Edge)');
    const portas = await navigator.serial.getPorts();
    const porta = portas[0];
    if (!porta) return this._status('erro', 'Nenhuma balança autorizada. Abra a configuração e toque em "Escolher porta".');
    this._status('conectando');
    try {
      if (!porta.readable) await porta.open({ baudRate: Number(this.cfg.baud), dataBits: Number(this.cfg.dataBits), parity: this.cfg.parity, stopBits: Number(this.cfg.stopBits) });
    } catch (e) { this._status('erro', e.message); return this._tentarDeNovo(); }
    this._porta = porta;
    this._status('ok');
    if (this.cfg.comando) {
      const bytes = new TextEncoder().encode(this.cfg.comando.replace(/\\r/g, '\r').replace(/\\n/g, '\n').replace(/\\x([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
      this._pedido = setInterval(async () => {
        try { const w = porta.writable.getWriter(); await w.write(bytes); w.releaseLock(); } catch {}
      }, Number(this.cfg.intervaloMs) || 500);
    }
    const dec = new TextDecoder();
    while (this._ativo && porta.readable) {
      this._leitor = porta.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await this._leitor.read();
          if (done) break;
          this._linhas(dec.decode(value, { stream: true }));
        }
      } catch (e) {
        if (this._ativo) this._status('erro', e.message);
      } finally { this._leitor.releaseLock(); }
    }
    clearInterval(this._pedido);
    try { await porta.close(); } catch {}
    if (this._ativo) this._tentarDeNovo();
  }

  _tentarDeNovo() { setTimeout(() => this._ativo && this.iniciar(), 3000); }

  // ── ponte local (WebSocket) ──
  _ponte() {
    this._status('conectando');
    let ws;
    try { ws = new WebSocket(this.cfg.ponteUrl); } catch (e) { this._status('erro', e.message); return this._tentarDeNovo(); }
    this._ws = ws;
    ws.onopen = () => this._status('ok');
    ws.onmessage = (ev) => {
      try { const d = JSON.parse(ev.data); if (typeof d.kg === 'number') return this._leitura({ kg: d.kg, estavelBalanca: d.estavel ?? null }); } catch {}
      this._linhas(String(ev.data) + '\n');
    };
    ws.onclose = () => { if (this._ativo) { this._status('erro', 'Ponte local desconectada'); this._tentarDeNovo(); } };
  }

  // ── câmera no visor ──
  async _camera() {
    this._status('conectando');
    let stream;
    try {
      const tam = { width: { ideal: 1280 }, height: { ideal: 720 } };
      stream = await navigator.mediaDevices.getUserMedia({ video: this.cfg.cameraId ? { deviceId: { exact: this.cfg.cameraId }, ...tam } : this.cfg.cameraTraseira ? { facingMode: { ideal: 'environment' }, ...tam } : tam, audio: false });
    } catch (e) {
      if (this._ativo) { this._status('erro', `Câmera da balança indisponível (${e.name})`); this._tentarDeNovo(); }
      return;
    }
    if (!this._ativo) return stream.getTracks().forEach((x) => x.stop());
    this.stream = stream; this.video = null;
    stream.getVideoTracks()[0].onended = () => { if (this._ativo) { this._status('erro', 'Câmera da balança desconectada'); this._tentarDeNovo(); } };
    const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream });
    // o iPhone pode congelar vídeo fora da página: fica nela, num pontinho que não se vê
    video.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:.01;pointer-events:none';
    document.body.append(video);
    await video.play().catch(() => {});
    if (!this._ativo) return video.remove();
    this.video = video;
    this._status('ok');
    const tela = document.createElement('canvas'), c = tela.getContext('2d', { willReadFrequently: true });
    const rep = new Repeticao(2);
    let mudouEm = Date.now(), ultimoQuadro = -1, falhas = 0, proximaBusca = 0, preferido = 'verde', corBusca = 0, azul = null, vez = 0, seguidas = 0;
    const pinta = (a, w = a.w, h = a.h) => { tela.width = w; tela.height = h; c.drawImage(video, a.x, a.y, a.w, a.h, 0, 0, w, h); return c.getImageData(0, 0, w, h); };
    // testa as posições guardadas, algumas por quadro (a mais recente sempre)
    const conhecida = (W, H) => {
      const todas = this.posicoes.lista(), lote = todas.slice(0, 1);
      for (let i = 0; i < Math.min(4, todas.length - 1); i++) lote.push(todas[1 + vez++ % (todas.length - 1)]);
      for (const p of lote) {
        const a = recorte(p.cantos, W, H), img = pinta(a), rel = p.cantos.map(([x, y]) => [x * W - a.x, y * H - a.y]);
        for (const { canal, cor } of olhares(this.cfg.visorCor)) {
          const l = lerVisor(paraCinza(img, canal), rel, { ...this.cfg, visorEspaco: p.visorEspaco, visorCor: cor });
          if (leituraSegura(l) && vaziasVisiveis(img, l)) { preferido = canal; return { cantos: p.cantos, visorEspaco: p.visorEspaco }; }
        }
      }
      return null;
    };
    this._timer = setInterval(() => {
      const W = video.videoWidth, H = video.videoHeight, marcado = cantosValidos(this.cfg.visorCantos);
      // imagem congelada (cabo, driver, outro uso da câmera) não pode repetir o peso do passageiro anterior; parada há 3 s, religa
      if (document.hidden) mudouEm = Date.now();
      if (!W || video.currentTime === ultimoQuadro) { rep.limpar(); if (Date.now() - mudouEm > 3000) this.iniciar(); return; }
      ultimoQuadro = video.currentTime; mudouEm = Date.now();
      if (!marcado && !this.auto) { // procura os números na área grande
        rep.limpar();
        this.auto = conhecida(W, H); falhas = 0; seguidas = 0;
        const agora = performance.now();
        if (!this.auto && agora >= proximaBusca) {
          const a = { x: AREA_BUSCA[0] * W, y: AREA_BUSCA[1] * H, w: (AREA_BUSCA[2] - AREA_BUSCA[0]) * W, h: (AREA_BUSCA[3] - AREA_BUSCA[1]) * H };
          const k = Math.min(1, 640 / a.w), lista = olhares(this.cfg.visorCor), { canal, cor } = lista[corBusca++ % lista.length];
          const achado = localizar(paraCinza(pinta(a, Math.round(a.w * k), Math.round(a.h * k)), canal), { ...this.cfg, visorCor: cor, limiteMs: 220 });
          if (achado) { this.auto = { cantos: achado.cantos.map(([x, y]) => [(x / k + a.x) / W, (y / k + a.y) / H]), visorEspaco: achado.visorEspaco }; preferido = canal; falhas = 0; }
          else proximaBusca = performance.now() + Math.max(120, performance.now() - agora); // não ocupa o totem o tempo todo
        }
        this.dispatchEvent(new CustomEvent('quadro', { detail: { leitura: { kg: null, texto: '', motivo: 'procurando', pontos: [] }, azul: false, tela, W, H } }));
        return;
      }
      const cantos = marcado ? this.cfg.visorCantos : this.auto.cantos;
      const a = recorte(cantos, W, H), img = pinta(a), rel = cantos.map(([x, y]) => [x * W - a.x, y * H - a.y]);
      const op = marcado ? this.cfg : { ...this.cfg, visorEspaco: this.auto.visorEspaco };
      let leitura;
      for (const { canal, cor } of olhares(this.cfg.visorCor).sort((p, q) => (q.canal === preferido) - (p.canal === preferido))) {
        const l = lerVisor(paraCinza(img, canal), rel, { ...op, visorCor: cor });
        if (!leitura || l.kg != null) leitura = l;
        if (l.kg != null) { preferido = canal; break; }
      }
      if (!marcado && leitura.kg == null) { // a câmera mexeu ou o encaixe não serve para este número: acha de novo ali mesmo
        const k = Math.min(1, 560 / a.w), lista = olhares(this.cfg.visorCor), { canal, cor } = lista[corBusca++ % lista.length];
        const perto = localizar(paraCinza(pinta(a, Math.round(a.w * k), Math.round(a.h * k)), canal), { ...this.cfg, visorCor: cor, limiteMs: 90 });
        pinta(a); // devolve o recorte que aparece na tela
        if (perto) {
          this.auto = { cantos: perto.cantos.map(([x, y]) => [(x / k + a.x) / W, (y / k + a.y) / H]), visorEspaco: perto.visorEspaco }; preferido = canal; seguidas = 0;
          leitura = { ...perto.leitura, pontos: perto.leitura.pontos.map(({ p, estado }) => ({ p: p.map((v) => v / k), estado })) };
        }
      }
      if (leitura.kg >= 1 && !vaziasVisiveis(img, leitura)) leitura = { ...leitura, kg: null, motivo: 'reflexo' };
      const aceso = visorAzul(img);
      const acendeu = azul === false && aceso; // só a mudança conta: a luz fica 15 s acesa depois que a pessoa desce
      azul = aceso;
      falhas = leitura.kg == null ? falhas + 1 : 0;
      seguidas = leitura.kg == null ? 0 : seguidas + 1;
      if (!marcado && seguidas === 8) this.posicoes.guardar(this.auto); // ~1 s lendo sem falha: posição boa, fica para sempre
      if (!marcado && falhas > 20) { this.auto = null; falhas = 0; } // ~2,5 s sem ler: câmera ou balança saiu do lugar
      this.dispatchEvent(new CustomEvent('quadro', { detail: { leitura, azul, tela, W, H } }));
      if (acendeu && !this._simulando) this.dispatchEvent(new CustomEvent('subiu', { detail: { em: Date.now() } }));
      const kg = rep.adicionar(leitura.kg);
      if (kg != null && !this._simulando) this._leitura({ kg, estavelBalanca: null, incerto: leitura.incerto });
    }, 120);
  }

  recorteAtual(W, H) { return recorte(this.cfg.visorCantos, W, H); }

  // ── simulador ──
  _simulador() {
    if (this.cfg.modo === 'simulador') this._status('ok', 'simulador');
    this.simAlvo = 0;
    let atual = 0;
    this._simulando = setInterval(() => {
      atual += (this.simAlvo - atual) * 0.45;
      const ruido = this.simAlvo > 0 && Math.abs(this.simAlvo - atual) > 0.2 ? (Math.random() - 0.5) * 2 : (Math.random() - 0.5) * 0.08;
      this._leitura({ kg: Math.max(0, atual + ruido), estavelBalanca: null });
    }, 200);
  }
  /** Peso fictício dos botões do modo Simulador. */
  simular(kg) { if (!this._simulando) this._simulador(); this.simAlvo = kg; }
}

/**
 * Quando alguém sobe (o visor fica azul ou aparece peso), espera 0,2 s e só então conta.
 * O peso só vale depois de ficar estável por 0,8 s seguidos (com o atraso da câmera, cerca de 1,3 s no total). Oscilação de até 1 kg é ignorada (a pessoa nunca
 * fica imóvel) e o resultado é o quilo inteiro, sem as
 * casas depois da vírgula, pela mediana das leituras desse segundo.
 * Mexeu, a balança marcou instável ou as leituras pararam: a contagem recomeça.
 */
export class Estabilizador {
  constructor({ esperaMs = 200, estavelMs = 800, toleranciaKg = 1, minimoKg = 25, amostras = 3, pausaMaxMs = 600 } = {}) { Object.assign(this, { esperaMs, estavelMs, toleranciaKg, minimoKg, amostras, pausaMaxMs }); this.limpar(); }
  limpar() { this.lista = []; this.subiuEm = null; }
  /** O visor acendeu: a espera começa a contar daqui, mesmo antes de o número aparecer. */
  subiu(em = Date.now()) { this.subiuEm ??= em; }
  /** @returns { estado: 'vazia'|'medindo'|'estavel', kg, progresso } progresso de 0 a 1 desse tempo */
  adicionar({ kg, estavelBalanca, em, incerto = false }) {
    const agora = em || Date.now();
    // luz acesa há pouco e número ainda subindo não zera a espera
    if (kg < this.minimoKg) { this.lista = []; if (this.subiuEm != null && (this.pesou || agora - this.subiuEm > 3000)) this.subiuEm = null; this.pesou = false; return { estado: 'vazia', kg, progresso: 0 }; }
    this.pesou = true;
    this.subiu(agora);
    if (agora - this.subiuEm < this.esperaMs) return { estado: 'medindo', kg, progresso: 0 };
    if (estavelBalanca === false) { this.lista = []; return { estado: 'medindo', kg, progresso: 0 }; }
    if (this.lista.length && agora - this.lista[this.lista.length - 1].agora > this.pausaMaxMs) this.lista = [];
    this.lista.push({ kg, agora, incerto });
    const oscila = () => { const v = this.lista.map((x) => x.kg); return Math.max(...v) - Math.min(...v); };
    while (oscila() > this.toleranciaKg + 1e-9) this.lista.shift(); // fica só o trecho final já estável
    const progresso = Math.min(1, (agora - this.lista[0].agora) / this.estavelMs);
    // dígito ilegível o tempo todo = algo cobrindo o visor; oscilação normal sempre tem alguma leitura nítida
    if (progresso < 1 || this.lista.length < this.amostras || this.lista.every((x) => x.incerto)) return { estado: 'medindo', kg, progresso };
    const ord = this.lista.map((x) => x.kg).sort((x, y) => x - y);
    return { estado: 'estavel', kg: Math.floor(ord[Math.floor(ord.length / 2)]), progresso: 1 };
  }
}
