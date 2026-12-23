// Totem de check-in.
// Sem reservas (modo.js, padrão atual): dados do passageiro com selfie → QR code; o aparelho que lê o QR (/passageiro#balanca=…)
// abre direto na balança → pulseira, uma pessoa por vez.
// Com reservas: (1) uma chave de busca — código da reserva, telefone, passaporte ou nome e sobrenome (o QR code do
// celular/voucher é opcional); (2) aparecem as pessoas da reserva e o cliente confirma se são elas;
// (3) cada pessoa tira uma selfie (aparece só para a equipe) e sobe na balança: a câmera apontada para o visor lê os números e, quando o peso estabiliza,
// passa para a próxima (a câmera da balança não grava nada); (4) com todos pesados, conclui o check-in e imprime uma pulseira por pessoa.
// O termo de responsabilidade é feito no celular; quem chega sem ele fica com "termo pendente".
import { TEXTOS } from './i18n.js?v=202612231757';
import { Balanca, Estabilizador, CFG_PADRAO, MODELOS, AREA_BUSCA } from './balanca.js?v=202612231757';
import { cantosValidos } from './visor.js?v=202612231757';
import { montarFormulario } from './formulario.js?v=202612231757';
import { USAR_RESERVAS } from './modo.js?v=202612231757';
import { criarAndamento } from './andamento.js?v=202612231757';
import { abrirCameraSelfie, tirarFoto, umaCameraPorVez } from './selfie.js?v=202612231757';

// ── configuração do aparelho (localStorage) ─────────────────────────────────
const CFG_TOTEM = {
  chave: '', inatividadeSeg: 45, pesagemLimiteSeg: 30, mostrarPeso: false, lerQr: false,
  mostrarVisor: true, selfie: true, selfieCameraId: '',
  imprimir: true, pulseiraLargura: 25, pulseiraComprimento: 254, pulseiraInicio: 40,
  ...CFG_PADRAO,
};
const cfg = { ...CFG_TOTEM, ...JSON.parse(localStorage.getItem('totemCfg') || '{}') };
// configuração salva antes da detecção automática de cor (visor azul): passa para automática
if (cfg.visorVersao !== 2) { cfg.visorCor = 'auto'; cfg.visorVersao = 2; }
const salvarCfg = () => localStorage.setItem('totemCfg', JSON.stringify(cfg));

// ── estado da sessão (apagado a cada reinício, por privacidade) ─────────────
let S;
const LEITOR = /\/balanca$/.test(location.pathname); // aparelho ao lado da balança: só lê o QR code e pesa
const novaSessao = () => ({ idioma: 'pt', termo: '', resultados: [], escolhida: null, reserva: null, pax: [], atual: null, pinManual: null });
S = novaSessao();
let servidor = { demo: false, nuvem: /\.netlify\.app$/.test(location.hostname), previa: /\.github\.io$/.test(location.hostname) };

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

// a equipe vê ao vivo quem está no totem e em que etapa
const andamento = criarAndamento(api);
function avisarEquipe() {
  const etapa = { pessoas: 'confirmando', form: 'dados', qr: 'qr', selfie: 'selfie', pesagem: 'pesagem', concluido: 'fim' }[telaAtual];
  if (telaAtual === 'processando') return; // entre duas etapas: mantém a última
  if (telaAtual === 'form' && semReserva() && !S.mexeu) return andamento(null); // formulário em branco: ninguém começou ainda
  const r = telaAtual === 'pessoas' ? S.resultados[S.escolhida] : S.reserva;
  andamento(etapa && r ? { etapa, orderNumber: r.orderNumber, item: r.item, indice: telaAtual === 'pessoas' ? null : S.atual?.indice ?? null, ...(r.semReserva ? { nome: S.atual?.nome || '' } : {}) } : null);
}

// ── navegação ───────────────────────────────────────────────────────────────
let telaAtual = 'inicio';
const aoEntrar = {};
const aoSair = {};
function ir(tela) {
  if (tela === 'inicio' && !USAR_RESERVAS) return LEITOR ? ir('leitor') : comecarSemReserva();
  if (aoSair[telaAtual]) aoSair[telaAtual]();
  $$('.tela').forEach((s) => s.classList.toggle('ativa', s.dataset.tela === tela));
  telaAtual = tela;
  traduzir();
  cameraDaBalanca(tela);
  if (aoEntrar[tela]) aoEntrar[tela]();
  avisarEquipe();
  reiniciarInatividade();
}

