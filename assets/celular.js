// Check-in pelo celular: acha a reserva → cada passageiro preenche o formulário → QR code para o totem.
const T = {
  pt: {
    titulo: 'Check-in online', intro: 'Faça seu check-in agora e, no dia do voo, só falta a pesagem no totem.',
    passo1: 'Encontre sua reserva', passo2: 'Preencha o formulário de cada passageiro', passo3: 'Mostre o QR code no totem e suba na balança',
    campoTermo: 'Nº da reserva, telefone ou passaporte', dicaTermo: 'Está no e-mail de confirmação da reserva.', campoSobrenome: 'Sobrenome do titular ou de um passageiro',
    buscar: 'Encontrar reserva', buscando: 'Procurando…', naoAchou: 'Não encontramos uma reserva para hoje ou amanhã com esses dados. Confira e tente de novo.',
    escolha: 'Qual é a sua reserva?', instrPax: 'Cada passageiro precisa preencher o seu formulário. Você pode preencher por todos daqui.',
    passageiro: (n) => `Passageiro ${n}`, preencher: 'Preencher', preenchido: 'Formulário preenchido', pendenteForm: 'Formulário pendente', checkinFeito: 'Check-in concluído',
    gerarQr: 'Gerar meu QR code', outraReserva: 'Buscar outra reserva', voltar: '‹ Voltar',
    demoTitulo: 'Dados e termo de responsabilidade', primeiroNome: 'Nome', sobrenome: 'Sobrenome',
    demoTexto: 'Declaro que li as orientações de segurança, que as informações são verdadeiras e que sigo as instruções da tripulação durante todo o voo.', aceito: 'Li e aceito', enviar: 'Enviar',
    aguardandoForm: 'Quando terminar, toque em Enviar no formulário.', formOk: 'Formulário recebido!',
    qrTitulo: 'Pronto! Falta só a pesagem.', qrVaParaTotem: 'Agora dirija-se ao totem para finalizar o seu check-in.',
    totem1: 'Suba na balança do totem', totem2: 'Mostre este QR code para a câmera', totem3: 'Pronto: o totem pesa e conclui o check-in',
    pendentes: (n) => `${n} passageiro(s) ainda sem formulário. Preencha antes ou faça no totem.`,
    baixar: 'Salvar imagem do QR code', voltarPax: 'Ver passageiros', voo: 'Voo', as: 'às', hoje: 'hoje', amanha: 'amanhã', erro: 'Algo deu errado. Tente de novo.',
  },
  en: {
    titulo: 'Online check-in', intro: 'Check in now; on the day of your flight, all that is left is weighing at the kiosk.',
    passo1: 'Find your booking', passo2: 'Fill in each passenger’s form', passo3: 'Show the QR code at the kiosk and step on the scale',
    campoTermo: 'Booking no., phone or passport', dicaTermo: 'You can find it in your booking confirmation e-mail.', campoSobrenome: 'Last name of the lead guest or a passenger',
    buscar: 'Find booking', buscando: 'Searching…', naoAchou: 'We could not find a booking for today or tomorrow with this information. Please check and try again.',
    escolha: 'Which booking is yours?', instrPax: 'Each passenger needs to fill in their own form. You can do it for everyone from here.',
    passageiro: (n) => `Passenger ${n}`, preencher: 'Fill in', preenchido: 'Form completed', pendenteForm: 'Form pending', checkinFeito: 'Checked in',
    gerarQr: 'Get my QR code', outraReserva: 'Find another booking', voltar: '‹ Back',
    demoTitulo: 'Details and liability waiver', primeiroNome: 'First name', sobrenome: 'Last name',
    demoTexto: 'I have read the safety briefing, the information I provided is true, and I will follow the crew’s instructions throughout the flight.', aceito: 'I have read and accept', enviar: 'Submit',
    aguardandoForm: 'When you are done, tap Submit on the form.', formOk: 'Form received!',
    qrTitulo: 'All set! Only weighing is left.', qrVaParaTotem: 'Now go to the kiosk to complete your check-in.',
    totem1: 'Step on the kiosk scale', totem2: 'Show this QR code to the camera', totem3: 'Done: the kiosk weighs you and completes check-in',
    pendentes: (n) => `${n} passenger(s) still without a form. Fill it in first or do it at the kiosk.`,
    baixar: 'Save QR code image', voltarPax: 'See passengers', voo: 'Flight', as: 'at', hoje: 'today', amanha: 'tomorrow', erro: 'Something went wrong. Please try again.',
  },
  es: {
    titulo: 'Check-in en línea', intro: 'Haga su check-in ahora y, el día del vuelo, solo falta pesarse en el tótem.',
    passo1: 'Encuentre su reserva', passo2: 'Complete el formulario de cada pasajero', passo3: 'Muestre el código QR en el tótem y suba a la balanza',
    campoTermo: 'N.º de reserva, teléfono o pasaporte', dicaTermo: 'Está en el e-mail de confirmación de la reserva.', campoSobrenome: 'Apellido del titular o de un pasajero',
    buscar: 'Buscar reserva', buscando: 'Buscando…', naoAchou: 'No encontramos una reserva para hoy o mañana con estos datos. Revise e intente de nuevo.',
    escolha: '¿Cuál es su reserva?', instrPax: 'Cada pasajero debe completar su formulario. Puede hacerlo por todos desde aquí.',
    passageiro: (n) => `Pasajero ${n}`, preencher: 'Completar', preenchido: 'Formulario completo', pendenteForm: 'Formulario pendiente', checkinFeito: 'Check-in hecho',
    gerarQr: 'Obtener mi código QR', outraReserva: 'Buscar otra reserva', voltar: '‹ Volver',
    demoTitulo: 'Datos y término de responsabilidad', primeiroNome: 'Nombre', sobrenome: 'Apellido',
    demoTexto: 'Declaro que leí las instrucciones de seguridad, que la información es verdadera y que seguiré las indicaciones de la tripulación durante todo el vuelo.', aceito: 'Leí y acepto', enviar: 'Enviar',
    aguardandoForm: 'Al terminar, toque Enviar en el formulario.', formOk: '¡Formulario recibido!',
    qrTitulo: '¡Listo! Solo falta pesarse.', qrVaParaTotem: 'Ahora diríjase al tótem para finalizar su check-in.',
    totem1: 'Suba a la balanza del tótem', totem2: 'Muestre este código QR a la cámara', totem3: 'Listo: el tótem lo pesa y finaliza el check-in',
    pendentes: (n) => `${n} pasajero(s) aún sin formulario. Complételo antes o hágalo en el tótem.`,
    baixar: 'Guardar imagen del QR', voltarPax: 'Ver pasajeros', voo: 'Vuelo', as: 'a las', hoje: 'hoy', amanha: 'mañana', erro: 'Algo salió mal. Intente de nuevo.',
  },
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9-]/g, '');

