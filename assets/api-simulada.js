(() => {
  // <define:process.env>
  var define_process_env_default = {};

  // netlify/functions/_lib/util.mjs
  var env = (k, padrao = "") => (define_process_env_default[k] ?? "").trim() || padrao;
  var ErroHttp = class extends Error {
    constructor(status, codigo, mensagem) {
      super(mensagem || codigo);
      this.status = status;
      this.codigo = codigo;
    }
  };
  function normTexto(s) {
    return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  function mascararNome(nome) {
    const p2 = String(nome ?? "").trim().split(/\s+/).filter(Boolean);
    if (p2.length <= 1) return p2[0] || "";
    return `${p2[0]} ${p2[p2.length - 1][0].toUpperCase()}.`;
  }
  var FUSO = () => env("FUSO_OPERACAO", "-03:00");
  var ZONA = () => env("ZONA_OPERACAO", "America/Sao_Paulo");
  function hojeLocal(agora = /* @__PURE__ */ new Date()) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA() }).format(agora);
  }
  function horaLocal(iso) {
    if (!iso) return "";
    return new Intl.DateTimeFormat("pt-BR", { timeZone: ZONA(), hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  }

  // netlify/functions/_lib/demo.mjs
  var p = (first, last, doc = "", fone = "") => ({
    fields: [
      { label: "First Name", value: first },
      { label: "Last Name", value: last },
      ...doc ? [{ label: "Passport", value: doc }] : [],
      ...fone ? [{ label: "Mobile", value: fone }] : []
    ]
  });
  var refazSempre = (orderNumber) => ["DEMO101", "DEMO105"].includes(orderNumber);
  function reservasDemo(dataLocal) {
    const as = (hhmm) => (/* @__PURE__ */ new Date(`${dataLocal}T${hhmm}:00${FUSO()}`)).toISOString();
    const item = (produto, codigo, hhmm, pax, participants) => ({
      productName: produto,
      productCode: codigo,
      startTime: as(hhmm),
      startTimeLocal: `${dataLocal} ${hhmm}:00`,
      quantities: [{ optionLabel: "Adulto", value: pax }],
      totalQuantity: pax,
      participants
    });
    return [
      {
        orderNumber: "DEMO101",
        status: "CONFIRMED",
        customer: { firstName: "Maria", lastName: "Souza", mobile: "+55 21 99876-5432", email: "maria@example.com", countryCode: "BR" },
        items: [item("Voo Cristo Redentor 12 min", "PCRISTO", "10:00", 2, [p("Maria", "Souza", "FZ123456"), p("Jo\xE3o", "Souza", "FZ654321")])]
      },
      {
        orderNumber: "DEMO102",
        status: "CONFIRMED",
        customer: { firstName: "John", lastName: "Miller", phone: "+1 415 555 0134", email: "john@example.com", countryCode: "US" },
        items: [item("Doors Off 30 min (voo sem portas)", "PDOORS", "11:00", 3, [p("John", "Miller", "X1234567"), p("Emma", "Miller", "X7654321"), p("Liam", "Miller", "")])]
      },
      {
        orderNumber: "DEMO103",
        status: "CONFIRMED",
        customer: { firstName: "Luc\xEDa", lastName: "Garc\xEDa", mobile: "+54 9 11 5555-0199", countryCode: "AR" },
        items: [item("Voo Cristo Redentor 12 min", "PCRISTO", "10:00", 1, [])]
      },
      {
        orderNumber: "DEMO104",
        status: "CONFIRMED",
        customer: { firstName: "Maria", lastName: "Oliveira", mobile: "+55 21 98888-1111", countryCode: "BR" },
        items: [item("Voo Rio Completo 30 min", "PRIO30", "14:30", 2, [p("Maria", "Oliveira", "BR998877"), p("Pedro", "Oliveira", "BR112233")])]
      },
      {
        // mesmo nome da DEMO101, outra reserva: mostra a tela de escolha
        orderNumber: "DEMO105",
        status: "CONFIRMED",
        customer: { firstName: "Maria", lastName: "Souza", mobile: "+55 11 97777-2222", countryCode: "BR" },
        items: [item("Voo sem portas 15 min", "PDOORS", "16:00", 1, [p("Maria", "Souza", "FZ123456")])]
      }
    ];
  }

  // netlify/functions/_lib/rezdy.mjs
  var campo = (fields, re) => (fields || []).find((f) => re.test(f?.label || ""))?.value?.trim() || "";
  function normalizarReserva(b) {
    const c = b.customer || {};
    const nomeCliente = (c.name || `${c.firstName || ""} ${c.lastName || ""}`).trim();
    const reDoc = new RegExp(env("REZDY_CAMPO_PASSAPORTE", "passport|passaporte|pasaporte|documento|document|rg|cpf"), "i");
    return {
      orderNumber: b.orderNumber,
      status: b.status,
      cliente: {
        nome: nomeCliente,
        primeiroNome: c.firstName || nomeCliente.split(" ")[0] || "",
        sobrenome: c.lastName || nomeCliente.split(" ").slice(1).join(" "),
        email: c.email || "",
        telefone: c.mobile || c.phone || "",
        pais: c.countryCode || "",
        idioma: c.preferredLanguage || ""
      },
      documentosReserva: (b.fields || []).filter((f) => reDoc.test(f?.label || "")).map((f) => f.value).filter(Boolean),
      itens: (b.items || []).map((it, indice) => {
        const pax = (it.quantities || []).reduce((s, q) => s + Number(q.value || 0), 0) || Number(it.totalQuantity || 0) || 1;
        const participantes = (it.participants || []).map((p2) => {
          const primeiro = campo(p2.fields, /^first ?name$|^nome$|primeiro/i);
          const ultimo = campo(p2.fields, /^last ?name$|sobrenome|apellido/i);
          return {
            nome: `${primeiro} ${ultimo}`.trim(),
            primeiroNome: primeiro,
            sobrenome: ultimo,
            documento: campo(p2.fields, reDoc),
            telefone: campo(p2.fields, /phone|mobile|telefone|celular|whats/i)
          };
        });
        return {
          indice,
          produto: it.productName || "",
          productCode: it.productCode || "",
          inicio: it.startTime || "",
          inicioLocal: it.startTimeLocal || "",
          pax,
          participantes
        };
      })
    };
  }
  function procurar(reservas2, termo, tipo = "auto") {
    const t = String(termo || "").trim();
    if (t.length < 3) return [];
    const digitos = t.replace(/\D/g, "");
    const doc = t.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const palavras = normTexto(t).split(" ").filter((p2) => p2.length >= 2);
    const fim = (s, n) => String(s || "").replace(/\D/g, "").slice(-n);
    const casa = (r) => {
      const docs = [...r.documentosReserva, ...r.itens.flatMap((i) => i.participantes.map((p2) => p2.documento))].map((d) => String(d).toUpperCase().replace(/[^A-Z0-9]/g, "")).filter(Boolean);
      const fones = [r.cliente.telefone, ...r.itens.flatMap((i) => i.participantes.map((p2) => p2.telefone))].filter(Boolean);
      const nomes = [r.cliente.nome, ...r.itens.flatMap((i) => i.participantes.map((p2) => p2.nome))].map(normTexto).filter(Boolean);
      if ((tipo === "auto" || tipo === "reserva") && doc.length >= 4 && String(r.orderNumber).toUpperCase() === doc) return true;
      if ((tipo === "auto" || tipo === "telefone") && digitos.length >= 8 && digitos.length === t.replace(/[\s()+.-]/g, "").length) {
        const n = Math.min(10, digitos.length);
        if (fones.some((f) => fim(f, n).length === n && fim(f, n) === fim(digitos, n))) return true;
      }
      if ((tipo === "auto" || tipo === "passaporte") && doc.length >= 5 && docs.includes(doc)) return true;
      if ((tipo === "auto" || tipo === "nome") && palavras.length && /[a-z]/i.test(t)) {
        if (nomes.some((n) => palavras.every((p2) => n.split(" ").some((w) => w.startsWith(p2))))) return true;
      }
      return false;
    };
    return reservas2.filter(casa);
  }

  // netlify/functions/_lib/alocacao.mjs
  function configDoProduto(frota, productCode) {
    const esp = frota.produtos?.[productCode] || {};
    return {
      pesoMinValidoKg: esp.pesoMinValidoKg ?? frota.pesoMinValidoKg ?? 25,
      pesoMaxPassageiroKg: esp.pesoMaxPassageiroKg ?? frota.pesoMaxPassageiroKg ?? 130,
      aeronaves: esp.aeronaves || frota.padrao?.aeronaves || []
    };
  }
  function novaSessao(cfg) {
    return { aeronaves: cfg.aeronaves.map((a) => ({ ...a, pax: [] })), pendentes: [] };
  }
  var carga = (a) => a.pax.reduce((s, p2) => s + p2.peso, 0);
  var livre = (a) => ({ assentos: a.assentos - a.pax.length, kg: a.cargaMaxKg - carga(a) });
  function sugerirAssentos(a) {
    const ordem = a.ordemAssentos || [];
    [...a.pax].sort((x, y) => y.peso - x.peso).forEach((p2, i) => {
      p2.assento = ordem[i] || `Assento ${i + 1}`;
    });
  }
  function alocar(sessao, cfg, grupo) {
    const s = sessao ? structuredClone(sessao) : novaSessao(cfg);
    for (const a of cfg.aeronaves) if (!s.aeronaves.some((x) => x.id === a.id)) s.aeronaves.push({ ...a, pax: [] });
    const ids = new Set(grupo.pax.map((p2) => p2.id));
    for (const a of s.aeronaves) a.pax = a.pax.filter((p2) => !ids.has(p2.id));
    s.pendentes = s.pendentes.filter((p2) => !ids.has(p2.id));
    const base = (p2) => ({ id: p2.id, nome: p2.nome, peso: Math.round(p2.peso * 10) / 10, orderNumber: grupo.orderNumber, ...p2.formPendente ? { formPendente: true } : {} });
    const pendente = (p2, motivo) => s.pendentes.push({ ...base(p2), motivo });
    const aptos = [];
    for (const p2 of grupo.pax) {
      if (!(p2.peso >= cfg.pesoMinValidoKg)) pendente(p2, "PESO_INVALIDO");
      else if (p2.peso > cfg.pesoMaxPassageiroKg) pendente(p2, "PESO_ACIMA_LIMITE");
      else aptos.push(p2);
    }
    if (aptos.length) {
      const total = aptos.reduce((x, p2) => x + p2.peso, 0);
      const cabe = (a, n, kg) => livre(a).assentos >= n && livre(a).kg >= kg;
      const mesmaReserva = s.aeronaves.find((a) => a.pax.some((p2) => p2.orderNumber === grupo.orderNumber) && cabe(a, aptos.length, total));
      const inteira = mesmaReserva || s.aeronaves.find((a) => cabe(a, aptos.length, total));
      if (inteira) {
        inteira.pax.push(...aptos.map(base));
      } else {
        for (const p2 of [...aptos].sort((x, y) => y.peso - x.peso)) {
          const a = s.aeronaves.find((x) => x.pax.some((q) => q.orderNumber === grupo.orderNumber) && cabe(x, 1, p2.peso)) || s.aeronaves.find((x) => cabe(x, 1, p2.peso));
          if (a) a.pax.push(base(p2));
          else pendente(p2, "SEM_CAPACIDADE");
        }
      }
    }
    s.aeronaves.forEach(sugerirAssentos);
    const resultado = grupo.pax.map((p2) => {
      const a = s.aeronaves.find((x) => x.pax.some((q) => q.id === p2.id));
      if (a) {
        const q = a.pax.find((x) => x.id === p2.id);
        return { id: p2.id, nome: p2.nome, aeronave: a.id, aeronaveNome: a.nome, assento: q.assento };
      }
      const pend = s.pendentes.find((x) => x.id === p2.id);
      return { id: p2.id, nome: p2.nome, pendente: true, motivo: pend?.motivo };
    });
    return { sessao: s, resultado };
  }
  function resumoSessao(s) {
    return {
      aeronaves: s.aeronaves.map((a) => ({
        id: a.id,
        nome: a.nome,
        assentos: a.assentos,
        cargaMaxKg: a.cargaMaxKg,
        ocupados: a.pax.length,
        cargaKg: Math.round(carga(a) * 10) / 10,
        pax: a.pax
      })),
      pendentes: s.pendentes
    };
  }

  // netlify/functions/_lib/jotform.mjs
  var LIMITES = {
    primeiroNome: 40,
    sobrenome: 60,
    passaporte: 30,
    telPais: 5,
    telefone: 20,
    email: 120,
    instagram: 60,
    nascimento: 10,
    rua: 120,
    complemento: 80,
    cidade: 80,
    estado: 60,
    cep: 16,
    pais: 2,
    emNome: 100,
    emTelPais: 5,
    emTelefone: 20,
    emRelacao: 60
  };
  var OPCIONAIS = /* @__PURE__ */ new Set(["instagram", "complemento"]);
  function validarFormulario(bruto, agora = /* @__PURE__ */ new Date()) {
    const falha = (campo2) => {
      throw new ErroHttp(400, `CAMPO_${campo2}`, "Confira os dados do formul\xE1rio");
    };
    const d = {};
    for (const [campo2, max] of Object.entries(LIMITES)) {
      const v = String(bruto?.[campo2] ?? "").replace(/[\x00-\x1f\x7f]/g, " ").trim();
      if (v.length > max || !v && !OPCIONAIS.has(campo2)) falha(campo2);
      d[campo2] = v;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) falha("email");
    for (const [p2, t] of [["telPais", "telefone"], ["emTelPais", "emTelefone"]]) {
      if (!/^\+?\d{1,4}$/.test(d[p2])) falha(p2);
      const n = d[t].replace(/\D/g, "").length;
      if (n < 6 || n > 15) falha(t);
    }
    if (!/^[A-Z]{2}$/.test(d.pais)) falha("pais");
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.nascimento), dia = m && /* @__PURE__ */ new Date(`${d.nascimento}T12:00:00Z`);
    if (!m || Number.isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== d.nascimento || dia > agora || Number(m[1]) < 1900) falha("nascimento");
    for (const [campo2, re, max] of [["assinatura", /^data:image\/png;base64,[A-Za-z0-9+/=]+$/, 2e5], ["foto", /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, 4e5]]) {
      const v = String(bruto?.[campo2] ?? "");
      if (v.length < 200 || v.length > max || !re.test(v)) {
        console.warn(`[formul\xE1rio] ${campo2} recusada: ${v.length} caracteres, limite ${max}, come\xE7o "${v.slice(0, 22)}"`);
        falha(campo2);
      }
      d[campo2] = v;
    }
    return d;
  }

  // netlify/functions/_lib/andamento.mjs
  var ETAPAS = ["confirmando", "dados", "qr", "selfie", "pesagem", "fim", "livre"];
  var VALE_MS = 5 * 6e4;
  var FIM_MS = 6e4;
  function lerAndamento(c) {
    const indice = c.indice == null ? null : Number(c.indice);
    if (!/^[a-z0-9]{8,32}$/.test(c.aparelho || "") || !ETAPAS.includes(c.etapa) || indice !== null && !(Number.isInteger(indice) && indice >= 0 && indice < 100)) throw new ErroHttp(400, "ETAPA", "Etapa inv\xE1lida");
    return { aparelho: c.aparelho, etapa: c.etapa, indice, nome: String(c.nome || "").trim().slice(0, 80) };
  }
  function montarAndamento({ etapa, indice, nome: digitado }, reserva, origem, agora = /* @__PURE__ */ new Date()) {
    const p2 = reserva.passageiros[indice ?? 0] || {}, nome = `${p2.primeiroNome || ""} ${p2.sobrenome || ""}`.trim() || (reserva.semReserva ? digitado || "Novo passageiro" : "");
    return {
      etapa,
      origem,
      id: `${reserva.orderNumber}:${reserva.item}:${indice ?? 0}`,
      nome: nome || `Passageiro ${(indice ?? 0) + 1}`,
      numero: (indice ?? 0) + 1,
      total: reserva.passageiros.length,
      orderNumber: reserva.orderNumber,
      semReserva: Boolean(reserva.semReserva),
      produto: reserva.produto,
      horario: reserva.horario,
      em: agora.toISOString()
    };
  }
  var aoVivo = (lista, agora = Date.now()) => lista.filter((x) => x && x.etapa !== "livre" && agora - new Date(x.em).getTime() < (x.etapa === "fim" ? FIM_MS : VALE_MS)).filter((x, _, l) => x.etapa !== "qr" || !l.some((y) => y.id === x.id && y.etapa !== "qr")).sort((a, b) => b.em.localeCompare(a.em));

  // netlify/functions/_lib/avulso.mjs
  var ehAvulso = (orderNumber) => /^SR-[0-9A-Z]{8}$/.test(String(orderNumber || ""));
  function itemAvulso(orderNumber, data) {
    const it = { indice: 0, produto: "Sem reserva", productCode: "", inicio: (/* @__PURE__ */ new Date(`${data}T12:00:00-03:00`)).toISOString(), pax: 1, participantes: [], semReserva: true };
    return { it, r: { orderNumber, cliente: { nome: "", primeiroNome: "", sobrenome: "", idioma: "", telefone: "", email: "", pais: "" }, documentosReserva: [], itens: [it] } };
  }
  function conferirPesos(cfg, grupo) {
    return grupo.pax.map(({ id, nome, peso }) => {
      const motivo = !(peso >= cfg.pesoMinValidoKg) ? "PESO_INVALIDO" : peso > cfg.pesoMaxPassageiroKg ? "PESO_ACIMA_LIMITE" : "";
      return { id, nome, ...motivo ? { pendente: true, motivo } : {} };
    });
  }

  // netlify/functions/_lib/consolidado.mjs
  function consolidar({ data, reservas: reservas2, checkins = {}, termos = {}, fichas = {}, sessoes = [] }) {
    const lugar = /* @__PURE__ */ new Map();
    for (const s of sessoes) {
      for (const a of s.aeronaves) for (const p2 of a.pax) lugar.set(p2.id, { aeronave: a.nome, assento: p2.assento || "" });
      for (const p2 of s.pendentes) lugar.set(p2.id, { motivo: p2.motivo });
    }
    const linhas = [], vistos = /* @__PURE__ */ new Set();
    const linha = (id, base, ck) => {
      const l = lugar.get(id) || {};
      return {
        id,
        ...base,
        situacao: !ck ? "falta" : ck.pendente ? "pendente" : "feito",
        peso: ck?.peso ?? null,
        manual: Boolean(ck?.manual),
        hora: ck?.em ? horaLocal(ck.em) : "",
        aeronave: ck ? l.aeronave || ck.aeronaveNome || "" : "",
        assento: ck ? l.assento || ck.assento || "" : "",
        motivo: ck?.pendente ? ck.motivo || l.motivo || "" : ""
      };
    };
    for (const r of reservas2) for (const it of r.itens) {
      if (!it.inicio || hojeLocal(new Date(it.inicio)) !== data) continue;
      const k = `${r.orderNumber}-${it.indice}`, reg = checkins[k], pre = termos[k];
      vistos.add(k);
      for (let i = 0; i < Math.max(it.pax, it.participantes.length); i++) {
        const p2 = it.participantes[i] || {}, f = pre?.pax?.[i], ck = reg?.pax?.[i], titular = i === 0;
        const nome = `${f?.primeiroNome || p2.primeiroNome || ""} ${f?.sobrenome || p2.sobrenome || ""}`.trim() || (titular && !it.participantes.length ? r.cliente.nome : "");
        linhas.push(linha(`${r.orderNumber}:${it.indice}:${i}`, {
          nome: nome || ck?.nome || `Passageiro ${i + 1}`,
          horario: horaLocal(it.inicio),
          inicio: it.inicio,
          produto: it.produto,
          orderNumber: r.orderNumber,
          titular: r.cliente.nome,
          documento: p2.documento || (titular ? r.documentosReserva[0] || "" : ""),
          telefone: p2.telefone || r.cliente.telefone,
          email: r.cliente.email,
          pais: r.cliente.pais,
          idioma: r.cliente.idioma,
          termo: Boolean(f?.ok)
        }, ck));
      }
    }
    for (const [k, reg] of Object.entries(checkins)) {
      if (vistos.has(k) || !reg?.orderNumber) continue;
      const f = fichas[`${k}-0`] || {};
      for (const [i, ck] of Object.entries(reg.pax || {})) linhas.push(linha(`${reg.orderNumber}:${reg.item}:${i}`, {
        nome: ck.nome || `Passageiro ${Number(i) + 1}`,
        horario: reg.semReserva ? "" : horaLocal(reg.inicio),
        inicio: reg.inicio,
        produto: reg.produto,
        orderNumber: reg.orderNumber,
        titular: "",
        documento: f.passaporte || "",
        telefone: [f.telPais, f.telefone].filter(Boolean).join(" "),
        email: f.email || "",
        pais: f.pais || "",
        idioma: "",
        termo: Boolean(termos[k]?.pax?.[i]?.ok),
        foraDaLista: !reg.semReserva
      }, ck));
    }
    linhas.sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)) || a.orderNumber.localeCompare(b.orderNumber) || a.id.localeCompare(b.id, "en", { numeric: true }));
    const conta = (f) => linhas.filter(f).length;
    return {
      passageiros: linhas,
      totais: {
        total: linhas.length,
        feitos: conta((l) => l.situacao === "feito"),
        faltam: conta((l) => l.situacao === "falta"),
        pendentes: conta((l) => l.situacao === "pendente"),
        semTermo: conta((l) => !l.termo),
        pesoKg: Math.round(linhas.reduce((s, l) => s + (l.peso || 0), 0) * 10) / 10
      }
    };
  }

  // netlify/functions/_lib/frota.json
  var frota_default = {
    _leia: "VALORES PROVIS\xD3RIOS \u2014 a opera\xE7\xE3o precisa confirmar assentos e carga \xFAtil (kg de passageiros) de cada aeronave. 'padrao' vale para todo produto que n\xE3o estiver em 'produtos' (chave = productCode do Rezdy).",
    pesoMinValidoKg: 25,
    pesoMaxPassageiroKg: 130,
    padrao: {
      aeronaves: [
        { id: "A1", nome: "Aeronave 1", assentos: 3, cargaMaxKg: 280, ordemAssentos: ["Frente", "Tr\xE1s esquerda", "Tr\xE1s direita"] },
        { id: "A2", nome: "Aeronave 2", assentos: 3, cargaMaxKg: 280, ordemAssentos: ["Frente", "Tr\xE1s esquerda", "Tr\xE1s direita"] }
      ]
    },
    produtos: {
      PDOORS: {
        pesoMaxPassageiroKg: 120,
        aeronaves: [
          { id: "D1", nome: "Aeronave sem portas", assentos: 3, cargaMaxKg: 270, ordemAssentos: ["Frente", "Tr\xE1s esquerda", "Tr\xE1s direita"] }
        ]
      }
    }
  };

  // previa/api-simulada.js
  var CHAVE = "previa-totem-dados";
  var ler = () => {
    try {
      return JSON.parse(localStorage.getItem(CHAVE)) || {};
    } catch {
      return {};
    }
  };
  var gravar = (d) => localStorage.setItem(CHAVE, JSON.stringify(d));
  var PIN = "1234";
  var Erro = class extends Error {
    constructor(status, msg, codigo) {
      super(msg);
      this.status = status;
      this.codigo = codigo;
    }
  };
  var amanha = (d) => hojeLocal(new Date((/* @__PURE__ */ new Date(`${d}T12:00:00Z`)).getTime() + 864e5));
  var reservas = (data) => reservasDemo(data).map(normalizarReserva);
  var preDe = (db, data, o, i) => db[`pre/${data}/${o}-${i}`] || { pax: {} };
  function token(o, i, data, feitos) {
    const marca = ("p" + feitos.join("")).padEnd(22, "x").slice(0, 22);
    return `VR1.${o}.${i}.${data.replace(/-/g, "")}.${marca}`;
  }
  var nomeNoToken = (p2) => "~" + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([p2.primeiroNome.slice(0, 40), p2.sobrenome.slice(0, 60)])))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  function doToken(b) {
    try {
      const [primeiroNome, sobrenome] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
      return { primeiroNome: String(primeiroNome), sobrenome: String(sobrenome) };
    } catch {
      return null;
    }
  }
  function lerToken(t) {
    const m = /^VR1\.([A-Za-z0-9-]{1,40})\.(\d{1,2})\.(\d{8})\.p([0-9]*)x*(?:~([\w-]+))?$/.exec(String(t || "").trim());
    if (!m) throw new Erro(400, "C\xF3digo inv\xE1lido", "TOKEN");
    return { orderNumber: m[1], item: Number(m[2]), data: `${m[3].slice(0, 4)}-${m[3].slice(4, 6)}-${m[3].slice(6)}`, feitos: m[4].split("").map(Number), pessoa: m[5] ? doToken(m[5]) : null };
  }
  function itemDe(o, i, data) {
    if (ehAvulso(o) && Number(i) === 0) return itemAvulso(o, data);
    const r = reservas(data).find((x) => x.orderNumber === o);
    const it = r?.itens[i];
    if (!it) throw new Erro(404, "Reserva n\xE3o encontrada");
    return { r, it };
  }
  function montar(r, it, data) {
    const db = ler();
    const feito = db[`checkin/${data}/${r.orderNumber}-${it.indice}`];
    const pre = preDe(db, data, r.orderNumber, it.indice);
    return {
      orderNumber: r.orderNumber,
      item: it.indice,
      data,
      produto: it.produto,
      semReserva: Boolean(it.semReserva),
      horario: it.semReserva ? "" : horaLocal(it.inicio),
      titular: mascararNome(r.cliente.nome),
      passageiros: Array.from({ length: Math.max(it.pax, it.participantes.length) }, (_, i) => {
        const p2 = it.participantes[i] || (i === 0 && !it.participantes.length ? r.cliente : {});
        const ja = feito?.pax?.[i];
        const f = pre.pax[i];
        return { indice: i, primeiroNome: f?.primeiroNome || p2.primeiroNome || "", sobrenome: f?.sobrenome || p2.sobrenome || "", formOk: Boolean(f) && !(refazSempre(r.orderNumber) && ja && ja.em >= (f.em || "")), feito: Boolean(ja) && !refazSempre(r.orderNumber), aeronaveNome: ja?.aeronaveNome, pendente: ja?.pendente };
      })
    };
  }
  var marcarForms = (data, o, i, indices, extra = {}) => {
    const db = ler();
    const k = `pre/${data}/${o}-${i}`;
    db[k] = db[k] || { pax: {} };
    for (const x of indices) db[k].pax[x] = { ok: true, em: (/* @__PURE__ */ new Date()).toISOString(), ...extra[x] || db[k].pax[x] || {} };
    gravar(db);
  };
  var pesagemDesde = 0;
  var rotas = {
    "GET config": () => ({ demo: true, previa: true, estacao: true, jotform: { ativo: false }, pinDemo: PIN, exigeChave: false }),
    "POST buscar": (c) => {
      const termo = String(c.termo || "").trim();
      if (!/\d/.test(termo) && normTexto(termo).split(" ").filter((p2) => p2.length >= 2).length < 2) throw new Erro(400, "Digite nome e sobrenome", "NOME");
      const data = hojeLocal();
      const resultados = [];
      for (const r of procurar(reservas(data), c.termo, c.tipo || "auto")) for (const it of r.itens) resultados.push(montar(r, it, data));
      return { resultados, demo: true };
    },
    "POST celular-buscar": (c) => {
      const termo = String(c.termo || "").trim();
      const sob = normTexto(c.sobrenome).split(" ")[0] || "";
      if (!/\d/.test(termo) || sob.length < 2) throw new Erro(400, "Informe os dois dados");
      const hoje = hojeLocal();
      const resultados = [];
      for (const data of [hoje, amanha(hoje)]) {
        for (const r of procurar(reservas(data), termo, "auto").filter((r2) => [r2.cliente.nome, ...r2.itens.flatMap((i) => i.participantes.map((p2) => p2.nome))].some((n) => normTexto(n).split(" ").includes(sob)))) {
          for (const it of r.itens) {
            const m = montar(r, it, data);
            resultados.push({ ...m, acesso: token(r.orderNumber, it.indice, data, m.passageiros.filter((p2) => p2.formOk).map((p2) => p2.indice)) });
          }
        }
      }
      return { resultados, demo: true };
    },
    "POST celular-estado": (c) => {
      const t = lerToken(c.acesso);
      const { r, it } = itemDe(t.orderNumber, t.item, t.data);
      return montar(r, it, t.data);
    },
    // a prévia não tem servidor: confere os campos e descarta tudo, menos o nome (nada vai ao Jotform)
    "POST celular-form": (c) => {
      const t = lerToken(c.acesso);
      const { r, it } = itemDe(t.orderNumber, t.item, t.data), d = validarFormulario(c.dados);
      marcarForms(t.data, r.orderNumber, it.indice, [Number(c.indice)], { [c.indice]: { primeiroNome: d.primeiroNome, sobrenome: d.sobrenome } });
      const m = montar(r, it, t.data);
      return { enviado: true, reserva: m, acesso: token(r.orderNumber, it.indice, t.data, m.passageiros.filter((p2) => p2.formOk).map((p2) => p2.indice)) };
    },
    "POST totem-form": (c) => {
      const data = hojeLocal(), { r, it } = itemDe(c.orderNumber, Number(c.item), data), d = validarFormulario(c.dados);
      marcarForms(data, r.orderNumber, it.indice, [Number(c.indice)], { [c.indice]: { primeiroNome: d.primeiroNome, sobrenome: d.sobrenome } });
      if (it.semReserva) {
        const { assinatura, foto, ...ficha } = d, db = ler(), limite = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
        for (const k of Object.keys(db)) if (k.startsWith("ficha/") && k.split("/")[1] < limite) delete db[k];
        db[`ficha/${data}/${r.orderNumber}-0-${Number(c.indice)}`] = ficha;
        gravar(db);
        rotas["POST foto"]({ orderNumber: r.orderNumber, item: 0, indice: c.indice, foto });
      }
      return { enviado: true, reserva: montar(r, it, data), ...it.semReserva ? { acesso: token(r.orderNumber, 0, data, [0]) + nomeNoToken(d) } : {} };
    },
    "GET ficha": (_c, url, headers) => {
      if (headers["x-painel-pin"] !== PIN) throw new Erro(403, "PIN incorreto (na pr\xE9via: 1234)");
      return { ficha: ler()[`ficha/${url.searchParams.get("data")}/${String(url.searchParams.get("id")).replaceAll(":", "-")}`] || null };
    },
    "POST totem-qr": (c) => {
      const t = lerToken(c.token);
      if (t.data !== hojeLocal()) throw new Erro(409, "Este c\xF3digo \xE9 de outro dia", "DATA");
      const { r, it } = itemDe(t.orderNumber, t.item, t.data);
      marcarForms(t.data, r.orderNumber, it.indice, t.feitos, t.pessoa ? { 0: { ...t.pessoa, em: (/* @__PURE__ */ new Date()).toISOString() } } : {});
      return montar(r, it, t.data);
    },
    "POST demo-qr": (c) => {
      const data = hojeLocal();
      const { it } = itemDe(c.orderNumber, 0, data);
      const todos = Array.from({ length: Math.max(it.pax, it.participantes.length) }, (_, i) => i);
      return { token: token(c.orderNumber, 0, data, todos) };
    },
    // Balança de mentira, só na prévia: "sobe" depois de 4 s, mede e dá sempre 76 kg.
    "POST pesar": (c) => {
      if (c.novo) pesagemDesde = Date.now();
      const s = (Date.now() - pesagemDesde) / 1e3;
      return s < 4 ? { ligada: true, estado: "esperando" } : s < 7 ? { ligada: true, estado: "medindo", aoVivo: 76, progresso: (s - 4) / 3 } : { ligada: true, estado: "peso", kg: 76 };
    },
    "POST andamento": (c) => {
      const a = lerAndamento(c), q = c.acesso ? lerToken(c.acesso) : c, data = q.data || hojeLocal(), { r, it } = itemDe(q.orderNumber, Number(q.item), data), db = ler();
      db[`agora/${hojeLocal()}/${a.aparelho}`] = montarAndamento(a, montar(r, it, data), c.acesso ? "Celular" : "Totem");
      gravar(db);
      return { ok: true };
    },
    "GET agora": (_c, _url, headers) => {
      if (headers["x-painel-pin"] !== PIN) throw new Erro(403, "PIN incorreto (na pr\xE9via: 1234)");
      return { agora: aoVivo(Object.entries(ler()).filter(([k]) => k.startsWith(`agora/${hojeLocal()}/`)).map(([, v]) => v)) };
    },
    "POST pin": (c) => {
      if (c.pin !== PIN) throw new Erro(403, "PIN incorreto", "PIN");
      return { ok: true };
    },
    "POST checkin": (c) => {
      const data = hojeLocal();
      const db = ler();
      const { r, it } = itemDe(c.orderNumber, Number(c.item), data);
      if (c.passageiros.some((p2) => p2.manual) && c.pin !== PIN) throw new Erro(403, "PIN incorreto", "PIN");
      const pre = preDe(db, data, r.orderNumber, it.indice);
      const grupo = { orderNumber: r.orderNumber, pax: c.passageiros.map((p2) => ({ id: `${r.orderNumber}:${it.indice}:${p2.indice}`, nome: p2.nome, peso: Number(p2.peso), formPendente: !pre.pax[p2.indice] })) };
      const kS = `sessao/${data}/${it.productCode}/${it.inicio}`;
      const cp = configDoProduto(frota_default, it.productCode), x = it.semReserva ? { resultado: conferirPesos(cp, grupo) } : alocar(db[kS], cp, grupo);
      if (!it.semReserva) db[kS] = { ...x.sessao, produto: it.produto, productCode: it.productCode, inicio: it.inicio };
      const kC = `checkin/${data}/${r.orderNumber}-${it.indice}`;
      db[kC] ||= { orderNumber: r.orderNumber, item: it.indice, produto: it.produto, inicio: it.inicio, semReserva: it.semReserva, pax: {} };
      c.passageiros.forEach((p2, i) => {
        db[kC].pax[p2.indice] = { ...x.resultado[i], peso: grupo.pax[i].peso, manual: Boolean(p2.manual), formPendente: grupo.pax[i].formPendente, em: (/* @__PURE__ */ new Date()).toISOString() };
      });
      gravar(db);
      return {
        orderNumber: r.orderNumber,
        produto: it.produto,
        horario: it.semReserva ? "" : horaLocal(it.inicio),
        titular: mascararNome(r.cliente.nome),
        passageiros: x.resultado.map(({ nome, aeronaveNome, pendente, motivo }, i) => ({ nome, aeronaveNome, pendente, motivo, formPendente: grupo.pax[i].formPendente })),
        rezdy: { gravado: false }
      };
    },
    // fotos da balança: ficam só neste navegador (as mais antigas saem para não lotar o armazenamento)
    "POST foto": (c) => {
      const k = `previa-foto/${hojeLocal()}/${c.orderNumber}:${Number(c.item)}:${Number(c.indice)}`;
      const salvar = () => localStorage.setItem(k, String(c.foto || ""));
      const limite = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
      Object.keys(localStorage).filter((x) => x.startsWith("previa-foto/") && x.split("/")[1] < limite).forEach((x) => localStorage.removeItem(x));
      try {
        salvar();
      } catch {
        Object.keys(localStorage).filter((x) => x.startsWith("previa-foto/")).sort().slice(0, 10).forEach((x) => localStorage.removeItem(x));
        try {
          salvar();
        } catch {
        }
      }
      return { ok: true };
    },
    "GET foto": (_c, url, headers) => {
      if (headers["x-painel-pin"] !== PIN) throw new Erro(403, "PIN incorreto (na pr\xE9via: 1234)");
      return { foto: localStorage.getItem(`previa-foto/${url.searchParams.get("data")}/${url.searchParams.get("id")}`) || null };
    },
    "GET painel": (_c, url, headers) => {
      if (headers["x-painel-pin"] !== PIN) throw new Erro(403, "PIN incorreto (na pr\xE9via: 1234)");
      const data = url.searchParams.get("data") || hojeLocal();
      const db = ler();
      const sessoes = Object.entries(db).filter(([k]) => k.startsWith(`sessao/${data}/`)).map(([, s]) => ({ produto: s.produto, productCode: s.productCode, horario: horaLocal(s.inicio), inicio: s.inicio, ...resumoSessao(s) })).sort((a, b) => a.inicio.localeCompare(b.inicio));
      const porReserva = (tipo) => Object.fromEntries(Object.entries(db).filter(([k]) => k.startsWith(`${tipo}/${data}/`)).map(([k, v]) => [k.split("/").slice(2).join("/"), v]));
      return { data, sessoes, aviso: "", ...consolidar({ data, reservas: url.searchParams.get("reservas") === "nao" ? [] : reservas(data), checkins: porReserva("checkin"), termos: porReserva("pre"), fichas: porReserva("ficha"), sessoes }) };
    }
  };
  var fetchOriginal = window.fetch.bind(window);
  window.fetch = async (entrada, init = {}) => {
    const url = new URL(typeof entrada === "string" ? entrada : entrada.url, location.href);
    const m = url.pathname.match(/\/api\/([a-z-]+)$/);
    if (!m) return fetchOriginal(entrada, init);
    const metodo = (init.method || "GET").toUpperCase();
    const fn = rotas[`${metodo} ${m[1]}`];
    const resp = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });
    if (!fn) return resp({ erro: "Rota n\xE3o encontrada" }, 404);
    await new Promise((ok) => setTimeout(ok, 300));
    try {
      const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      return resp(fn(init.body ? JSON.parse(init.body) : {}, url, headers));
    } catch (e) {
      return resp({ erro: e.message, codigo: e.codigo }, e.status || 500);
    }
  };
})();
