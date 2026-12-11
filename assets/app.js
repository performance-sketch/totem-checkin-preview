// Totem de check-in.
// Fluxo: (1) uma chave de busca — código da reserva, telefone, passaporte ou nome e sobrenome (o QR code do
// celular/voucher é opcional); (2) aparecem as pessoas da reserva e o cliente confirma se são elas;
// (3) cada pessoa sobe na balança: quando o peso estabiliza, a câmera tira a foto sozinha e passa para a
// próxima; (4) com todos pesados, conclui o check-in e imprime uma pulseira por pessoa.
// O termo de responsabilidade é feito no celular; quem chega sem ele fica com "termo pendente".
import { TEXTOS } from './i18n.js';
import { Balanca, Estabilizador, CFG_PADRAO, MODELOS } from './balanca.js';

// ── configuração do aparelho (localStorage) ─────────────────────────────────
const CFG_TOTEM = {
  chave: '', inatividadeSeg: 45, pesagemLimiteSeg: 30, mostrarPeso: false, lerQr: false,
  tirarFoto: true, cameraId: '',
  imprimir: true, pulseiraLargura: 25, pulseiraComprimento: 254, pulseiraInicio: 40,
  ...CFG_PADRAO,
};
const cfg = { ...CFG_TOTEM, ...JSON.parse(localStorage.getItem('totemCfg') || '{}') };
const salvarCfg = () => localStorage.setItem('totemCfg', JSON.stringify(cfg));

