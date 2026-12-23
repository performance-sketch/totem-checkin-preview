// Formulário do passageiro (mesmos campos do "PASSENGER CHECK-IN" do Jotform), usado no celular e no totem.
// Três passos: dados, contato de emergência, termo com assinatura e foto. Nada fica salvo no aparelho.
const TERMOS_URL = 'https://www.verticalrio.com/en/terms-conditions/';
const T = {
  pt: {
    passos: ['Seus dados', 'Contato de emergência', 'Termo, assinatura e foto'], passo: (a) => `Passo ${a} de 3`, continuar: 'Continuar', voltar: 'Voltar', enviar: 'Enviar formulário', enviando: 'Enviando…', pular: 'Continuar e assinar no balcão', ausente: 'Passageiro ausente',
    primeiroNome: 'Nome', sobrenome: 'Sobrenome', passaporte: 'Passaporte', passaporteDica: 'Brasileiros podem usar RG ou CPF.', telefone: 'Telefone', telPais: 'Código do país', numero: 'Número com DDD', email: 'E-mail', email2: 'Confirme o e-mail', instagram: 'Instagram', opcional: 'opcional',
    nascimento: 'Data de nascimento', endereco: 'Endereço', rua: 'Rua e número', complemento: 'Complemento', cidade: 'Cidade', estado: 'Estado', cep: 'CEP', pais: 'País', escolha: 'Escolha',
    emTexto: 'Informe alguém de confiança que não vai participar do voo.', emNome: 'Nome completo', emRelacao: 'Relação com você', emRelacaoDica: 'Por exemplo: mãe, marido, amiga.',
    assinatura: 'Assinatura', assine: 'Assine com o dedo no quadro.', limpar: 'Limpar', foto: 'Foto', fotoDica: 'Tire uma foto do seu rosto.', abrirCamera: 'Abrir câmera', tirar: 'Tirar foto', outra: 'Tirar outra', trocar: 'Trocar câmera', semCamera: 'Não foi possível abrir a câmera. Permita o uso da câmera para este site nas configurações do navegador e toque de novo.', fotoAntiga: 'Tire a foto agora, pela câmera.', fotoGrande: 'A foto não pôde ser preparada. Tire outra.',
    faltaCampo: 'Preencha este campo.', emailInvalido: 'Confira o e-mail.', emailDiferente: 'Os e-mails não são iguais.', telInvalido: 'Confira o telefone.', dataInvalida: 'Confira a data.', faltaAssinatura: 'Assine para continuar.', faltaFoto: 'Tire uma foto para continuar.', erro: 'Não foi possível enviar. Seus dados continuam aqui: tente de novo.', erroCampo: 'Confira os dados deste campo.', termos: 'Termos e Condições',
    termo: ['Declaro que vou participar de um voo de helicóptero, promovido pela Vertical Rio Serviços de Turismo LTDA, CNPJ 48.329.091/0001-30, e operado por um Operador Aéreo certificado pela ANAC, por minha livre vontade, e que estou física e clinicamente apto(a) para o voo.', 'Declaro que li e concordo com os termos e condições de prestação de serviços disponíveis em {link}.', 'Declaro que, conforme os Termos e Condições, estou ciente de que, independentemente da rota contratada, certos pontos podem ter limitações de visibilidade e restrições de voo por razões operacionais.', 'Declaro que participarei da instrução de segurança antes da atividade e que esclarecerei todas as minhas dúvidas sobre ela, sobre os procedimentos normais e sobre os procedimentos de emergência.', 'Autorizo a Vertical Rio a utilizar as imagens cedidas e/ou compartilhadas, assim como meu nome e minha imagem pessoal, em redes sociais e/ou outras mídias, com ou sem fins lucrativos, sem notificação prévia e com uso irrestrito, sem remuneração por colaboração e/ou participação pessoal. O uso das imagens, produções audiovisuais e nome deve ocorrer somente nos limites aqui estabelecidos, desde que não haja distorção de sua finalidade.'],
  },
  en: {
    passos: ['Your details', 'Emergency contact', 'Declaration, signature and photo'], passo: (a) => `Step ${a} of 3`, continuar: 'Continue', voltar: 'Back', enviar: 'Submit form', enviando: 'Sending…', pular: 'Continue and sign at the front desk', ausente: 'Passenger not here',
    primeiroNome: 'First name', sobrenome: 'Last name', passaporte: 'Passport', passaporteDica: 'Passport number.', telefone: 'Phone', telPais: 'Country code', numero: 'Phone number', email: 'Email', email2: 'Confirm your email', instagram: 'Instagram', opcional: 'optional',
    nascimento: 'Birth date', endereco: 'Home address', rua: 'Street address', complemento: 'Address line 2', cidade: 'City', estado: 'State / Province', cep: 'Postal / ZIP code', pais: 'Country', escolha: 'Please select',
    emTexto: 'Enter the contact information of someone you trust and won’t be participating in the activity.', emNome: 'Full name', emRelacao: 'Relationship to you', emRelacaoDica: 'For example: mother, husband, friend.',
    assinatura: 'Signature', assine: 'Sign in the box with your finger.', limpar: 'Clear', foto: 'Photo', fotoDica: 'Take a photo of your face.', abrirCamera: 'Open camera', tirar: 'Take photo', outra: 'Take another', trocar: 'Switch camera', semCamera: 'We could not open the camera. Allow camera access for this site in your browser settings and tap again.', fotoAntiga: 'Please take the photo now, with the camera.', fotoGrande: 'We could not process the photo. Please take another.',
    faltaCampo: 'Please fill in this field.', emailInvalido: 'Please check the email.', emailDiferente: 'The emails do not match.', telInvalido: 'Please check the phone number.', dataInvalida: 'Please check the date.', faltaAssinatura: 'Please sign to continue.', faltaFoto: 'Please take a photo to continue.', erro: 'We could not send the form. Your details are still here: please try again.', erroCampo: 'Please check this field.', termos: 'Terms and Conditions',
    termo: ['I declare I’m about to participate in a helicopter flight, promoted by Vertical Rio Serviços de Turismo LTDA, CNPJ 48.329.091/0001-30 and operated by an ANAC-certified Air Operator, by my own will and I’m physically and clinically able to the flight.', 'I declare that I have read and agree with the terms and conditions on the provision of services available at {link}.', 'I declare that, as stated in the Terms and Conditions, I am aware that, regardless of the contracted route, certain points may have visibility limitations and flight restrictions due to operational reasons.', 'I declare that I will participate in the safety briefing prior to the activity and that I will clarify all my questions related to it, to the normal procedures and to the emergency procedures.', 'I allow Vertical Rio to make use of the assigned images and/or shared images, as well as my name and personal image; in social media and/or other media, profit or non-profit, without prior notification and with unrestricted use, without remuneration for collaboration and/or personal participation. The use of the images, audiovisual productions and name, should occur only within the limits established here, provided that there is no distortion of its purpose.'],
  },
  es: {
    passos: ['Sus datos', 'Contacto de emergencia', 'Declaración, firma y foto'], passo: (a) => `Paso ${a} de 3`, continuar: 'Continuar', voltar: 'Volver', enviar: 'Enviar formulario', enviando: 'Enviando…', pular: 'Continuar y firmar en el mostrador', ausente: 'Pasajero ausente',
    primeiroNome: 'Nombre', sobrenome: 'Apellido', passaporte: 'Pasaporte', passaporteDica: 'Número de pasaporte.', telefone: 'Teléfono', telPais: 'Código de país', numero: 'Número con código de área', email: 'E-mail', email2: 'Confirme el e-mail', instagram: 'Instagram', opcional: 'opcional',
    nascimento: 'Fecha de nacimiento', endereco: 'Dirección', rua: 'Calle y número', complemento: 'Complemento', cidade: 'Ciudad', estado: 'Estado / Provincia', cep: 'Código postal', pais: 'País', escolha: 'Elija',
    emTexto: 'Indique a alguien de confianza que no participará en el vuelo.', emNome: 'Nombre completo', emRelacao: 'Relación con usted', emRelacaoDica: 'Por ejemplo: madre, esposo, amiga.',
    assinatura: 'Firma', assine: 'Firme con el dedo en el cuadro.', limpar: 'Borrar', foto: 'Foto', fotoDica: 'Tome una foto de su rostro.', abrirCamera: 'Abrir cámara', tirar: 'Tomar foto', outra: 'Tomar otra', trocar: 'Cambiar cámara', semCamera: 'No se pudo abrir la cámara. Permita el uso de la cámara para este sitio en los ajustes del navegador y toque de nuevo.', fotoAntiga: 'Tome la foto ahora, con la cámara.', fotoGrande: 'No se pudo preparar la foto. Tome otra.',
    faltaCampo: 'Complete este campo.', emailInvalido: 'Revise el e-mail.', emailDiferente: 'Los e-mails no coinciden.', telInvalido: 'Revise el teléfono.', dataInvalida: 'Revise la fecha.', faltaAssinatura: 'Firme para continuar.', faltaFoto: 'Tome una foto para continuar.', erro: 'No se pudo enviar. Sus datos siguen aquí: intente de nuevo.', erroCampo: 'Revise este campo.', termos: 'Términos y Condiciones',
    termo: ['Declaro que voy a participar en un vuelo en helicóptero, promovido por Vertical Rio Serviços de Turismo LTDA, CNPJ 48.329.091/0001-30, y operado por un Operador Aéreo certificado por la ANAC, por mi propia voluntad, y que estoy física y clínicamente apto(a) para el vuelo.', 'Declaro que he leído y acepto los términos y condiciones de prestación de servicios disponibles en {link}.', 'Declaro que, según los Términos y Condiciones, soy consciente de que, independientemente de la ruta contratada, ciertos puntos pueden tener limitaciones de visibilidad y restricciones de vuelo por razones operativas.', 'Declaro que participaré en la instrucción de seguridad antes de la actividad y que aclararé todas mis dudas sobre ella, sobre los procedimientos normales y sobre los procedimientos de emergencia.', 'Autorizo a Vertical Rio a utilizar las imágenes cedidas y/o compartidas, así como mi nombre e imagen personal, en redes sociales y/u otros medios, con o sin fines de lucro, sin notificación previa y con uso irrestricto, sin remuneración por colaboración y/o participación personal. El uso de las imágenes, producciones audiovisuales y nombre debe ocurrir solo dentro de los límites aquí establecidos, siempre que no se distorsione su finalidad.'],
  },
};
const PAISES = 'AF AL DZ AD AO AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI KH CM CA CV KY CF TD CL CN CO KM CG CD CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JE JO KZ KE KI KP KR XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NC NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Imagem em texto, garantidamente menor que `max`. O Safari pode gerar arquivos várias vezes maiores para a mesma
 * qualidade (aconteceu em 23/12/2026 e o servidor recusava a foto): confere o resultado e reduz até caber.
 */