function reiniciarTudo() {
  fecharModais();
  S = novaSessao(); marcarEndereco('');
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
  if (telaAtual === 'leitor') return 0;
  if (telaAtual === 'concluido') return LEITOR ? 12 : 30; // libera logo para o próximo
  if (telaAtual === 'qr') return noCelular() ? 0 : 180; // no celular da pessoa o QR fica; num aparelho compartilhado, sai
  if (['pesagem', 'selfie'].includes(telaAtual)) return Math.max(cfg.inatividadeSeg, 90);
  if (telaAtual === 'form' && semReserva() && !S.mexeu) return 0; // em branco é a tela de espera
  if (telaAtual === 'form') return Math.max(cfg.inatividadeSeg, 150); // ler o termo leva tempo
  return cfg.inatividadeSeg;
}
function reiniciarInatividade() {
  clearTimeout(timerInat);
  const seg = Number(limiteInatividade());
  if (!seg || (telaAtual === 'pesagem' && balancaRemota() && !LEITOR)) return; // esperando a vez na balança, sem tocar na tela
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
$$('.btn-idioma').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.idioma === S.idioma) return;
  S.idioma = b.dataset.idioma; pintarIdioma(); traduzir(); montarTecladoBusca();
  if (telaAtual === 'form') { S.digitados = formulario.digitados(); S.mexeu = true; ir('form'); }
}));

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
// No smartphone, quem abre é o teclado do próprio aparelho; no tablet do totem continua o da tela.
// Mede a tela e a largura, nunca a altura da janela: ela encolhe quando o teclado abre.
const noCelular = () => Math.min(screen.width, screen.height) < 600 || innerWidth <= 620;
const marcarCelular = () => document.documentElement.classList.toggle('celular', noCelular());
marcarCelular(); window.addEventListener('resize', marcarCelular);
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
  const e = $('#entrada-busca'); if (e.value.toUpperCase() !== S.termo) e.value = S.termo;
  $('#btn-buscar').disabled = S.termo.replace(/\s/g, '').length < 3;
}
// teclado físico também funciona (sem abrir o teclado do Windows)
document.addEventListener('keydown', (e) => {
  if (telaAtual !== 'inicio' || !$('#modal-pin').hidden || e.target.matches?.('input')) return;
  if (e.key === 'Enter') return !$('#btn-buscar').disabled && buscar();
  if (e.key === 'Backspace') return teclaBusca('APAGAR');
  if (e.key.length === 1 && /[\p{L}\p{N} +'-]/u.test(e.key)) teclaBusca(e.key);
});
$('#btn-buscar').addEventListener('click', () => buscar());
$('#entrada-busca').addEventListener('input', (e) => { S.termo = e.target.value.toUpperCase(); $('#aviso-busca').hidden = true; pintarBusca(); reiniciarInatividade(); });
$('#busca-celular').addEventListener('submit', (e) => { e.preventDefault(); if ($('#btn-buscar').disabled) return; $('#entrada-busca').blur(); buscar(); });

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

// câmera do QR code (opcional, na tela inicial). No modo câmera a webcam fica no visor da balança e o QR é desligado.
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
  stream = await navigator.mediaDevices.getUserMedia({ video: tam, audio: false });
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
  const qr = cfg.lerQr && cfg.modo !== 'camera';
  $('#area-qr').hidden = !qr;
  if (qr) ligarCamera().then((ok) => ok && lerQr());
};
aoSair.inicio = () => { clearTimeout(timerScan); fecharCamera(); };
$$('#demo-qr button').forEach((b) => b.addEventListener('click', async () => {
  try { const d = await api('demo-qr', { orderNumber: b.dataset.order }); qrLido(d.token); } catch (e) { erro(e); }
}));
// cantinho escondido (segurar 3 s) → configuração, com PIN
let toqueCanto;
// logo: toque rápido volta à página inicial (hub); segurar 3 s abre a configuração
let segurou = false;
$$('.canto-config').forEach((canto) => {
canto.addEventListener('click', (e) => { if (segurou) e.preventDefault(); });
canto.addEventListener('contextmenu', (e) => e.preventDefault());
canto.addEventListener('pointerdown', () => { segurou = false; toqueCanto = setTimeout(() => { segurou = true; pedirPin(t('pinTitulo')).then((ok) => ok && ir('config')); }, 3000); });
['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => canto.addEventListener(ev, () => clearTimeout(toqueCanto)));
});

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
      ${p.formOk ? `<span class="chip ok">✓ ${esc(t('formRecebido'))}</span>` : ''}
    </div>`).join('');
  $('#pessoas-depois').textContent = t(temFormulario() ? 'proximoPassoDados' : 'proximoPasso');
};

// dados de quem não preencheu no celular: primeira etapa de cada pessoa
const semReserva = () => Boolean(S.reserva?.semReserva);
const temFormulario = () => Boolean(semReserva() || servidor.demo || servidor.jotform?.ativo);
let formulario;
/** Uma pessoa por vez, sem procurar reserva: o código identifica o check-in no painel e na pulseira. */
function comecarSemReserva() {
  const letras = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I e O, para ninguém confundir com 1 e 0
  const codigo = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => letras[b % letras.length]).join('');
  iniciarPesagem({ orderNumber: `SR-${codigo}`, item: 0, produto: '', horario: '', semReserva: true, passageiros: [{ indice: 0, primeiroNome: '', sobrenome: '', formOk: false, feito: false }] });
}
$('#formulario').addEventListener('input', () => { if (!S.mexeu) { S.mexeu = true; $('#formulario').classList.remove('em-branco'); avisarEquipe(); reiniciarInatividade(); } });
aoEntrar.form = () => {
  const livre = semReserva(); $('#form-topo').hidden = !livre; pintarIdioma();
  $('#formulario').classList.toggle('em-branco', livre && !S.mexeu); // primeira tela do passageiro: não há para onde voltar
  const sessao = S, r = S.reserva, p = S.atual, fila = S.pax.filter((x) => !x.feito);
  formulario = montarFormulario($('#formulario'), {
    idioma: S.idioma, pax: p, totem: true, valores: S.digitados, titulo: livre ? '' : `${t('progresso', fila.indexOf(p) + 1, fila.length)} · ${nomePax(p)}`,
    async aoSair() { if (await confirmar(t('cancelarPesagem'))) reiniciarTudo(); },
    aoAusente: livre ? undefined : marcarAusente,
    aoAvancar(d) { if (livre) { p.nome = `${d.primeiroNome} ${d.sobrenome}`.trim(); avisarEquipe(); } }, // a equipe já vê o nome
    aoPular: livre ? undefined : () => { p.formDepois = true; proximoOuConcluir(); }, // o envio falhou: assina no balcão (termo pendente)
    evitarCamera: () => (cfg.modo === 'camera' ? balanca?.stream?.getVideoTracks()[0]?.getSettings().deviceId : ''),
    async enviar(dados) {
      const d = await api('totem-form', { orderNumber: r.orderNumber, item: r.item, indice: p.indice, dados });
      if (S !== sessao || telaAtual !== 'form') return; // voltou ao início enquanto enviava
      const n = d.reserva.passageiros[p.indice];
      p.primeiroNome = n.primeiroNome; p.sobrenome = n.sobrenome; p.nome = `${n.primeiroNome} ${n.sobrenome}`.trim();
      p.formOk = true; p.foto = dados.foto; p.selfieOk = Boolean(dados.foto); // a foto do formulário é a selfie: segue direto para a balança
      if (livre && d.acesso && !S.peloQr) { S.acesso = d.acesso; return ir('qr'); }
      proximoOuConcluir();
    },
  });
};
aoSair.form = () => { formulario?.fechar(); formulario = null; };
$('#btn-pessoas-sim').addEventListener('click', () => iniciarPesagem(S.resultados[S.escolhida]));
$('#btn-pessoas-nao').addEventListener('click', () => { $('#nada-titulo').textContent = t('naoSaoTitulo'); ir('nada'); });

// ── 2c. QR code da pesagem ──────────────────────────────────────────────────
// #balanca=<código> abre a pesagem; #qr=<código> mostra de novo o QR se o celular recarregar a página.
const ENDERECO_QR = /^#(balanca|qr)=([\w.~-]{10,300})(?:&i=(pt|en|es))?$/;
const marcarEndereco = (h) => history.replaceState(null, '', location.pathname + (h ? `#${h}` : ''));
aoEntrar.qr = () => {
  marcarEndereco(`qr=${S.acesso}&i=${S.idioma}`);
  $('#qr-nome').textContent = S.pax[0].nome;
  const q = window.qrcode(0, 'M'); q.addData(`${location.origin}${location.pathname}#balanca=${S.acesso}&i=${S.idioma}`); q.make();
  $('#qr-pesar').innerHTML = q.createSvgTag({ cellSize: 6, margin: 4, scalable: true });
  $('#qr-pesar').setAttribute('aria-label', t('qrProntoMsg'));
};
// guarda a imagem no aparelho: no celular abre o menu de compartilhar (Fotos, WhatsApp, e-mail); no resto, baixa
$('#btn-qr-salvar').addEventListener('click', async () => {
  const q = window.qrcode(0, 'M'); q.addData(`${location.origin}${location.pathname}#balanca=${S.acesso}&i=${S.idioma}`); q.make();
  const n = q.getModuleCount(), p = 12, m = 4, lado = (n + m * 2) * p, c = Object.assign(document.createElement('canvas'), { width: lado, height: lado + 50 }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + m) * p, (y + m) * p, p, p);
  g.font = '700 30px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(S.pax[0].nome, lado / 2, lado + 15, lado - 40);
  const arq = new File([await new Promise((ok) => c.toBlob(ok, 'image/png'))], 'qr-code-vertical-rio.png', { type: 'image/png' });
  if (noCelular() && navigator.canShare?.({ files: [arq] })) { try { return await navigator.share({ files: [arq] }); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(arq), download: arq.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
});
$('#btn-qr-aqui').addEventListener('click', () => proximoOuConcluir());
$('#btn-qr-outro').addEventListener('click', async () => { if (await confirmar(t('qrOutroConfirma'))) reiniciarTudo(); });
async function abrirDoEndereco(tipo, codigo, idioma) {
  if (idioma) S.idioma = idioma;
  S.peloQr = tipo === 'balanca';
  $('#processando-msg').textContent = t('lendoQr'); ir('processando');
  await carregarServidor();
  if (telaAtual === 'config') return; // falta a chave do aparelho
  try {
    const r = await api('totem-qr', { token: codigo });
    if (tipo === 'balanca' || !r.passageiros[0]?.formOk || r.passageiros[0].feito) return iniciarPesagem(r);
    S.acesso = codigo; S.reserva = r; S.pax = r.passageiros.map((p) => ({ ...p, nome: `${p.primeiroNome} ${p.sobrenome}`.trim(), peso: null, foto: '', selfieOk: true })); S.atual = S.pax[0];
    ir('qr');
  } catch (e) {
    if (![400, 401, 404, 409].includes(e.status)) return erro(e);
    ir('nada'); $('#nada-titulo').textContent = t(e.codigo === 'DATA' ? 'qrOutroDia' : 'qrInvalido'); // depois de ir(), que repõe o texto padrão
  }
}

// ── 2d. leitor da balança: câmera sempre ligada; o QR certo abre a pesagem e, no fim, volta para cá ──
let leitorStream, leitorTimer, leitorVez = 0, leitorVisto = { codigo: '', ate: 0 }, telaAcesa;
function avisoLeitor(msg, seg) {
  const el = $('#leitor-msg'); el.textContent = msg; el.hidden = !msg;
  if (seg) setTimeout(() => { if (el.textContent === msg) el.hidden = true; }, seg * 1000);
}
function fecharLeitor() { leitorVez += 1; clearTimeout(leitorTimer); leitorStream?.getTracks().forEach((x) => x.stop()); leitorStream = null; $('#leitor-video').srcObject = null; }
async function abrirLeitor() {
  fecharLeitor(); const vez = leitorVez, id = localStorage.getItem('leitorCamera'), tam = { width: { ideal: 1280 }, height: { ideal: 720 } };
  try {
    // a da frente: a pessoa mostra o celular para a tela
    const s = await navigator.mediaDevices.getUserMedia({ video: id ? { ...tam, deviceId: { exact: id } } : { ...tam, facingMode: 'user' } })
      .catch((e) => { if (!id || e.name === 'NotAllowedError') throw e; localStorage.removeItem('leitorCamera'); return navigator.mediaDevices.getUserMedia({ video: tam }); });
    if (vez !== leitorVez) return s.getTracks().forEach((x) => x.stop());
    leitorStream = s; s.getVideoTracks()[0].onended = () => { if (vez === leitorVez) abrirLeitor(); };
    const v = $('#leitor-video'); v.srcObject = s; await v.play().catch(() => {});
    v.style.transform = s.getVideoTracks()[0].getSettings().facingMode === 'environment' ? 'none' : '';
    $('#btn-leitor-camera').hidden = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').length < 2;
    avisoLeitor(''); procurarQr(vez);
  } catch (e) {
    console.warn('leitor', e); if (vez !== leitorVez) return;
    avisoLeitor('A câmera não abriu. Permita o uso da câmera neste navegador.'); leitorTimer = setTimeout(abrirLeitor, 5000);
  }
}
function procurarQr(vez) {
  if (vez !== leitorVez) return;
  const v = $('#leitor-video');
  if (v.videoWidth && window.jsQR) {
    const w = Math.min(900, v.videoWidth), h = Math.round((v.videoHeight * w) / v.videoWidth); quadro.width = w; quadro.height = h; ctx.drawImage(v, 0, 0, w, h);
    const txt = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data?.trim();
    if (txt && !(txt === leitorVisto.codigo && Date.now() < leitorVisto.ate)) return void qrNoLeitor(txt, vez);
  }
  leitorTimer = setTimeout(() => procurarQr(vez), 150);
}
async function qrNoLeitor(txt, vez) {
  const m = ENDERECO_QR.exec(txt.slice(Math.max(0, txt.indexOf('#')))), espera = (seg) => { leitorVisto = { codigo: txt, ate: Date.now() + seg * 1000 }; };
  const recusar = (k) => { espera(5); avisoLeitor(t(k), 5); procurarQr(vez); };
  espera(5);
  if (m?.[3]) S.idioma = m[3];
  if (m?.[1] !== 'balanca') return recusar('qrInvalido');
  try {
    const r = await api('totem-qr', { token: m[2] }), p = r.passageiros[0];
    if (vez !== leitorVez) return;
    if (p.feito) return recusar('qrJaPesou');
    if (!p.formOk) return recusar('qrSemDados');
    S.peloQr = true; iniciarPesagem(r);
  } catch (e) { if (vez === leitorVez) recusar(e.codigo === 'DATA' ? 'qrOutroDia' : [400, 401, 404].includes(e.status) ? 'qrInvalido' : 'erroDica'); }
}
aoEntrar.leitor = () => { leitorVisto.ate = Math.max(leitorVisto.ate, Date.now() + 4000); abrirLeitor(); manterAcesa(); }; // 4 s: quem cancelou ainda está com o celular na frente
aoSair.leitor = fecharLeitor;
async function manterAcesa() { try { if (!telaAcesa || telaAcesa.released) telaAcesa = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (LEITOR && !document.hidden) { manterAcesa(); if (telaAtual === 'leitor' && !leitorStream?.active) abrirLeitor(); } });
$('#btn-leitor-camera').addEventListener('click', async () => {
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'), atual = leitorStream?.getVideoTracks()[0]?.getSettings().deviceId;
  localStorage.setItem('leitorCamera', cams[(cams.findIndex((c) => c.deviceId === atual) + 1) % cams.length].deviceId); abrirLeitor();
});

// ── 3. pesagem de todos os passageiros, um por vez ──────────────────────────
const nomePax = (p) => p.nome || t('passageiro', p.indice + 1);
const naFila = (p) => !p.feito && !p.ausente;

function iniciarPesagem(r) {
  S.reserva = r;
  S.pax = r.passageiros.map((p) => ({ ...p, nome: `${p.primeiroNome} ${p.sobrenome}`.trim(), peso: null, manual: false, ausente: false, foto: '', selfieOk: Boolean(r.semReserva && p.formOk) })); // sem reserva, a selfie já foi junto com os dados
  if (!S.pax.some(naFila)) {
    $('#nada-titulo').textContent = t('jaFeito');
    return ir('nada');
  }
  proximoOuConcluir();
}

function proximoOuConcluir() {
  const proximo = S.pax.find((p) => naFila(p) && p.peso == null);
  // fluxo direto de cada pessoa: dados → selfie → pesagem
  if (proximo) { S.atual = proximo; return ir(temFormulario() && !proximo.formOk && !proximo.formDepois ? 'form' : cfg.selfie && !proximo.selfieOk ? 'selfie' : 'pesagem'); }
  concluir();
}

// ── 3a. selfie ──────────────────────────────────────────────────────────────
// Fica na memória até o check-in e segue para a ficha da equipe. Sem reconhecimento facial.
let selfieStream, timerSelfie;
const naSelfie = (p) => telaAtual === 'selfie' && S.atual === p;
function pintarSelfie(estado) { // 'abrindo' | 'pronta' | 'contando' | 'foto' | 'erro'
  const q = $('#selfie-quadro'); q.dataset.estado = estado;
  $('#selfie-video').hidden = !['pronta', 'contando'].includes(estado);
  $('#selfie-foto').hidden = estado !== 'foto';
  if (estado === 'foto') $('#selfie-foto').src = S.atual.foto; else $('#selfie-foto').removeAttribute('src');
  $('#selfie-conta').hidden = estado !== 'contando';
  $('#selfie-msg').textContent = t({ abrindo: 'selfieAbrindo', pronta: 'selfieInstr', contando: 'selfieOlhe', foto: 'selfieBoa', erro: 'selfieSemCamera' }[estado]);
  $('#btn-selfie').textContent = t({ foto: 'selfieUsar', erro: 'selfieSem' }[estado] || 'selfieTirar');
  $('#btn-selfie').disabled = estado === 'abrindo' || estado === 'contando';
  $('#btn-selfie-outra').textContent = t(estado === 'erro' ? 'tentarDeNovo' : 'selfieOutra');
  $('#btn-selfie-outra').hidden = !['foto', 'erro'].includes(estado);
}
function desligarSelfie() { clearInterval(timerSelfie); selfieStream?.getTracks().forEach((x) => x.stop()); selfieStream = null; $('#selfie-video').srcObject = null; }
async function ligarSelfie() {
  const p = S.atual;
  desligarSelfie(); pintarSelfie('abrindo');
  try {
    const faixa = cfg.modo === 'camera' ? balanca?.stream?.getVideoTracks()[0] : undefined;
    const s = await abrirCameraSelfie(cfg.selfieCameraId, faixa);
    if (!naSelfie(p) || selfieStream) return s.getTracks().forEach((x) => x.stop());
    selfieStream = s;
    const v = $('#selfie-video'); v.srcObject = s; await v.play().catch(() => {});
    s.getVideoTracks()[0].onended = () => { if (naSelfie(p) && !p.foto) { desligarSelfie(); pintarSelfie('erro'); } };
    if (naSelfie(p)) pintarSelfie('pronta');
  } catch (e) { console.warn('selfie', e); if (naSelfie(p)) pintarSelfie('erro'); }
}
aoEntrar.selfie = () => {
  const p = S.atual, fila = S.pax.filter((x) => !x.feito);
  $$('.btn-ausente').forEach((b) => { b.hidden = semReserva(); });
  $('#selfie-progresso').textContent = semReserva() ? '' : t('progresso', fila.indexOf(p) + 1, fila.length);
  $('#selfie-pax').textContent = nomePax(p);
  if (p.foto) pintarSelfie('foto'); else ligarSelfie();
};
aoSair.selfie = () => {
  desligarSelfie(); $('#selfie-foto').removeAttribute('src');
};
$('#btn-selfie').addEventListener('click', () => {
  const p = S.atual, estado = $('#selfie-quadro').dataset.estado;
  if (estado === 'foto' || estado === 'erro') { p.selfieOk = true; return ir('pesagem'); }
  if (estado !== 'pronta') return;
  let n = 3; $('#selfie-conta').textContent = n; pintarSelfie('contando');
  timerSelfie = setInterval(() => {
    n -= 1; if (n > 0) { $('#selfie-conta').textContent = n; return; }
    clearInterval(timerSelfie);
    const v = $('#selfie-video');
    if (!v.videoWidth) { desligarSelfie(); return pintarSelfie('erro'); }
    p.foto = tirarFoto(v); desligarSelfie(); pintarSelfie('foto');
  }, 1000);
});
$('#btn-selfie-outra').addEventListener('click', () => { S.atual.foto = ''; ligarSelfie(); });
// Vai depois do check-in, sem segurar a pulseira; se a rede falhar, tenta mais duas vezes.
async function enviarSelfies(reserva, lista) {
  for (const p of lista) for (let i = 0; i < 3; i++) {
    try { await api('foto', { orderNumber: reserva.orderNumber, item: reserva.item, indice: p.indice, foto: p.foto }); break; } catch (e) { console.warn('selfie não enviada', e.message); await new Promise((ok) => setTimeout(ok, 2000 * (i + 1))); }
  }
}

let balanca, balancaLigada = false;
/** Celular ligado ao computador da balança: quem lê o visor é a câmera de lá (painel da equipe). O celular nunca abre a própria câmera para isso: manda ir à balança e mostra o andamento. */
const balancaRemota = () => servidor.nuvem || ((S.peloQr || LEITOR) && servidor.previa) || (cfg.modo === 'camera' && noCelular());
const PASSOS_PESO = ['passoCamera', 'passoSubiu', 'passoMedindo', 'passoPronto'];
/** n = quantos passos já terminaram; o seguinte é o atual (−1: a câmera da balança não respondeu) */
function pintarPassos(n) {
  $('#etapas-peso').innerHTML = PASSOS_PESO.map((k, i) => `<li class="${i < n ? 'ok' : i === n ? 'atual' : ''}"${i === n ? ' aria-current="step"' : ''}><i>${i < n ? '✓' : i + 1}</i>${esc(t(k))}</li>`).join('');
}
async function esperarPeso(p) {
  const vale = () => telaAtual === 'pesagem' && S.atual === p && capturando;
  let falhas = 0, novo = true;
  if (!servidor.estacao && !servidor.nuvem) { $('#peso-msg').textContent = ''; $('#peso-aviso').textContent = t('semEstacao'); $('#peso-aviso').hidden = false; return pintarPassos(-1); }
  while (vale()) {
    try {
      const d = await api('pesar', { orderNumber: S.reserva.orderNumber, item: S.reserva.item, indice: p.indice, nome: nomePax(p), novo });
      if (!vale()) return;
      novo = false; falhas = 0;
      const kg = d.estado === 'peso' ? d.kg : d.estado === 'medindo' ? d.aoVivo : null;
      $('#peso-valor').textContent = kg != null ? `${kg} kg` : '';
      if (d.estado === 'peso') { pintarPassos(4); return registrarPeso(d.kg, false); }
      if (d.ligada) $('#peso-aviso').hidden = true; else balancaFalhou();
      if (semReserva()) $('#peso-titulo').textContent = t(d.estado === 'fila' ? 'filaTitulo' : 'dirijaSe');
      pintarPassos(!d.ligada ? 0 : d.estado === 'peso' ? 4 : d.estado === 'medindo' ? 2 : 1);
      $('#anel').className = d.estado !== 'medindo' ? 'anel' : d.progresso > 0.15 ? 'anel firme' : 'anel medindo';
      $('#anel').style.setProperty('--p', `${Math.round((d.progresso || 0) * 100)}%`);
      $('#peso-msg').textContent = t({ medindo: 'estabilizando', descer: 'pesagemDescer', fila: 'filaBalanca' }[d.estado] || 'podePesarMsg');
    } catch { if (++falhas > 3 && vale()) balancaFalhou(); }
    await new Promise((ok) => setTimeout(ok, servidor.nuvem ? 1000 : 400));
  }
}
/** Celular e tablet só abrem uma câmera por vez: neles a da balança liga na pesagem e solta a câmera para a foto. */
function cameraDaBalanca(tela) {
  const quer = balancaRemota() ? tela === 'config' : cfg.modo !== 'camera' || !umaCameraPorVez() || tela === 'pesagem' || tela === 'config';
  if (quer && !balancaLigada) iniciarBalanca();
  else if (!quer && balancaLigada) { balancaLigada = false; balanca.parar(); balanca.status = 'desligada'; }
}
const estab = new Estabilizador();
let precisaZerar = false, timerLimite, capturando = false;

// Sem marcação feita, o totem procura os números sozinho na área grande. Estes cantos só abrem a marcação manual.
const CANTOS_INICIAIS = [[0.25, 0.35], [0.75, 0.35], [0.75, 0.65], [0.25, 0.65]];
const visorMarcado = () => cantosValidos(cfg.visorCantos);

function iniciarBalanca(extra = {}) {
  balanca?.parar();
  balancaLigada = true;
  balanca = new Balanca({ ...cfg, cameraTraseira: noCelular(), ...extra }); // no celular, a de trás aponta para o visor
  balanca.addEventListener('quadro', (e) => aoVerVisor(e.detail));
  balanca.addEventListener('subiu', (e) => { // o visor ficou azul: alguém subiu
    if (telaAtual !== 'pesagem' || !capturando || precisaZerar) return;
    estab.subiu(e.detail.em);
    $('#anel').className = 'anel medindo'; $('#peso-msg').textContent = t('estabilizando');
  });
  balanca.addEventListener('leitura', (e) => aoLer(e.detail));
  balanca.addEventListener('bruta', (e) => {
    if (telaAtual !== 'config') return;
    const vis = e.detail.replace(/[\x00-\x1f]/g, (c) => `<${c.charCodeAt(0).toString(16).padStart(2, '0')}>`);
    $('#leitura-bruta').textContent = `linha recebida: ${vis}`;
  });
  balanca.addEventListener('status', (e) => {
    const d = e.detail;
    if (telaAtual === 'config') $('#leitura-teste').textContent = `status: ${d.status} ${d.detalhe || ''}`;
    if (telaAtual === 'pesagem') { avisoVisor(); if (d.status === 'erro') balancaFalhou(); }
  });
  balanca.iniciar();
}

aoEntrar.pesagem = () => {
  const p = S.atual;
  const fila = S.pax.filter((x) => !x.feito);
  $$('.btn-ausente').forEach((b) => { b.hidden = semReserva(); });
  $('#peso-progresso').textContent = semReserva() ? '' : t('progresso', fila.indexOf(p) + 1, fila.length);
  $('#peso-pontos').innerHTML = fila.map((x) => `<i class="${x === p ? 'atual' : x.peso != null ? 'ok' : x.ausente ? 'pulado' : ''}"></i>`).join('');
  $('#peso-pax').textContent = nomePax(p);
  if (semReserva()) { $('#peso-progresso').textContent = nomePax(p); $('#peso-titulo').textContent = t(balancaRemota() ? 'dirijaSe' : 'podePesar'); $('#peso-pax').textContent = ''; }
  $('#peso-aviso').hidden = true;
  $('#btn-pesar-de-novo').hidden = true;
  $('#simulador').hidden = cfg.modo !== 'simulador'; // só quando escolhido na configuração (teste sem balança)
  $('#anel').className = 'anel';
  $('#peso-icone').textContent = '⚖️';
  $('#peso-valor').textContent = '';
  $('#visor-pax').hidden = balancaRemota() || !(cfg.modo === 'camera' && (cfg.mostrarVisor || !visorMarcado()));
  avisoVisor();
  estab.limpar();
  capturando = true;
  // se ainda tem alguém na balança (passageiro anterior), espera esvaziar
  // na câmera, uma leitura duvidosa não prova que a balança esvaziou: só libera depois de ler zero
  precisaZerar = S.esvaziou ? false : cfg.modo === 'camera' ? S.pax.some((x) => x.peso != null && !x.manual) : S.pax.some((x) => x.peso != null) && (balanca?.ultima?.kg ?? 0) >= estab.minimoKg && Date.now() - (balanca?.ultima?.em ?? 0) < 3000;
  $('#etapas-peso').hidden = !balancaRemota(); $('#peso-pontos').hidden = semReserva();
  if (balancaRemota()) { pintarPassos(0); precisaZerar = false; } // quem controla é a estação
  $('#peso-msg').textContent = precisaZerar ? t('pesagemDescer') : t('pesagemInstr');
  clearTimeout(timerLimite);
  if (balancaRemota()) return void esperarPeso(p);
  timerLimite = setTimeout(balancaFalhou, cfg.pesagemLimiteSeg * 1000);
  if (cfg.modo === 'nenhuma' || balanca?.status === 'erro') balancaFalhou();
};
aoSair.pesagem = () => { capturando = false; clearTimeout(timerLimite); };

function aoLer(l) {
  if (telaAtual === 'config') { $('#leitura-teste').textContent = `${l.kg.toFixed(2)} kg ${l.estavelBalanca === true ? '(estável)' : l.estavelBalanca === false ? '(instável)' : ''}`; return; }
  // durante os dados e a selfie o anterior desce: guarda que a balança esvaziou, para não mandar descer quem acabou de subir
  if (['form', 'selfie'].includes(telaAtual) && l.kg < estab.minimoKg) S.esvaziou = true;
  if (telaAtual !== 'pesagem' || !capturando) return;
  const r = estab.adicionar(l);
  if (precisaZerar) {
    if (r.estado === 'vazia') { precisaZerar = false; $('#peso-msg').textContent = t('pesagemInstr'); }
    return;
  }
  const anel = $('#anel');
  if (r.estado === 'vazia') { anel.className = 'anel'; $('#peso-valor').textContent = ''; return; }
  $('#peso-valor').textContent = cfg.mostrarPeso ? `${Math.floor(r.kg)} kg` : '';
  if (r.estado === 'medindo') {
    // parado: o círculo enche até completar o tempo estável; mexendo: volta a girar
    anel.className = r.progresso > 0.15 ? 'anel firme' : 'anel medindo';
    anel.style.setProperty('--p', `${Math.round(r.progresso * 100)}%`);
    $('#peso-msg').textContent = t('estabilizando'); return; }
  registrarPeso(r.kg, false); // estável → registra
}

// Texto em cima da imagem: diz o que falta para a câmera funcionar.
function avisoVisor() {
  const st = balanca?.status;
  $('#visor-legenda').textContent = st === 'erro' ? t('visorSemCamera') : st !== 'ok' ? t('visorAbrindo') : visorMarcado() || balanca.auto ? t('visorBalanca') : t('visorEnquadre');
  $('#visor-tela').hidden = st !== 'ok';
}
// Visor marcado: aparece só o recorte dele. Sem marcação: a imagem inteira, a área de busca e os números achados.
// Nada disso é gravado ou enviado.
function aoVerVisor({ leitura, tela, W, H }) {
  if (telaAtual === 'pesagem' && !$('#visor-pax').hidden) {
    // número lido agora, ao vivo
    const ao = $('#visor-ao-vivo'), casas = Number(cfg.visorCasas);
    let txt = leitura.texto.trim();
    // um quadro duvidoso no meio não apaga o número; some depois de 0,7 s sem leitura
    if (leitura.kg != null) ao.dataset.em = Date.now(); else if (Date.now() - Number(ao.dataset.em || 0) < 700) txt = null;
    ao.classList.toggle('ok', leitura.kg != null || txt === null);
    if (txt !== null) ao.textContent = leitura.kg != null ? `${casas ? `${txt.slice(0, -casas)},${txt.slice(-casas)}` : txt} kg` : '– – –';
    const c = $('#visor-tela'), g = c.getContext('2d');
    if (visorMarcado()) { c.width = tela.width; c.height = tela.height; g.drawImage(tela, 0, 0); return; }
    c.width = W; c.height = H;
    g.drawImage(balanca.video, 0, 0, W, H);
    const [x0, y0, x1, y1] = AREA_BUSCA;
    g.lineWidth = Math.max(3, W / 220); g.strokeStyle = leitura.kg != null ? '#28e07f' : '#fff';
    if (balanca.auto) {
      const meio = balanca.auto.cantos.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
      g.beginPath(); balanca.auto.cantos.forEach(([x, y]) => g.lineTo((x + (x - meio[0]) * 0.1) * W, (y + (y - meio[1]) * 0.35) * H)); g.closePath(); g.stroke();
    } else { g.setLineDash([W / 50, W / 80]); g.strokeRect(x0 * W, y0 * H, (x1 - x0) * W, (y1 - y0) * H); }
    avisoVisor();
  } else if (telaAtual === 'config' && marcando) pintarMarcacao(leitura, W, H);
}

function registrarPeso(kg, manual) {
  const p = S.atual;
  capturando = false;
  clearTimeout(timerLimite);
  p.peso = kg; p.manual = manual; S.esvaziou = false;
  $('#anel').className = 'anel ok';
  $('#peso-icone').textContent = '✓';
  $('#peso-msg').textContent = t('pesoOk');
  $('#peso-aviso').hidden = true;
  setTimeout(() => { if (telaAtual === 'pesagem' && S.atual === p) proximoOuConcluir(); }, 1800);
}

function balancaFalhou() {
  if (telaAtual !== 'pesagem' || !capturando) return;
  $('#peso-aviso').textContent = `${t('balancaOff')} ${t('chamarAtendente')}`;
  $('#peso-aviso').hidden = false;
  $('#btn-pesar-de-novo').hidden = cfg.modo === 'nenhuma' || balancaRemota(); // na estação ele já continua tentando sozinho
}
$('#btn-pesar-de-novo').addEventListener('click', () => { if (balanca?.status !== 'ok') iniciarBalanca(); aoEntrar.pesagem(); });
$$('#simulador button').forEach((b) => b.addEventListener('click', () => balanca?.simular(Number(b.dataset.kg))));

async function marcarAusente() {
  const p = S.atual;
  if (!(await confirmar(t('confirmarAusente', nomePax(p))))) return;
  p.ausente = true;
  if (!S.pax.some((x) => naFila(x))) return S.pax.some((x) => x.peso != null) ? concluir() : reiniciarTudo();
  proximoOuConcluir();
}
$$('.btn-ausente').forEach((b) => b.addEventListener('click', marcarAusente));
$$('.btn-cancelar').forEach((b) => b.addEventListener('click', async () => { if (await confirmar(t('cancelarPesagem'))) reiniciarTudo(); }));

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
    const nativo = $('#pin-entrada');
    Object.assign(nativo, { type: mascara ? 'password' : 'text', inputMode: mascara ? 'numeric' : 'decimal', maxLength: 8, value: '' });
    nativo.oninput = () => { v = nativo.value.replace(',', '.').replace(mascara ? /\D/g : /[^\d.]/g, ''); };
    nativo.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#pin-ok').click(); } };
    if (noCelular()) nativo.focus();
    const pinta = () => { $('#pin-campo').textContent = mascara ? '•'.repeat(v.length) : v.replace('.', ','); };
    montarTeclado($('#pin-teclado'), mascara ? ['123', '456', '789', '0'] : ['123', '456', '789', ',0'], (c) => {
      if (c === 'APAGAR') v = v.slice(0, -1); else if (c === 'LIMPAR') v = '';
      else if (c === ',') { if (!v.includes('.')) v += '.'; } else if (v.length < 8) v += c;
      pinta();
    }, { espaco: false });
    pinta();
    const fim = (r) => { nativo.blur(); nativo.value = ''; m.hidden = true; ok(r); };
    $('#pin-cancelar').onclick = () => fim(null);
    $('#pin-ok').onclick = async () => {
      const r = await validar(v);
      if (r === false) { $('#pin-erro').textContent = t('pinErrado'); $('#pin-erro').hidden = false; v = ''; nativo.value = ''; pinta(); return; }
      fim(r);
    };
  });
}
const pedirPin = (titulo) => teclado(titulo, {
  mascara: true,
  validar: async (v) => { try { return (await api('pin', { pin: v })).sessao || v; } catch (e) { return false; } },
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
    enviarSelfies(S.reserva, pesados.filter((p) => p.foto).map(({ indice, foto }) => ({ indice, foto })));
    mostrarConclusao(d, pesados.map((p) => p.indice));
  } catch (e) { erro(e); }
}