// guardado no aparelho, para reabrir a página e ver o QR de novo
const salvo = JSON.parse(localStorage.getItem('vr-checkin') || '{}');
const S = { idioma: salvo.idioma || (navigator.language || 'pt').slice(0, 2), acesso: salvo.acesso || null, reserva: null, resultados: [], atual: null };
if (!T[S.idioma]) S.idioma = 'pt';
const guardar = () => localStorage.setItem('vr-checkin', JSON.stringify({ idioma: S.idioma, acesso: S.acesso }));
const t = (k, ...a) => { const v = T[S.idioma][k] ?? T.pt[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
let servidor = { jotform: { ativo: false } };

async function api(rota, corpo) {
  const r = await fetch(`api/${rota}`, {
    method: corpo ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.erro || `HTTP ${r.status}`); e.status = r.status; throw e; }
  return d;
}

let telaAtual = 'buscar';
function ir(tela) {
  if (telaAtual === 'form' && tela !== 'form') sairForm();
  telaAtual = tela;
  $$('.tela').forEach((s) => s.classList.toggle('ativa', s.dataset.tela === tela));
  traduzir();
  ({ passageiros: pintarPax, qr: pintarQr })[tela]?.();
  window.scrollTo(0, 0);
}
function traduzir() {
  document.documentElement.lang = { pt: 'pt-BR', en: 'en', es: 'es' }[S.idioma];
  $$('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  $$('.idiomas button').forEach((b) => b.classList.toggle('ativo', b.dataset.idioma === S.idioma));
}
$$('.idiomas button').forEach((b) => b.addEventListener('click', () => { S.idioma = b.dataset.idioma; guardar(); ir(telaAtual); }));

const quando = (r) => {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  return `${t('voo')} ${r.data === hoje ? t('hoje') : t('amanha')} ${t('as')} ${r.horario}`;
};
const nomePax = (p) => `${p.primeiroNome} ${p.sobrenome}`.trim() || t('passageiro', p.indice + 1);

// ── 1. busca ──
$('#form-busca').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter || $('#form-busca .btn');
  $('#erro-busca').hidden = true;
  btn.disabled = true; btn.textContent = t('buscando');
  try {
    const d = await api('celular-buscar', { termo: $('#termo').value, sobrenome: $('#sobrenome').value });
    S.resultados = d.resultados;
    if (!d.resultados.length) throw Object.assign(new Error(t('naoAchou')), { status: 404 });
    if (d.resultados.length === 1) return abrir(d.resultados[0]);
    $('#lista-reservas').innerHTML = d.resultados.map((r, i) => `<button class="cartao" data-i="${i}"><div class="nome"><strong>${esc(r.produto)}</strong><div class="estado">${esc(quando(r))} · ${r.passageiros.length} pax</div></div></button>`).join('');
    $$('#lista-reservas .cartao').forEach((b) => b.addEventListener('click', () => abrir(S.resultados[b.dataset.i])));
    ir('escolher');
  } catch (err) {
    $('#erro-busca').textContent = err.status === 404 || err.status === 400 ? t('naoAchou') : err.status === 429 ? err.message : t('erro');
    $('#erro-busca').hidden = false;
  } finally { btn.disabled = false; btn.textContent = t('buscar'); }
});

function abrir(r) {
  S.acesso = r.acesso; S.reserva = r; guardar();
  ir(r.passageiros.some((p) => p.formOk) && r.passageiros.every((p) => p.formOk || p.feito) ? 'qr' : 'passageiros');
}

// ── 2. passageiros ──
function pintarVoo(el) { const r = S.reserva; el.innerHTML = `<strong>${esc(r.produto)}</strong><span>${esc(quando(r))}</span>`; }
function pintarPax() {
  const r = S.reserva;
  pintarVoo($('#voo'));
  $('#lista-pax').innerHTML = r.passageiros.map((p, i) => {
    const ok = p.formOk || p.feito;
    return `<button class="cartao ${ok ? 'ok' : ''}" data-i="${i}" ${ok ? 'disabled' : ''}>
      <div class="num">${ok ? '✓' : p.indice + 1}</div>
      <div class="nome"><strong>${esc(nomePax(p))}</strong><div class="estado">${esc(p.feito ? t('checkinFeito') : p.formOk ? t('preenchido') : t('pendenteForm'))}</div></div>
      ${ok ? '' : `<span class="acao">${esc(t('preencher'))}</span>`}</button>`;
  }).join('');
  $$('#lista-pax .cartao:not([disabled])').forEach((b) => b.addEventListener('click', () => abrirForm(r.passageiros[b.dataset.i])));
  $('#btn-qr').disabled = !r.passageiros.some((p) => p.formOk);
}
$('#btn-qr').addEventListener('click', () => ir('qr'));
$('#btn-outra').addEventListener('click', () => { S.acesso = null; S.reserva = null; guardar(); ir('buscar'); });

// ── 3. formulário ──
let poll;
function abrirForm(p) {
  S.atual = { ...p, sessao: uid() };
  $('#form-quem').textContent = nomePax(p);
  $('#form-status').textContent = '';
  const jf = servidor.jotform;
  if (jf.ativo) {
    const dados = { primeiroNome: p.primeiroNome, sobrenome: p.sobrenome, nome: nomePax(p), orderNumber: S.reserva.orderNumber, produto: S.reserva.produto, horario: S.reserva.horario, passageiro: String(p.indice + 1), sessao: S.atual.sessao, idioma: S.idioma };
    const url = new URL(jf.url);
    for (const [campo, chave] of Object.entries(jf.prefill || {})) if (dados[chave]) url.searchParams.set(campo, dados[chave]);
    if (jf.paramIdioma) url.searchParams.set(jf.paramIdioma, S.idioma);
    $('#iframe-form').src = url.toString();
    $('#iframe-form').hidden = false; $('#form-demo').hidden = true;
    $('#form-status').textContent = t('aguardandoForm');
    poll = setInterval(conferirForm, 4000);
  } else {
    const f = $('#form-demo'); f.reset();
    f.elements.primeiroNome.value = p.primeiroNome; f.elements.sobrenome.value = p.sobrenome;
    $('#iframe-form').hidden = true; f.hidden = false;
  }
  ir('form');
}
function sairForm() { clearInterval(poll); $('#iframe-form').src = 'about:blank'; }
$('#form-voltar').addEventListener('click', () => ir('passageiros'));

async function conferirForm(extra = {}) {
  try {
    const d = await api('celular-form', { acesso: S.acesso, indice: S.atual.indice, sessao: S.atual.sessao, ...extra });
    if (!d.enviado) return;
    clearInterval(poll);
    if (d.acesso) { S.acesso = d.acesso; guardar(); } // (prévia estática: o código muda a cada formulário)
    S.reserva = { ...d.reserva, acesso: S.acesso };
    $('#form-status').textContent = t('formOk');
    setTimeout(() => ir(S.reserva.passageiros.every((p) => p.formOk || p.feito) ? 'qr' : 'passageiros'), 800);
  } catch (e) { if (extra.aceite) $('#form-status').textContent = t('erro'); }
}
$('#form-demo').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target.elements;
  conferirForm({ aceite: f.aceite.checked, primeiroNome: f.primeiroNome.value.trim(), sobrenome: f.sobrenome.value.trim() });
});
window.addEventListener('message', (e) => { if (e.origin === location.origin && e.data?.tipo === 'jotform-enviado') conferirForm(); });

