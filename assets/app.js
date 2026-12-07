// Totem de check-in — fluxo: idioma → busca → reserva → (por passageiro) termo Jotform → balança → conclusão.
import { TEXTOS } from './i18n.js';
import { Balanca, Estabilizador, CFG_PADRAO, MODELOS } from './balanca.js';

// ── configuração do aparelho (localStorage) ─────────────────────────────────
const CFG_TOTEM = {
  chave: '', inatividadeSeg: 45, inatividadeFormSeg: 240, pesagemLimiteSeg: 30,
  imprimir: false, mostrarPeso: false, ...CFG_PADRAO,
};
const cfg = { ...CFG_TOTEM, ...JSON.parse(localStorage.getItem('totemCfg') || '{}') };
const salvarCfg = () => localStorage.setItem('totemCfg', JSON.stringify(cfg));

// ── estado da sessão (apagado a cada reinício, por privacidade) ─────────────
let S;
const novaSessao = () => ({ idioma: 'pt', tipo: 'nome', termo: '', resultados: [], reserva: null, pax: [], atual: null, pinManual: null });
S = novaSessao();
let servidor = { demo: false, jotform: { ativo: false } };

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const t = (k, ...a) => { const v = (TEXTOS[S.idioma] || TEXTOS.pt)[k] ?? TEXTOS.pt[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9-]/g, '');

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
  $('#iframe-form').src = 'about:blank';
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

// ── inatividade (LGPD: volta ao início e apaga os dados) ────────────────────
let timerInat, timerConta;
function limiteInatividade() {
  if (telaAtual === 'inicio' || telaAtual === 'config' || telaAtual === 'processando') return 0;
  if (telaAtual === 'formulario') return cfg.inatividadeFormSeg; // toques dentro do iframe não chegam aqui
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

// ── 1. início ───────────────────────────────────────────────────────────────
$$('.btn-idioma').forEach((b) => b.addEventListener('click', () => { S.idioma = b.dataset.idioma; pintarIdioma(); traduzir(); }));
const pintarIdioma = () => $$('.btn-idioma').forEach((b) => b.classList.toggle('ativo', b.dataset.idioma === S.idioma));
$('#btn-sem-qr').addEventListener('click', () => ir('busca'));

// câmera: lê o QR code gerado no celular (tudo processado aqui; nenhuma imagem sai do totem)
let stream, timerScan, ultimoRuim = { token: '', ate: 0 };
const tela = document.createElement('canvas');
const ctx = tela.getContext('2d', { willReadFrequently: true });
function avisoCamera(msg, seg = 0) {
  const el = $('#camera-msg');
  el.textContent = msg; el.hidden = !msg;
  if (seg) setTimeout(() => { if (el.textContent === msg) el.hidden = true; }, seg * 1000);
}
async function ligarCamera() {
  if (stream?.active) return true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    $('#video').srcObject = stream;
    await $('#video').play().catch(() => {});
    avisoCamera('');
    return true;
  } catch (e) {
    console.warn('câmera', e);
    avisoCamera(t('cameraOff'));
    return false;
  }
}
function lerQr() {
  clearTimeout(timerScan);
  if (telaAtual !== 'inicio') return;
  const v = $('#video');
  if (v.readyState >= 2 && v.videoWidth && window.jsQR) {
    const w = 640, h = Math.round((v.videoHeight * w) / v.videoWidth);
    tela.width = w; tela.height = h;
    ctx.drawImage(v, 0, 0, w, h);
    const codigo = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' });
    const txt = codigo?.data?.trim();
    if (txt && !(txt === ultimoRuim.token && Date.now() < ultimoRuim.ate)) {
      if (/^VR1\./.test(txt)) return qrLido(txt);
      ultimoRuim = { token: txt, ate: Date.now() + 5000 };
      avisoCamera(t('qrInvalido'), 5);
    }
  }
  timerScan = setTimeout(lerQr, 180);
}
async function qrLido(token) {
  $('#processando-msg').textContent = t('lendoQr');
  ir('processando');
  try {
    const r = await api('totem-qr', { token });
    abrirReserva(r, { viaQr: true });
  } catch (e) {
    ultimoRuim = { token, ate: Date.now() + 6000 };
    ir('inicio');
    avisoCamera(e.codigo === 'DATA' ? t('qrOutroDia') : e.status === 400 || e.status === 401 || e.status === 404 ? t('qrInvalido') : t('erroDica'), 6);
  }
}
aoEntrar.inicio = () => { pintarIdioma(); ligarCamera().then((ok) => ok && lerQr()); };
aoSair.inicio = () => clearTimeout(timerScan);
$$('#demo-qr button').forEach((b) => b.addEventListener('click', async () => {
  try { const d = await api('demo-qr', { orderNumber: b.dataset.order }); qrLido(d.token); } catch (e) { erro(e); }
}));
// cantinho escondido (segurar 3 s) → configuração, com PIN
let toqueCanto;
$('#canto-config').addEventListener('pointerdown', () => { toqueCanto = setTimeout(() => pedirPin(t('pinTitulo')).then((ok) => ok && ir('config')), 3000); });
['pointerup', 'pointerleave'].forEach((ev) => $('#canto-config').addEventListener(ev, () => clearTimeout(toqueCanto)));