export function imagemAte(fonte, w, h, max, { tipo = 'image/jpeg', lados = [720, 600, 480, 360, 260] } = {}) {
  for (const lado of lados) {
    const k = Math.min(1, lado / Math.max(w, h)), c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
    c.getContext('2d').drawImage(fonte, 0, 0, c.width, c.height);
    for (const q of tipo === 'image/jpeg' ? [0.8, 0.6] : [undefined]) { const u = c.toDataURL(tipo, q); if (u.startsWith(`data:${tipo};base64,`) && u.length <= max) return u; }
  }
  return '';
}

/**
 * Monta o formulário em `el`.
 * @param o { titulo (quem está preenchendo), aoAusente e aoPular (opcionais: botões "ausente" e, se o envio falhar, "assinar no balcão"), idioma, pax: {primeiroNome, sobrenome}, enviar(dados) → Promise, aoSair(), totem (sem preenchimento automático do navegador), evitarCamera(): deviceId da balança }
 * @returns { fechar() } desliga a câmera e apaga o que foi digitado
 */
export function montarFormulario(el, { idioma = 'pt', pax = {}, titulo = '', enviar, aoSair, aoAusente, aoPular, aoAvancar, valores = {}, totem = false, evitarCamera }) {
  const x = T[idioma] || T.pt, local = { pt: 'pt-BR', en: 'en', es: 'es' }[idioma] || 'pt-BR';
  let passo = 0, foto = '', stream = null, cameras = [], qual = -1, assinou = 0, aberto = true;
  const nomes = new Intl.DisplayNames([local], { type: 'region' });
  const paises = PAISES.map((c) => [c, nomes.of(c)]).sort((a, b) => a[1].localeCompare(b[1], local));
  const campo = (n, rotulo, attrs = '', dica = '') => `<label class="f-campo f-${n}"><span>${rotulo}</span><input name="${n}" ${attrs}${totem ? ' autocomplete="off"' : ''}>${dica ? `<small>${dica}</small>` : ''}<em class="f-erro" hidden></em></label>`;
  const auto = (v) => (totem ? '' : `autocomplete="${v}"`);
  const tel = (p, n) => `<fieldset class="f-tel"><legend>${x.telefone}</legend>${campo(p, x.telPais, `type="tel" inputmode="tel" maxlength="5" value="${idioma === 'pt' ? '+55' : '+'}" ${p === 'telPais' ? auto('tel-country-code') : 'autocomplete="off"'}`)}${campo(n, x.numero, `type="tel" inputmode="tel" maxlength="20" ${n === 'telefone' ? auto('tel-national') : 'autocomplete="off"'}`)}</fieldset>`;
  el.innerHTML = `<form class="f-form" novalidate>
    <div class="f-topo"><button type="button" class="f-voltar">‹ ${x.voltar}</button><span class="f-num"></span></div>
    <div class="f-progresso"><i></i><i></i><i></i></div>
    ${titulo ? `<p class="f-quem">${esc(titulo)}</p>` : ''}
    <h2 class="f-titulo" tabindex="-1"></h2>
    <section>
      <div class="f-dupla">${campo('primeiroNome', x.primeiroNome, `maxlength="40" value="${esc(pax.primeiroNome)}" ${auto('given-name')}`)}${campo('sobrenome', x.sobrenome, `maxlength="60" value="${esc(pax.sobrenome)}" ${auto('family-name')}`)}</div>
      <div class="f-dupla">${campo('passaporte', x.passaporte, 'maxlength="30" autocapitalize="characters" autocomplete="off"', x.passaporteDica)}
        <label class="f-campo f-nascimento"><span>${x.nascimento}</span><input name="nascimento" type="date" min="1900-01-01" max="${new Date().toISOString().slice(0, 10)}" ${auto('bday')}><em class="f-erro" hidden></em></label></div>
      ${tel('telPais', 'telefone')}
      <div class="f-dupla">${campo('email', x.email, `type="email" inputmode="email" maxlength="120" autocapitalize="none" ${auto('email')}`)}${campo('email2', x.email2, 'type="email" inputmode="email" maxlength="120" autocapitalize="none" autocomplete="off"')}</div>
      ${campo('instagram', `${x.instagram} <b>(${x.opcional})</b>`, 'maxlength="60" autocapitalize="none" placeholder="@" autocomplete="off"')}
      <fieldset><legend>${x.endereco}</legend>
        <label class="f-campo f-pais"><span>${x.pais}</span><select name="pais" ${auto('country')}><option value="">${x.escolha}</option>${paises.map(([c, n]) => `<option value="${c}"${idioma === 'pt' && c === 'BR' ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><em class="f-erro" hidden></em></label>
        <div class="f-dupla">${campo('rua', x.rua, `maxlength="120" ${auto('address-line1')}`)}${campo('complemento', `${x.complemento} <b>(${x.opcional})</b>`, `maxlength="80" ${auto('address-line2')}`)}</div>
        <div class="f-tripla">${campo('cidade', x.cidade, `maxlength="80" ${auto('address-level2')}`)}${campo('estado', x.estado, `maxlength="60" ${auto('address-level1')}`)}${campo('cep', x.cep, `maxlength="16" ${auto('postal-code')}`)}</div>
      </fieldset>
    </section>
    <section hidden><p class="f-texto">${x.emTexto}</p>${campo('emNome', x.emNome, 'maxlength="100" autocomplete="off"')}${tel('emTelPais', 'emTelefone')}${campo('emRelacao', x.emRelacao, 'maxlength="60" autocomplete="off"', x.emRelacaoDica)}</section>
    <section hidden>
      <div class="f-termo" tabindex="0">${x.termo.map((p) => `<p>${esc(p).replace('{link}', totem ? `<b>${TERMOS_URL.replace('https://', '')}</b>` : `<a href="${TERMOS_URL}" target="_blank" rel="noopener">${x.termos}</a>`)}</p>`).join('')}</div>
      <div class="f-assinar f-foto-grade">
        <div class="f-bloco f-assinatura"><strong>${x.assinatura}</strong><small>${x.assine}</small><canvas width="900" height="330" aria-label="${x.assinatura}"></canvas><button type="button" class="f-sec f-limpar">${x.limpar}</button><em class="f-erro" hidden></em></div>
        <div class="f-bloco f-foto"><strong>${x.foto}</strong><small>${x.fotoDica}</small><div class="f-quadro"><video playsinline muted autoplay hidden></video><img alt="${x.foto}" hidden></div>
          <div class="f-botoes"><button type="button" class="f-sec f-camera">${x.abrirCamera}</button><button type="button" class="f-sec f-trocar" hidden>${x.trocar}</button><label class="f-sec f-arquivo" hidden>${x.tirar}<input type="file" accept="image/*" capture="user"></label></div><em class="f-erro" hidden></em></div>
      </div>
    </section>
    <p class="f-geral" role="alert" hidden></p>
    <button class="f-principal" type="submit"></button>
    ${aoPular ? `<button class="f-sec f-pular" type="button" hidden>${x.pular}</button>` : ''}${aoAusente ? `<button class="f-sec f-ausente" type="button">${x.ausente}</button>` : ''}
  </form>`;
  const $ = (s) => el.querySelector(s), form = $('form'), secoes = [...form.querySelectorAll('section')], v = (n) => form.elements[n].value.trim();

  function mostrar(n) {
    passo = n; if (n !== 2) desligar(); el.parentElement.dataset.passo = n;
    secoes.forEach((s, i) => { s.hidden = i !== n; });
    form.querySelectorAll('.f-progresso i').forEach((i, k) => i.classList.toggle('f-feito', k <= n));
    $('.f-num').textContent = x.passo(n + 1); $('.f-titulo').textContent = x.passos[n]; $('.f-principal').textContent = n === 2 ? x.enviar : x.continuar;
    $('.f-geral').hidden = true; el.scrollTop = 0; $('.f-titulo').focus({ preventScroll: true });
  }
  function marcar(nome, msg) {
    const c = $(`.f-${nome}`), e = c.querySelector('.f-erro'); e.textContent = msg || ''; e.hidden = !msg; c.classList.toggle('ruim', Boolean(msg));
    c.querySelector('input:not([type=file]),select')?.setAttribute('aria-invalid', Boolean(msg)); return !msg;
  }
  const cheio = (n) => marcar(n, v(n) ? '' : x.faltaCampo);
  const fone = (p, n) => { const d = v(n).replace(/\D/g, '').length; return [marcar(p, /^\+?\d{1,4}$/.test(v(p)) ? '' : x.telPais), marcar(n, d >= 6 && d <= 15 ? '' : x.telInvalido)]; };
  function conferir(n) {
    let r;
    if (n === 0) {
      const nasc = v('nascimento');
      r = [...['primeiroNome', 'sobrenome', 'passaporte'].map(cheio), marcar('nascimento', nasc && nasc >= '1900-01-01' && nasc <= new Date().toISOString().slice(0, 10) ? '' : x.dataInvalida), ...fone('telPais', 'telefone'),
        marcar('email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email')) ? '' : x.emailInvalido), marcar('email2', v('email2').toLowerCase() === v('email').toLowerCase() ? '' : x.emailDiferente), ...['pais', 'rua', 'cidade', 'estado', 'cep'].map(cheio)];
    } else if (n === 1) r = [cheio('emNome'), ...fone('emTelPais', 'emTelefone'), cheio('emRelacao')];
    else r = [marcar('assinatura', assinou > 60 ? '' : x.faltaAssinatura), marcar('foto', foto ? '' : x.faltaFoto)];
    if (r.every(Boolean)) return true;
    const c = secoes[n].querySelector('.ruim'); c.scrollIntoView({ block: 'center' }); c.querySelector('input:not([type=file]),select')?.focus({ preventScroll: true });
    return false;
  }

  // assinatura
  const cv = $('canvas'), g = cv.getContext('2d'); let ult = null;
  const limpar = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); assinou = 0; }; limpar();
  const ponto = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height]; };
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); ult = ponto(e); });
  cv.addEventListener('pointermove', (e) => { if (!ult) return; const p = ponto(e); g.strokeStyle = '#000'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(...ult); g.lineTo(...p); g.stroke(); assinou += Math.hypot(p[0] - ult[0], p[1] - ult[1]); ult = p; if (assinou > 60) marcar('assinatura', ''); });
  ['pointerup', 'pointercancel'].forEach((ev) => cv.addEventListener(ev, () => { ult = null; }));
  $('.f-limpar').onclick = limpar;

  // foto (só sai do aparelho quando o formulário é enviado)
  const video = $('video'), img = $('.f-quadro img');
  function desligar() { stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; video.hidden = true; $('.f-trocar').hidden = true; $('.f-camera').textContent = foto ? x.outra : x.abrirCamera; }
  function guardarFoto(fonte, w, h) {
    const nova = imagemAte(fonte, w, h, 300_000); if (!nova) return marcar('foto', x.fotoGrande);
    foto = nova; img.src = foto; img.hidden = false; marcar('foto', ''); desligar();
  }
  async function ligar() {
    desligar();
    try {
      const evitar = evitarCamera?.(), tam = { width: { ideal: 1280 }, height: { ideal: 720 } };
      const abrir = (filtro) => navigator.mediaDevices.getUserMedia({ video: { ...filtro, ...tam }, audio: false });
      let s = qual < 0 ? await abrir({ facingMode: 'user' }) : await abrir({ deviceId: { exact: cameras[qual].deviceId } });
      cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.deviceId !== evitar);
      const atual = s.getVideoTracks()[0].getSettings().deviceId;
      if (evitar && atual === evitar && cameras.length) { s.getTracks().forEach((t) => t.stop()); qual = 0; s = await abrir({ deviceId: { exact: cameras[0].deviceId } }); } // a câmera da balança não serve para o rosto
      else qual = cameras.findIndex((d) => d.deviceId === atual);
      if (!aberto || passo !== 2) return s.getTracks().forEach((t) => t.stop());
      stream = s; video.srcObject = s; img.hidden = true; video.hidden = false; await video.play().catch(() => {});
      $('.f-camera').textContent = x.tirar; $('.f-trocar').hidden = cameras.length < 2; marcar('foto', '');
    } catch { marcar('foto', x.semCamera); if (foto) img.hidden = false; }
  }
  // A foto é sempre tirada na hora, nunca do álbum. Só onde o navegador não abre a câmera dentro da página
  // (Wi-Fi local em http ou navegador embutido) usa o aplicativo de câmera do celular.
  if (!navigator.mediaDevices?.getUserMedia) { $('.f-camera').hidden = true; $('.f-arquivo').hidden = false; }
  $('.f-camera').onclick = () => (stream ? video.videoWidth && guardarFoto(video, video.videoWidth, video.videoHeight) : ligar());
  $('.f-trocar').onclick = () => { qual = (qual + 1) % cameras.length; ligar(); };
  $('.f-arquivo input').onchange = async (e) => { const a = e.target.files[0]; e.target.value = ''; if (!a) return; if (Date.now() - a.lastModified > 5 * 60_000) return marcar('foto', x.fotoAntiga); try { const b = await createImageBitmap(a); guardarFoto(b, b.width, b.height); } catch { marcar('foto', x.semCamera); } };

  form.addEventListener('input', (e) => { const n = e.target.name; if (n && $(`.f-${n}`)?.classList.contains('ruim')) marcar(n, ''); });
  if (aoPular) $('.f-pular').onclick = () => aoPular();
  if (aoAusente) $('.f-ausente').onclick = () => aoAusente();
  $('.f-voltar').onclick = () => (passo ? mostrar(passo - 1) : aoSair());
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!conferir(passo)) return;
    if (passo < 2) { aoAvancar?.({ primeiroNome: v('primeiroNome'), sobrenome: v('sobrenome') }); return mostrar(passo + 1); }
    const b = $('.f-principal'); b.disabled = true; b.textContent = x.enviando; $('.f-geral').hidden = true;
    const dados = { assinatura: imagemAte(cv, cv.width, cv.height, 180_000, { tipo: 'image/png', lados: [900, 700, 500, 350] }), foto };
    for (const c of form.elements) if (c.name && c.name !== 'email2') dados[c.name] = c.value.trim();
    try { await enviar(dados); } catch (err) {
      if (!aberto) return;
      const n = /^CAMPO_(\w+)$/.exec(err.codigo || '')?.[1], c = n && $(`.f-${n}`);
      if (c) { mostrar(secoes.findIndex((s) => s.contains(c))); marcar(n, x.erroCampo); c.scrollIntoView({ block: 'center' }); }
      else { $('.f-geral').textContent = x.erro; $('.f-geral').hidden = false; if (aoPular) $('.f-pular').hidden = false; }
    } finally { if (aberto) { b.disabled = false; b.textContent = passo === 2 ? x.enviar : x.continuar; } }
  });
  for (const [n, valor] of Object.entries(valores)) if (form.elements[n]) form.elements[n].value = valor;
  mostrar(0);
  // o que a pessoa já digitou (para trocar o idioma sem perder nada); os valores de fábrica ficam de fora
  const digitados = () => Object.fromEntries([...form.elements].filter((c) => c.name && c.value && (c.options ? !c.selectedOptions[0]?.defaultSelected : c.value !== c.defaultValue)).map((c) => [c.name, c.value]));
  return { digitados, fechar() { aberto = false; desligar(); foto = ''; el.innerHTML = ''; } };
}