// ── estado da sessão (apagado a cada reinício, por privacidade) ─────────────
let S;
const novaSessao = () => ({ idioma: 'pt', termo: '', resultados: [], escolhida: null, reserva: null, pax: [], atual: null, pinManual: null });
S = novaSessao();
let servidor = { demo: false };

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const t = (k, ...a) => { const v = (TEXTOS[S.idioma] || TEXTOS.pt)[k] ?? TEXTOS.pt[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function traduzir() {
  document.documentElement.lang = { pt: 'pt-BR', en: 'en', es: 'es' }[S.idioma];
  $$('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
}

// ── API ─────────────────────────────────────────────────────────────────────
async function api(rota, corpo, { metodo = corpo ? 'POST' : 'GET' } = {}) {
  const r = await fetch(`/api/${rota}`, {
    method: metodo,
    headers: { 'content-type': 'application/json', 'x-totem-chave': cfg.chave || '' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.erro || `HTTP ${r.status}`); e.status = r.status; e.codigo = d.codigo; throw e; }
  return d;
}

// ── navegação ───────────────────────────────────────────────────────────────
let telaAtual = 'inicio';
const aoEntrar = {};
const aoSair = {};
function ir(tela) {
  if (aoSair[telaAtual]) aoSair[telaAtual]();
  $$('.tela').forEach((s) => s.classList.toggle('ativa', s.dataset.tela === tela));
  telaAtual = tela;
  traduzir();
  if (aoEntrar[tela]) aoEntrar[tela]();
  reiniciarInatividade();
}

function reiniciarTudo() {
  fecharModais();
  S = novaSessao();
  try { sessionStorage.clear(); } catch {}
  ir('inicio');
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-acao]');
  if (!b) return;
  if (b.dataset.acao === 'inicio') reiniciarTudo(); else ir(b.dataset.acao);
});

function erro(e) {
  console.error(e);
  $('#erro-msg').textContent = navigator.onLine ? t('erroDica') : t('semRede');
  ir('erro');
}

function confirmar(msg) {
  return new Promise((ok) => {
    $('#confirmar-msg').textContent = msg;
    const m = $('#modal-confirmar'); m.hidden = false;
    const fim = (v) => { m.hidden = true; ok(v); };
    $('#confirmar-sim').onclick = () => fim(true);
    $('#confirmar-nao').onclick = () => fim(false);
  });
}

// ── inatividade (LGPD: volta ao início e apaga os dados) ────────────────────
let timerInat, timerConta;
function limiteInatividade() {
  if (telaAtual === 'config' || telaAtual === 'processando') return 0;
  if (telaAtual === 'inicio') return S.termo ? cfg.inatividadeSeg : 0; // só se alguém começou a digitar
  if (telaAtual === 'concluido') return 30;
  if (telaAtual === 'pesagem') return Math.max(cfg.inatividadeSeg, 90);
  return cfg.inatividadeSeg;
}
function reiniciarInatividade() {
  clearTimeout(timerInat);
  const seg = Number(limiteInatividade());
  if (!seg) return;
  timerInat = setTimeout(() => {
    if (telaAtual === 'concluido') return reiniciarTudo();
    let resta = 10;
    const m = $('#modal-inatividade');
    m.hidden = false;
    const pinta = () => { $('#inat-msg').textContent = t('voltaInicio', resta); };
    pinta();
    clearInterval(timerConta);
    timerConta = setInterval(() => { resta -= 1; if (resta <= 0) { clearInterval(timerConta); reiniciarTudo(); } else pinta(); }, 1000);
  }, seg * 1000);
}
['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { if ($('#modal-inatividade').hidden) reiniciarInatividade(); }, true));
$('#btn-continuar').addEventListener('click', () => { clearInterval(timerConta); $('#modal-inatividade').hidden = true; reiniciarInatividade(); });
function fecharModais() { clearInterval(timerConta); $$('.modal').forEach((m) => { m.hidden = true; }); }

// ── 1. início: idioma, busca com uma chave, câmera ──────────────────────────
const pintarIdioma = () => $$('.btn-idioma').forEach((b) => b.classList.toggle('ativo', b.dataset.idioma === S.idioma));
$$('.btn-idioma').forEach((b) => b.addEventListener('click', () => { S.idioma = b.dataset.idioma; pintarIdioma(); traduzir(); montarTecladoBusca(); }));

const LETRAS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKLÇ', 'ZXCVBNM-\''];
function montarTeclado(el, linhas, aoTecla, { espaco = true } = {}) {
  el.innerHTML = '';
  for (const l of linhas) {
    const row = document.createElement('div'); row.className = 'tecla-linha';
    for (const c of l) row.append(Object.assign(document.createElement('button'), { className: 'tecla', textContent: c, type: 'button', onclick: () => aoTecla(c) }));
    el.append(row);
  }
  const fim = document.createElement('div'); fim.className = 'tecla-linha';
  if (espaco) fim.append(Object.assign(document.createElement('button'), { className: 'tecla larga', textContent: t('espaco'), type: 'button', onclick: () => aoTecla(' ') }));
  fim.append(Object.assign(document.createElement('button'), { className: 'tecla', textContent: t('limpar'), type: 'button', onclick: () => aoTecla('LIMPAR') }));
  fim.append(Object.assign(document.createElement('button'), { className: 'tecla', textContent: '⌫', type: 'button', ariaLabel: t('apagar'), onclick: () => aoTecla('APAGAR') }));
  el.append(fim);
}
const montarTecladoBusca = () => montarTeclado($('#teclado'), LETRAS, teclaBusca);

function teclaBusca(c) {
  if (c === 'APAGAR') S.termo = S.termo.slice(0, -1);
  else if (c === 'LIMPAR') S.termo = '';
  else if (S.termo.length < 60) {
    if (c === ' ' && (!S.termo || S.termo.endsWith(' '))) return;
    S.termo += c.toUpperCase();
  }
  $('#aviso-busca').hidden = true;
  pintarBusca();
  reiniciarInatividade();
}
function pintarBusca() {
  $('#texto-busca').textContent = S.termo;
  $('#placeholder-busca').hidden = Boolean(S.termo);
  $('#btn-buscar').disabled = S.termo.replace(/\s/g, '').length < 3;
}
// teclado físico também funciona (sem abrir o teclado do Windows)
document.addEventListener('keydown', (e) => {
  if (telaAtual !== 'inicio' || !$('#modal-pin').hidden) return;
  if (e.key === 'Enter') return !$('#btn-buscar').disabled && buscar();
  if (e.key === 'Backspace') return teclaBusca('APAGAR');
  if (e.key.length === 1 && /[\p{L}\p{N} +'-]/u.test(e.key)) teclaBusca(e.key);
});
$('#btn-buscar').addEventListener('click', () => buscar());

async function buscar() {
  const termo = S.termo.trim();
  // sem números = busca por nome: precisa de nome e sobrenome
  if (!/\d/.test(termo) && termo.split(/\s+/).filter((p) => p.length >= 2).length < 2) {
    $('#aviso-busca').textContent = t('precisaSobrenome');
    $('#aviso-busca').hidden = false;
    return;
  }
  $('#processando-msg').textContent = t('buscando');
  ir('processando');
  try {
    const d = await api('buscar', { termo });
    S.resultados = d.resultados;
    if (!d.resultados.length) { $('#nada-titulo').textContent = t('naoAchou'); return ir('nada'); }
    if (d.resultados.length === 1) { S.escolhida = 0; return ir('pessoas'); }
    S.escolhida = null;
    ir('resultados');
  } catch (e) {
    if (e.codigo === 'NOME') { ir('inicio'); $('#aviso-busca').textContent = t('precisaSobrenome'); $('#aviso-busca').hidden = false; return; }
    erro(e);
  }
}

// câmera: uma só, usada para o QR (opcional, na tela inicial) e para a foto na pesagem
let stream, timerScan, ultimoRuim = { token: '', ate: 0 };
const quadro = document.createElement('canvas');
const ctx = quadro.getContext('2d', { willReadFrequently: true });
function avisoCamera(msg, seg = 0) {
  const el = $('#camera-msg');
  el.textContent = msg; el.hidden = !msg;
  if (seg) setTimeout(() => { if (el.textContent === msg) el.hidden = true; }, seg * 1000);
}
async function abrirCamera() {
  if (stream?.active) return stream;
  const tam = { width: { ideal: 1280 }, height: { ideal: 720 } };
  stream = await navigator.mediaDevices.getUserMedia({ video: cfg.cameraId ? { deviceId: { exact: cfg.cameraId }, ...tam } : tam, audio: false });
  return stream;
}
function fecharCamera() { stream?.getTracks().forEach((x) => x.stop()); stream = null; }
async function mostrarCamera(video) {
  try {
    video.srcObject = await abrirCamera();
    await video.play().catch(() => {});
    return true;
  } catch (e) {
    console.warn('câmera', e);
    return false;
  }
}
async function ligarCamera() {
  const ok = await mostrarCamera($('#video'));
  avisoCamera(ok ? '' : t('cameraOff'));
  return ok;
}
function lerQr() {
  clearTimeout(timerScan);
  if (telaAtual !== 'inicio') return;
  const v = $('#video');
  if (v.readyState >= 2 && v.videoWidth && window.jsQR) {
    const w = 640, h = Math.round((v.videoHeight * w) / v.videoWidth);
    quadro.width = w; quadro.height = h;
    ctx.drawImage(v, 0, 0, w, h);
    const codigo = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' });
    const txt = codigo?.data?.trim();
    if (txt && !(txt === ultimoRuim.token && Date.now() < ultimoRuim.ate)) {
      if (/^VR1\./.test(txt) || /^[A-Za-z0-9-]{5,20}$/.test(txt) && /\d/.test(txt)) return qrLido(txt);
      ultimoRuim = { token: txt, ate: Date.now() + 5000 };
      avisoCamera(t('qrInvalido'), 5);
    }
  }
  timerScan = setTimeout(lerQr, 180);
}
async function qrLido(token) {
  // QR do voucher do Rezdy (código de barras = número da reserva): vira uma busca normal
  if (!String(token).startsWith('VR1.')) {
    const codigo = String(token).trim();
    if (!/^[A-Za-z0-9-]{5,20}$/.test(codigo) || !/\d/.test(codigo)) { avisoCamera(t('qrInvalido'), 6); ultimoRuim = { token, ate: Date.now() + 6000 }; return; }
    S.termo = codigo;
    return buscar();
  }
  $('#processando-msg').textContent = t('lendoQr');
  ir('processando');
  try {
    iniciarPesagem(await api('totem-qr', { token })); // pelo QR a reserva já é conhecida: vai direto à balança
  } catch (e) {
    ultimoRuim = { token, ate: Date.now() + 6000 };
    ir('inicio');
    avisoCamera(e.codigo === 'DATA' ? t('qrOutroDia') : e.status === 400 || e.status === 401 || e.status === 404 ? t('qrInvalido') : t('erroDica'), 6);
  }
}
aoEntrar.inicio = () => {
  pintarIdioma(); montarTecladoBusca(); pintarBusca(); $('#aviso-busca').hidden = true;
  $('#area-qr').hidden = !cfg.lerQr;
  if (cfg.lerQr) ligarCamera().then((ok) => ok && lerQr());
};
aoSair.inicio = () => clearTimeout(timerScan);
$$('#demo-qr button').forEach((b) => b.addEventListener('click', async () => {
  try { const d = await api('demo-qr', { orderNumber: b.dataset.order }); qrLido(d.token); } catch (e) { erro(e); }
}));
// cantinho escondido (segurar 3 s) → configuração, com PIN
let toqueCanto;
$('#canto-config').addEventListener('pointerdown', () => { toqueCanto = setTimeout(() => pedirPin(t('pinTitulo')).then((ok) => ok && ir('config')), 3000); });
['pointerup', 'pointerleave'].forEach((ev) => $('#canto-config').addEventListener(ev, () => clearTimeout(toqueCanto)));

// ── 2a. mais de uma reserva: a pessoa toca na dela ──────────────────────────
aoEntrar.resultados = () => {
  $('#titulo-resultados').textContent = t('escolhaReserva');
  $('#lista-resultados').innerHTML = S.resultados.map((r, i) => {
    const nomes = r.passageiros.map((p) => p.primeiroNome).filter(Boolean).join(', ');
    return `<button class="cartao reserva" data-i="${i}">
      <div class="cartao-hora">${esc(r.horario)}</div>
      <div class="reserva-info"><strong>${esc(r.produto)}</strong>
        <span class="dica">${esc(t('titular'))}: ${esc(r.titular)} · ${esc(r.orderNumber)}</span>
        <span class="dica">${esc(t('passageirosN', r.passageiros.length))}${nomes ? ` — ${esc(nomes)}` : ''}</span></div>
      <span class="seta">›</span>
    </button>`;
  }).join('');
  $$('#lista-resultados .cartao').forEach((b) => b.addEventListener('click', () => { S.escolhida = Number(b.dataset.i); ir('pessoas'); }));
};

// ── 2b. "São estas as pessoas da sua reserva?" ──────────────────────────────
// Nome + inicial do sobrenome: dá para reconhecer o grupo sem expor o nome completo de quem digitou errado.
const nomeCurto = (p) => [p.primeiroNome, p.sobrenome ? `${p.sobrenome[0]}.` : ''].filter(Boolean).join(' ');
aoEntrar.pessoas = () => {
  const r = S.resultados[S.escolhida];
  $('#pessoas-voo').textContent = `${r.produto} · ${t('voo')} ${t('as')} ${r.horario}`;
  $('#lista-pessoas').innerHTML = r.passageiros.map((p, i) => `
    <div class="cartao pessoa ${p.feito ? 'feito' : ''}">
      <span class="pax-num">${p.feito ? '✓' : i + 1}</span>
      <div class="pax-nome"><strong>${esc(nomeCurto(p) || t('passageiro', i + 1))}</strong>${p.feito ? `<span><span class="chip ok">${esc(t('feito'))}</span></span>` : ''}</div>
    </div>`).join('');
};
$('#btn-pessoas-sim').addEventListener('click', () => iniciarPesagem(S.resultados[S.escolhida]));
$('#btn-pessoas-nao').addEventListener('click', () => { $('#nada-titulo').textContent = t('naoSaoTitulo'); ir('nada'); });

// ── 3. pesagem de todos os passageiros, um por vez ──────────────────────────
const nomePax = (p) => p.nome || t('passageiro', p.indice + 1);
const naFila = (p) => !p.feito && !p.ausente;

function iniciarPesagem(r) {
  S.reserva = r;
  S.pax = r.passageiros.map((p) => ({ ...p, nome: `${p.primeiroNome} ${p.sobrenome}`.trim(), peso: null, manual: false, ausente: false }));
  if (!S.pax.some(naFila)) {
    $('#nada-titulo').textContent = t('jaFeito');
    return ir('nada');
  }
  proximoOuConcluir();
}

function proximoOuConcluir() {
  const proximo = S.pax.find((p) => naFila(p) && p.peso == null);
  if (proximo) { S.atual = proximo; return ir('pesagem'); }
  concluir();
}

let balanca;
const estab = new Estabilizador();
let precisaZerar = false, timerLimite, capturando = false;

function iniciarBalanca() {
  balanca?.parar();
  balanca = new Balanca(cfg);
  balanca.addEventListener('leitura', (e) => aoLer(e.detail));
  balanca.addEventListener('bruta', (e) => {
    if (telaAtual !== 'config') return;
    const vis = e.detail.replace(/[\x00-\x1f]/g, (c) => `<${c.charCodeAt(0).toString(16).padStart(2, '0')}>`);
    $('#leitura-bruta').textContent = `linha recebida: ${vis}`;
  });
  balanca.addEventListener('status', (e) => {
    const d = e.detail;
    if (telaAtual === 'config') $('#leitura-teste').textContent = `status: ${d.status} ${d.detalhe || ''}`;
    if (telaAtual === 'pesagem' && d.status === 'erro') balancaFalhou();
  });
  balanca.iniciar();
}

aoEntrar.pesagem = () => {
  const p = S.atual;
  const fila = S.pax.filter((x) => !x.feito);
  $('#peso-progresso').textContent = t('progresso', fila.indexOf(p) + 1, fila.length);
  $('#peso-pontos').innerHTML = fila.map((x) => `<i class="${x === p ? 'atual' : x.peso != null ? 'ok' : x.ausente ? 'pulado' : ''}"></i>`).join('');
  $('#peso-pax').textContent = nomePax(p);
  $('#peso-aviso').hidden = true;
  $('#btn-pesar-de-novo').hidden = true;
  $('#simulador').hidden = cfg.modo !== 'simulador';
  $('#anel').className = 'anel';
  $('#peso-icone').textContent = '⚖️';
  $('#peso-valor').textContent = '';
  $('#foto-tirada').hidden = true;
  $('#camera-pax').hidden = !cfg.tirarFoto;
  $('.aviso-foto').hidden = !cfg.tirarFoto;
  if (cfg.tirarFoto) {
    mostrarCamera($('#video-pax')).then((ok) => {
      $('#camera-pax-msg').textContent = ok ? '' : t('cameraOffFoto');
      $('#camera-pax-msg').hidden = ok;
    });
  }
  estab.limpar();
  capturando = true;
  // se ainda tem alguém na balança (passageiro anterior), espera esvaziar
  precisaZerar = S.pax.some((x) => x.peso != null) && (balanca?.ultima?.kg ?? 0) >= estab.minimoKg && Date.now() - (balanca?.ultima?.em ?? 0) < 3000;
  $('#peso-msg').textContent = precisaZerar ? t('pesagemDescer') : t('pesagemInstr');
  clearTimeout(timerLimite);
  timerLimite = setTimeout(balancaFalhou, cfg.pesagemLimiteSeg * 1000);
  if (cfg.modo === 'nenhuma') balancaFalhou();
};
aoSair.pesagem = () => { capturando = false; clearTimeout(timerLimite); };

function aoLer(l) {
  if (telaAtual === 'config') { $('#leitura-teste').textContent = `${l.kg.toFixed(2)} kg ${l.estavelBalanca === true ? '(estável)' : l.estavelBalanca === false ? '(instável)' : ''}`; return; }
  if (telaAtual !== 'pesagem' || !capturando) return;
  const r = estab.adicionar(l);
  if (precisaZerar) {
    if (r.estado === 'vazia') { precisaZerar = false; $('#peso-msg').textContent = t('pesagemInstr'); }
    return;
  }
  const anel = $('#anel');
  if (r.estado === 'vazia') { anel.className = 'anel'; $('#peso-valor').textContent = ''; return; }
  $('#peso-valor').textContent = cfg.mostrarPeso ? `${r.kg.toFixed(1).replace('.', ',')} kg` : '';
  if (r.estado === 'medindo') { anel.className = 'anel medindo'; $('#peso-msg').textContent = t('estabilizando'); return; }
  registrarPeso(r.kg, false); // estável → registra
}

// Foto do passageiro no instante em que o peso estabiliza (JPEG pequeno, ~40 KB)
function tirarFoto() {
  const v = $('#video-pax');
  if (!cfg.tirarFoto || !(v.readyState >= 2 && v.videoWidth)) return null;
  const w = 480, h = Math.round((v.videoHeight * w) / v.videoWidth);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(v, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.72);
}

function registrarPeso(kg, manual) {
  const p = S.atual;
  capturando = false;
  clearTimeout(timerLimite);
  p.peso = kg; p.manual = manual;
  p.foto = tirarFoto();
  if (p.foto) {
    const img = $('#foto-tirada'); img.src = p.foto; img.hidden = false;
    const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  }
  $('#anel').className = 'anel ok';
  $('#peso-icone').textContent = '✓';
  $('#peso-msg').textContent = p.foto ? t('pesoFotoOk') : t('pesoOk');
  $('#peso-aviso').hidden = true;
  setTimeout(() => { if (telaAtual === 'pesagem' && S.atual === p) proximoOuConcluir(); }, 1800);
}

function balancaFalhou() {
  if (telaAtual !== 'pesagem' || !capturando) return;
  $('#peso-aviso').textContent = `${t('balancaOff')} ${t('chamarAtendente')}`;
  $('#peso-aviso').hidden = false;
  $('#btn-pesar-de-novo').hidden = cfg.modo === 'nenhuma';
}
$('#btn-pesar-de-novo').addEventListener('click', () => { if (balanca?.status !== 'ok') iniciarBalanca(); aoEntrar.pesagem(); });
$$('#simulador button').forEach((b) => b.addEventListener('click', () => balanca?.simular(Number(b.dataset.kg))));

$('#btn-ausente').addEventListener('click', async () => {
  const p = S.atual;
  if (!(await confirmar(t('confirmarAusente', nomePax(p))))) return;
  p.ausente = true;
  if (!S.pax.some((x) => naFila(x))) return S.pax.some((x) => x.peso != null) ? concluir() : reiniciarTudo();
  proximoOuConcluir();
});
$('#btn-cancelar-pesagem').addEventListener('click', async () => { if (await confirmar(t('cancelarPesagem'))) reiniciarTudo(); });

// plano B: atendente digita o peso (com PIN conferido no servidor)
$('#btn-atendente').addEventListener('click', async () => {
  const pin = await pedirPin(t('pinTitulo'));
  if (!pin) return;
  const kg = await pedirNumero(t('pesoManual'));
  if (kg && kg >= 20 && kg < 300) { S.pinManual = pin; registrarPeso(Math.round(kg * 10) / 10, true); }
});

// ── teclado numérico em janela (PIN e peso manual) ──────────────────────────
function teclado(titulo, { mascara, validar }) {
  return new Promise((ok) => {
    let v = '';
    const m = $('#modal-pin'); m.hidden = false;
    $('#pin-titulo').textContent = titulo;
    $('#pin-erro').hidden = true;
    const pinta = () => { $('#pin-campo').textContent = mascara ? '•'.repeat(v.length) : v.replace('.', ','); };
    montarTeclado($('#pin-teclado'), mascara ? ['123', '456', '789', '0'] : ['123', '456', '789', ',0'], (c) => {
      if (c === 'APAGAR') v = v.slice(0, -1); else if (c === 'LIMPAR') v = '';
      else if (c === ',') { if (!v.includes('.')) v += '.'; } else if (v.length < 8) v += c;
      pinta();
    }, { espaco: false });
    pinta();
    const fim = (r) => { m.hidden = true; ok(r); };
    $('#pin-cancelar').onclick = () => fim(null);
    $('#pin-ok').onclick = async () => {
      const r = await validar(v);
      if (r === false) { $('#pin-erro').textContent = t('pinErrado'); $('#pin-erro').hidden = false; v = ''; pinta(); return; }
      fim(r);
    };
  });
}
const pedirPin = (titulo) => teclado(titulo, {
  mascara: true,
  validar: async (v) => { try { await api('pin', { pin: v }); return v; } catch (e) { return false; } },
});
const pedirNumero = (titulo) => teclado(titulo, { mascara: false, validar: async (v) => (Number(v) > 0 ? Number(v) : false) });


// ── 4. conclusão do grupo ───────────────────────────────────────────────────
async function concluir() {
  const pesados = S.pax.filter((p) => !p.feito && p.peso != null);
  if (!pesados.length) return reiniciarTudo();
  $('#processando-msg').textContent = t('finalizando');
  ir('processando');
  try {
    const d = await api('checkin', {
      orderNumber: S.reserva.orderNumber,
      item: S.reserva.item,
      pin: pesados.some((p) => p.manual) ? S.pinManual : undefined,
      passageiros: pesados.map((p) => ({ indice: p.indice, nome: p.nome || t('passageiro', p.indice + 1), peso: p.peso, manual: p.manual })),
    });
    pesados.forEach((p) => { p.feito = true; });
    enviarFotos(S.reserva.orderNumber, S.reserva.item, pesados);
    mostrarConclusao(d, pesados.map((p) => p.indice));
  } catch (e) { erro(e); }
}

// As fotos sobem depois do check-in, em segundo plano: uma falha aqui não atrapalha o passageiro.
async function enviarFotos(orderNumber, item, lista) {
  for (const p of lista) {
    if (!p.foto) continue;
    try { await api('foto', { orderNumber, item, indice: p.indice, foto: p.foto }); } catch (e) { console.warn('foto', e); }
    p.foto = null; // não fica guardada no navegador
  }
}

function mostrarConclusao(d, indices) {
  $('#conc-voo').textContent = `${d.produto} · ${t('voo')} ${t('as')} ${d.horario}`;
  const linha = (p) => p.pendente ? `${t('procureBalcao')} — ${t('motivo_' + p.motivo)}` : `${t('aeronave')}: ${p.aeronaveNome}`;
  $('#conc-pax').innerHTML = d.passageiros.map((p) => `
    <div class="linha-pax ${p.pendente || p.formPendente ? 'pend' : ''}"><strong>${esc(p.nome)}</strong>
      <span>${esc(linha(p))}${p.formPendente ? `<br><em>${esc(t('termoPendente'))}</em>` : ''}</span></div>`).join('');
  montarPulseiras(d.passageiros.map((p, i) => ({
    nome: p.nome, produto: d.produto, horario: d.horario, orderNumber: d.orderNumber,
    qr: `VRCHECKIN|${d.orderNumber}|${S.reserva.item}|${indices[i]}`,
    destino: p.pendente ? 'PROCURE O BALCÃO' : p.aeronaveNome, alerta: p.pendente,
    termo: p.formPendente,
  })));
  ir('concluido');
  if (cfg.imprimir) setTimeout(() => window.print(), 500);
}
$('#btn-imprimir').addEventListener('click', () => window.print());

// ── pulseiras: uma por passageiro, cada uma numa "página" do tamanho da pulseira ──
// O texto corre ao longo da pulseira (girado 90°). A área antes de "início" fica livre para o fecho.
function montarPulseiras(lista) {
  const W = Number(cfg.pulseiraLargura) || 25, L = Number(cfg.pulseiraComprimento) || 254, ini = Number(cfg.pulseiraInicio) || 0;
  $('#estilo-pulseira').textContent = `@media print {
    @page { size: ${W}mm ${L}mm; margin: 0; }
    .pulseira { width: ${W}mm; height: ${L}mm; }
    .pulseira .faixa { width: ${L - ini - 8}mm; height: ${W}mm; left: ${W}mm; top: ${ini}mm; }
    .pulseira .p-qr { width: ${W - 5}mm; height: ${W - 5}mm; }
  }`;
  const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  $('#pulseiras').innerHTML = lista.map((b) => {
    let svg = '';
    try { const qr = window.qrcode(0, 'M'); qr.addData(b.qr); qr.make(); svg = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch {}
    return `<div class="pulseira"><div class="faixa">
      <div class="p-qr">${svg}</div>
      <div class="p-texto">
        <div class="p-nome">${esc(b.nome)}</div>
        <div class="p-linha">${esc(b.produto)} · ${esc(b.horario)} · ${esc(hoje)}</div>
        <div class="p-linha"><b class="${b.alerta ? 'p-alerta' : ''}">${esc(b.destino || '')}</b> · ${esc(b.orderNumber)}${b.termo ? ' · TERMO PENDENTE' : ''}</div>
      </div>
      <div class="p-marca">VERTICAL<br>RIO</div>
    </div></div>`;
  }).join('');
}

// ── configuração do aparelho ────────────────────────────────────────────────
async function listarCameras() {
  const sel = $('#lista-cameras');
  try {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    sel.innerHTML = '<option value="">padrão do computador</option>' + cams.map((c, i) => `<option value="${esc(c.deviceId)}">${esc(c.label || `Câmera ${i + 1}`)}</option>`).join('');
  } catch {}
  sel.value = cfg.cameraId || '';
}
aoEntrar.config = async () => {
  const f = $('#form-config');
  await listarCameras();
  for (const el of f.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') el.checked = Boolean(cfg[el.name]); else el.value = cfg[el.name] ?? '';
  }
  $('#camera-teste').hidden = true;
  $('#btn-porta').disabled = !Balanca.suportaSerial();
  $('#config-msg').textContent = Balanca.suportaSerial() ? '' : 'Este navegador não tem Web Serial: use Chrome ou Edge, ou o modo "Ponte local".';
};
$('#btn-testar-camera').addEventListener('click', async () => {
  const escolhida = $('#lista-cameras').value;
  if (escolhida !== cfg.cameraId) { fecharCamera(); cfg.cameraId = escolhida; }
  $('#camera-teste').hidden = false;
  const ok = await mostrarCamera($('#video-teste'));
  $('#config-msg').textContent = ok ? 'Câmera funcionando. Salve para usar esta câmera.' : 'Não consegui abrir a câmera. Confira a permissão do Chrome e o cabo USB.';
  await listarCameras(); // depois da permissão os nomes das câmeras aparecem
  $('#lista-cameras').value = escolhida;
});
$('#btn-teste-pulseira').addEventListener('click', () => {
  const f = $('#form-config');
  for (const k of ['pulseiraLargura', 'pulseiraComprimento', 'pulseiraInicio']) cfg[k] = Number(f.elements[k].value);
  montarPulseiras([{ nome: 'MARIA SOUZA', produto: 'Voo sem portas 30 min', horario: '10:00', orderNumber: 'TESTE123', qr: 'VRCHECKIN|TESTE123|0|0', destino: 'Aeronave 1', alerta: false, termo: false }]);
  window.print();
});
$('#form-config').addEventListener('submit', (e) => {
  e.preventDefault();
  const cameraAntes = cfg.cameraId;
  for (const el of e.target.elements) {
    if (!el.name) continue;
    cfg[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
  }
  if (cfg.cameraId !== cameraAntes) fecharCamera();
  salvarCfg();
  iniciarBalanca();
  $('#config-msg').textContent = 'Salvo.';
  carregarServidor();
});
$('#modelo-balanca').innerHTML = '<option value="">— escolher —</option>' + Object.entries(MODELOS).map(([k, m]) => `<option value="${k}">${esc(m.nome)}</option>`).join('');
$('#modelo-balanca').addEventListener('change', (e) => {
  const m = MODELOS[e.target.value];
  if (!m) return;
  const f = $('#form-config');
  for (const [k, v] of Object.entries(m)) if (f.elements[k]) f.elements[k].value = v;
  $('#config-msg').textContent = 'Ajuste aplicado. Na balança: F1 → senha Tara, F1, F2, Tara → b 9600, PAr 1, trn ' + (m.comando ? '1' : '2') + '. Depois toque em Salvar e Testar leitura.';
});
$('#btn-porta').addEventListener('click', async () => {
  try { await Balanca.escolherPorta(); $('#config-msg').textContent = 'Porta autorizada. Salve com o modo "USB / serial".'; } catch (e) { $('#config-msg').textContent = e.message; }
});
$('#btn-testar').addEventListener('click', () => {
  const f = $('#form-config');
  for (const el of f.elements) if (el.name && el.type !== 'checkbox' && el.name in CFG_PADRAO) cfg[el.name] = el.type === 'number' ? Number(el.value) : el.value;
  iniciarBalanca();
});

// ── partida ─────────────────────────────────────────────────────────────────
async function carregarServidor() {
  try {
    servidor = await api('config');
    $('#faixa-demo').hidden = !servidor.demo;
    $('#demo-qr').hidden = !servidor.demo;
    if (servidor.exigeChave && !cfg.chave) ir('config');
  } catch (e) { console.warn('config', e); }
}
function rede() { const off = !navigator.onLine; $('#faixa-rede').hidden = !off; $('#faixa-rede').textContent = TEXTOS.pt.semRede + ' / ' + TEXTOS.en.semRede; }
addEventListener('online', rede); addEventListener('offline', rede);
document.addEventListener('contextmenu', (e) => e.preventDefault()); // quiosque: sem menu do botão direito

traduzir();
rede();
aoEntrar.inicio();
iniciarBalanca();
carregarServidor();