// ── 2. busca com teclado na tela ────────────────────────────────────────────
const LAYOUT = {
  letras: ['1234567890', 'QWERTYUIOP', 'ASDFGHJKLÇ', 'ZXCVBNM-\''],
  numeros: ['123', '456', '789', '+0'],
};
const MAX = { nome: 60, passaporte: 20, telefone: 20, reserva: 20 };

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

function teclaBusca(c) {
  if (c === 'APAGAR') S.termo = S.termo.slice(0, -1);
  else if (c === 'LIMPAR') S.termo = '';
  else if (S.termo.length < MAX[S.tipo]) {
    if (c === ' ' && (!S.termo || S.termo.endsWith(' '))) return;
    S.termo += S.tipo === 'nome' ? (S.termo === '' || S.termo.endsWith(' ') ? c : c.toLowerCase()) : c;
  }
  pintarBusca();
}
function pintarBusca() {
  $('#texto-busca').textContent = S.termo;
  $('#btn-buscar').disabled = S.termo.replace(/\s/g, '').length < 3;
}
function escolherTipo(tipo) {
  S.tipo = tipo; S.termo = '';
  $$('#abas-busca button').forEach((b) => b.classList.toggle('ativa', b.dataset.tipo === tipo));
  $('#dica-busca').textContent = t(`digite_${tipo}`);
  montarTeclado($('#teclado'), tipo === 'telefone' ? LAYOUT.numeros : LAYOUT.letras, teclaBusca, { espaco: tipo === 'nome' });
  $('#teclado').classList.toggle('numerico', tipo === 'telefone');
  pintarBusca();
}
$$('#abas-busca button').forEach((b) => b.addEventListener('click', () => escolherTipo(b.dataset.tipo)));
aoEntrar.busca = () => escolherTipo(S.tipo);
// teclado físico também funciona (sem abrir o teclado do Windows)
document.addEventListener('keydown', (e) => {
  if (telaAtual !== 'busca') return;
  if (e.key === 'Enter') return !$('#btn-buscar').disabled && buscar();
  if (e.key === 'Backspace') return teclaBusca('APAGAR');
  if (e.key.length === 1 && /[\p{L}\p{N} +'-]/u.test(e.key)) teclaBusca(e.key.toUpperCase());
});
$('#btn-buscar').addEventListener('click', () => buscar());

async function buscar() {
  $('#processando-msg').textContent = t('buscando');
  ir('processando');
  try {
    const d = await api('buscar', { termo: S.termo.trim(), tipo: S.tipo });
    S.resultados = d.resultados;
    if (!d.resultados.length) return ir('nada');
    if (d.resultados.length === 1) return abrirReserva(d.resultados[0]);
    ir('resultados');
  } catch (e) { erro(e); }
}

// ── 3. várias reservas ──────────────────────────────────────────────────────
aoEntrar.resultados = () => {
  $('#lista-resultados').innerHTML = S.resultados.map((r, i) => `
    <button class="cartao" data-i="${i}">
      <div class="cartao-hora">${esc(r.horario)}</div>
      <div><strong>${esc(r.produto)}</strong><br><span class="dica">${esc(t('titular'))}: ${esc(r.titular)} · ${esc(t('passageirosN', r.passageiros.length))}</span></div>
    </button>`).join('');
  $$('#lista-resultados .cartao').forEach((b) => b.addEventListener('click', () => abrirReserva(S.resultados[b.dataset.i])));
};

// ── 4. passageiros ──────────────────────────────────────────────────────────
function abrirReserva(r, { viaQr = false } = {}) {
  S.reserva = r;
  S.pax = r.passageiros.map((p) => ({
    ...p,
    nome: `${p.primeiroNome} ${p.sobrenome}`.trim(),
    formCelular: Boolean(p.formOk), // formulário já enviado pelo celular: só falta pesar
    sessaoForm: null, formOk: Boolean(p.formOk), peso: null, manual: false,
  }));
  if (viaQr && S.pax.some((p) => !p.feito && p.formCelular)) return proximoOuConcluir();
  ir('passageiros');
}

const nomePax = (p) => p.nome || t('passageiro', p.indice + 1);
const paxPronto = (p) => !p.feito && p.formOk && p.peso != null;

aoEntrar.passageiros = () => {
  const r = S.reserva;
  $('#titulo-reserva').textContent = `${r.produto} · ${t('voo')} ${t('as')} ${r.horario}`;
  $('#lista-pax').innerHTML = S.pax.map((p, i) => {
    const chip = (ok, txt) => `<span class="chip ${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${esc(txt)}</span>`;
    const estado = p.feito
      ? `<span class="chip ok">✓ ${esc(t('feito'))}${p.aeronaveNome ? ' · ' + esc(p.aeronaveNome) : ''}</span>`
      : chip(p.formOk, t('termo')) + chip(p.peso != null, t('peso'));
    const botao = p.feito ? '' : `<span class="btn-mini">${esc(paxPronto(p) ? t('refazer') : t('comecar'))}</span>`;
    return `<button class="cartao pax ${p.feito ? 'feito' : ''}" data-i="${i}" ${p.feito ? 'disabled' : ''}>
      <div class="pax-num">${p.indice + 1}</div><div class="pax-nome"><strong>${esc(nomePax(p))}</strong><div>${estado}</div></div>${botao}</button>`;
  }).join('');
  $$('#lista-pax .cartao').forEach((b) => b.addEventListener('click', () => comecarPax(S.pax[b.dataset.i])));
  const prontos = S.pax.filter(paxPronto).length;
  const faltam = S.pax.filter((p) => !p.feito && !paxPronto(p)).length;
  const btn = $('#btn-concluir');
  btn.disabled = prontos === 0;
  btn.textContent = faltam && prontos ? t('concluirParcial', prontos, prontos + faltam) : t('concluir');
};

function comecarPax(p) {
  S.atual = p;
  p.peso = null; p.manual = false;
  if (p.formCelular) return ir('pesagem');
  p.formOk = false;
  ir('formulario');
}

$('#btn-concluir').addEventListener('click', async () => {
  const faltam = S.pax.filter((p) => !p.feito && !paxPronto(p)).length;
  if (faltam && !(await confirmar(t('confirmarParcial', faltam)))) return;
  concluir();
});

function confirmar(msg) {
  return new Promise((ok) => {
    $('#confirmar-msg').textContent = msg;
    const m = $('#modal-confirmar'); m.hidden = false;
    const fim = (v) => { m.hidden = true; ok(v); };
    $('#confirmar-sim').onclick = () => fim(true);
    $('#confirmar-nao').onclick = () => fim(false);
  });
}

// ── 5. formulário Jotform (pré-preenchido) ──────────────────────────────────
let pollForm;
const IDIOMA_JOTFORM = { pt: 'pt', en: 'en', es: 'es' };

aoEntrar.formulario = () => {
  const p = S.atual;
  p.sessaoForm = uid();
  $('#form-pax').textContent = nomePax(p);
  $('#form-status').textContent = t('formAguardando');
  const jf = servidor.jotform;
  if (!jf.ativo) { // demonstração: termo simples na própria tela
    $('#iframe-form').hidden = true; $('#form-demo').hidden = false; $('#btn-ja-enviei').hidden = true;
    $('#demo-aceite').checked = false; $('#demo-confirmar').disabled = true;
    return;
  }
  $('#iframe-form').hidden = false; $('#form-demo').hidden = true; $('#btn-ja-enviei').hidden = false;
  const dados = {
    primeiroNome: p.primeiroNome, sobrenome: p.sobrenome, nome: p.nome,
    orderNumber: S.reserva.orderNumber, produto: S.reserva.produto, horario: S.reserva.horario,
    passageiro: String(p.indice + 1), sessao: p.sessaoForm, idioma: S.idioma,
  };
  const url = new URL(jf.url);
  for (const [campo, chave] of Object.entries(jf.prefill || {})) if (dados[chave]) url.searchParams.set(campo, dados[chave]);
  if (jf.paramIdioma) url.searchParams.set(jf.paramIdioma, IDIOMA_JOTFORM[S.idioma]);
  $('#iframe-form').src = url.toString();
  pollForm = setInterval(() => conferirForm(false), 4000);
};
aoSair.formulario = () => { clearInterval(pollForm); $('#iframe-form').src = 'about:blank'; };

async function conferirForm(avisar) {
  const p = S.atual;
  if (!p?.sessaoForm || p.formOk) return;
  try {
    const d = await api('jotform-status', { sessao: p.sessaoForm });
    if (d.enviado) return formRecebido();
    if (avisar) $('#form-status').textContent = t('formNaoRecebido');
  } catch (e) { if (avisar) $('#form-status').textContent = t('erroDica'); }
}
function formRecebido() {
  if (telaAtual !== 'formulario' || S.atual.formOk) return;
  S.atual.formOk = true;
  $('#form-status').textContent = t('formRecebido');
  clearInterval(pollForm);
  setTimeout(() => ir('pesagem'), 900);
}
$('#btn-ja-enviei').addEventListener('click', () => conferirForm(true));
// página de agradecimento do Jotform (redirecionamento para /jotform-ok.html) avisa na hora
window.addEventListener('message', (e) => {
  if (e.origin === location.origin && e.data?.tipo === 'jotform-enviado') conferirForm(false);
});
$('#demo-aceite').addEventListener('change', (e) => { $('#demo-confirmar').disabled = !e.target.checked; });
$('#demo-confirmar').addEventListener('click', formRecebido);

// ── 6. pesagem ──────────────────────────────────────────────────────────────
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
  $('#peso-pax').textContent = nomePax(p);
  $('#peso-aviso').hidden = true;
  $('#btn-pesar-de-novo').hidden = true;
  $('#simulador').hidden = cfg.modo !== 'simulador';
  $('#anel').className = 'anel';
  $('#peso-valor').textContent = '';
  estab.limpar();
  capturando = true;
  // se ainda tem alguém na balança (passageiro anterior), espera esvaziar
  precisaZerar = (balanca?.ultima?.kg ?? 0) >= estab.minimoKg && Date.now() - (balanca?.ultima?.em ?? 0) < 3000;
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
  // estável → registra
  registrarPeso(r.kg, false);
}

function registrarPeso(kg, manual) {
  const p = S.atual;
  capturando = false;
  clearTimeout(timerLimite);
  p.peso = kg; p.manual = manual;
  $('#anel').className = 'anel ok';
  $('#peso-icone').textContent = '✓';
  $('#peso-msg').textContent = t('pesoOk');
  $('#peso-aviso').hidden = true;
  setTimeout(() => { $('#peso-icone').textContent = '⚖️'; if (telaAtual === 'pesagem') proximoOuConcluir(); }, 1500);
}

// Depois de cada pesagem: chama o próximo passageiro que já fez o formulário pelo celular;
// quem ainda não fez o formulário aparece na lista de passageiros.
function proximoOuConcluir() {
  const doCelular = S.pax.find((p) => !p.feito && p.formCelular && p.peso == null);
  if (doCelular) { S.atual = doCelular; return ir('pesagem'); }
  if (S.pax.some((p) => !p.feito && !paxPronto(p))) return ir('passageiros');
  concluir();
}

function balancaFalhou() {
  if (telaAtual !== 'pesagem' || !capturando) return;
  $('#peso-aviso').textContent = `${t('balancaOff')} ${t('chamarAtendente')}`;
  $('#peso-aviso').hidden = false;
  $('#btn-pesar-de-novo').hidden = cfg.modo === 'nenhuma';
}
$('#btn-pesar-de-novo').addEventListener('click', () => { if (balanca?.status !== 'ok') iniciarBalanca(); aoEntrar.pesagem(); });
$$('#simulador button').forEach((b) => b.addEventListener('click', () => balanca?.simular(Number(b.dataset.kg))));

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

// ── 7. conclusão ────────────────────────────────────────────────────────────
async function concluir() {
  const prontos = S.pax.filter(paxPronto);
  if (!prontos.length) return ir('passageiros');
  $('#processando-msg').textContent = t('finalizando');
  ir('processando');
  try {
    const d = await api('checkin', {
      orderNumber: S.reserva.orderNumber,
      item: S.reserva.item,
      pin: prontos.some((p) => p.manual) ? S.pinManual : undefined,
      passageiros: prontos.map((p) => ({ indice: p.indice, nome: p.nome || t('passageiro', p.indice + 1), peso: p.peso, manual: p.manual, sessaoForm: p.sessaoForm })),
    });
    prontos.forEach((p, i) => { p.feito = true; p.aeronaveNome = d.passageiros[i]?.aeronaveNome; });
    mostrarConclusao(d);
  } catch (e) {
    if (e.codigo === 'FORM') { const p = prontos[0]; p.formOk = false; return ir('passageiros'); }
    erro(e);
  }
}

function mostrarConclusao(d) {
  $('#conc-voo').textContent = `${d.produto} · ${t('voo')} ${t('as')} ${d.horario}`;
  $('#conc-pax').innerHTML = d.passageiros.map((p) => `
    <div class="linha-pax ${p.pendente ? 'pend' : ''}"><strong>${esc(p.nome)}</strong>
      <span>${p.pendente ? `${esc(t('procureBalcao'))} — ${esc(t('motivo_' + p.motivo))}` : `${esc(t('aeronave'))}: ${esc(p.aeronaveNome)}`}</span></div>`).join('');
  const conteudo = `VRCHECKIN|${d.orderNumber}|${S.reserva.item}`;
  let svg = '';
  try { const qr = window.qrcode(0, 'M'); qr.addData(conteudo); qr.make(); svg = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch {}
  $('#conc-qr').innerHTML = svg;
  $('#recibo').innerHTML = `
    <div class="r-marca">VERTICAL RIO</div><div>Check-in · ${new Date().toLocaleString('pt-BR')}</div><hr>
    <div><b>${esc(d.produto)}</b></div><div>${esc(t('voo'))} ${esc(t('as'))} ${esc(d.horario)} · ${esc(d.orderNumber)}</div><hr>
    ${d.passageiros.map((p) => `<div>${esc(p.nome)}<br>&nbsp;&nbsp;${p.pendente ? esc(t('procureBalcao')) : `${esc(t('aeronave'))}: ${esc(p.aeronaveNome)}`}</div>`).join('')}
    <hr><div class="r-qr">${svg}</div><div>${esc(t('mostreQr'))}</div>`;
  ir('concluido');
  if (cfg.imprimir) setTimeout(() => window.print(), 400);
}
$('#btn-imprimir').addEventListener('click', () => window.print());

// ── configuração do aparelho ────────────────────────────────────────────────
aoEntrar.config = () => {
  const f = $('#form-config');
  for (const el of f.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') el.checked = Boolean(cfg[el.name]); else el.value = cfg[el.name] ?? '';
  }
  $('#btn-porta').disabled = !Balanca.suportaSerial();
  $('#config-msg').textContent = Balanca.suportaSerial() ? '' : 'Este navegador não tem Web Serial: use Chrome ou Edge, ou o modo "Ponte local".';
};
$('#form-config').addEventListener('submit', (e) => {
  e.preventDefault();
  for (const el of e.target.elements) {
    if (!el.name) continue;
    cfg[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
  }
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
