// Leitura da balança no navegador. Três modos:
//  serial    → Web Serial API (Chrome/Edge): lê direto da porta USB/serial da balança.
//  ponte     → WebSocket local (ws://localhost:8765) servido por ponte-balanca/ponte.mjs.
//  simulador → leituras falsas, para testar o fluxo sem hardware.
// Eventos: 'leitura' {kg, estavelBalanca} e 'status' {status, detalhe}.

export const CFG_PADRAO = {
  modo: 'simulador', baud: 9600, dataBits: 8, parity: 'none', stopBits: 1,
  comando: '', intervaloMs: 500,          // algumas balanças só respondem a um pedido (ex.: "P\r\n" ou ENQ = \x05)
  unidade: 'auto', divisor: 1,            // 'auto' usa a unidade da linha (kg/g/lb); divisor para balanças que mandam inteiros
  ponteUrl: 'ws://localhost:8765',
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
  constructor(cfg) { super(); this.cfg = { ...CFG_PADRAO, ...cfg }; this.status = 'parada'; this.ultima = null; }

  _status(status, detalhe = '') { this.status = status; this.dispatchEvent(new CustomEvent('status', { detail: { status, detalhe } })); }
  _leitura(l) { if (!l) return; this.ultima = { ...l, em: Date.now() }; this.dispatchEvent(new CustomEvent('leitura', { detail: this.ultima })); }
  _linhas(texto) { this._buf = (this._buf || '') + texto; const partes = this._buf.split(/[\r\n\x02\x03]+/); this._buf = partes.pop().slice(-200); partes.forEach((p) => { if (p.trim()) this.dispatchEvent(new CustomEvent('bruta', { detail: p })); this._leitura(interpretarLinha(p, this.cfg)); }); }

  async iniciar() {
    this.parar(); this._ativo = true;
    const m = this.cfg.modo;
    if (m === 'serial') return this._serial();
    if (m === 'ponte') return this._ponte();
    if (m === 'simulador') return this._simulador();
    this._status('desligada');
  }

  parar() {
    this._ativo = false;
    clearInterval(this._timer); clearInterval(this._pedido);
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

  // ── simulador ──
  _simulador() {
    this._status('ok', 'simulador');
    this.simAlvo = 0;
    let atual = 0;
    this._timer = setInterval(() => {
      atual += (this.simAlvo - atual) * 0.45;
      const ruido = this.simAlvo > 0 && Math.abs(this.simAlvo - atual) > 0.2 ? (Math.random() - 0.5) * 2 : (Math.random() - 0.5) * 0.08;
      this._leitura({ kg: Math.max(0, atual + ruido), estavelBalanca: null });
    }, 200);
  }
  simular(kg) { this.simAlvo = kg; }
}

/** Considera o peso estável quando as leituras da janela variam menos que a tolerância. */
export class Estabilizador {
  constructor({ janelaMs = 1500, toleranciaKg = 0.3, minimoKg = 25, amostras = 3 } = {}) { Object.assign(this, { janelaMs, toleranciaKg, minimoKg, amostras }); this.lista = []; }
  limpar() { this.lista = []; }
  /** @returns { estado: 'vazia'|'medindo'|'estavel', kg } */
  adicionar({ kg, estavelBalanca, em }) {
    const agora = em || Date.now();
    this.lista.push({ kg, agora, estavelBalanca });
    this.lista = this.lista.filter((x) => agora - x.agora <= this.janelaMs);
    if (kg < this.minimoKg) return { estado: 'vazia', kg };
    const v = this.lista.map((x) => x.kg);
    const oscila = Math.max(...v) - Math.min(...v);
    const balancaDiz = this.lista[this.lista.length - 1].estavelBalanca;
    if (this.lista.length >= this.amostras && oscila <= this.toleranciaKg && balancaDiz !== false) {
      const ord = [...v].sort((a, b) => a - b);
      return { estado: 'estavel', kg: Math.round(ord[Math.floor(ord.length / 2)] * 10) / 10 };
    }
    return { estado: 'medindo', kg };
  }
}