// ── 4. QR code ──
let qrAtual;
function pintarQr() {
  const r = S.reserva;
  pintarVoo($('#voo-qr'));
  qrAtual = window.qrcode(0, 'M');
  qrAtual.addData(S.acesso); qrAtual.make();
  $('#qr').innerHTML = qrAtual.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  $('#qr').dataset.token = S.acesso;
  const faltam = r.passageiros.filter((p) => !p.formOk && !p.feito).length;
  $('#qr-pendentes').hidden = !faltam;
  $('#qr-pendentes').textContent = t('pendentes', faltam);
}
$('#btn-baixar').addEventListener('click', () => {
  const n = qrAtual.getModuleCount(), tam = 12, borda = 4, lado = (n + borda * 2) * tam;
  const c = Object.assign(document.createElement('canvas'), { width: lado, height: lado + 90 });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qrAtual.isDark(y, x)) g.fillRect((x + borda) * tam, (y + borda) * tam, tam, tam);
  g.font = 'bold 26px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText(`Vertical Rio · ${S.reserva.produto}`.slice(0, 40), lado / 2, lado + 30);
  g.font = '22px system-ui, sans-serif'; g.fillText(quando(S.reserva), lado / 2, lado + 64);
  const a = Object.assign(document.createElement('a'), { href: c.toDataURL('image/png'), download: `checkin-vertical-rio-${S.reserva.orderNumber}.png` });
  a.click();
});
$('#btn-editar').addEventListener('click', () => ir('passageiros'));

// ── partida: retoma a reserva guardada ──
(async () => {
  traduzir();
  try { servidor = await api('config'); $('#faixa-demo').hidden = !servidor.demo; } catch {}
  if (S.acesso) {
    try {
      S.reserva = { ...(await api('celular-estado', { acesso: S.acesso })), acesso: S.acesso };
      return ir(S.reserva.passageiros.some((p) => p.formOk) && S.reserva.passageiros.every((p) => p.formOk || p.feito) ? 'qr' : 'passageiros');
    } catch { S.acesso = null; guardar(); }
  }
  ir('buscar');
})();