function mostrarConclusao(d, indices) {
  const livre = semReserva();
  $('#conc-voo').textContent = livre ? '' : `${d.produto} · ${t('voo')} ${t('as')} ${d.horario}`;
  const linha = (p) => p.pendente ? `${t('procureBalcao')} — ${t('motivo_' + p.motivo)}` : p.aeronaveNome ? `${t('aeronave')}: ${p.aeronaveNome}` : balancaRemota() ? `${S.pax.find((x) => x.nome === p.nome)?.peso ?? ''} kg` : '';
  $('#conc-pax').innerHTML = d.passageiros.map((p) => `
    <div class="linha-pax ${p.pendente || p.formPendente ? 'pend' : ''}"><strong>${esc(p.nome)}</strong>
      <span>${esc(linha(p))}${p.formPendente ? `<br><em>${esc(t('termoPendente'))}</em>` : ''}</span></div>`).join('');
  montarPulseiras(d.passageiros.map((p, i) => ({
    nome: p.nome, produto: livre ? '' : d.produto, horario: d.horario, orderNumber: d.orderNumber,
    qr: `VRCHECKIN|${d.orderNumber}|${S.reserva.item}|${indices[i]}`,
    destino: p.pendente ? 'PROCURE O BALCÃO' : p.aeronaveNome, alerta: p.pendente,
    termo: p.formPendente, peso: S.pax.find((x) => x.indice === indices[i])?.peso,
  })));
  ir('concluido');
  if (cfg.imprimir && !(LEITOR && servidor.previa)) setTimeout(() => window.print(), 500); // na prévia, a janela de impressão travaria o leitor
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
        <div class="p-linha">${esc([b.produto, b.horario, hoje].filter(Boolean).join(' · '))}</div>
        <div class="p-linha">${b.destino ? `<b class="${b.alerta ? 'p-alerta' : ''}">${esc(b.destino)}</b> · ` : ''}${esc(b.orderNumber)}${b.termo ? ' · TERMO PENDENTE' : ''}</div>
      </div>
      ${b.peso != null ? `<div class="p-peso">${esc(String(b.peso).replace('.', ','))}<small>kg</small></div>` : ''}
      <div class="p-marca">VERTICAL<br>RIO</div>
    </div></div>`;
  }).join('');
}

// ── configuração do aparelho ────────────────────────────────────────────────
async function listarCameras() {
  const sel = $('#lista-cameras'), selS = $('#lista-cameras-selfie'), escolhidaS = selS.value || cfg.selfieCameraId || '';
  try {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const op = cams.map((c, i) => `<option value="${esc(c.deviceId)}">${esc(c.label || `Câmera ${i + 1}`)}</option>`).join('');
    sel.innerHTML = '<option value="">padrão do computador</option>' + op;
    selS.innerHTML = '<option value="">automática (diferente da câmera da balança)</option>' + op;
  } catch {}
  selS.value = escolhidaS;
  sel.value = cfg.cameraId || '';
}
aoEntrar.config = async () => {
  const f = $('#form-config');
  await listarCameras();
  for (const el of f.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') el.checked = Boolean(cfg[el.name]); else el.value = cfg[el.name] ?? '';
  }
  fecharMarcacao();
  $('#btn-porta').disabled = !Balanca.suportaSerial();
  $('#config-msg').textContent = Balanca.suportaSerial() ? '' : 'Este navegador não tem Web Serial: use Chrome ou Edge, ou o modo "Ponte local".';
};
// Marcação do visor: a pessoa arrasta os 4 cantos até a fileira de dígitos e vê a leitura ao vivo.
let cantos = null, marcando = false;
const MOTIVOS = {
  fora: 'a marcação saiu da imagem', apagado: 'visor apagado ou sem contraste', reflexo: 'reflexo ou algo na frente do visor',
  duvida: 'dígito duvidoso: ajuste os cantos, o foco ou o espaço entre dígitos', limite: 'número acima da carga da balança (confira as casas decimais)',
};
function doFormulario() {
  const v = {};
  for (const el of $('#form-config').elements) if (el.name && el.type !== 'checkbox' && el.name in CFG_PADRAO) v[el.name] = el.type === 'number' ? Number(el.value) : el.value;
  return v;
}
function abrirMarcacao() {
  $('#form-config').elements.modo.value = 'camera';
  if (!cantos && !visorMarcado() && balanca?.auto) $('#form-config').elements.visorEspaco.value = Math.round(balanca.auto.visorEspaco); // parte do que a busca achou
  cantos ||= structuredClone(visorMarcado() ? cfg.visorCantos : balanca?.auto?.cantos || CANTOS_INICIAIS);
  marcando = true;
  $('#marcar-visor').hidden = false;
  iniciarBalanca({ ...doFormulario(), visorCantos: cantos });
  balanca.addEventListener('status', async (e) => {
    if (e.detail.status !== 'ok' || !marcando) return;
    const v = $('#video-visor');
    v.srcObject = balanca.stream;
    await v.play().catch(() => {});
    const escolhida = $('#lista-cameras').value;
    await listarCameras(); // depois da permissão os nomes das câmeras aparecem
    $('#lista-cameras').value = escolhida;
  });
}
function fecharMarcacao() { marcando = false; cantos = null; $('#marcar-visor').hidden = true; $('#video-visor').srcObject = null; }
function pintarMarcacao(leitura, W, H) {
  if (!marcando) return;
  const P = (x, y) => `${(x * 1000).toFixed(1)},${(y * 1000).toFixed(1)}`;
  const { x, y, w, h } = balanca.recorteAtual(W, H);
  $('#marcar-visor').style.aspectRatio = `${W} / ${H}`;
  $('#visor-area').setAttribute('points', cantos.map((c) => P(...c)).join(' '));
  $('#visor-pontos').innerHTML = leitura.pontos.map(({ p, estado }) => `<circle class="${estado}" cx="${((p[0] + x) / W * 1000).toFixed(1)}" cy="${((p[1] + y) / H * 1000).toFixed(1)}" r="5"/>`).join('');
  $$('.alca').forEach((a, i) => { a.style.left = `${cantos[i][0] * 100}%`; a.style.top = `${cantos[i][1] * 100}%`; });
  $('#leitura-bruta').textContent = `visor: ${leitura.texto ? `[${leitura.texto}] ` : ''}${leitura.kg != null ? (leitura.parcial ? `${Math.trunc(leitura.kg)},? kg` : `${leitura.kg.toFixed(2).replace('.', ',')} kg`) : MOTIVOS[leitura.motivo] || ''}`;
}
$$('.alca').forEach((a, i) => {
  a.addEventListener('pointerdown', (e) => { e.preventDefault(); a.setPointerCapture(e.pointerId); });
  a.addEventListener('pointermove', (e) => {
    if (!a.hasPointerCapture(e.pointerId) || !cantos) return;
    const b = $('#marcar-visor').getBoundingClientRect(), lim = (v) => Math.min(0.995, Math.max(0.005, v));
    const novo = cantos.map((c, j) => (j === i ? [lim((e.clientX - b.left) / b.width), lim((e.clientY - b.top) / b.height)] : c));
    if (!cantosValidos(novo)) return; // não deixa cruzar os cantos
    cantos[i] = novo[i];
  });
});
$('#btn-marcar-visor').addEventListener('click', abrirMarcacao);
$('#btn-visor-auto').addEventListener('click', () => {
  fecharMarcacao();
  cfg.visorCantos = null; salvarCfg(); iniciarBalanca();
  $('#config-msg').textContent = 'Busca automática ligada: o totem procura os números sozinho.';
});
// trocar câmera, dígitos, casas etc. com a marcação aberta já reflete na leitura
$('#form-config').addEventListener('change', (e) => { if (marcando && (e.target.name === 'cameraId' || String(e.target.name).startsWith('visor'))) abrirMarcacao(); });
aoSair.config = () => { fecharMarcacao(); iniciarBalanca(); }; // sair sem salvar volta ao que estava salvo
$('#btn-teste-pulseira').addEventListener('click', () => {
  const f = $('#form-config');
  for (const k of ['pulseiraLargura', 'pulseiraComprimento', 'pulseiraInicio']) cfg[k] = Number(f.elements[k].value);
  montarPulseiras([{ nome: 'MARIA SOUZA', produto: 'Voo sem portas 30 min', horario: '10:00', orderNumber: 'TESTE123', qr: 'VRCHECKIN|TESTE123|0|0', destino: 'Aeronave 1', alerta: false, termo: false, peso: 76 }]);
  window.print();
});
$('#form-config').addEventListener('submit', (e) => {
  e.preventDefault();
  for (const el of e.target.elements) {
    if (!el.name) continue;
    cfg[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
  }
  if (cantosValidos(cantos)) cfg.visorCantos = cantos;
  salvarCfg();
  fecharMarcacao();
  iniciarBalanca();
  $('#config-msg').textContent = cfg.modo === 'camera' && !visorMarcado() ? 'Salvo. O totem vai procurar os números sozinho.' : 'Salvo.';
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
  if (f.elements.modo.value === 'camera') return abrirMarcacao();
  fecharMarcacao();
  iniciarBalanca(doFormulario());
});

// ── partida ─────────────────────────────────────────────────────────────────
async function carregarServidor() {
  try {
    servidor = await api('config');
    document.body.classList.toggle('nuvem', Boolean(servidor.nuvem)); // espaço para o selo do Netlify não cobrir os botões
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
const doQr = LEITOR ? null : ENDERECO_QR.exec(location.hash);
if (doQr && !USAR_RESERVAS) abrirDoEndereco(doQr[1], doQr[2], doQr[3]); else { ir('inicio'); carregarServidor(); }
addEventListener('hashchange', () => location.reload()); // outro QR lido com a página já aberta
