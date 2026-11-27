
// ===================== CONFIGURAÇÃO =====================
const MOTIVOS = {
  1: "Almoço", 2: "Aquecimento", 3: "Amostra", 4: "Manutenção de ferramenta", 5: "Manutenção de máquina",
  6: "Falta de pistão de injeção", 7: "Falta de água", 8: "Falta de ar", 9: "Falta de energia",
  10: "Falta de operador", 11: "Falta de matéria-prima", 12: "Manutenção do pistão", 13: "Falta de OP",
  14: "Limpeza", 15: "Setup", 16: "Reunião/Palestra/Treinamento", 17: "Preparação de matéria-prima",
  18: "Regulagem de máquina", 20: "Atividade improdutiva", 21: "Operador", 22: "Manutenção do forno",
  23: "Manutenção do robô", 24: "Manutenção do granulado", 25: "Falta de padrão de trabalho"
};
const DESTAQUE = [15, 3, 20, 17, 13];
const META_PERF = 1.0;
// Status da performance (meta 100%)
const STATUS_PERF = [
  { ate: 0.80, nome: "Crítico", cls: "bad", ico: "✕" },
  { ate: 0.95, nome: "Atenção", cls: "warn", ico: "!" },
  { ate: 1.0001, nome: "Normal", cls: "good", ico: "✓" },
  { ate: Infinity, nome: "Acima do normal", cls: "info", ico: "▲" },
];
// Cores das barras, da matriz e do menu: verde = na meta ou acima;
// amarelo = abaixo da meta menos que FAIXA_ATENCAO_OEE; vermelho = FAIXA_ATENCAO_OEE ou mais abaixo (pontos percentuais)
const FAIXA_ATENCAO_OEE = 0.10;
const TODAS = "__todas";
// vários setores juntos (escolhidos no menu: clica no setor e clica de novo para confirmar)
const MULTI = "__grupo";
const geral = a => a === TODAS || a === MULTI;  // tela com mais de uma área: agrupa por área, sem meta única
const daArea = a => a === TODAS ? (() => true) : a === MULTI ? (r => S.grupo.includes(r.a)) : (r => r.a === a);
const nomeArea = a => a === TODAS ? "Todas as áreas" : a === MULTI ? S.grupo.join(" + ") : a;
const QUAL = "__qualidade";
const PPT = "__ppt";
const MANUT = "__manutencao";
const MELH = "__melhorias";       // tela "Melhorias e Processos" (planilha Registro de melhoria e processos)
const VIVO = "__aovivo";          // tela "Paradas ao vivo" (acompanhamento do dia para a manutenção)
const PPT_AREAS = ["Injeção Plástica", "Rebarbação", "Usinagem", "Estamparia"];  // setores da aba PPT Produção
const PPT_TEMPO_SLIDE = 15000;    // modo apresentação: troca de slide a cada 15 s
const PPT_RECARREGA = 2 * 60e3;   // a cada 2 min confere se o dados.js mudou; se mudou, recarrega (todas as abas)
const LIMITE_REFUGO = 0.03;  // meta de refugo: até 3%; acima disso é crítico
const MIN_PECAS_CODIGO = 100;  // códigos de peça com menos produção no período não entram no ranking por %

// ===================== DADOS =====================
const DADOS = window.DADOS || { registros: [], metas: {} };
const REG = DADOS.registros;
const METAS = DADOS.metas;
const AREAS = Object.keys(METAS).sort((a, b) => a.localeCompare(b, "pt-BR"));
const DATA_MAX = REG.reduce((m, r) => r.d > m ? r.d : m, "2026-01-01");
// ocorrências de refugo do Controle Geral da qualidade (formato em "qualidade (refugo)")
const REFUGO = DADOS.refugo || [];

// ===================== ESTADO =====================
// janela aberta pelo botão "Apresentar" da aba PPT (dashboard.html#apresentacao), para deixar no segundo monitor
const JANELA_APRES = location.hash === "#apresentacao";
function lerLocal(k, def) { try { const v = localStorage.getItem("painel." + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
// a janela da apresentação não grava preferências, para não mudar o que a janela principal abre
function gravarLocal(k, v) { if (JANELA_APRES) return; try { localStorage.setItem("painel." + k, JSON.stringify(v)); } catch (e) {} }

const S = {
  area: lerLocal("area", TODAS),
  tab: lerLocal("tab", "ind"),
  modo: lerLocal("modo", "mes"),
  ini: DATA_MAX, fim: DATA_MAX,
  chartBy: "tempo",
  almoco: lerLocal("almoco", false),
  ops: new Set(lerLocal("ops", [])),  // operadores selecionados (vazio = todos)
};
S.qSetor = lerLocal("qSetor", TODAS);  // setor escolhido na tela de Qualidade
S.grupo = lerLocal("grupo", []).filter(a => METAS[a]);  // setores confirmados na seleção múltipla
S.animar = "";  // setor que acabou de travar/destravar (anima uma vez)
if (S.area === MULTI && S.grupo.length < 2) S.area = S.grupo[0] || TODAS;
if (S.area !== TODAS && S.area !== MULTI && S.area !== QUAL && S.area !== MELH && S.area !== PPT && S.area !== MANUT && S.area !== VIVO && !METAS[S.area]) S.area = TODAS;
if (S.area !== MULTI) S.grupo = [];
if (!["ind", "par", "ret", "rank", "rel"].includes(S.tab)) S.tab = "ind";  // a antiga aba "Disponibilidade" virou a tela Manutenção
if (JANELA_APRES) S.area = PPT;

// ===================== DATAS =====================
const iso = d => d.toISOString().slice(0, 10);
const pd = s => new Date(s + "T00:00:00Z");
const addDias = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const segunda = s => { const d = pd(s); const w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return iso(d); };
const br = s => s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4);
const MES_ABR = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const MES_NOME = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];

function intervalo() {
  const a = S.ini;
  if (S.modo === "dia") return [a, a];
  if (S.modo === "semana") { const s = segunda(a); return [s, addDias(s, 6)]; }
  if (S.modo === "mes") { const d = pd(a); const f = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); return [a.slice(0, 8) + "01", iso(f)]; }
  if (S.modo === "ano") return [a.slice(0, 4) + "-01-01", a.slice(0, 4) + "-12-31"];
  return S.ini <= S.fim ? [S.ini, S.fim] : [S.fim, S.ini];
}
function deslocar(dir) {
  const d = pd(S.ini);
  if (S.modo === "dia") d.setUTCDate(d.getUTCDate() + dir);
  else if (S.modo === "semana") d.setUTCDate(d.getUTCDate() + 7 * dir);
  else if (S.modo === "mes") { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + dir); }
  else if (S.modo === "ano") d.setUTCFullYear(d.getUTCFullYear() + dir);
  else { const n = Math.round((pd(S.fim) - pd(S.ini)) / 864e5) + 1; S.fim = addDias(S.fim, n * dir); d.setUTCDate(d.getUTCDate() + n * dir); }
  S.ini = iso(d);
}
function rotuloIntervalo(i, f) {
  if (S.modo === "dia") return br(i);
  if (S.modo === "mes") { const d = pd(i); return MES_NOME[d.getUTCMonth()] + " de " + d.getUTCFullYear(); }
  if (S.modo === "ano") return "Ano " + i.slice(0, 4);
  return br(i) + " a " + br(f);
}
// agrupamento automático do gráfico pela extensão do período
function balde(i, f) {
  const dias = (pd(f) - pd(i)) / 864e5 + 1;
  if (dias <= 62) return { chave: r => r.d, nome: k => k.slice(8, 10) + "/" + k.slice(5, 7), passo: "dia" };
  if (dias <= 200) return { chave: r => segunda(r.d), nome: k => "sem " + k.slice(8, 10) + "/" + k.slice(5, 7), passo: "semana" };
  return { chave: r => r.d.slice(0, 7), nome: k => MES_ABR[+k.slice(5, 7) - 1] + "/" + k.slice(2, 4), passo: "mês" };
}

// ===================== CÁLCULOS =====================
function filtrar(area, comOperadores = true) {
  const [i, f] = intervalo();
  if (area === QUAL) area = S.qSetor;
  const ops = comOperadores && S.ops.size ? S.ops : null;
  const ok = daArea(area);
  return REG.filter(r => ok(r) && r.d >= i && r.d <= f && (!ops || ops.has(r.o)));
}
// Ficam fora do OEE, como no Power BI: retrabalho, sem processo e linhas em branco (sem produto e sem peças,
// ex.: dias inteiros de FALTA DE OPERADOR ou FALTA DE OP), que aparecem em card próprio.
// Linha com produto ou texto preenchido e 0 peças continua no OEE, como máquina parada.
const emBranco = r => !r.t && !String(r.p || "").trim() && !(r.q > 0);
const produtiva = r => !r.t && !emBranco(r);
// OEE, disponibilidade, performance e qualidade = média simples das linhas (cada apontamento pesa igual,
// como no Power BI e na tabela dinâmica da planilha). OEE da linha = EFIC. OEE da planilha (r.e);
// sem ela, D × P × Q. Performance com erro na planilha (r.np) fica fora da média de performance.
function calc(lista) {
  let plan = 0, pecas = 0, ref = 0, n = 0, sD = 0, sQ = 0, nP = 0, sP = 0, nE = 0, sE = 0;
  for (const r of lista) {
    if (!produtiva(r)) continue;
    plan += r.h; pecas += r.q; ref += r.r;
    n++; sD += r.D; sQ += r.Q;
    if (!r.np) { nP++; sP += r.P; }
    const e = r.e != null ? r.e : r.D * r.P * r.Q;
    if (e != null && !isNaN(e)) { nE++; sE += e; }
  }
  return {
    plan, pecas, ref,
    disp: n ? sD / n : null,
    perf: nP ? sP / nP : null,
    qual: n ? sQ / n : null,
    oee: nE ? sE / nE : null,
  };
}
function agrupar(lista, fnChave) {
  const m = new Map();
  for (const r of lista) { const k = fnChave(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
}
const metaOee = area => geral(area) || area === QUAL ? null : METAS[area];
const statusPerf = p => STATUS_PERF.find(s => p < s.ate);
function classeOee(v, meta) {
  if (v == null) return "none";
  if (v >= meta) return "good";
  if (v > meta - FAIXA_ATENCAO_OEE + 1e-9) return "warn";
  return "bad";
}

// ===================== FORMATAÇÃO =====================
const nf1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const pct = v => v == null ? "—" : nf1.format(v * 100) + "%";
const pp = v => (v > 0 ? "+" : "") + nf1.format(v * 100) + " p.p.";
function hrs(h) {
  if (!h) return "0 min";
  const t = Math.round(h * 60), H = Math.floor(t / 60), M = t % 60;
  if (!H) return M + " min";
  return nf0.format(H) + "h" + (M ? String(M).padStart(2, "0") : "");
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nomeProprio = s => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, w => w.toLowerCase());
const iniciais = s => s.split(/[\s/]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();

// ===================== GRÁFICOS =====================
const CH = {};
const cor = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function grafico(id, cfg) {
  if (CH[id]) CH[id].destroy();
  Chart.defaults.color = cor("--chart-tick");  // qualquer texto de gráfico sem cor própria segue o tema
  CH[id] = new Chart(document.getElementById(id), cfg);
}
// rótulos de valor seletivos (somente com poucas barras)
const rotulos = {
  id: "rotulos",
  afterDatasetsDraw(chart, _a, opts) {
    if (!opts || !opts.ativo) return;
    const { ctx } = chart;
    const ds = chart.data.datasets[0], meta = chart.getDatasetMeta(0);
    if (!meta || meta.hidden || meta.data.length > (opts.max || 16)) return;
    ctx.save();
    ctx.fillStyle = cor(opts.corTexto || "--chart-lbl"); ctx.font = (typeof opts.fonte === "function" ? opts.fonte() : opts.fonte) || "600 11px system-ui, sans-serif";
    const horiz = chart.options.indexAxis === "y";
    // contorno na cor do fundo: linha de meta, grade e outros elementos não atrapalham a leitura do número
    ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = cor("--surface");
    meta.data.forEach((el, i) => {
      const v = ds.data[i]; if (v == null) return;
      const txt = opts.fmt(v);
      if (horiz) { ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.strokeText(txt, el.x + 6, el.y); ctx.fillText(txt, el.x + 6, el.y); }
      else { ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.strokeText(txt, el.x, el.y - 4); ctx.fillText(txt, el.x, el.y - 4); }
    });
    ctx.restore();
  }
};
Chart.register(rotulos);
Chart.defaults.font.family = '"Barlow", system-ui, -apple-system, "Segoe UI", sans-serif';
Chart.defaults.animation.easing = "easeOutQuart";
// a fonte vem da internet: quando terminar de carregar, redesenha só os gráficos com ela (sem refazer a tela)
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => Object.values(CH).forEach(c => { try { c.update("none"); } catch (e) {} }));
// cabeçalho preso no topo: ganha uma linha embaixo quando a página rola
addEventListener("scroll", () => { const t = document.querySelector(".top"); if (t) t.classList.toggle("rolou", scrollY > 4); }, { passive: true });

function eixos(horiz, fmtVal, max) {
  const g = { color: cor("--grid") }, t = { color: cor("--chart-tick"), font: { size: 11 } };
  const val = { beginAtZero: true, grid: g, border: { display: false }, ticks: { ...t, callback: fmtVal }, suggestedMax: max };
  const cat = { grid: { display: false }, border: { color: cor("--axis") }, ticks: { ...t, autoSkip: true, maxRotation: 0 } };
  return horiz ? { x: val, y: cat } : { x: cat, y: val };
}
function tooltipBase() {
  return { backgroundColor: cor("--surface"), titleColor: cor("--ink"), bodyColor: cor("--ink-2"), borderColor: cor("--border"), borderWidth: 1, padding: 10, cornerRadius: 8, boxPadding: 4 };
}

const COR_STATUS = { good: "--good", warn: "--warning", bad: "--critical" };
function legendaStatus(id, meta, nomeSerie) {
  const el = document.getElementById(id);
  if (meta === null) { el.innerHTML = `<span><i class="sw" style="background:var(--s1)"></i>${nomeSerie}</span>`; return; }
  const f = nf0.format(FAIXA_ATENCAO_OEE * 100);
  el.innerHTML = `<span><i class="sw" style="background:var(--good)"></i>Na meta ou acima</span>
    <span><i class="sw" style="background:var(--warning)"></i>Menos de ${f} p.p. abaixo</span>
    <span><i class="sw" style="background:var(--critical)"></i>${f} p.p. ou mais abaixo</span>
    <span><i class="ln"></i>${meta === undefined ? "Meta de cada área" : "Meta " + nf0.format(meta * 100) + "%"}</span>`;
}
// listras diagonais na cor dada, sobre um fundo bem leve da mesma cor
const HACHURAS = {};
function hachura(c) {
  if (HACHURAS[c]) return HACHURAS[c];
  const cv = document.createElement("canvas"), n = 9 * (window.devicePixelRatio > 1 ? 2 : 1);
  cv.width = cv.height = n;
  const g = cv.getContext("2d");
  g.globalAlpha = 0.16; g.fillStyle = c; g.fillRect(0, 0, n, n);
  g.globalAlpha = 0.75; g.strokeStyle = c; g.lineWidth = n / 6;
  g.beginPath(); g.moveTo(0, n); g.lineTo(n, 0); g.moveTo(-n / 2, n / 2); g.lineTo(n / 2, -n / 2); g.moveTo(n / 2, n * 1.5); g.lineTo(n * 1.5, n / 2); g.stroke();
  const p = g.createPattern(cv, "repeat");
  if (p && p.setTransform && window.devicePixelRatio > 1) p.setTransform(new DOMMatrix().scale(0.5));
  return HACHURAS[c] = p || c;
}
// itens: [{ nome, k (resultado de calc), meta }]; metaFixa: uma meta para todas as barras
// (undefined = usa a meta de cada item; null nos itens = sem meta); ordenar: do maior para o menor
function graficoMeta(id, itens, campo, metaFixa, nomeSerie, ordenar, aoClicar) {
  if (ordenar) itens = [...itens].sort((a, b) => (b.k[campo] ?? -1) - (a.k[campo] ?? -1));
  const valores = itens.map(it => it.k[campo]);
  const metas = itens.map(it => metaFixa !== undefined ? metaFixa : it.meta);
  const temMeta = metas.some(m => m != null), metaVaria = new Set(metas).size > 1;
  const cores = valores.map((v, i) => metas[i] == null ? cor("--s1") : cor(COR_STATUS[classeOee(v, metas[i])] || "--axis"));
  // barras hachuradas na cor do status; a última (no gráfico por período) e a que está sob o mouse ficam cheias
  const destaque = -1;
  const fundos = cores.map((c, i) => i === destaque ? c : hachura(c));
  const datasets = [{
    type: "bar", label: nomeSerie, data: valores, backgroundColor: fundos, hoverBackgroundColor: cores,
    borderColor: cores, borderWidth: cores.map((c, i) => i === destaque ? 0 : 1.2),
    borderRadius: 8, borderSkipped: false, maxBarThickness: 44, order: 2,
  }];
  if (temMeta) datasets.push({
    type: "line", label: "Meta", data: metas, borderColor: cor("--meta"),
    stepped: metaVaria ? "middle" : false,
    borderDash: [6, 4], borderWidth: 2, pointRadius: 0, pointHoverRadius: 0, order: 1,
  });
  const maior = Math.max(0, ...metas.filter(m => m != null), ...valores.filter(v => v != null));
  const escala = eixos(false, v => nf0.format(v * 100) + "%", Math.ceil((maior + 0.08) * 10) / 10);
  if (ordenar) { escala.x.ticks.autoSkip = false; escala.x.ticks.maxRotation = 60; }
  // índice da coluna sob o ponteiro: vale a coluna inteira e o nome embaixo dela
  const colunaEm = (chart, ev) => {
    const x = chart.scales.x, a = chart.chartArea;
    if (!itens.length || ev.x < a.left || ev.x > a.right || ev.y < a.top) return -1;
    const i = Math.round(x.getValueForPixel(ev.x));
    return i >= 0 && i < itens.length ? i : -1;
  };
  // clique e cursor direto no canvas: o onClick do Chart.js só dispara dentro da área das barras, e o nome fica fora dela
  const cv = document.getElementById(id);
  cv.classList.remove("clicavel");
  const posicao = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.onclick = aoClicar ? e => { const i = CH[id] ? colunaEm(CH[id], posicao(e)) : -1; if (i >= 0) aoClicar(itens[i], e); } : null;
  cv.onmousemove = aoClicar ? e => cv.classList.toggle("clicavel", !!CH[id] && colunaEm(CH[id], posicao(e)) >= 0) : null;
  grafico(id, {
    data: { labels: itens.map(it => it.nome), datasets },
    options: {
      maintainAspectRatio: false, animation: { duration: 300 },
      interaction: { mode: "index", intersect: false },
      scales: escala,
      plugins: {
        legend: { display: false },
        rotulos: { ativo: true, max: 14, fmt: v => nf0.format(v * 100) + "%" },
        tooltip: { ...tooltipBase(), callbacks: {
          label: c => " " + c.dataset.label + ": " + pct(c.raw),
          afterBody: items => { const k = itens[items[0].dataIndex].k; return [" Horas: " + hrs(k.plan), " Peças: " + nf0.format(k.pecas)]; },
        } },
      },
    },
  });
}

// ===================== POPOVER: ATIVIDADES DO OPERADOR =====================
// Meta de peças de um apontamento, como a PERF da planilha:
// horas produzindo (horas disp. × DISP) × 3600 ÷ tempo orçado do ciclo × peças por ciclo (PÇS/PROCESSO).
// Sem orçado na linha, a meta sai da própria PERF (peças ÷ PERF).
function metaPecas(r) {
  const prod = r.h * Math.min(r.D, 1);
  if (r.or > 0 && r.pp > 0) return prod * 3600 * r.pp / r.or;
  return r.P > 0 ? r.q / r.P : null;
}
function fmtSeg(s) {
  if (s == null) return "—";
  if (s < 60) return nf1.format(s).replace(/,0$/, "") + " s";
  const t = Math.round(s), H = Math.floor(t / 3600), M = Math.floor(t % 3600 / 60), S2 = String(t % 60).padStart(2, "0");
  return H ? `${H}h${String(M).padStart(2, "0")}m${S2}s` : `${M} min ${S2} s`;
}
function fecharAtividades() {
  const el = document.getElementById("popAtiv");
  if (el) el.classList.remove("aberto");
}
function abrirAtividades(it, periodo, ev) {
  const el = elPopover();
  // agrupa por peça/processo e máquina
  const grupos = [...agrupar(it.regs, r => r.p + "|" + r.m)].map(([, g]) => {
    let horas = 0, prod = 0, feitas = 0, meta = 0, feitasMeta = 0;
    const orcs = new Set(), pps = new Set(), dias = new Set();
    for (const r of g) {
      const m = metaPecas(r);
      horas += r.h; prod += r.h * Math.min(r.D, 1); feitas += r.q; dias.add(r.d);
      if (m != null) { meta += m; feitasMeta += r.q; }
      if (r.or > 0) orcs.add(r.or);
      if (r.pp > 0) pps.add(r.pp);
    }
    return {
      p: g[0].p, m: g[0].m, n: g.length, dias: dias.size, horas, prod, feitas, meta: meta || null,
      ating: meta ? feitasMeta / meta : null, porHora: meta && prod ? meta / prod : null,
      orc: orcs.size === 1 ? [...orcs][0] : null, pp: pps.size === 1 ? [...pps][0] : null, varia: orcs.size > 1 || pps.size > 1,
    };
  }).sort((a, b) => b.horas - a.horas);

  const tot = grupos.reduce((t, g) => { t.feitas += g.feitas; if (g.meta) { t.meta += g.meta; t.fm += g.ating * g.meta; } return t; }, { feitas: 0, meta: 0, fm: 0 });
  const atTot = tot.meta ? tot.fm / tot.meta : null;
  const chip = v => { if (v == null) return "—"; const s = statusPerf(v); return `<span class="chip ${s.cls}">${v >= META_PERF - 1e-4 ? "✓" : "✕"} ${nf0.format(v * 100)}%</span>`; };
  const linhas = grupos.map(g => `<tr>
      <td>${esc(g.p || "Sem produto")}<small>${esc(g.m)} · ${g.n} apontamento${g.n > 1 ? "s" : ""}${g.dias > 1 ? ` em ${g.dias} dias` : ""}</small></td>
      <td class="opc">${g.varia ? "varia" : fmtSeg(g.orc)}</td>
      <td class="opc">${g.varia ? "varia" : g.pp != null ? nf0.format(g.pp) : "—"}</td>
      <td class="opc">${g.porHora != null ? nf0.format(g.porHora) : "—"}</td>
      <td>${hrs(g.prod)}</td>
      <td>${g.meta != null ? nf0.format(g.meta) : "—"}</td>
      <td><b>${nf0.format(g.feitas)}</b></td>
      <td>${chip(g.ating)}</td></tr>`).join("");

  el.innerHTML = `<header><div><h4>${esc(it.nome)}</h4><p>Atividades em ${esc(periodo)}</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="pop-resumo">
      <span>Peças feitas<b>${nf0.format(tot.feitas)}</b></span>
      <span>Meta de peças<b>${tot.meta ? nf0.format(tot.meta) : "—"}</b></span>
      <span>Atingido<b>${atTot != null ? nf0.format(atTot * 100) + "%" : "—"}</b></span>
      <span>OEE<b>${pct(it.k.oee)}</b></span>
      <span>Horas disponíveis<b>${hrs(it.k.plan)}</b></span>
    </div>
    <div class="pop-corpo"><table>
      <thead><tr><th>Peça / processo</th><th class="opc">Orçado (ciclo)</th><th class="opc">Pçs/processo</th><th class="opc">Meta/hora</th><th>Horas produzindo</th><th>Meta</th><th>Feitas</th><th>Atingido</th></tr></thead>
      <tbody>${linhas || `<tr><td colspan="8">Sem apontamentos de produção neste período.</td></tr>`}</tbody>
    </table></div>
    <p class="pop-nota">Meta/hora = 3.600 s ÷ orçado × pçs/processo. Meta = meta/hora × horas produzindo (horas disponíveis × disponibilidade, sem as paradas). Retrabalho e "sem processo" não entram.</p>`;
  el.setAttribute("aria-label", "Atividades de " + it.nome);
  posicionarPopover(el, ev);
}
// caixa única do popover, criada na primeira vez (fecha no ×, no Esc e ao clicar fora)
function elPopover() {
  let el = document.getElementById("popAtiv");
  if (!el) {
    el = document.createElement("div");
    el.id = "popAtiv"; el.className = "pop-ativ"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "false");
    document.body.appendChild(el);
    el.addEventListener("click", e => { if (e.target.closest(".fechar")) fecharAtividades(); });
    document.addEventListener("mousedown", e => { if (el.classList.contains("aberto") && !el.contains(e.target) && e.target.tagName !== "CANVAS") fecharAtividades(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") fecharAtividades(); });
    // arrastar pelo cabeçalho ou pela faixa de resumo, sem deixar sair da tela
    // (no celular o popover fica preso embaixo da tela, como uma gaveta, e não arrasta)
    el.addEventListener("pointerdown", e => {
      if (e.button !== 0 || e.target.closest(".fechar") || !e.target.closest("header, .pop-resumo")) return;
      if (matchMedia("(max-width: 700px)").matches) return;
      const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add("arrastando"); e.preventDefault();
      const mover = ev => {
        const x = Math.min(Math.max(0, ev.clientX - dx), innerWidth - r.width);
        const y = Math.min(Math.max(0, ev.clientY - dy), innerHeight - Math.min(r.height, 60));
        el.style.left = x + "px"; el.style.top = y + "px";
      };
      const soltar = () => { el.classList.remove("arrastando"); el.removeEventListener("pointermove", mover); el.removeEventListener("pointerup", soltar); el.removeEventListener("pointercancel", soltar); };
      el.addEventListener("pointermove", mover); el.addEventListener("pointerup", soltar); el.addEventListener("pointercancel", soltar);
    });
  }
  return el;
}
// posiciona perto do clique, sem sair da tela
function posicionarPopover(el, ev) {
  el.style.left = "0px"; el.style.top = "0px";
  const w = el.offsetWidth, h = el.offsetHeight, m = 16;
  const cx = ev ? ev.clientX : innerWidth / 2, cy = ev ? ev.clientY : innerHeight / 3;
  let x = cx + 14, y = cy + 14, ox = "left", oy = "top";
  if (x + w > innerWidth - m) { x = Math.max(m, cx - 14 - w); ox = "right"; }
  if (y + h > innerHeight - m) { y = Math.max(m, cy - 14 - h); oy = "bottom"; }
  el.style.left = x + "px"; el.style.top = y + "px"; el.style.setProperty("--orig", oy + " " + ox);
  el.classList.remove("aberto"); void el.offsetWidth; el.classList.add("aberto");
  el.tabIndex = -1; el.style.outline = "none"; el.focus({ preventScroll: true });
}

// ===================== RENDER =====================
function renderMenu() {
  const nav = document.getElementById("areas");
  const itens = [TODAS, ...AREAS];
  nav.innerHTML = itens.map(a => {
    const k = calc(filtrar(a, false)), meta = metaOee(a);
    const nome = a === TODAS ? "Todas as áreas" : a;
    const noGrupo = S.grupo.includes(a);
    const sub = a === TODAS ? "Visão geral" : "Meta OEE " + nf0.format(meta * 100) + "%";
    const dot = k.oee == null ? "" : `<i class="dot" style="background:${meta == null ? "var(--side-muted)" : `var(${COR_STATUS[classeOee(k.oee, meta)]})`}"></i>`;
    const cls = (a === S.area ? " active" : "") + (noGrupo ? " sel" : "") + (S.animar === a ? (noGrupo ? " travou" : " destravou") : "");
    return `<button class="area-btn${cls}" data-a="${esc(a)}"${a === TODAS ? "" : ` data-arrasta aria-pressed="${noGrupo}"`} title="${esc(nome)}${k.oee == null ? "" : " · OEE " + pct(k.oee)}${a === TODAS ? "" : noGrupo ? " · arraste para a direita para tirar da seleção" : " · arraste para a direita para juntar com outros setores"}">
      <span class="ico">${a === TODAS ? "∑" : noGrupo ? "✓" : iniciais(a)}</span>
      <span class="nm">${esc(nome)}<small>${sub}</small></span>
      <span class="val">${dot}${k.oee == null ? "—" : pct(k.oee)}</span></button>`;
  }).join("");
  // análises: Qualidade (valor = % de refugo de todas as áreas no período)
  const rq = calcRefugo(filtrarRefugo());
  document.getElementById("analises").innerHTML = `<button class="area-btn ${S.area === QUAL ? "active" : ""}" data-a="${QUAL}" title="Qualidade · refugo por setor">
      <span class="ico">Q</span>
      <span class="nm">Qualidade<small>Refugo por setor</small></span>
      <span class="val">${rq.pct == null ? "—" : `<i class="dot" style="background:var(${rq.pct > LIMITE_REFUGO ? "--critical" : "--good"})"></i>` + pct2(rq.pct)}</span></button>
    <button class="area-btn ${S.area === MELH ? "active" : ""}" data-a="${MELH}" title="Melhorias e Processos · pedidos abertos pelos setores (valor = pedidos em aberto hoje)">
      <span class="ico">MP</span>
      <span class="nm">Melhorias e Processos<small>Pedidos dos setores</small></span>
      <span class="val">${MELH_REG.length ? `<i class="dot" style="background:var(--warning)"></i>${nf0.format(MELH_REG.filter(emAberto).length)}` : "—"}</span></button>
    <button class="area-btn ${S.area === MANUT ? "active" : ""}" data-a="${MANUT}" title="Manutenção · paradas por máquina da Fundição (${MANUT_ANOS.join(" e ")})">
      <span class="ico">M</span>
      <span class="nm">Manutenção<small>Paradas · Fundição</small></span>
      <span class="val">${MANUT_ANOS.length ? MANUT_ANOS.map(a => a.slice(2)).join("–") : "—"}</span></button>
    <button class="area-btn ${S.area === VIVO ? "active" : ""}" data-a="${VIVO}" title="Paradas ao vivo · acompanhamento do dia para a manutenção">
      <span class="ico">AV</span>
      <span class="nm">Paradas ao vivo<small>Acompanhamento do dia</small></span>
      <span class="val"><i class="dot vivo-dot"></i>${VIVO_DIAS.length ? rotDia(VIVO_DIAS[VIVO_DIAS.length - 1]) : "—"}</span></button>`;
  const pb = document.getElementById("pptBtn");
  pb.classList.toggle("on", S.area === PPT);
  pb.setAttribute("aria-pressed", String(S.area === PPT));
  pb.dataset.a = PPT;
  document.querySelectorAll("#areas .area-btn, #analises .area-btn, #pptBtn").forEach(b => b.onclick = () => {
    // clique simples abre só aquela tela e desfaz a seleção de vários setores
    S.grupo = []; gravarLocal("grupo", []);
    irPara(b.dataset.a);
  });
  S.animar = "";
  document.querySelectorAll("#areas .area-btn[data-arrasta]").forEach(ligarArraste);
  renderDicaGrupo();
}
// Gesto de juntar setores: segurar e arrastar para a direita. O setor estica junto com o dedo/mouse;
// passando do ponto de travar ele fica cheio (vermelho) e, ao soltar, entra na seleção (ou sai, se já estava).
// Soltar antes volta como um elástico. No celular é preciso segurar um instante antes de arrastar,
// para não atrapalhar a rolagem da lista.
const PONTO_TRAVAR = 64;
function ligarArraste(b) {
  const a = b.dataset.a;
  let x0 = 0, y0 = 0, dx = 0, id = null, pronto = false, ativo = false, arrastou = false, timer = 0;
  const limpar = () => { clearTimeout(timer); b.classList.remove("segurando"); id = null; pronto = false; };
  b.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    x0 = e.clientX; y0 = e.clientY; dx = 0; id = e.pointerId; arrastou = false; ativo = false;
    pronto = e.pointerType !== "touch";
    if (!pronto) timer = setTimeout(() => { pronto = true; b.classList.add("segurando"); try { navigator.vibrate && navigator.vibrate(8); } catch (er) {} }, 200);
  });
  b.addEventListener("pointermove", e => {
    if (e.pointerId !== id) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (!pronto) { if (Math.hypot(mx, my) > 8) limpar(); return; }
    if (!ativo) {
      if (Math.abs(my) > 12 && Math.abs(my) > mx) return limpar();
      if (mx < 6) return;
      ativo = arrastou = true;
      try { b.setPointerCapture(id); } catch (er) {}
      b.classList.remove("segurando", "soltando", "travou", "destravou"); b.classList.add("puxando");
    }
    dx = Math.max(0, mx);
    // depois do ponto de travar, resiste (anda um quarto) como elástico no limite
    const ext = dx > PONTO_TRAVAR ? PONTO_TRAVAR + (dx - PONTO_TRAVAR) * .25 : dx;
    const p = Math.min(1, dx / PONTO_TRAVAR);
    b.style.setProperty("--dx", ext + "px"); b.style.setProperty("--p", p);
    if (b.classList.contains("armado") !== (p >= 1)) { b.classList.toggle("armado", p >= 1); if (p >= 1) try { navigator.vibrate && navigator.vibrate(12); } catch (er) {} }
  });
  const soltar = cancelou => {
    const estava = ativo; limpar();
    if (!estava) return;
    ativo = false;
    const travar = !cancelou && dx >= PONTO_TRAVAR;
    b.classList.remove("puxando", "armado"); b.classList.add("soltando");
    b.style.setProperty("--dx", "0px"); b.style.setProperty("--p", 0);
    setTimeout(() => { b.classList.remove("soltando"); if (travar) alternarGrupo(a); }, travar ? 160 : 380);
  };
  b.addEventListener("pointerup", () => soltar(false));
  b.addEventListener("pointercancel", () => soltar(true));
  b.addEventListener("lostpointercapture", () => { if (ativo) soltar(false); });
  // segurando no celular: impede a rolagem da página enquanto estica
  b.addEventListener("touchmove", e => { if (pronto || ativo) e.preventDefault(); }, { passive: false });
  b.addEventListener("contextmenu", e => { if (pronto || ativo || arrastou) e.preventDefault(); });
  // o clique que vem depois de um arraste não abre o setor
  b.addEventListener("click", e => { if (arrastou) { arrastou = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
function alternarGrupo(a) {
  S.grupo = S.grupo.includes(a) ? S.grupo.filter(x => x !== a) : [...S.grupo, a].sort((x, y) => x.localeCompare(y, "pt-BR"));
  gravarLocal("grupo", S.grupo);
  S.animar = a;
  irPara(S.grupo.length >= 2 ? MULTI : S.grupo[0] || (S.area === MULTI ? a : S.area));
}
// trocar de área zera o filtro de operadores; a lista passa a mostrar só os operadores da nova área
function irPara(a) {
  if (a !== S.area || a === MULTI) { S.ops.clear(); gravarLocal("ops", []); document.getElementById("opPanel").classList.add("hidden"); }
  S.area = a; gravarLocal("area", S.area); render();
}
function renderDicaGrupo() {
  const el = document.getElementById("grupoDica");
  const telaSetor = S.area !== QUAL && S.area !== MANUT && S.area !== VIVO && S.area !== PPT;
  if (!telaSetor || !S.grupo.length) { el.classList.add("hidden"); el.innerHTML = ""; return; }
  el.innerHTML = `<span>Setores juntos:</span>` +
    S.grupo.map(a => `<span class="gs">${esc(a)}<button type="button" data-tira="${esc(a)}" aria-label="Tirar ${esc(a)} da seleção" title="Tirar da seleção">×</button></span>`).join("") +
    (S.grupo.length < 2 ? `<span>Arraste outro setor para a direita para juntar.</span>` : "") +
    `<button type="button" class="limpar">Limpar seleção</button>`;
  el.classList.remove("hidden");
  el.querySelectorAll("[data-tira]").forEach(b => b.onclick = () => alternarGrupo(b.dataset.tira));
  el.querySelector(".limpar").onclick = () => { const v = S.area === MULTI ? S.grupo[0] : S.area; S.grupo = []; gravarLocal("grupo", []); irPara(v || TODAS); };
}
function renderPeriodo() {
  document.querySelectorAll("#modos button").forEach(b => b.classList.toggle("on", b.dataset.m === S.modo));
  const [i, f] = intervalo();
  document.getElementById("dIni").value = i;
  document.getElementById("dFim").value = f;
  const rotulo = document.getElementById("rangeLabel");
  rotulo.textContent = S.modo === "periodo" ? "" : rotuloIntervalo(i, f);
  rotulo.classList.toggle("hidden", S.modo === "periodo");
}

function card(lbl, valor, foot, barra, destaque) {
  return `<div class="card ${destaque ? "hl" : ""}"><div class="lbl">${lbl}</div><div class="big">${valor}</div>
    <div class="foot">${foot || ""}</div>${barra || ""}</div>`;
}
function barraMeta(v, meta) {
  if (v == null) return "";
  const w = Math.max(0, Math.min(v / 1.2, 1)) * 100, m = meta != null ? Math.min(meta / 1.2, 1) * 100 : null;
  return `<div class="bar"><i style="width:${w}%"></i>${m != null ? `<b style="left:${m}%"></b>` : ""}</div>`;
}
function chipMeta(v, meta) {
  if (v == null || meta == null) return "";
  const d = v - meta;
  const cls = classeOee(v, meta);
  return `<span class="chip ${cls}">${d >= 0 ? "✓" : "▼"} ${pp(d)}</span> vs meta ${pct(meta)}`;
}

// período imediatamente anterior, do mesmo tamanho, com os mesmos filtros de área e operador
function listaAnterior() {
  const ini = S.ini, fim = S.fim;
  deslocar(-1);
  const l = filtrar(S.area);
  S.ini = ini; S.fim = fim;
  return l;
}
const seta = d => d > 0 ? "↗" : d < 0 ? "↘" : "→";
function deltaPP(v, a, vs) {
  if (v == null || a == null) return `<span class="delta flat"><i>→</i>sem ${vs.replace("vs ", "")} para comparar</span>`;
  const d = v - a, c = Math.abs(d) < 0.0005 ? "flat" : d > 0 ? "up" : "down";
  return `<span class="delta ${c}"><i>${seta(c === "flat" ? 0 : d)}</i><b>${c === "flat" ? "=" : (d > 0 ? "+" : "−") + nf1.format(Math.abs(d) * 100) + " p.p."}</b> ${vs}</span>`;
}
function deltaRel(v, a, vs) {
  if (!a) return `<span class="delta flat"><i>→</i>sem ${vs.replace("vs ", "")} para comparar</span>`;
  const d = v / a - 1, c = Math.abs(d) < 0.0005 ? "flat" : d > 0 ? "up" : "down";
  return `<span class="delta ${c}"><i>${seta(c === "flat" ? 0 : d)}</i><b>${(d > 0 ? "+" : d < 0 ? "−" : "") + nf1.format(Math.abs(d) * 100)}%</b> ${vs}</span>`;
}
// cartão de destaque do OEE: número grande, comparação, régua de pontinhos (vermelho → verde) e selo do status
function cardSaude(k, meta, kA, vs) {
  const st = meta != null && k.oee != null ? classeOee(k.oee, meta) : "none";
  const N = 32, on = Math.round(Math.max(0, Math.min((k.oee || 0) / 1.2, 1)) * N);
  const corPonto = i => { const f = i / (N - 1); return f < .45 ? "var(--critical)" : f < .62 ? "var(--warning)" : "var(--good)"; };
  const fila = Array.from({ length: N }, (_, i) => `<span class="${i < on ? "on" : ""}" style="--c:${corPonto(i)}"></span>`).join("") +
    (meta != null ? `<em style="left:${(Math.min(meta / 1.2, 1) * 100).toFixed(1)}%" title="Meta ${pct(meta)}"></em>` : "");
  const selo = { good: ["good", "Bom"], warn: ["warn", "Atenção"], bad: ["bad", "Crítico"] }[st];
  return `<div class="card saude st-${st}"><div class="lbl">OEE</div><div class="big">${pct(k.oee)}</div>
    <div class="foot">${deltaPP(k.oee, kA.oee, vs)}<span class="meta-txt">${meta != null ? "meta " + pct(meta) : "média simples dos apontamentos"}</span></div>
    <div class="pontos"><div class="fila">${fila}</div>${selo ? `<span class="selo ${selo[0]}">${selo[1]}</span>` : ""}</div></div>`;
}
function renderIndicadores(lista) {
  fecharAtividades();
  const k = calc(lista), meta = metaOee(S.area);
  // mesmo tamanho de período, logo antes (dia anterior, semana anterior, mês anterior...)
  const lA = listaAnterior(), kA = calc(lA), qual = S.modo === "dia" ? "dia" : S.modo === "semana" ? "semana" : S.modo === "mes" ? "mês" : S.modo === "ano" ? "ano" : "período";
  const vs = `vs ${qual} anterior`;
  document.getElementById("cardsInd").innerHTML =
    cardSaude(k, meta, kA, vs) +
    card("Performance", pct(k.perf), deltaPP(k.perf, kA.perf, vs) + `<span class="meta-txt">meta 100%</span>`) +
    card("Qualidade", pct(k.qual), deltaPP(k.qual, kA.qual, vs) + `<span class="meta-txt">${nf0.format(k.ref)} refugadas</span>`) +
    card("Disponibilidade", pct(k.disp), deltaPP(k.disp, kA.disp, vs) + `<span class="meta-txt">${hrs(k.plan)} disponíveis</span>`) +
    // peças: no dia compara o total; nos outros períodos compara a média por dia (o período atual pode estar pela metade)
    (() => {
      if (S.modo === "dia") return card("Peças produzidas", nf0.format(k.pecas), deltaRel(k.pecas, kA.pecas, vs));
      const d = new Set(lista.filter(produtiva).map(r => r.d)).size, dA = new Set(lA.filter(produtiva).map(r => r.d)).size;
      return card("Peças produzidas", nf0.format(k.pecas), deltaRel(d ? k.pecas / d : 0, dA ? kA.pecas / dA : 0, "por dia " + vs) +
        `<span class="meta-txt">${d ? nf0.format(k.pecas / d) + " por dia" : ""}</span>`);
    })();

  // gráficos de colunas
  const [i, f] = intervalo();
  const validos = lista.filter(produtiva);
  // visão: "tempo" (por período), "maq" (por máquina, ou por área em Todas) ou "op" (por operador)
  const visao = S.chartBy === "tempo" && S.modo === "dia" ? "maq" : S.chartBy;
  let itens;
  if (visao === "tempo") {
    const b = balde(i, f), grupos = agrupar(validos, b.chave);
    itens = [...grupos.keys()].sort().map(c => ({ nome: b.nome(c), k: calc(grupos.get(c)), meta }));
  } else if (visao === "maq") {
    const grupos = agrupar(validos, geral(S.area) ? (r => r.a) : (r => r.m));
    itens = [...grupos].map(([c, g]) => ({ nome: c, k: calc(g), meta: meta != null ? meta : METAS[c] }));
  } else {
    const grupos = agrupar(validos.filter(r => r.o !== "SEM OPERADOR"), r => r.o);
    itens = [...grupos].map(([o, g]) => {
      // em "Todas as áreas", o operador é comparado com a meta da área onde mais trabalhou
      let m = meta;
      if (m == null) { const h = {}; g.forEach(r => h[r.a] = (h[r.a] || 0) + r.h); m = METAS[Object.keys(h).sort((a, b) => h[b] - h[a])[0]]; }
      return { nome: nomeProprio(o), k: calc(g), meta: m, regs: g };
    });
  }
  document.querySelectorAll("[data-chartby] button").forEach(b => {
    b.classList.toggle("on", b.dataset.b === visao);
    if (b.dataset.b === "maq") b.textContent = geral(S.area) ? "Por área" : "Por máquina";
  });
  const ordenar = visao !== "tempo";
  const metaLegenda = meta != null ? meta : visao === "tempo" ? null : undefined;
  legendaStatus("lgOee", metaLegenda, "OEE");
  legendaStatus("lgPerf", META_PERF, "Performance");
  // por operador: clicar na coluna (ou no nome) abre as atividades daquela pessoa no período
  const abrir = visao === "op" ? (it, ev) => abrirAtividades(it, rotuloIntervalo(i, f), ev) : null;
  graficoMeta("chOee", itens, "oee", undefined, "OEE", ordenar, abrir);
  graficoMeta("chPerf", itens, "perf", META_PERF, "Performance", ordenar, abrir);

  renderMatrizOee(validos, meta);
  renderMatrizPerf(validos);
}

function renderMatrizOee(validos, meta) {
  const box = document.getElementById("matOee");
  const lista = validos.filter(r => r.o !== "SEM OPERADOR");
  const legMeta = meta != null ? nf0.format(meta * 100) + "%" : "meta da área";
  document.getElementById("lgMatriz").innerHTML =
    `<span class="chip good">✓ Na meta (≥ ${legMeta})</span><span class="chip warn">! Menos de ${nf0.format(FAIXA_ATENCAO_OEE * 100)} p.p. abaixo</span><span class="chip bad">✕ ${nf0.format(FAIXA_ATENCAO_OEE * 100)} p.p. ou mais abaixo</span>`;
  if (!lista.length) { box.innerHTML = `<div class="empty">Sem apontamentos neste período.</div>`; return; }
  const ops = [...new Set(lista.map(r => r.o))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const maqs = [...new Set(lista.map(r => r.m))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const idx = agrupar(lista, r => r.o + "|" + r.m);
  const areaDaMaq = {}; lista.forEach(r => areaDaMaq[r.m] = r.a);
  let h = `<table><thead><tr><th>Operador</th>${maqs.map(m => `<th style="text-align:center">${esc(m)}</th>`).join("")}<th>Geral</th></tr></thead><tbody>`;
  for (const o of ops) {
    h += `<tr><td>${esc(nomeProprio(o))}</td>`;
    for (const m of maqs) {
      const g = idx.get(o + "|" + m);
      if (!g) { h += `<td class="cell none">·</td>`; continue; }
      const k = calc(g), mt = meta != null ? meta : METAS[areaDaMaq[m]];
      h += `<td class="cell ${classeOee(k.oee, mt)}" title="${esc(nomeProprio(o))} · ${esc(m)}\nOEE ${pct(k.oee)} (meta ${pct(mt)})\nPerformance ${pct(k.perf)} · Disp. ${pct(k.disp)}\n${hrs(k.plan)} · ${nf0.format(k.pecas)} peças">${pct(k.oee)}</td>`;
    }
    const kt = calc(lista.filter(r => r.o === o));
    h += `<td class="total geral-clic" data-o="${esc(o)}" tabindex="0" role="button" title="Clique para entender este número">${pct(kt.oee)}</td></tr>`;
  }
  box.innerHTML = h + "</tbody></table>";
  const abrir = (td, ev) => abrirPopGeral(td.dataset.o, lista.filter(r => r.o === td.dataset.o), meta, ev);
  box.onclick = e => { const td = e.target.closest("td.geral-clic"); if (td) abrir(td, e); };
  box.onkeydown = e => { const td = e.target.closest("td.geral-clic"); if (td && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); const r = td.getBoundingClientRect(); abrir(td, { clientX: r.left, clientY: r.bottom }); } };
}

// ===================== RANKING DE OPERADORES =====================
// Comparação justa: só conta o que depende do operador, comparado com a meta (não com o colega).
//   Performance 45%: PERF ÷ 120% (120% ou mais = 100 pontos; teto para um apontamento errado não distorcer)
//   Qualidade   25%: 100 − 5 pontos por 1% de refugo
//   Paradas     20%: 100 − 5 pontos por 1% do tempo parado por motivo do operador (RANK_MOTIVOS_OP)
//   Horas       10%: horas ÷ horas de quem mais trabalhou na área
// Só entra quem trabalhou pelo menos RANK_MIN_HORAS das horas de quem mais trabalhou.
// Quebras, manutenções, faltas (OP, material, energia, água, ar), almoço, amostra e reuniões não contam contra o operador.
const RANK_MIN_HORAS = 0.25;
const RANK_PESOS = { perf: 0.45, qual: 0.25, par: 0.20, h: 0.10 };
const RANK_TETO_PERF = 1.2, RANK_PTS_POR_PCT = 5;
const RANK_MOTIVOS_OP = [20, 21, 25, 14, 17];  // atividade improdutiva, operador, falta de padrão, limpeza, preparação de MP
function renderRanking(lista) {
  const validos = lista.filter(r => produtiva(r) && r.o !== "SEM OPERADOR");
  const podio = document.getElementById("rankPodio"), tab = document.getElementById("tabRank");
  document.getElementById("rankMotivos").textContent = RANK_MOTIVOS_OP.map(c => MOTIVOS[c]).join(", ");
  // em "Todas as áreas": entra todo mundo que trabalhou no período, e as horas de cada um são comparadas
  // com as de quem mais trabalhou no PRÓPRIO setor (setor = área onde a pessoa teve mais horas)
  const todasAreas = geral(S.area);
  const setorDe = g => { const h = {}; g.forEach(r => h[r.a] = (h[r.a] || 0) + r.h); return Object.keys(h).sort((a, b) => h[b] - h[a])[0]; };
  const todos = [...agrupar(validos, r => r.o)].map(([o, g]) => {
    const k = calc(g);
    let hp = 0;
    for (const r of g) if (r.s) for (const c of RANK_MOTIVOS_OP) hp += r.s[c] || 0;
    return { o, nome: nomeProprio(o), perf: k.perf || 0, qual: k.qual == null ? 1 : k.qual, h: k.plan, hp,
      par: k.plan ? hp / k.plan : 0, pecas: k.pecas, maqs: new Set(g.map(r => r.m)).size, setor: setorDe(g) };
  }).filter(x => x.h > 0);
  // presentes sem nenhuma produção (só paradas, linhas em branco, retrabalho...): aparecem no fim, fora da nota
  const comProd = new Set(todos.map(x => x.o));
  const soParadas = todasAreas ? [...agrupar(lista.filter(r => r.o !== "SEM OPERADOR" && !comProd.has(r.o)), r => r.o)]
    .map(([o, g]) => ({ o, nome: nomeProprio(o), h: g.reduce((a, r) => a + r.h, 0), setor: setorDe(g) })) : [];
  if (!todos.length) {
    podio.innerHTML = `<div class="empty">Sem apontamentos de produção neste período.</div>`;
    tab.innerHTML = ""; document.getElementById("rankHint").textContent = ""; return;
  }
  const maxH = Math.max(...todos.map(x => x.h)), minH = maxH * RANK_MIN_HORAS;
  const maxSetor = {};
  for (const x of todos) maxSetor[x.setor] = Math.max(maxSetor[x.setor] || 0, x.h);
  const entram = todasAreas ? todos : todos.filter(x => x.h >= minH), fora = todasAreas ? [] : todos.filter(x => x.h < minH);
  const lim = v => Math.max(0, Math.min(100, v));
  for (const x of entram) {
    x.nP = lim(x.perf / RANK_TETO_PERF * 100);
    x.nQ = lim(100 - (1 - x.qual) * 100 * RANK_PTS_POR_PCT);
    x.nD = lim(100 - x.par * 100 * RANK_PTS_POR_PCT);
    x.nH = lim(x.h / (todasAreas ? maxSetor[x.setor] : maxH) * 100);
    x.nota = x.nP * RANK_PESOS.perf + x.nQ * RANK_PESOS.qual + x.nD * RANK_PESOS.par + x.nH * RANK_PESOS.h;
  }
  entram.sort((a, b) => b.nota - a.nota || b.h - a.h);
  const chipPerf = v => { const s = statusPerf(v); return `<span class="chip ${s.cls}">${pct(v)}</span>`; };

  // pódio: 2º, 1º, 3º (o 1º no meio e mais alto)
  const MED = ["ouro", "prata", "bronze"];
  const lugar = (x, i) => x ? `<div class="podio-lugar ${MED[i]}">
      <div class="medalha" aria-hidden="true">${i + 1}º</div>
      <div class="podio-nome">${esc(x.nome)}</div>
      <div class="podio-nota">${nf0.format(x.nota)}<small> pontos</small></div>
      <dl class="podio-dados">
        <div><dt>Performance</dt><dd>${pct(x.perf)}</dd></div>
        <div><dt>Refugo</dt><dd>${pct(1 - x.qual)}</dd></div>
        <div><dt>Paradas dele</dt><dd>${hrs(x.hp)}</dd></div>
        <div><dt>Horas</dt><dd>${hrs(x.h)}</dd></div>
      </dl>
      <div class="degrau"><span>${i + 1}º lugar</span></div>
    </div>` : `<div class="podio-lugar vazio ${MED[i]}"><div class="degrau"><span>${i + 1}º lugar</span></div></div>`;
  podio.innerHTML = lugar(entram[1], 1) + lugar(entram[0], 0) + lugar(entram[2], 2);

  document.getElementById("rankHint").textContent = todasAreas
    ? `${entram.length} no ranking · todos que produziram no período · horas comparadas dentro do setor de cada um` +
      (soParadas.length ? ` · ${soParadas.length} presente${soParadas.length > 1 ? "s" : ""} sem produção` : "")
    : `${entram.length} no ranking` + (fora.length ? ` · ${fora.length} com menos de ${hrs(minH)} ficaram de fora` : "");
  // cada critério: o valor em cima e a barrinha com os pontos (0 a 100) embaixo
  const crit = (valor, pts) => `${valor}<span class="rank-pts"><span class="rank-barra"><i style="width:${pts.toFixed(1)}%"></i></span>${nf0.format(pts)} pts</span>`;
  const p = k => nf0.format(RANK_PESOS[k] * 100) + "%";
  let h = `<table><thead><tr><th>Posição</th><th style="text-align:left">Operador</th><th>Performance · ${p("perf")}</th><th>Refugo · ${p("qual")}</th>
    <th>Paradas dele · ${p("par")}</th><th>Horas · ${p("h")}</th><th>Nota final</th></tr></thead><tbody>`;
  entram.forEach((x, i) => {
    h += `<tr class="${i < 3 ? "rk-pod rk-" + MED[i] : ""}"><td><span class="pos-num">${i + 1}º</span></td><td style="text-align:left">${esc(x.nome)}<small class="rank-sub">${todasAreas ? esc(x.setor) + " · " : ""}${x.maqs} máquina${x.maqs > 1 ? "s" : ""} · ${nf0.format(x.pecas)} peças</small></td>
      <td>${crit(chipPerf(x.perf), x.nP)}</td><td>${crit(pct(1 - x.qual), x.nQ)}</td>
      <td>${crit(`${hrs(x.hp)} <small class="rank-sub-in">(${pct(x.par)} do tempo)</small>`, x.nD)}</td><td>${crit(hrs(x.h), x.nH)}</td>
      <td class="total">${nf0.format(x.nota)}</td></tr>`;
  });
  for (const x of fora.sort((a, b) => b.h - a.h))
    h += `<tr class="fora"><td>—</td><td style="text-align:left">${esc(x.nome)}<small class="rank-sub">poucas horas no período</small></td>
      <td>${pct(x.perf)}</td><td>${pct(1 - x.qual)}</td><td>${hrs(x.hp)}</td><td>${hrs(x.h)}</td><td style="text-align:center">fora do ranking</td></tr>`;
  for (const x of soParadas.sort((a, b) => b.h - a.h))
    h += `<tr class="fora"><td>—</td><td style="text-align:left">${esc(x.nome)}<small class="rank-sub">${esc(x.setor)} · presente, sem produção no período</small></td>
      <td>—</td><td>—</td><td>—</td><td>${hrs(x.h)}</td><td style="text-align:center">sem produção</td></tr>`;
  tab.innerHTML = h + "</tbody></table>";
}

// popover do "Geral" da matriz: explica, em palavras simples, que o geral conta mais as máquinas com mais horas
function abrirPopGeral(o, regs, meta, ev) {
  const el = elPopover(), nome = nomeProprio(o), primeiro = nome.split(" ")[0];
  const kt = calc(regs);
  const maqs = [...agrupar(regs, r => r.m)].map(([m, g]) => {
    const k = calc(g);
    return { m, k, peso: kt.plan ? k.plan / kt.plan : 0, mt: meta != null ? meta : METAS[g[0].a] };
  }).filter(x => x.k.oee != null).sort((a, b) => b.k.plan - a.k.plan);
  const simples = media(maqs.map(x => x.k.oee));
  const chip = x => `<span class="chip ${({ good: "good", warn: "warn", bad: "bad" })[classeOee(x.k.oee, x.mt)] || ""}">${pct(x.k.oee)}</span>`;
  // frase de exemplo: a máquina com mais horas contra a com menos horas
  const mais = maqs[0], menos = maqs[maqs.length - 1];
  const exemplo = maqs.length > 1 && mais.k.plan > menos.k.plan
    ? `<p class="geral-ex">${esc(primeiro)} ficou <b>${hrs(mais.k.plan)}</b> na ${esc(mais.m)} (${pct(mais.k.oee)}) e só <b>${hrs(menos.k.plan)}</b> na ${esc(menos.m)} (${pct(menos.k.oee)}). Por isso a ${esc(mais.m)} conta mais no resultado.</p>`
    : "";
  const dif = simples != null && kt.oee != null ? kt.oee - simples : 0;
  const porque = Math.abs(dif) < 0.0005 ? "Aqui os dois números ficaram iguais."
    : dif > 0 ? `O geral ficou <b>maior</b> que a média porque ${esc(primeiro)} passou mais tempo nas máquinas em que foi melhor.`
              : `O geral ficou <b>menor</b> que a média porque ${esc(primeiro)} passou mais tempo nas máquinas em que foi pior.`;
  el.innerHTML = `<header><div><h4>${esc(nome)} · Geral ${pct(kt.oee)}</h4><p>Por que deu este número</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="geral-txt">
      <p><b>O Geral não é a média das máquinas.</b> Ele conta mais as máquinas onde a pessoa trabalhou <b>mais horas</b>.</p>
      ${exemplo}
      <p>Se fosse só somar as porcentagens e dividir pelo número de máquinas, daria <b>${pct(simples)}</b>. ${porque}</p>
    </div>
    <div class="pop-corpo"><table>
      <thead><tr><th>Máquina</th><th>Horas trabalhadas</th><th>OEE</th><th>Quanto conta no geral</th></tr></thead>
      <tbody>${maqs.map(x => `<tr><td>${esc(x.m)}</td><td>${hrs(x.k.plan)}</td><td>${chip(x)}</td>
        <td><span class="peso"><i style="width:${(x.peso * 100).toFixed(1)}%"></i></span>${nf0.format(x.peso * 100)}%</td></tr>`).join("")}</tbody>
      <tfoot><tr><td>Total</td><td>${hrs(kt.plan)}</td><td><b>${pct(kt.oee)}</b></td><td>100%</td></tr></tfoot>
    </table></div>`;
  el.setAttribute("aria-label", "Como é calculado o geral de " + nome);
  posicionarPopover(el, ev);
}

let ordemPerf = { col: "perf", dir: -1 };
function renderMatrizPerf(validos) {
  const box = document.getElementById("matPerf");
  document.getElementById("lgStatus").innerHTML = STATUS_PERF.map((s, i) => {
    const de = i ? STATUS_PERF[i - 1].ate : 0;
    const faixa = i === 0 ? `< ${nf0.format(s.ate * 100)}%` : s.ate === Infinity ? `> 100%` : `${nf0.format(de * 100)}–${nf0.format(Math.min(s.ate, 1) * 100)}%`;
    return `<span class="chip ${s.cls}">${s.ico} ${s.nome} (${faixa})</span>`;
  }).join("");
  const lista = validos.filter(r => r.o !== "SEM OPERADOR");
  if (!lista.length) { box.innerHTML = `<div class="empty">Sem apontamentos neste período.</div>`; return; }
  const linhas = [...agrupar(lista, r => r.o)].map(([o, g]) => {
    const k = calc(g);
    return { o, maqs: [...new Set(g.map(r => r.m))].sort().join(", "), h: k.plan, pecas: k.pecas, perf: k.perf || 0, dif: (k.perf || 0) - META_PERF };
  });
  linhas.sort((a, b) => {
    const va = a[ordemPerf.col], vb = b[ordemPerf.col];
    return (typeof va === "string" ? va.localeCompare(vb, "pt-BR") : va - vb) * ordemPerf.dir;
  });
  const cols = [["o", "Operador"], ["maqs", "Máquinas"], ["h", "Horas"], ["pecas", "Peças"], ["perf", "Performance"], ["dif", "Diferença p/ meta"], ["perf", "Status"]];
  let h = `<table><thead><tr>${cols.map(([c, n], i) => `<th data-c="${c}" style="${i === 1 ? "text-align:left" : i === 6 ? "text-align:center" : ""}">${n}${ordemPerf.col === c && i !== 6 ? (ordemPerf.dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>`;
  for (const l of linhas) {
    const s = statusPerf(l.perf);
    h += `<tr><td>${esc(nomeProprio(l.o))}</td><td style="text-align:left;color:var(--ink-2)">${esc(l.maqs)}</td><td>${hrs(l.h)}</td><td>${nf0.format(l.pecas)}</td>
      <td><b>${pct(l.perf)}</b></td><td class="${l.dif >= 0 ? "pos" : "neg"}">${pp(l.dif)}</td>
      <td style="text-align:center"><span class="chip ${s.cls}">${s.ico} ${s.nome}</span></td></tr>`;
  }
  box.innerHTML = h + "</tbody></table>";
  box.querySelectorAll("th").forEach(th => th.onclick = () => {
    const c = th.dataset.c;
    ordemPerf = { col: c, dir: ordemPerf.col === c ? -ordemPerf.dir : (c === "o" || c === "maqs" ? 1 : -1) };
    renderMatrizPerf(validos);
  });
}

function somarParadas(lista) {
  const horas = {}, ocorr = {};
  for (const r of lista) for (const c in r.s) {
    if (+c === 1 && !S.almoco) continue;
    horas[c] = (horas[c] || 0) + r.s[c]; ocorr[c] = (ocorr[c] || 0) + 1;
  }
  return { horas, ocorr };
}

function renderParadas(lista) {
  document.getElementById("chkAlmoco").checked = S.almoco;
  const { horas, ocorr } = somarParadas(lista);
  const total = Object.values(horas).reduce((a, b) => a + b, 0);

  document.getElementById("cardsPar").innerHTML = DESTAQUE.map(c => {
    const h = horas[c] || 0, n = ocorr[c] || 0;
    return card(MOTIVOS[c], hrs(h),
      `${total ? pct(h / total) : "0%"} das paradas · ${n} ocorrência${n === 1 ? "" : "s"}${n ? " · média " + hrs(h / n) : ""}`, "", true);
  }).join("") + card("Total de paradas", hrs(total), Object.values(ocorr).reduce((a, b) => a + b, 0) + " ocorrências");

  const ord = Object.keys(horas).map(Number).sort((a, b) => horas[b] - horas[a]);
  const vazio = !ord.length;
  // barras horizontais
  grafico("chParBar", {
    type: "bar",
    data: { labels: ord.map(c => MOTIVOS[c] || "Motivo " + c), datasets: [{
      label: "Horas", data: ord.map(c => horas[c]),
      backgroundColor: ord.map(c => DESTAQUE.includes(c) ? cor("--s2") : cor("--s-dim")),
      borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: "left", maxBarThickness: 22,
    }] },
    options: {
      indexAxis: "y", maintainAspectRatio: false, animation: { duration: 300 },
      layout: { padding: { right: 50 } },
      scales: eixos(true, v => nf0.format(v) + "h"),
      plugins: {
        legend: { display: false },
        rotulos: { ativo: true, max: 30, fmt: v => hrs(v) },
        tooltip: { ...tooltipBase(), callbacks: { label: c => ` ${hrs(c.raw)} · ${pct(c.raw / total)} · ${ocorr[ord[c.dataIndex]]} ocorrências` } },
      },
    },
  });

  // rosca: 7 maiores + "Outros"
  const top = ord.slice(0, 7), resto = ord.slice(7);
  const cores = ["--s1", "--s2", "--s3", "--s4", "--s5", "--s6", "--s7"].map(cor);
  const fatias = top.map((c, i) => ({ nome: MOTIVOS[c], h: horas[c], cor: cores[i], dest: DESTAQUE.includes(c) }));
  if (resto.length) fatias.push({ nome: `Outros (${resto.length})`, h: resto.reduce((a, c) => a + horas[c], 0), cor: cor("--axis") });
  grafico("chParDonut", {
    type: "doughnut",
    data: { labels: fatias.map(f => f.nome), datasets: [{ data: fatias.map(f => f.h), backgroundColor: fatias.map(f => f.cor), borderColor: cor("--surface"), borderWidth: 2, hoverOffset: 6 }] },
    options: {
      maintainAspectRatio: false, cutout: "62%", animation: { duration: 300 },
      plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), callbacks: { label: c => ` ${hrs(c.raw)} · ${pct(c.raw / total)}` } } },
    },
    plugins: [{ id: "centro", afterDraw(ch) {
      const { ctx, chartArea: a } = ch; const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2;
      ctx.save(); ctx.textAlign = "center"; ctx.fillStyle = cor("--ink");
      ctx.font = "700 20px system-ui, sans-serif"; ctx.fillText(vazio ? "—" : hrs(total), x, y + 2);
      ctx.fillStyle = cor("--chart-tick"); ctx.font = "12px system-ui, sans-serif"; ctx.fillText("em paradas", x, y + 20);
      ctx.restore();
    } }],
  });
  const lg = document.getElementById("lgDonut");
  lg.innerHTML = vazio ? `<li class="empty" style="display:block">Sem paradas no período.</li>` :
    fatias.map((f, i) => `<li data-i="${i}" tabindex="0" role="button" title="Ver as máquinas paradas"><i class="sw" style="background:${f.cor}"></i><span>${f.dest ? "<b>" + esc(f.nome) + "</b>" : esc(f.nome)}</span><span class="v">${hrs(f.h)}</span><span class="p">${pct(f.h / total)}</span></li>`).join("");

  // clique: barra (ou o nome do motivo ao lado dela), fatia da rosca e item da legenda abrem as máquinas paradas
  const abrirMotivo = (cods, nome, ev) => abrirMaquinasParada(cods, nome, lista, ev);
  const codsFatia = i => i < top.length ? [top[i]] : resto;
  const cvBar = document.getElementById("chParBar"), cvDon = document.getElementById("chParDonut");
  const pos = (cv, e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const barraEm = e => {
    const ch = CH.chParBar; if (!ch || vazio) return -1;
    const p = pos(cvBar, e), a = ch.chartArea;
    if (p.y < a.top || p.y > a.bottom) return -1;
    const i = Math.round(ch.scales.y.getValueForPixel(p.y));
    return i >= 0 && i < ord.length ? i : -1;
  };
  const fatiaEm = e => {
    const ch = CH.chParDonut; if (!ch || vazio) return -1;
    const el = ch.getElementsAtEventForMode(e, "nearest", { intersect: true }, false)[0];
    return el ? el.index : -1;
  };
  cvBar.onclick = e => { const i = barraEm(e); if (i >= 0) abrirMotivo([ord[i]], MOTIVOS[ord[i]] || "Motivo " + ord[i], e); };
  cvBar.onmousemove = e => cvBar.classList.toggle("clicavel", barraEm(e) >= 0);
  cvDon.onclick = e => { const i = fatiaEm(e); if (i >= 0) abrirMotivo(codsFatia(i), fatias[i].nome, e); };
  cvDon.onmousemove = e => cvDon.classList.toggle("clicavel", fatiaEm(e) >= 0);
  const abrirLeg = (li, ev) => { const i = +li.dataset.i; abrirMotivo(codsFatia(i), fatias[i].nome, ev); };
  lg.onclick = e => { const li = e.target.closest("li[data-i]"); if (li) abrirLeg(li, e); };
  lg.onkeydown = e => { const li = e.target.closest("li[data-i]"); if (li && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); const r = li.getBoundingClientRect(); abrirLeg(li, { clientX: r.left, clientY: r.bottom }); } };

  // tabela: paradas em destaque por máquina (ou por área)
  const porArea = geral(S.area);
  document.getElementById("tParTab").textContent = "Tempo nas paradas em destaque por " + (porArea ? "área" : "máquina");
  const grupos = agrupar(lista, porArea ? (r => r.a) : (r => r.m));
  const linhas = [...grupos].map(([k, g]) => ({ k, ...somarParadas(g) }))
    .map(l => ({ ...l, tot: DESTAQUE.reduce((a, c) => a + (l.horas[c] || 0), 0), todas: Object.values(l.horas).reduce((a, b) => a + b, 0) }))
    .filter(l => l.todas > 0).sort((a, b) => b.tot - a.tot);
  const box = document.getElementById("tabPar");
  if (!linhas.length) { box.innerHTML = `<div class="empty">Sem paradas neste período.</div>`; return; }
  let h = `<table><thead><tr><th>${porArea ? "Área" : "Máquina"}</th>${DESTAQUE.map(c => `<th>${MOTIVOS[c]}</th>`).join("")}<th>Total destaque</th><th>Todas as paradas</th></tr></thead><tbody>`;
  for (const l of linhas) {
    h += `<tr><td>${esc(l.k)}</td>${DESTAQUE.map(c => l.horas[c] ? `<td>${hrs(l.horas[c])} <span style="color:var(--muted)">(${l.ocorr[c]})</span></td>` : `<td style="color:var(--muted)">—</td>`).join("")}
      <td class="total">${hrs(l.tot)}</td><td>${hrs(l.todas)}</td></tr>`;
  }
  box.innerHTML = h + "</tbody></table>";
}

// popover das paradas: clicar num motivo (barra, fatia da rosca ou legenda) mostra quais máquinas pararam e por quanto tempo
function abrirMaquinasParada(codigos, nome, lista, ev) {
  const el = elPopover(), cods = codigos.map(String);
  const maqs = [...agrupar(lista, r => r.a + "|" + r.m)].map(([, g]) => {
    let h = 0, n = 0;
    const dias = new Set();
    for (const r of g) {
      if (!r.s) continue;
      let hr = 0;
      for (const c of cods) hr += r.s[c] || 0;
      if (hr > 0) { h += hr; n++; dias.add(r.d); }
    }
    return { m: g[0].m, a: g[0].a, h, n, dias: dias.size };
  }).filter(x => x.h > 0).sort((a, b) => b.h - a.h);
  const tot = maqs.reduce((t, x) => t + x.h, 0), nTot = maqs.reduce((t, x) => t + x.n, 0);
  const varias = new Set(maqs.map(x => x.a)).size > 1;
  const [i, f] = intervalo();
  el.innerHTML = `<header><div><h4>${esc(nome)} · ${hrs(tot)}</h4><p>Máquinas paradas em ${esc(rotuloIntervalo(i, f))}</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="pop-resumo">
      <span>Tempo parado<b>${hrs(tot)}</b></span>
      <span>Máquinas<b>${maqs.length}</b></span>
      <span>Ocorrências<b>${nf0.format(nTot)}</b></span>
      <span>Média por ocorrência<b>${nTot ? hrs(tot / nTot) : "—"}</b></span>
    </div>
    <div class="pop-corpo"><table>
      <thead><tr><th>Máquina</th><th>Tempo parado</th><th>Ocorrências</th><th>Parte do total</th></tr></thead>
      <tbody>${maqs.map(x => `<tr><td>${esc(x.m)}<small>${varias ? esc(x.a) + " · " : ""}${x.dias} dia${x.dias > 1 ? "s" : ""}</small></td>
        <td><b>${hrs(x.h)}</b></td><td>${nf0.format(x.n)}</td>
        <td><span class="peso"><i style="width:${(tot ? x.h / tot * 100 : 0).toFixed(1)}%"></i></span>${pct(tot ? x.h / tot : null)}</td></tr>`).join("")
        || `<tr><td colspan="4">Nenhuma máquina parou por este motivo no período.</td></tr>`}</tbody>
      ${maqs.length > 1 ? `<tfoot><tr><td>Total</td><td>${hrs(tot)}</td><td>${nf0.format(nTot)}</td><td>100%</td></tr></tfoot>` : ""}
    </table></div>`;
  el.setAttribute("aria-label", "Máquinas paradas por " + nome);
  posicionarPopover(el, ev);
}

function renderRetrabalho(lista) {
  const R = lista.filter(r => r.t === "R"), SP = lista.filter(r => r.t === "S");
  const soma = l => l.reduce((a, r) => a + r.h, 0);
  const hR = soma(R), hS = soma(SP), hTot = soma(lista);
  const opsEnv = new Set([...R, ...SP].map(r => r.o));
  document.getElementById("cardsRet").innerHTML =
    card("Horas em retrabalho", hrs(hR), `${R.length} apontamentos`, "", true) +
    card("Horas sem processo", hrs(hS), `${SP.length} apontamentos`, "", true) +
    card("% do tempo total", pct(hTot ? (hR + hS) / hTot : null), `de ${hrs(hTot)} apontadas no período`) +
    card("Operadores envolvidos", nf0.format(opsEnv.size), "com retrabalho ou sem processo");

  // por operador
  const porOp = new Map();
  for (const r of lista) {
    const o = porOp.get(r.o) || { o: r.o, R: 0, S: 0, tot: 0, maqs: new Set() };
    o.tot += r.h;
    if (r.t === "R") { o.R += r.h; o.maqs.add(r.m); }
    if (r.t === "S") { o.S += r.h; o.maqs.add(r.m); }
    porOp.set(r.o, o);
  }
  const ops = [...porOp.values()].filter(o => o.R + o.S > 0).sort((a, b) => (b.R + b.S) - (a.R + a.S));
  const topOps = ops.slice(0, 20);
  const pilha = (label, data, c) => ({ label, data, backgroundColor: cor(c), borderColor: cor("--surface"), borderWidth: { right: 2, top: 2 }, borderSkipped: false, maxBarThickness: 24, borderRadius: 3 });
  grafico("chRetOp", {
    type: "bar",
    data: { labels: topOps.map(o => nomeProprio(o.o)), datasets: [pilha("Retrabalho", topOps.map(o => o.R), "--s2"), pilha("Sem processo", topOps.map(o => o.S), "--s1")] },
    options: {
      indexAxis: "y", maintainAspectRatio: false, animation: { duration: 300 },
      scales: (() => { const e = eixos(true, v => nf0.format(v) + "h"); e.x.stacked = true; e.y.stacked = true; return e; })(),
      plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), mode: "index", callbacks: { label: c => ` ${c.dataset.label}: ${hrs(c.raw)}` } } },
    },
  });

  const [i, f] = intervalo();
  const b = balde(i, f);
  const gR = agrupar(R, b.chave), gS = agrupar(SP, b.chave);
  const chaves = [...new Set([...gR.keys(), ...gS.keys()])].sort();
  grafico("chRetTempo", {
    type: "bar",
    data: { labels: chaves.map(b.nome), datasets: [pilha("Retrabalho", chaves.map(k => soma(gR.get(k) || [])), "--s2"), pilha("Sem processo", chaves.map(k => soma(gS.get(k) || [])), "--s1")] },
    options: {
      maintainAspectRatio: false, animation: { duration: 300 },
      scales: (() => { const e = eixos(false, v => nf0.format(v) + "h"); e.x.stacked = true; e.y.stacked = true; return e; })(),
      plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), mode: "index", intersect: false, callbacks: { label: c => ` ${c.dataset.label}: ${hrs(c.raw)}` } } },
    },
  });

  const box = document.getElementById("tabRet");
  if (!ops.length) { box.innerHTML = `<div class="empty">Nenhum retrabalho ou sem processo neste período.</div>`; return; }
  let h = `<table><thead><tr><th>Operador</th><th style="text-align:left">Máquinas</th><th>Retrabalho</th><th>Sem processo</th><th>Total</th><th>Horas apontadas</th><th>%</th></tr></thead><tbody>`;
  for (const o of ops) {
    const p = (o.R + o.S) / o.tot;
    h += `<tr><td>${esc(nomeProprio(o.o))}</td><td style="text-align:left;color:var(--ink-2)">${esc([...o.maqs].sort().join(", "))}</td>
      <td>${hrs(o.R)}</td><td>${hrs(o.S)}</td><td class="total">${hrs(o.R + o.S)}</td><td>${hrs(o.tot)}</td>
      <td><span class="chip ${p >= 0.3 ? "bad" : p >= 0.1 ? "warn" : "good"}">${pct(p)}</span></td></tr>`;
  }
  box.innerHTML = h + "</tbody></table>";
}

// ---------- manutenção (paradas por máquina) ----------
// Horas no motivo de parada escolhido (padrão 05, manutenção de máquina) por máquina e mês, e o % sobre
// todas as horas apontadas na máquina. Por enquanto só a Fundição, juntando o histórico de 2025 (DADOS.historico)
// com os apontamentos de 2026. Usa o período De/Até da própria tela (não o período do topo) e não tem filtro de operador.
const MAQ_IGNORADAS = new Set(["SEM MÁQUINA", "NAO INFORMADO", "NÃO INFORMADO"]);
const MANUT_AREAS = new Set(["Fundição"]);
const MANUT_REG = [...(DADOS.historico || []), ...REG].filter(r => MANUT_AREAS.has(r.a) && !MAQ_IGNORADAS.has(r.m));
const MANUT_MESES = [...new Set(MANUT_REG.map(r => r.d.slice(0, 7)))].sort();
const MANUT_ANOS = [...new Set(MANUT_MESES.map(m => m.slice(0, 4)))];
const TODAS_PARADAS = 0, PARADA_ALMOCO = 1;
S.dispModo = lerLocal("dispModo", "maq");
if (!["maq", "dia", "ano", "cmp", "geral"].includes(S.dispModo)) S.dispModo = "maq";
S.dispMes = MANUT_MESES[MANUT_MESES.length - 1] || "";  // visão "Por dia": um mês de cada vez
// visão "Por dia" também mostra um dia só (como o filtro Dia das áreas)
const MANUT_DIAS = [...new Set(MANUT_REG.map(r => r.d))].sort();
S.dispEscala = lerLocal("dispEscala", "dia") === "mes" ? "mes" : "dia";
S.dispDia = MANUT_DIAS[MANUT_DIAS.length - 1] || "";
S.dispMotivo = 5;
S.dispMaq = TODAS;
S.dispDe = MANUT_MESES[0] || "";
S.dispAte = MANUT_MESES[MANUT_MESES.length - 1] || "";
const dois = n => String(n).padStart(2, "0");
const hrs1 = h => nf1.format(h) + " h";
const horasParada = r => {
  if (S.dispMotivo !== TODAS_PARADAS) return r.s[S.dispMotivo] || 0;
  let t = 0; for (const c in r.s) if (+c !== PARADA_ALMOCO) t += r.s[c];
  return t;
};
function calcParada(lista) {
  let hp = 0, h = 0;
  for (const r of lista) { hp += horasParada(r); h += r.h; }
  return { hp, h, pct: h ? hp / h : null };
}
// meses com apontamento, com horas paradas e %
const porMesParada = lista => [...agrupar(lista, r => r.d.slice(0, 7))].sort((a, b) => a[0].localeCompare(b[0])).map(([m, g]) => ({ m, ...calcParada(g) }));
const ordemMaq = (a, b) => (a === "MESA") - (b === "MESA") || a.localeCompare(b, "pt-BR", { numeric: true });
// "2025-03" -> "mar" (período num ano só) ou "mar/25" (período com mais de um ano)
let dispVariosAnos = false;
const rotMes = m => MES_ABR[+m.slice(5, 7) - 1] + (dispVariosAnos ? "/" + m.slice(2, 4) : "");
const rotMesLongo = m => MES_NOME[+m.slice(5, 7) - 1].replace(/^./, c => c.toUpperCase()) + (dispVariosAnos ? " de " + m.slice(0, 4) : "");
const rotPeriodoManut = () => {
  const f = m => MES_ABR[+m.slice(5, 7) - 1] + "/" + m.slice(0, 4);
  return S.dispDe === S.dispAte ? f(S.dispDe) : `${f(S.dispDe)} a ${f(S.dispAte)}`;
};
const nomeMaqSel = () => S.dispMaq === TODAS ? "Todas as máquinas" : S.dispMaq;

function renderDisponibilidade() {
  if (S.dispDe > S.dispAte) [S.dispDe, S.dispAte] = [S.dispAte, S.dispDe];
  const doPeriodo = MANUT_REG.filter(r => { const m = r.d.slice(0, 7); return m >= S.dispDe && m <= S.dispAte; });
  dispVariosAnos = S.dispDe.slice(0, 4) !== S.dispAte.slice(0, 4);
  const maqs = [...new Set(MANUT_REG.map(r => r.m))].sort(ordemMaq);
  if (S.dispMaq !== TODAS && !maqs.includes(S.dispMaq)) S.dispMaq = TODAS;
  const motivoNome = S.dispMotivo === TODAS_PARADAS ? "Todas as paradas (menos almoço)" : `Parada ${dois(S.dispMotivo)} · ${MOTIVOS[S.dispMotivo] || "Motivo " + S.dispMotivo}`;

  // controles: período De/Até (meses), atalhos de ano (e "Todos"), visão, parada e máquina
  const de = document.getElementById("dispDe"), ate = document.getElementById("dispAte");
  de.value = S.dispDe; ate.value = S.dispAte;
  de.min = ate.min = MANUT_MESES[0] || ""; de.max = ate.max = MANUT_MESES[MANUT_MESES.length - 1] || "";
  const todosOn = S.dispDe <= (MANUT_MESES[0] || "") && S.dispAte >= (MANUT_MESES[MANUT_MESES.length - 1] || "");
  document.getElementById("dispAnos").innerHTML =
    `<button class="chip-btn ${todosOn ? "on" : ""}" data-a="todos" type="button">Todos</button>` +
    MANUT_ANOS.map(a => { const on = !todosOn && S.dispDe.slice(0, 4) === a && S.dispAte.slice(0, 4) === a; return `<button class="chip-btn ${on ? "on" : ""}" data-a="${a}" type="button">${a}</button>`; }).join("");
  document.querySelectorAll("#dispModos .chip-btn").forEach(b => b.classList.toggle("on", b.dataset.v === S.dispModo));
  const codigos = [...new Set(MANUT_REG.flatMap(r => Object.keys(r.s)))].map(Number).sort((a, b) => a - b);
  document.getElementById("dispMotivo").innerHTML = `<option value="${TODAS_PARADAS}" ${S.dispMotivo === TODAS_PARADAS ? "selected" : ""}>Todas as paradas</option>` +
    codigos.map(c => `<option value="${c}" ${c === S.dispMotivo ? "selected" : ""}>${dois(c)} · ${MOTIVOS[c] || "Motivo " + c}</option>`).join("");
  document.getElementById("dispMaqRow").classList.toggle("hidden", !["maq", "dia", "ano"].includes(S.dispModo));
  // "Por dia" troca o período De/Até por um mês só
  const porDia = S.dispModo === "dia";
  const cvD = document.getElementById("chDisp"), tabD = document.getElementById("tabDisp");
  cvD.onclick = cvD.onmousemove = tabD.onclick = tabD.onkeydown = null; cvD.classList.remove("clicavel");
  document.querySelectorAll(".disp-periodo").forEach(x => x.classList.toggle("hidden", porDia));
  document.querySelector(".disp-mes").classList.toggle("hidden", !porDia);
  const umDia = S.dispEscala === "dia";
  document.querySelectorAll("#dispEscala button").forEach(b => b.classList.toggle("on", b.dataset.e === S.dispEscala));
  document.getElementById("dispDiaBox").classList.toggle("hidden", !umDia);
  document.getElementById("dispMesBox").classList.toggle("hidden", umDia);
  const mesIn = document.getElementById("dispMes"), diaIn = document.getElementById("dispDia");
  mesIn.value = S.dispMes; mesIn.min = MANUT_MESES[0] || ""; mesIn.max = MANUT_MESES[MANUT_MESES.length - 1] || "";
  diaIn.value = S.dispDia; diaIn.min = MANUT_DIAS[0] || ""; diaIn.max = MANUT_DIAS[MANUT_DIAS.length - 1] || "";
  const ant = document.getElementById("dispMesAnt"), prox = document.getElementById("dispMesProx");
  ant.disabled = umDia ? !MANUT_DIAS.some(d => d < S.dispDia) : MANUT_MESES.indexOf(S.dispMes) <= 0;
  prox.disabled = umDia ? !MANUT_DIAS.some(d => d > S.dispDia) : MANUT_MESES.indexOf(S.dispMes) >= MANUT_MESES.length - 1;
  ant.title = umDia ? "Dia anterior com apontamento" : "Mês anterior"; prox.title = umDia ? "Próximo dia com apontamento" : "Próximo mês";
  if (porDia && umDia) return renderDispUmDia(MANUT_REG.filter(r => r.d === S.dispDia && (S.dispMaq === TODAS || r.m === S.dispMaq)), motivoNome);
  if (porDia) return renderDispDia(MANUT_REG.filter(r => r.d.startsWith(S.dispMes) && (S.dispMaq === TODAS || r.m === S.dispMaq)), motivoNome);
  document.getElementById("dispMaqs").innerHTML = [TODAS, ...maqs].map(m =>
    `<button class="chip-btn ${m === S.dispMaq ? "on" : ""}" data-m="${esc(m)}" type="button">${m === TODAS ? "Todas" : esc(m)}</button>`).join("");

  const cards = document.getElementById("cardsDisp"), tab = document.getElementById("tabDisp");
  if (!doPeriodo.length) {
    cards.innerHTML = ""; tab.innerHTML = `<div class="empty">Sem apontamentos de ${rotPeriodoManut()}.</div>`;
    document.getElementById("dispTit").textContent = ""; document.getElementById("dispSub").textContent = "";
    grafico("chDisp", { type: "bar", data: { labels: [], datasets: [] } });
    return;
  }
  const daMaq = S.dispMaq === TODAS ? doPeriodo : doPeriodo.filter(r => r.m === S.dispMaq);
  if (S.dispModo === "maq") renderDispMaquina(daMaq, motivoNome);
  else if (S.dispModo === "ano") renderDispAnoAno(daMaq, motivoNome);
  else if (S.dispModo === "cmp") renderDispComparacao(doPeriodo, motivoNome);
  else renderDispGeral(doPeriodo, motivoNome);
}

// barras = horas paradas por mês, linha = % de parada, tracejada = média dos % do período
function graficoParada(rotulos, meses, extras) {
  const hp = meses.map(x => x.hp), pc = meses.map(x => x.pct);
  const comPct = pc.filter(v => v != null), mediaPct = media(comPct);
  document.getElementById("dispLeg").innerHTML = `<span><i class="sw" style="background:var(--critical)"></i>Horas paradas</span>
    <span><i class="sw" style="background:var(--ink)"></i>% de parada</span><span><i class="ln" style="border-top-color:var(--muted)"></i>Média do período</span>`;
  grafico("chDisp", {
    data: { labels: rotulos, datasets: [
      { type: "bar", label: "Horas paradas", data: hp, backgroundColor: cor("--critical"), borderRadius: { topLeft: 6, topRight: 6 }, borderSkipped: "bottom", maxBarThickness: 52, yAxisID: "y", order: 3 },
      { type: "line", label: "% de parada", data: pc, yAxisID: "y2", borderColor: cor("--ink"), backgroundColor: cor("--surface"), borderWidth: 2.5, pointRadius: 5, pointBorderWidth: 2, pointBorderColor: cor("--ink"), order: 1 },
      { type: "line", label: "Média do período", data: pc.map(() => mediaPct), yAxisID: "y2", borderColor: cor("--muted"), borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0, order: 2 },
    ] },
    options: {
      maintainAspectRatio: false, animation: { duration: 300 }, interaction: { mode: "index", intersect: false },
      scales: escalasParada(rotulos, hp, comPct),
      plugins: { legend: { display: false }, rotulos: { ativo: true, max: 40, fmt: v => hrs1(v), corTexto: "--critical-ink", fonte: "700 11px system-ui, sans-serif" },
        tooltip: { ...tooltipBase(), callbacks: {
          label: c => c.datasetIndex === 0 ? ` Horas paradas: ${hrs1(c.raw)}` : ` ${c.dataset.label}: ${pct(c.raw)}`,
          afterBody: it => extras ? extras(it[0].dataIndex) : [` Horas apontadas: ${hrs1(meses[it[0].dataIndex].h)}`] } } },
    },
  });
  return mediaPct;
}
function escalasParada(rotulos, hp, comPct) {
  const e = eixos(false, v => nf0.format(v), Math.max(1, ...hp) * 1.2);
  e.x.ticks.font = { size: 12, weight: "600" }; e.x.ticks.color = cor("--chart-lbl");
  if (rotulos.length > 12) { e.x.ticks.autoSkip = false; e.x.ticks.maxRotation = 60; }
  e.y.title = { display: true, text: "HORAS", color: cor("--chart-lbl"), font: { size: 11, weight: "700" } };
  e.y2 = { position: "right", beginAtZero: true, suggestedMax: Math.max(0.05, ...comPct) * 1.2, grid: { display: false }, border: { display: false },
    title: { display: true, text: "% PARADA", color: cor("--chart-lbl"), font: { size: 11, weight: "700" } },
    ticks: { color: cor("--chart-tick"), font: { size: 11 }, callback: v => nf0.format(v * 100) + "%" } };
  return e;
}
const chipPct = p => p == null ? `<span style="color:var(--muted)">—</span>` : `<span class="chip ${p > 0 ? "bad" : "good"}">${pct(p)}</span>`;

function renderDispMaquina(lista, motivoNome) {
  const meses = porMesParada(lista), k = calcParada(lista);
  const comPct = meses.filter(x => x.pct != null), pcs = comPct.map(x => x.pct);
  const maior = comPct.reduce((p, x) => !p || x.pct > p.pct ? x : p, null);
  document.getElementById("cardsDisp").innerHTML =
    `<div class="card acc-neutral"><div class="lbl">Máquina selecionada</div><div class="big"${S.dispMaq === TODAS ? ' style="font-size:24px"' : ""}>${esc(nomeMaqSel())}</div><div class="foot">${meses.length} ${meses.length === 1 ? "mês" : "meses"} com registro · ${rotPeriodoManut()}</div></div>` +
    `<div class="card ${k.hp ? "acc-bad" : "acc-good"}"><div class="lbl">Média de horas paradas / mês</div><div class="big">${hrs1(meses.length ? k.hp / meses.length : 0)}</div><div class="foot">total no período: ${hrs1(k.hp)}</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">Média de parada</div><div class="big">${pct(media(pcs))}</div><div class="foot">${pcs.length ? `variação: ${pct(Math.min(...pcs))} a ${pct(Math.max(...pcs))}` : "—"}</div></div>` +
    `<div class="card ${maior && maior.pct > 0 ? "acc-bad" : "acc-good"}"><div class="lbl">Maior % de parada</div><div class="big">${maior ? pct(maior.pct) : "—"}</div><div class="foot">${maior ? `${MES_ABR[+maior.m.slice(5, 7) - 1]}/${maior.m.slice(0, 4)} · ${hrs1(maior.hp)}` : ""}</div></div>`;
  document.getElementById("dispTit").textContent = `Horas paradas e % de parada por mês · ${nomeMaqSel()}`;
  document.getElementById("dispSub").textContent = `${rotPeriodoManut()} · ${motivoNome}${S.dispMaq === TODAS ? " · soma de todas as máquinas" : ""}`;
  graficoParada(meses.map(x => rotMes(x.m)), meses);
  document.getElementById("dispTabTit").textContent = "Detalhamento mensal";
  document.getElementById("dispTabSub").textContent = `Valores apontados de ${rotPeriodoManut()}`;
  let h = `<table><thead><tr><th>Mês</th><th>Horas paradas</th><th>Horas apontadas</th><th>% de parada</th></tr></thead><tbody>`;
  for (const x of meses) h += `<tr><td><b>${rotMesLongo(x.m)}</b></td><td>${hrs1(x.hp)}</td><td style="color:var(--ink-2)">${hrs1(x.h)}</td><td>${chipPct(x.pct)}</td></tr>`;
  document.getElementById("tabDisp").innerHTML = h + `<tr><td class="total">Total</td><td class="total">${hrs1(k.hp)}</td><td class="total">${hrs1(k.h)}</td><td class="total">${pct(k.pct)}</td></tr></tbody></table>`;
}

// visão "Por dia": horas paradas de cada dia do mês escolhido; clicar no dia (coluna ou linha da tabela) mostra as máquinas paradas
const DIA_SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const rotDia = d => d.slice(8, 10) + "/" + d.slice(5, 7);
const diaSemana = d => DIA_SEM[new Date(d + "T12:00").getDay()];
function maquinasParadas(regs) {
  return [...agrupar(regs, r => r.m)].map(([m, g]) => {
    let hp = 0, n = 0;
    const mot = {};
    for (const r of g) {
      const x = horasParada(r);
      if (x > 0) { hp += x; n++; }
      for (const c in r.s) if (S.dispMotivo === TODAS_PARADAS ? +c !== PARADA_ALMOCO : +c === S.dispMotivo) mot[c] = (mot[c] || 0) + r.s[c];
    }
    return { m, hp, n, h: g.reduce((a, r) => a + r.h, 0), mot };
  }).filter(x => x.hp > 0).sort((a, b) => b.hp - a.hp);
}
function renderDispDia(lista, motivoNome) {
  const nomeMes = MES_NOME[+S.dispMes.slice(5, 7) - 1].replace(/^./, c => c.toUpperCase()) + " de " + S.dispMes.slice(0, 4);
  const dias = [...agrupar(lista, r => r.d)].sort((a, b) => a[0].localeCompare(b[0])).map(([d, g]) => ({ d, regs: g, ...calcParada(g) }));
  const k = calcParada(lista), comParada = dias.filter(x => x.hp > 0);
  const pior = comParada.reduce((p, x) => !p || x.hp > p.hp ? x : p, null);
  const maqTop = maquinasParadas(lista)[0];
  document.getElementById("cardsDisp").innerHTML =
    `<div class="card acc-neutral"><div class="lbl">Mês</div><div class="big" style="font-size:24px">${esc(nomeMes)}</div><div class="foot">${esc(nomeMaqSel())} · ${dias.length} dias com apontamento</div></div>` +
    `<div class="card ${k.hp ? "acc-bad" : "acc-good"}"><div class="lbl">Horas paradas no mês</div><div class="big">${hrs1(k.hp)}</div><div class="foot">${comParada.length} de ${dias.length} dias com parada · ${pct(k.pct)} do tempo</div></div>` +
    `<div class="card ${pior ? "acc-bad" : "acc-good"}"><div class="lbl">Pior dia</div><div class="big">${pior ? rotDia(pior.d) : "—"}</div><div class="foot">${pior ? `${diaSemana(pior.d)} · ${hrs1(pior.hp)} paradas` : "Nenhuma parada no mês"}</div></div>` +
    `<div class="card ${maqTop ? "acc-bad" : "acc-good"}"><div class="lbl">Máquina que mais parou</div><div class="big" style="font-size:24px">${maqTop ? esc(maqTop.m) : "—"}</div><div class="foot">${maqTop ? `${hrs1(maqTop.hp)} em ${maqTop.n} apontamento${maqTop.n > 1 ? "s" : ""}` : ""}</div></div>`;
  document.getElementById("dispTit").textContent = `Horas paradas e % de parada por dia · ${nomeMaqSel()}`;
  document.getElementById("dispSub").textContent = `${nomeMes} · ${motivoNome} · clique num dia para ver as máquinas paradas`;
  const tab = document.getElementById("tabDisp");
  document.getElementById("dispTabTit").textContent = "Detalhamento diário";
  document.getElementById("dispTabSub").textContent = "Máquinas que pararam em cada dia, da que mais parou para a que menos parou";
  const cv = document.getElementById("chDisp");
  if (!dias.length) {
    tab.innerHTML = `<div class="empty">Sem apontamentos em ${esc(nomeMes)}.</div>`;
    grafico("chDisp", { type: "bar", data: { labels: [], datasets: [] } });
    cv.onclick = cv.onmousemove = null; return;
  }
  graficoParada(dias.map(x => rotDia(x.d)), dias, i => {
    const t = maquinasParadas(dias[i].regs).slice(0, 3);
    return [` ${diaSemana(dias[i].d)} · horas apontadas: ${hrs1(dias[i].h)}`, ...t.map(x => ` ${x.m}: ${hrs1(x.hp)}`)];
  });
  // clique na coluna do dia (ou no rótulo embaixo dela)
  const colunaEm = e => {
    const ch = CH.chDisp; if (!ch) return -1;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, a = ch.chartArea;
    if (x < a.left || x > a.right || y < a.top) return -1;
    const i = Math.round(ch.scales.x.getValueForPixel(x));
    return i >= 0 && i < dias.length ? i : -1;
  };
  cv.onclick = e => { const i = colunaEm(e); if (i >= 0) abrirParadasDia(dias[i], motivoNome, e); };
  cv.onmousemove = e => cv.classList.toggle("clicavel", colunaEm(e) >= 0);

  let h = `<table><thead><tr><th>Dia</th><th>Horas paradas</th><th>% de parada</th><th style="text-align:left">Máquinas paradas (tempo)</th></tr></thead><tbody>`;
  dias.forEach((x, i) => {
    const mq = maquinasParadas(x.regs);
    h += `<tr class="${x.hp > 0 ? "dia-clic" : ""}" data-i="${i}" ${x.hp > 0 ? 'tabindex="0" role="button" title="Ver as máquinas paradas"' : ""}>
      <td><b>${rotDia(x.d)}</b> <span style="color:var(--muted)">${diaSemana(x.d)}</span></td><td>${x.hp ? hrs1(x.hp) : `<span style="color:var(--muted)">—</span>`}</td><td>${chipPct(x.pct)}</td>
      <td class="maqs-dia">${mq.length ? mq.map(m => `<b>${esc(m.m)}</b> ${hrs(m.hp)}`).join(" · ") : `<span style="color:var(--muted)">nenhuma parada</span>`}</td></tr>`;
  });
  tab.innerHTML = h + `<tr><td class="total">Total</td><td class="total">${hrs1(k.hp)}</td><td class="total">${pct(k.pct)}</td><td></td></tr></tbody></table>`;
  const abrirLinha = (tr, ev) => abrirParadasDia(dias[+tr.dataset.i], motivoNome, ev);
  tab.onclick = e => { const tr = e.target.closest("tr.dia-clic"); if (tr) abrirLinha(tr, e); };
  tab.onkeydown = e => { const tr = e.target.closest("tr.dia-clic"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); const r = tr.getBoundingClientRect(); abrirLinha(tr, { clientX: r.left + 40, clientY: r.bottom }); } };
}
// um dia só: horas paradas de cada máquina naquele dia, com os motivos; clicar na barra ou na linha abre o detalhe da máquina
function renderDispUmDia(lista, motivoNome) {
  const d = S.dispDia, k = calcParada(lista);
  const dataLonga = `${rotDia(d)}/${d.slice(0, 4)}`;
  const todasMaqs = [...agrupar(lista, r => r.m)].map(([m, g]) => ({ m, regs: g, ...calcParada(g) }))
    .sort((a, b) => b.hp - a.hp || ordemMaq(a.m, b.m));
  const paradas = todasMaqs.filter(x => x.hp > 0);
  const mot = {};
  for (const r of lista) for (const c in r.s) if (S.dispMotivo === TODAS_PARADAS ? +c !== PARADA_ALMOCO : +c === S.dispMotivo) mot[c] = (mot[c] || 0) + r.s[c];
  const motTop = Object.keys(mot).sort((a, b) => mot[b] - mot[a])[0];
  const pior = paradas[0];
  document.getElementById("cardsDisp").innerHTML =
    `<div class="card acc-neutral"><div class="lbl">Dia</div><div class="big" style="font-size:24px">${dataLonga}</div><div class="foot">${diaSemana(d)} · ${esc(nomeMaqSel())}</div></div>` +
    `<div class="card ${k.hp ? "acc-bad" : "acc-good"}"><div class="lbl">Horas paradas no dia</div><div class="big">${hrs1(k.hp)}</div><div class="foot">${pct(k.pct)} de ${hrs1(k.h)} apontadas</div></div>` +
    `<div class="card ${paradas.length ? "acc-bad" : "acc-good"}"><div class="lbl">Máquinas paradas</div><div class="big">${paradas.length}<small style="font-size:16px;color:var(--muted)"> de ${todasMaqs.length}</small></div><div class="foot">${pior ? `mais parada: ${esc(pior.m)} (${hrs1(pior.hp)})` : "nenhuma máquina parou"}</div></div>` +
    `<div class="card ${motTop ? "acc-bad" : "acc-good"}"><div class="lbl">Motivo principal</div><div class="big" style="font-size:20px">${motTop ? esc(MOTIVOS[motTop] || "Motivo " + motTop) : "—"}</div><div class="foot">${motTop ? hrs1(mot[motTop]) : ""}</div></div>`;
  document.getElementById("dispTit").textContent = `Horas paradas por máquina · ${dataLonga} (${diaSemana(d)})`;
  document.getElementById("dispSub").textContent = `${motivoNome} · clique numa máquina para ver os motivos`;
  document.getElementById("dispTabTit").textContent = "Detalhamento do dia";
  document.getElementById("dispTabSub").textContent = "Todas as máquinas apontadas no dia, da que mais parou para a que menos parou";
  const cv = document.getElementById("chDisp"), tab = document.getElementById("tabDisp");
  document.getElementById("dispLeg").innerHTML = `<span><i class="sw" style="background:var(--critical)"></i>Horas paradas</span>`;
  if (!lista.length) {
    tab.innerHTML = `<div class="empty">Sem apontamentos em ${dataLonga}.</div>`;
    grafico("chDisp", { type: "bar", data: { labels: [], datasets: [] } }); return;
  }
  const abrir = (x, ev) => abrirParadasDia({ d, regs: x.regs, hp: x.hp, h: x.h, pct: x.pct }, `${x.m} · ${motivoNome}`, ev);
  grafico("chDisp", {
    type: "bar",
    data: { labels: paradas.map(x => x.m), datasets: [{ label: "Horas paradas", data: paradas.map(x => x.hp), backgroundColor: cor("--critical"),
      borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: "left", maxBarThickness: 26 }] },
    options: {
      indexAxis: "y", maintainAspectRatio: false, animation: { duration: 300 }, layout: { padding: { right: 50 } },
      scales: eixos(true, v => nf0.format(v) + "h"),
      plugins: { legend: { display: false }, rotulos: { ativo: true, max: 40, fmt: v => hrs(v), corTexto: "--critical-ink" },
        tooltip: { ...tooltipBase(), callbacks: { label: c => ` ${hrs(c.raw)} paradas · ${pct(paradas[c.dataIndex].pct)} do tempo da máquina` } } },
    },
  });
  const barraEm = e => {
    const ch = CH.chDisp; if (!ch || !paradas.length) return -1;
    const r = cv.getBoundingClientRect(), y = e.clientY - r.top, a = ch.chartArea;
    if (y < a.top || y > a.bottom) return -1;
    const i = Math.round(ch.scales.y.getValueForPixel(y));
    return i >= 0 && i < paradas.length ? i : -1;
  };
  cv.onclick = e => { const i = barraEm(e); if (i >= 0) abrir(paradas[i], e); };
  cv.onmousemove = e => cv.classList.toggle("clicavel", barraEm(e) >= 0);
  if (!paradas.length) document.getElementById("dispSub").textContent = `${motivoNome} · nenhuma máquina parou neste dia`;

  const motivosDe = regs => {
    const m = {};
    for (const r of regs) for (const c in r.s) if (S.dispMotivo === TODAS_PARADAS ? +c !== PARADA_ALMOCO : +c === S.dispMotivo) m[c] = (m[c] || 0) + r.s[c];
    return Object.keys(m).sort((a, b) => m[b] - m[a]).map(c => `<b>${esc(MOTIVOS[c] || "Motivo " + c)}</b> ${hrs(m[c])}`).join(" · ");
  };
  let h = `<table><thead><tr><th>Máquina</th><th>Horas paradas</th><th>Horas apontadas</th><th>% de parada</th><th style="text-align:left">Motivos</th></tr></thead><tbody>`;
  todasMaqs.forEach((x, i) => {
    h += `<tr class="${x.hp > 0 ? "dia-clic" : ""}" data-i="${i}" ${x.hp > 0 ? 'tabindex="0" role="button" title="Ver os motivos desta máquina"' : ""}>
      <td><b>${esc(x.m)}</b></td><td>${x.hp ? hrs1(x.hp) : `<span style="color:var(--muted)">—</span>`}</td><td style="color:var(--ink-2)">${hrs1(x.h)}</td><td>${chipPct(x.pct)}</td>
      <td class="maqs-dia">${motivosDe(x.regs) || `<span style="color:var(--muted)">sem parada</span>`}</td></tr>`;
  });
  tab.innerHTML = h + `<tr><td class="total">Total</td><td class="total">${hrs1(k.hp)}</td><td class="total">${hrs1(k.h)}</td><td class="total">${pct(k.pct)}</td><td></td></tr></tbody></table>`;
  tab.onclick = e => { const tr = e.target.closest("tr.dia-clic"); if (tr) abrir(todasMaqs[+tr.dataset.i], e); };
  tab.onkeydown = e => { const tr = e.target.closest("tr.dia-clic"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); const r = tr.getBoundingClientRect(); abrir(todasMaqs[+tr.dataset.i], { clientX: r.left + 40, clientY: r.bottom }); } };
}
function abrirParadasDia(dia, motivoNome, ev) {
  const el = elPopover(), mq = maquinasParadas(dia.regs);
  const tot = mq.reduce((t, x) => t + x.hp, 0);
  const motivos = x => Object.keys(x.mot).sort((a, b) => x.mot[b] - x.mot[a]).map(c => `${MOTIVOS[c] || "Motivo " + c} ${hrs(x.mot[c])}`).join(" · ");
  el.innerHTML = `<header><div><h4>${rotDia(dia.d)} (${diaSemana(dia.d)}) · ${hrs(tot)} paradas</h4><p>${esc(motivoNome)}</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="pop-resumo">
      <span>Tempo parado<b>${hrs(tot)}</b></span>
      <span>Máquinas paradas<b>${mq.length}</b></span>
      <span>Horas apontadas<b>${hrs(dia.h)}</b></span>
      <span>% de parada<b>${pct(dia.pct)}</b></span>
    </div>
    <div class="pop-corpo"><table>
      <thead><tr><th>Máquina</th><th>Tempo parado</th><th>% do tempo da máquina</th><th>Parte do total</th></tr></thead>
      <tbody>${mq.map(x => `<tr><td>${esc(x.m)}${S.dispMotivo === TODAS_PARADAS ? `<small>${esc(motivos(x))}</small>` : ""}</td>
        <td><b>${hrs(x.hp)}</b></td><td>${pct(x.h ? x.hp / x.h : null)}</td>
        <td><span class="peso"><i style="width:${(tot ? x.hp / tot * 100 : 0).toFixed(1)}%"></i></span>${pct(tot ? x.hp / tot : null)}</td></tr>`).join("")
        || `<tr><td colspan="4">Nenhuma máquina parou neste dia.</td></tr>`}</tbody>
      ${mq.length > 1 ? `<tfoot><tr><td>Total</td><td>${hrs(tot)}</td><td></td><td>100%</td></tr></tfoot>` : ""}
    </table></div>`;
  el.setAttribute("aria-label", "Máquinas paradas em " + rotDia(dia.d));
  posicionarPopover(el, ev);
}

// mesmo mês lado a lado em cada ano do período (ex.: mar/2025 × mar/2026)
const COR_ANO = ["--s3", "--s1", "--s2", "--s4"];
function renderDispAnoAno(lista, motivoNome) {
  const anos = [...new Set(lista.map(r => r.d.slice(0, 4)))].sort();
  const mesesNum = [...new Set(lista.map(r => r.d.slice(5, 7)))].sort();
  const porAno = new Map(anos.map(a => [a, new Map(porMesParada(lista.filter(r => r.d.startsWith(a))).map(x => [x.m.slice(5, 7), x]))]));
  const totAno = anos.map(a => ({ a, ...calcParada(lista.filter(r => r.d.startsWith(a))) }));
  // comparação justa: só os meses que existem em todos os anos (ex.: 2026 ainda vai até novembro)
  const comuns = mesesNum.filter(m => anos.every(a => porAno.get(a).has(m)));
  const noComum = anos.map(a => calcParada(lista.filter(r => r.d.startsWith(a) && comuns.includes(r.d.slice(5, 7)))));
  const primeiro = noComum[0], ultimo = noComum[noComum.length - 1];
  const dif = anos.length > 1 && primeiro.pct != null && ultimo.pct != null ? ultimo.pct - primeiro.pct : null;
  const corAno = i => cor(COR_ANO[(i + COR_ANO.length - anos.length + 1) % COR_ANO.length] || "--s1");
  document.getElementById("cardsDisp").innerHTML =
    `<div class="card acc-neutral"><div class="lbl">Máquina selecionada</div><div class="big"${S.dispMaq === TODAS ? ' style="font-size:24px"' : ""}>${esc(nomeMaqSel())}</div><div class="foot">${anos.join(" × ")} · ${comuns.length} ${comuns.length === 1 ? "mês" : "meses"} em comum</div></div>` +
    totAno.map((t, i) => `<div class="card acc-neutral"><div class="lbl">% de parada em ${t.a}</div><div class="big">${pct(noComum[i].pct)}</div><div class="foot">${hrs1(noComum[i].hp)} nos meses em comum · ano todo: ${pct(t.pct)}</div></div>`).join("") +
    (dif != null ? `<div class="card ${dif > 0 ? "acc-bad" : "acc-good"}"><div class="lbl">Variação ${anos[0]} → ${anos[anos.length - 1]}</div><div class="big">${pp(dif)}</div><div class="foot">${dif > 0 ? "parou mais" : dif < 0 ? "parou menos" : "igual"} nos meses em comum</div></div>` : "");
  document.getElementById("dispTit").textContent = `Horas paradas por mês, ano a ano · ${nomeMaqSel()}`;
  document.getElementById("dispSub").textContent = `${rotPeriodoManut()} · ${motivoNome}`;
  document.getElementById("dispLeg").innerHTML = anos.map((a, i) => `<span><i class="sw" style="background:${corAno(i)}"></i>${a} · horas</span>`).join("") +
    anos.map((a, i) => `<span><i class="ln" style="border-top-color:${corAno(i)};border-top-style:solid"></i>${a} · %</span>`).join("");
  const rotulos = mesesNum.map(m => MES_ABR[+m - 1]);
  const hpTodos = [], pcTodos = [];
  const datasets = anos.flatMap((a, i) => {
    const hp = mesesNum.map(m => porAno.get(a).get(m)?.hp ?? null), pc = mesesNum.map(m => porAno.get(a).get(m)?.pct ?? null);
    hpTodos.push(...hp.filter(v => v != null)); pcTodos.push(...pc.filter(v => v != null));
    return [
      { type: "bar", label: a + " · horas paradas", ano: a, data: hp, backgroundColor: corAno(i), borderRadius: { topLeft: 5, topRight: 5 }, borderSkipped: "bottom", maxBarThickness: 34, yAxisID: "y", order: 3 },
      { type: "line", label: a + " · % de parada", ano: a, data: pc, yAxisID: "y2", borderColor: corAno(i), backgroundColor: cor("--surface"), borderWidth: 2, pointRadius: 4, pointBorderWidth: 2, spanGaps: true, order: 1 },
    ];
  });
  grafico("chDisp", {
    data: { labels: rotulos, datasets },
    options: {
      maintainAspectRatio: false, animation: { duration: 300 }, interaction: { mode: "index", intersect: false },
      scales: escalasParada(rotulos, hpTodos, pcTodos),
      plugins: { legend: { display: false }, rotulos: { ativo: false },
        tooltip: { ...tooltipBase(), callbacks: { label: c => c.raw == null ? null : ` ${c.dataset.label}: ${c.dataset.type === "bar" ? hrs1(c.raw) : pct(c.raw)}` } } },
    },
  });
  document.getElementById("dispTabTit").textContent = "Mês a mês, ano a ano";
  document.getElementById("dispTabSub").textContent = anos.length > 1 ? `variação = % de ${anos[anos.length - 1]} − % de ${anos[0]}` : "o período escolhido tem um ano só";
  let h = `<table><thead><tr><th>Mês</th>${anos.map(a => `<th>${a} · horas</th><th>${a} · %</th>`).join("")}${anos.length > 1 ? "<th>Variação</th>" : ""}</tr></thead><tbody>`;
  for (const m of mesesNum) {
    const vals = anos.map(a => porAno.get(a).get(m));
    const v0 = vals[0], v1 = vals[vals.length - 1];
    const d = anos.length > 1 && v0 && v1 && v0.pct != null && v1.pct != null ? v1.pct - v0.pct : null;
    h += `<tr><td><b>${MES_NOME[+m - 1].replace(/^./, c => c.toUpperCase())}</b></td>${vals.map(v => v ? `<td>${hrs1(v.hp)}</td><td>${chipPct(v.pct)}</td>` : `<td style="color:var(--muted)">·</td><td style="color:var(--muted)">·</td>`).join("")}` +
      (anos.length > 1 ? `<td>${d == null ? `<span style="color:var(--muted)">—</span>` : `<span class="chip ${d > 0 ? "bad" : d < 0 ? "good" : "info"}">${pp(d)}</span>`}</td>` : "") + `</tr>`;
  }
  h += `<tr><td class="total">Ano todo</td>${totAno.map(t => `<td class="total">${hrs1(t.hp)}</td><td class="total">${pct(t.pct)}</td>`).join("")}${anos.length > 1 ? `<td class="total">${totAno[0].pct != null && totAno[totAno.length - 1].pct != null ? pp(totAno[totAno.length - 1].pct - totAno[0].pct) : "—"}</td>` : ""}</tr>`;
  document.getElementById("tabDisp").innerHTML = h + "</tbody></table>";
}

function renderDispComparacao(doPeriodo, motivoNome) {
  const maqs = [...new Set(doPeriodo.map(r => r.m))].sort(ordemMaq);
  const linhas = maqs.map(m => { const l = doPeriodo.filter(r => r.m === m); return { m, ...calcParada(l), meses: new Map(porMesParada(l).map(x => [x.m, x])) }; })
    .sort((a, b) => b.hp - a.hp || ordemMaq(a.m, b.m));
  const k = calcParada(doPeriodo), com = linhas.filter(x => x.hp > 0);
  const maior = linhas.filter(x => x.pct != null).reduce((p, x) => !p || x.pct > p.pct ? x : p, null);
  document.getElementById("cardsDisp").innerHTML =
    `<div class="card acc-neutral"><div class="lbl">Máquinas com parada</div><div class="big">${com.length}<span style="font-size:16px;color:var(--muted);font-weight:600"> de ${linhas.length}</span></div><div class="foot">Fundição · ${rotPeriodoManut()}</div></div>` +
    `<div class="card ${k.hp ? "acc-bad" : "acc-good"}"><div class="lbl">Total de horas paradas</div><div class="big">${hrs1(k.hp)}</div><div class="foot">de ${hrs1(k.h)} apontadas</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">% de parada geral</div><div class="big">${pct(k.pct)}</div><div class="foot">horas paradas ÷ horas apontadas</div></div>` +
    `<div class="card ${maior && maior.pct > 0 ? "acc-bad" : "acc-good"}"><div class="lbl">Maior % de parada</div><div class="big">${maior ? pct(maior.pct) : "—"}</div><div class="foot">${maior ? `${esc(maior.m)} · ${hrs1(maior.hp)}` : ""}</div></div>`;
  document.getElementById("dispTit").textContent = "Horas paradas e % de parada por máquina";
  document.getElementById("dispSub").textContent = `${rotPeriodoManut()} · ${motivoNome} · clique numa linha da tabela para ver a máquina`;
  graficoParada(linhas.map(x => x.m), linhas, i => [` Horas apontadas: ${hrs1(linhas[i].h)}`]);
  const meses = [...new Set(doPeriodo.map(r => r.d.slice(0, 7)))].sort();
  document.getElementById("dispTabTit").textContent = "Horas paradas por máquina e mês";
  document.getElementById("dispTabSub").textContent = "";
  let h = `<table><thead><tr><th>Máquina</th>${meses.map(m => `<th>${rotMes(m)}</th>`).join("")}<th>Total</th><th>% de parada</th></tr></thead><tbody>`;
  for (const x of linhas) {
    h += `<tr data-m="${esc(x.m)}"><td><b>${esc(x.m)}</b></td>${meses.map(m => { const v = x.meses.get(m); return v && v.hp ? `<td title="${pct(v.pct)} das horas apontadas">${hrs1(v.hp)}</td>` : `<td style="color:var(--muted)">${v ? "0" : "·"}</td>`; }).join("")}
      <td class="total">${hrs1(x.hp)}</td><td>${chipPct(x.pct)}</td></tr>`;
  }
  const tab = document.getElementById("tabDisp");
  tab.innerHTML = h + "</tbody></table>";
  tab.querySelectorAll("tbody tr[data-m]").forEach(tr => tr.onclick = () => { S.dispMaq = tr.dataset.m; S.dispModo = "maq"; gravarLocal("dispModo", S.dispModo); render(); });
}

function renderDispGeral(doPeriodo, motivoNome) {
  const meses = porMesParada(doPeriodo), k = calcParada(doPeriodo);
  const pior = meses.filter(x => x.pct != null).reduce((p, x) => !p || x.pct > p.pct ? x : p, null);
  const mediaPct = media(meses.filter(x => x.pct != null).map(x => x.pct));
  document.getElementById("cardsDisp").innerHTML =
    `<div class="card acc-neutral"><div class="lbl">Setor</div><div class="big" style="font-size:24px">Fundição</div><div class="foot">${meses.length} meses com registro · ${rotPeriodoManut()}</div></div>` +
    `<div class="card ${k.hp ? "acc-bad" : "acc-good"}"><div class="lbl">Média de horas paradas / mês</div><div class="big">${hrs1(meses.length ? k.hp / meses.length : 0)}</div><div class="foot">total no período: ${hrs1(k.hp)}</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">Média de parada</div><div class="big">${pct(mediaPct)}</div><div class="foot">% geral do período: ${pct(k.pct)}</div></div>` +
    `<div class="card ${pior && pior.pct > 0 ? "acc-bad" : "acc-good"}"><div class="lbl">Pior mês</div><div class="big">${pior ? pct(pior.pct) : "—"}</div><div class="foot">${pior ? `${MES_ABR[+pior.m.slice(5, 7) - 1]}/${pior.m.slice(0, 4)} · ${hrs1(pior.hp)}` : ""}</div></div>`;
  document.getElementById("dispTit").textContent = "Horas paradas e % de parada por mês · Fundição";
  document.getElementById("dispSub").textContent = `${rotPeriodoManut()} · ${motivoNome} · soma de todas as máquinas`;
  graficoParada(meses.map(x => rotMes(x.m)), meses);
  document.getElementById("dispTabTit").textContent = "Detalhamento mensal";
  document.getElementById("dispTabSub").textContent = `Soma da Fundição de ${rotPeriodoManut()}`;
  let h = `<table><thead><tr><th>Mês</th><th>Horas paradas</th><th>Horas apontadas</th><th>% de parada</th><th style="text-align:left">Máquina com mais horas paradas</th></tr></thead><tbody>`;
  for (const x of meses) {
    const g = [...agrupar(doPeriodo.filter(r => r.d.startsWith(x.m)), r => r.m)].map(([n, l]) => ({ n, ...calcParada(l) })).sort((a, b) => b.hp - a.hp)[0];
    h += `<tr><td><b>${rotMesLongo(x.m)}</b></td><td>${hrs1(x.hp)}</td><td style="color:var(--ink-2)">${hrs1(x.h)}</td><td>${chipPct(x.pct)}</td>
      <td style="text-align:left">${g && g.hp ? `${esc(g.n)} <span style="color:var(--muted)">(${hrs1(g.hp)})</span>` : `<span style="color:var(--muted)">—</span>`}</td></tr>`;
  }
  document.getElementById("tabDisp").innerHTML = h + `<tr><td class="total">Total</td><td class="total">${hrs1(k.hp)}</td><td class="total">${hrs1(k.h)}</td><td class="total">${pct(k.pct)}</td><td></td></tr></tbody></table>`;
}

// ---------- filtro de operadores ----------
function renderFiltroOperadores() {
  const btn = document.getElementById("opBtn"), txt = document.getElementById("opBtnTxt");
  const sel = [...S.ops];
  txt.textContent = !sel.length ? "Todos os operadores" : sel.length === 1 ? nomeProprio(sel[0]) : sel.length + " operadores";
  btn.classList.toggle("ativo", sel.length > 0);
  btn.title = sel.map(nomeProprio).join(", ");
  // lista: operadores da área no período (sem o filtro de operador), com as horas apontadas
  const horas = new Map();
  for (const r of filtrar(S.area, false)) if (r.o !== "SEM OPERADOR") horas.set(r.o, (horas.get(r.o) || 0) + r.h);
  sel.forEach(o => { if (!horas.has(o)) horas.set(o, 0); });  // selecionados fora do período continuam visíveis
  const busca = norm(document.getElementById("opBusca").value);
  const ops = [...horas.keys()].filter(o => !busca || norm(o).includes(busca)).sort((a, b) => a.localeCompare(b, "pt-BR"));
  document.getElementById("opLista").innerHTML = ops.length ? ops.map(o =>
    `<label><input type="checkbox" value="${esc(o)}" ${!S.ops.size || S.ops.has(o) ? "checked" : ""}><span>${esc(nomeProprio(o))}</span><small>${horas.get(o) ? hrs(horas.get(o)) : "sem apont."}</small></label>`
  ).join("") : `<div class="empty" style="padding:16px">Nenhum operador encontrado.</div>`;
}
const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
function mudarOperadores(fn) {
  const lista = document.getElementById("opLista"), topo = lista.scrollTop;
  fn(); gravarLocal("ops", [...S.ops]); render();
  document.getElementById("opLista").scrollTop = topo;
}

// ---------- qualidade (refugo) ----------
// Fonte: aba REFUGO do "Controle Geral dos refugos da fábrica e montagem", uma linha por ocorrência:
// { d, s: setor, c: código da peça, k/f: código/nome do defeito, r: qtd. perdida, b: qtd. da OSE, n: OP/nota }.
// Percentual = qtd. perdida ÷ qtd. da OSE (ocorrências sem OSE contam nas peças perdidas, não no %).
// Meta: até 3% de refugo; acima disso é crítico.
const nf2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct2 = v => v == null ? "—" : nf2.format(v * 100) + "%";
const ppR = v => (v > 0 ? "+" : "") + nf2.format(v * 100) + " p.p.";
const MIN_OSE_SETOR = 1000;  // setor com menos peças de OSE no período não entra na lista de críticos da análise
const SETORES_Q = [...new Set(REFUGO.map(x => x.s))].sort((a, b) => a.localeCompare(b, "pt-BR"));
const REF_ULTIMO = REFUGO.reduce((m, x) => x.d > m ? x.d : m, "");
const nomeMes = m => MES_ABR[+m.slice(5, 7) - 1] + "/" + m.slice(2, 4);
const pecas = n => nf0.format(n) + (n === 1 ? " peça" : " peças");
const naMontagem = s => /\/MONT/.test(s);  // "FUNDIÇÃO/MONTAGEM": origem no setor, encontrado na montagem

const dadosQual = (i, f) => REFUGO.filter(x => x.d >= i && x.d <= f);
const filtrarRefugo = () => dadosQual(...intervalo());
const doSetor = (lista, s) => s === TODAS ? lista : lista.filter(x => x.s === s);
function calcRefugo(lista) {
  let perdidas = 0, perdidasBase = 0, base = 0, acima = 0, semBase = 0;
  for (const x of lista) {
    perdidas += x.r;
    if (x.b > 0) { perdidasBase += x.r; base += x.b; if (x.r / x.b > LIMITE_REFUGO) acima++; } else semBase++;
  }
  return { perdidas, base, ocorr: lista.length, acima, semBase, pct: base ? perdidasBase / base : null };
}
const corRefugo = p => cor(p > LIMITE_REFUGO ? "--critical" : "--good");
const statusRef = p => p == null ? `<span class="chip info">Sem OSE</span>` : p > LIMITE_REFUGO ? `<span class="chip bad">✕ Crítico</span>` : `<span class="chip good">✓ Na meta</span>`;
const varRef = d => d == null ? `<span style="color:var(--muted)">—</span>` : Math.abs(d) < 0.00005 ? `<span style="color:var(--ink-2)">= estável</span>` : `<span class="${d > 0 ? "neg" : "pos"}">${d > 0 ? "▲" : "▼"} ${ppR(d)}</span>`;
// o período imediatamente anterior, do mesmo tamanho (mês anterior, semana anterior...)
function intervaloAnterior() {
  const ini = S.ini, fim = S.fim;
  deslocar(-1); const r = intervalo();
  S.ini = ini; S.fim = fim;
  return r;
}
// só compara com o período anterior quando ele tem registros de verdade (o controle começa em 2026 e
// tem algumas datas digitadas com o ano errado, que sozinhas dariam uma comparação sem sentido)
const comparavel = (k, kAnt) => k.pct != null && kAnt.pct != null && kAnt.ocorr >= Math.max(20, k.ocorr * 0.2);
const porMesDe = lista => [...agrupar(lista, x => x.d.slice(0, 7))].map(([m, g]) => ({ m, ...calcRefugo(g) })).sort((a, b) => a.m.localeCompare(b.m));
const SEM_DEFEITO = "NÃO INFORMADO";
const nomeDef = x => (x.k ? x.k + " · " : "") + (x.f || SEM_DEFEITO);
function analisarCodigos(lista) {
  return [...agrupar(lista, x => x.c)].map(([c, l]) => {
    const k = calcRefugo(l), perdaSetor = {};
    for (const x of l) perdaSetor[x.s] = (perdaSetor[x.s] || 0) + x.r;
    // o mesmo código aparece em vários setores: mostra o setor onde ele mais perde peças
    return { c, ...k, s: Object.keys(perdaSetor).sort((a, b) => perdaSetor[b] - perdaSetor[a])[0] };
  });
}
function analisarDefeitos(lista) {
  const defs = [...agrupar(lista, nomeDef)].map(([d, l]) => ({ d, r: l.reduce((a, x) => a + x.r, 0), n: l.length, sem: !l[0].k && (l[0].f || SEM_DEFEITO) === SEM_DEFEITO }))
    .sort((a, b) => b.r - a.r);
  return { lista: defs, tot: defs.reduce((a, x) => a + x.r, 0) };
}

// textos da "Análise do período": [{ nivel: bad | warn | good | info, txt (HTML) }]
function gerarInsights(c) {
  const out = [], add = (nivel, txt) => out.push({ nivel, txt });
  const { k, kAnt, porSetor, porMes, lista, cods, defs, total } = c;
  const nome = total ? "Todos os setores" : S.qSetor;
  if (!k.ocorr) { add("info", "Nenhum refugo registrado no período escolhido."); return out; }
  if (k.pct == null) add("info", `<b>${esc(nome)}:</b> ${pecas(k.perdidas)} perdidas, mas sem quantidade da OSE para calcular o percentual.`);
  else {
    const folga = k.pct - LIMITE_REFUGO;
    add(folga > 0 ? "bad" : "good", folga > 0
      ? `<b>${esc(nome)}: ${pct2(k.pct)} de refugo, crítico.</b> Está ${ppR(folga)} acima da meta de 3% (${pecas(k.perdidas)} perdidas).`
      : `<b>${esc(nome)}: ${pct2(k.pct)} de refugo, dentro da meta.</b> Folga de ${nf2.format(-folga * 100)} p.p. até o limite de 3% (${pecas(k.perdidas)} perdidas).`);
  }

  if (total) {
    const relevantes = porSetor.filter(x => x.base >= MIN_OSE_SETOR);
    const crit = relevantes.filter(x => x.pct > LIMITE_REFUGO).sort((a, b) => b.pct - a.pct);
    const pequenos = porSetor.filter(x => x.base < MIN_OSE_SETOR && x.pct > LIMITE_REFUGO);
    if (crit.length) add("bad", `${crit.length === 1 ? "1 setor acima" : crit.length + " setores acima"} da meta: ${crit.map(x => `<b>${esc(x.s)}</b> (${pct2(x.pct)})`).join(", ")}.`);
    else add("good", `Nenhum setor com ${nf0.format(MIN_OSE_SETOR)}+ peças de OSE passou de 3% no período.`);
    if (pequenos.length) add("info", `Acima de 3%, mas com pouco volume (menos de ${pecas(MIN_OSE_SETOR)} de OSE): ${pequenos.map(x => `${esc(x.s)} (${pct2(x.pct)}, ${pecas(x.perdidas)})`).join(", ")}.`);
    const perto = relevantes.filter(x => x.pct <= LIMITE_REFUGO && x.pct > LIMITE_REFUGO * 0.8);
    if (perto.length) add("warn", `Perto do limite (entre 2,4% e 3%): ${perto.map(x => `<b>${esc(x.s)}</b> (${pct2(x.pct)})`).join(", ")}.`);
    const vol = [...porSetor].sort((a, b) => b.perdidas - a.perdidas);
    if (vol.length > 1 && k.perdidas) {
      const [a, b] = vol;
      add("info", `<b>${esc(a.s)}</b> concentra ${pct(a.perdidas / k.perdidas)} das peças perdidas (${nf0.format(a.perdidas)}). Com <b>${esc(b.s)}</b>, são ${pct((a.perdidas + b.perdidas) / k.perdidas)}.`);
    }
    const mont = porSetor.filter(x => naMontagem(x.s)), pm = mont.reduce((a, x) => a + x.perdidas, 0);
    if (pm) add("warn", `${pct(pm / k.perdidas)} das peças perdidas (${nf0.format(pm)}) foram encontradas na montagem com origem em outro setor. Maior: <b>${esc([...mont].sort((a, b) => b.perdidas - a.perdidas)[0].s)}</b>. É defeito que passou pela inspeção do setor de origem.`);
  }

  if (comparavel(k, kAnt)) {
    const d = k.pct - kAnt.pct;
    if (Math.abs(d) < 0.00005) add("info", `Estável em relação ao período anterior (${pct2(kAnt.pct)}).`);
    else add(d > 0 ? (k.pct > LIMITE_REFUGO ? "bad" : "warn") : "good", `${d > 0 ? "Piorou" : "Melhorou"} em relação ao período anterior: de ${pct2(kAnt.pct)} para ${pct2(k.pct)} (${ppR(d)}).`);
  }

  const comPct = porMes.filter(x => x.pct != null);
  if (comPct.length > 1) {
    const pior = comPct.reduce((p, x) => x.pct > p.pct ? x : p);
    const acima = comPct.filter(x => x.pct > LIMITE_REFUGO).length;
    add(pior.pct > LIMITE_REFUGO ? "bad" : "info", `Pior mês: <b>${nomeMes(pior.m)}</b>, com ${pct2(pior.pct)} (${pecas(pior.perdidas)}). ${acima ? `${acima} de ${comPct.length} ${acima === 1 ? "mês ficou" : "meses ficaram"} acima de 3%.` : "Todos os meses ficaram dentro da meta."}`);
  }

  const comBase = cods.filter(x => x.base >= MIN_PECAS_CODIGO);
  const critCod = comBase.filter(x => x.pct > LIMITE_REFUGO).sort((a, b) => b.pct - a.pct);
  if (critCod.length) {
    const soma = critCod.reduce((a, x) => a + x.perdidas, 0), p = critCod[0];
    add("bad", `${critCod.length} ${critCod.length === 1 ? "código de peça passou" : "códigos de peça passaram"} de 3% (com ${MIN_PECAS_CODIGO}+ peças de OSE), somando ${pct(soma / k.perdidas)} das peças perdidas. Pior: <b>${esc(p.c)}</b> (${esc(p.s)}) com ${pct2(p.pct)}, ${nf0.format(p.perdidas)} de ${nf0.format(p.base)}.`);
  } else if (comBase.length) add("good", `Nenhum código de peça com ${MIN_PECAS_CODIGO}+ peças de OSE passou de 3%.`);
  const volume = [...cods].sort((a, b) => b.perdidas - a.perdidas)[0];
  if (volume) add("info", `Código com mais peças perdidas: <b>${esc(volume.c)}</b> (${esc(volume.s)}), ${pecas(volume.perdidas)} em ${volume.ocorr} ocorrências${volume.pct != null ? `, ${pct2(volume.pct)} de refugo` : ""}.`);
  const recorr = cods.filter(x => x.acima >= 3).sort((a, b) => b.acima - a.acima).slice(0, 5);
  if (recorr.length) add("warn", `Refugo acima de 3% repetido em várias ocorrências: ${recorr.map(x => `<b>${esc(x.c)}</b> (${x.acima}×)`).join(", ")}. Indica causa que se repete, não um caso isolado.`);

  // Pareto: quantos códigos de defeito chegam a 80% das peças perdidas com defeito informado
  const comDef = defs.lista.filter(x => !x.sem), totInf = comDef.reduce((a, x) => a + x.r, 0);
  if (totInf) {
    let acum = 0, n = 0;
    for (const x of comDef) { acum += x.r; n++; if (acum / totInf >= 0.8) break; }
    add("info", `${n === 1 ? "1 código de defeito explica" : n + " códigos de defeito explicam"} ${pct(acum / totInf)} das peças perdidas (${comDef.length} códigos no total). Principais: ${comDef.slice(0, Math.min(n, 3)).map(x => `<b>${esc(x.d)}</b> (${pct(x.r / totInf)})`).join(", ")}.`);
  }
  const sem = defs.lista.find(x => x.sem);
  if (sem && sem.r) add("warn", `${sem.n} ocorrência${sem.n === 1 ? "" : "s"} sem defeito informado (${pecas(sem.r)}).`);
  if (k.semBase) add("warn", `${k.semBase} ocorrência${k.semBase === 1 ? "" : "s"} sem quantidade da OSE: as peças contam no total perdido, mas não no percentual.`);
  return out;
}

function renderQualidade() {
  const [i, f] = intervalo();
  const todas = dadosQual(i, f), total = S.qSetor === TODAS;
  const lista = doSetor(todas, S.qSetor);
  const k = calcRefugo(lista);
  const [ai, af] = intervaloAnterior();
  const kAnt = calcRefugo(doSetor(dadosQual(ai, af), S.qSetor));
  const porSetor = SETORES_Q.map(s => ({ s, ...calcRefugo(todas.filter(x => x.s === s)) })).filter(x => x.ocorr);
  const porMes = porMesDe(lista);
  const cods = analisarCodigos(lista), defs = analisarDefeitos(lista);

  // período sem nenhum registro: oferece ir para o último ano com dados
  const aviso = document.getElementById("qualAviso");
  aviso.classList.toggle("hidden", todas.length > 0 || !REF_ULTIMO);
  if (!todas.length && REF_ULTIMO) {
    document.getElementById("qualAvisoTxt").textContent = `Não há refugo registrado neste período. O último registro é de ${br(REF_ULTIMO)}.`;
    const btn = document.getElementById("qualIrUltimo");
    btn.textContent = `Ver ${MES_NOME[+REF_ULTIMO.slice(5, 7) - 1]} de ${REF_ULTIMO.slice(0, 4)}`;
    btn.onclick = () => { S.modo = "mes"; S.ini = REF_ULTIMO; gravarLocal("modo", S.modo); render(); };
  }

  // cards
  const acc = p => p == null ? "acc-neutral" : p > LIMITE_REFUGO ? "acc-bad" : "acc-good";
  const dAnt = comparavel(k, kAnt) ? k.pct - kAnt.pct : null;
  document.getElementById("cardsQual").innerHTML =
    `<div class="card ${acc(k.pct)}"><div class="lbl">Percentual de refugo</div><div class="big">${pct2(k.pct)}</div><div class="foot">${k.pct != null ? statusRef(k.pct) : ""} Qtd. perdida ÷ qtd. da OSE · meta até 3%</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">Peças perdidas</div><div class="big">${nf0.format(k.perdidas)}</div><div class="foot">de ${pecas(k.base)} nas OSE${dAnt != null ? ` · ${varRef(dAnt)} vs período anterior` : ""}</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">Ocorrências</div><div class="big">${nf0.format(k.ocorr)}</div><div class="foot">Registros de refugo</div></div>` +
    `<div class="card ${k.acima ? "acc-bad" : "acc-good"}"><div class="lbl">Ocorrências acima de 3%</div><div class="big">${nf0.format(k.acima)}</div><div class="foot">Prioridade para discussão na reunião</div></div>`;

  // análise do período
  const ins = gerarInsights({ k, kAnt, porSetor, porMes, lista, cods, defs, total });
  const ICO = { bad: "✕", warn: "!", good: "✓", info: "i" };
  document.getElementById("qualInsights").innerHTML = ins.map(x => `<li class="${x.nivel}"><span class="ic">${ICO[x.nivel]}</span><span>${x.txt}</span></li>`).join("");

  // cards de setor (clique filtra o painel)
  const escolher = s => { S.qSetor = s; gravarLocal("qSetor", S.qSetor); render(); };
  const box = document.getElementById("setoresQual");
  box.innerHTML = [TODAS, ...SETORES_Q].map(s => {
    const ks = calcRefugo(doSetor(todas, s));
    return `<button class="setor-card ${s === S.qSetor ? "on" : ""}" data-s="${esc(s)}">
      <div class="nm">${s === TODAS ? "Todos os setores" : esc(s)}</div>
      <div class="pc ${ks.pct == null ? "" : ks.pct > LIMITE_REFUGO ? "bad" : "good"}">${pct2(ks.pct)}</div>
      <div class="dt">${!ks.ocorr ? "Sem registros no período" : s === TODAS ? `${pecas(ks.perdidas)} perdidas` : `${pecas(ks.perdidas)} · ${ks.acima} acima de 3%`}</div></button>`;
  }).join("");
  box.querySelectorAll(".setor-card").forEach(b => b.onclick = () => escolher(b.dataset.s));

  // evolução: por dia, semana ou mês conforme o tamanho do período
  const bd = balde(i, f), gT = agrupar(lista, x => bd.chave({ d: x.d })), chT = [...gT.keys()].sort();
  const pT = chT.map(c => calcRefugo(gT.get(c))), vT = pT.map(x => x.pct);
  document.getElementById("qualEvoTitulo").textContent = `Evolução do % de refugo por ${bd.passo}`;
  grafico("chQualTempo", {
    data: { labels: chT.map(bd.nome), datasets: [
      { type: "bar", label: "% de refugo", data: vT, backgroundColor: vT.map(corRefugo), borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: "bottom", maxBarThickness: 42, order: 2 },
      { type: "line", label: "Meta", data: vT.map(() => LIMITE_REFUGO), borderColor: cor("--meta"), borderDash: [6, 4], borderWidth: 2, pointRadius: 0, order: 1 },
    ] },
    options: {
      maintainAspectRatio: false, animation: { duration: 300 }, interaction: { mode: "index", intersect: false },
      scales: eixos(false, v => nf1.format(v * 100) + "%", Math.max(0.04, ...vT.filter(v => v != null)) * 1.15),
      plugins: { legend: { display: false }, rotulos: { ativo: true, max: 14, fmt: v => pct2(v) },
        tooltip: { ...tooltipBase(), callbacks: { label: c => ` ${c.dataset.label}: ${pct2(c.raw)}`,
          afterBody: it => { const x = pT[it[0].dataIndex]; return [` Perdidas: ${nf0.format(x.perdidas)}`, ` OSE: ${nf0.format(x.base)}`, ` Ocorrências: ${x.ocorr}`]; } } } },
    },
  });

  // ranking dos setores; com um setor escolhido, os demais ficam apagados
  const apagar = (s, c) => S.qSetor === TODAS || S.qSetor === s ? c : cor("--grid");
  const rPct = porSetor.filter(x => x.pct != null).sort((a, b) => b.pct - a.pct);
  barrasH("chQualSetorPct", rPct.map(x => x.s), rPct.map(x => x.pct), rPct.map(x => apagar(x.s, corRefugo(x.pct))),
    v => nf1.format(v * 100) + "%", v => pct2(v), idx => [` Perdidas: ${nf0.format(rPct[idx].perdidas)}`, ` OSE: ${nf0.format(rPct[idx].base)}`]);
  const rQtd = [...porSetor].sort((a, b) => b.perdidas - a.perdidas);
  barrasH("chQualSetorQtd", rQtd.map(x => x.s), rQtd.map(x => x.perdidas), rQtd.map(x => apagar(x.s, cor("--ink-2"))),
    v => nf0.format(v), v => nf0.format(v), idx => [` ${pct2(rQtd[idx].pct)} de refugo`, ` ${rQtd[idx].ocorr} ocorrências`]);

  // códigos de peça por % (com volume mínimo de OSE)
  const topCod = cods.filter(x => x.base >= MIN_PECAS_CODIGO).sort((a, b) => b.pct - a.pct).slice(0, 12);
  barrasH("chQualCod", topCod.map(x => x.c), topCod.map(x => x.pct), topCod.map(x => corRefugo(x.pct)),
    v => nf1.format(v * 100) + "%", v => pct2(v), idx => [` Setor: ${topCod[idx].s}`, ` Perdidas: ${nf0.format(topCod[idx].perdidas)}`, ` OSE: ${nf0.format(topCod[idx].base)}`]);
  document.getElementById("qualCodNota").textContent = `Só códigos com pelo menos ${MIN_PECAS_CODIGO} peças de OSE no período, para um lote pequeno não distorcer o ranking. Percentual = peças perdidas ÷ quantidade da OSE do código.`;

  // Pareto dos códigos de defeito: 10 maiores + outros, com o % acumulado; "não informado" fica por último, em cinza
  const inf = defs.lista.filter(x => !x.sem), semInf = defs.lista.filter(x => x.sem);
  const top = inf.slice(0, 10), resto = inf.slice(10);
  const par = [...top, ...(resto.length ? [{ d: `Outros (${resto.length})`, r: resto.reduce((a, x) => a + x.r, 0), n: resto.reduce((a, x) => a + x.n, 0) }] : []), ...semInf];
  let ac = 0; const acum = par.map(x => (ac += x.r) / (defs.tot || 1));
  const eP = eixos(false, v => nf0.format(v));
  eP.x.ticks.autoSkip = false; eP.x.ticks.maxRotation = 60; eP.x.ticks.callback = function (v) { const t = this.getLabelForValue(v); return t.length > 22 ? t.slice(0, 21) + "…" : t; };
  eP.y2 = { position: "right", min: 0, max: 1, grid: { display: false }, border: { display: false }, ticks: { color: cor("--chart-tick"), font: { size: 11 }, callback: v => nf0.format(v * 100) + "%" } };
  grafico("chQualDef", {
    data: { labels: par.map(x => x.d), datasets: [
      { type: "bar", label: "Peças perdidas", data: par.map(x => x.r), backgroundColor: par.map(x => x.sem ? cor("--axis") : cor("--ink-2")), borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: "bottom", maxBarThickness: 36, order: 2 },
      { type: "line", label: "% acumulado", data: acum, yAxisID: "y2", borderColor: cor("--s2"), backgroundColor: cor("--s2"), borderWidth: 2, pointRadius: 3, order: 1 },
    ] },
    options: {
      maintainAspectRatio: false, animation: { duration: 300 }, interaction: { mode: "index", intersect: false }, scales: eP,
      plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), callbacks: {
        label: c => c.datasetIndex ? ` Acumulado: ${pct(c.raw)}` : ` ${pecas(c.raw)} (${pct(c.raw / (defs.tot || 1))}) · ${par[c.dataIndex].n} ocorrências` } } },
    },
  });

  renderDiagnostico(todas, dadosQual(ai, af), escolher);
  renderDetalheQual(lista);
}

// uma linha por setor: situação, comparação e onde atacar
function renderDiagnostico(todas, anteriores, escolher) {
  const box = document.getElementById("tabDiag");
  const linhas = SETORES_Q.map(s => {
    const l = todas.filter(x => x.s === s), k = calcRefugo(l), ka = calcRefugo(anteriores.filter(x => x.s === s));
    const def = analisarDefeitos(l), d1 = def.lista.find(x => !x.sem);
    const cod = analisarCodigos(l).filter(x => x.base >= MIN_PECAS_CODIGO).sort((a, b) => b.pct - a.pct)[0];
    return { s, k, d: comparavel(k, ka) ? k.pct - ka.pct : null, d1, defTot: def.tot, cod, pouco: k.base < MIN_OSE_SETOR };
  }).filter(x => x.k.ocorr).sort((a, b) => a.pouco - b.pouco || (b.k.pct ?? -1) - (a.k.pct ?? -1));  // pouco volume vai para o fim
  if (!linhas.length) { box.innerHTML = `<div class="empty">Nenhum refugo registrado neste período.</div>`; return; }
  let h = `<table><thead><tr><th>Setor</th><th style="text-align:center">Status</th><th>% refugo</th><th>Peças perdidas</th><th>Ocorrências</th><th>Acima de 3%</th><th>Vs. período anterior</th><th style="text-align:left">Principal defeito</th><th style="text-align:left">Código de peça mais crítico</th></tr></thead><tbody>`;
  for (const x of linhas) {
    h += `<tr class="${x.s === S.qSetor ? "on" : ""}" data-s="${esc(x.s)}"><td><b>${esc(x.s)}</b>${x.pouco ? ` <span style="color:var(--muted)">(pouco volume)</span>` : ""}</td>
      <td style="text-align:center">${statusRef(x.k.pct)}</td><td><b>${pct2(x.k.pct)}</b></td><td>${nf0.format(x.k.perdidas)}</td>
      <td>${nf0.format(x.k.ocorr)}</td><td>${x.k.acima ? `<span class="neg">${x.k.acima}</span>` : "0"}</td><td>${varRef(x.d)}</td>
      <td style="text-align:left">${x.d1 ? `${esc(x.d1.d)} <span style="color:var(--muted)">(${pct(x.d1.r / x.defTot)})</span>` : `<span style="color:var(--muted)">—</span>`}</td>
      <td style="text-align:left">${x.cod ? `<b>${esc(x.cod.c)}</b> <span class="${x.cod.pct > LIMITE_REFUGO ? "neg" : ""}">${pct2(x.cod.pct)}</span>` : `<span style="color:var(--muted)">—</span>`}</td></tr>`;
  }
  box.innerHTML = h + "</tbody></table>";
  box.querySelectorAll("tbody tr").forEach(tr => tr.onclick = () => escolher(tr.dataset.s === S.qSetor ? TODAS : tr.dataset.s));
}

// ocorrências do maior % para o menor
function renderDetalheQual(lista) {
  const comPct = lista.filter(x => x.b > 0).sort((a, b) => b.r / b.b - a.r / a.b);
  const semPct = lista.filter(x => !(x.b > 0)).sort((a, b) => b.r - a.r);
  const linhas = [...comPct, ...semPct].slice(0, 80);
  const acima = comPct.filter(x => x.r / x.b > LIMITE_REFUGO).length;
  document.getElementById("qualTabInfo").textContent = lista.length
    ? `${nf0.format(lista.length)} ocorrências · ${nf0.format(acima)} acima de 3% · mostrando até 80, do maior % para o menor` : "";
  const tb = document.getElementById("tabQual");
  if (!linhas.length) { tb.innerHTML = `<div class="empty">Nenhum refugo registrado neste período.</div>`; return; }
  let h = `<table><thead><tr><th>Data</th><th style="text-align:left">Setor</th><th style="text-align:left">Código</th><th style="text-align:left">Tipo do defeito</th><th style="text-align:left">OP / nota</th><th>Qtd. perdida</th><th>OSE</th><th>% refugo</th><th style="text-align:center">Status</th></tr></thead><tbody>`;
  for (const x of linhas) {
    const p = x.b > 0 ? x.r / x.b : null;
    h += `<tr><td>${br(x.d)}</td><td style="text-align:left">${esc(x.s)}</td><td style="text-align:left"><b>${esc(x.c)}</b></td><td style="text-align:left">${esc(nomeDef(x))}</td>
      <td style="text-align:left;color:var(--ink-2)">${esc(x.n || "—")}</td><td>${nf0.format(x.r)}</td><td>${x.b > 0 ? nf0.format(x.b) : "—"}</td>
      <td><b>${pct2(p)}</b></td><td style="text-align:center">${statusRef(p)}</td></tr>`;
  }
  tb.innerHTML = h + "</tbody></table>";
}
// ---------- PPT produção ----------
// Slides hora a hora dos setores de PPT_AREAS, como a tabela dinâmica "OEE e PERF - MÁQUINA" das planilhas:
// média simples da EFIC. OEE por máquina (r.e) e da PERF por produto + processo (r.P), com os apontamentos
// do dia que terminaram (r.hf = HRS/FIM) até a hora escolhida. Linhas com 0% entram; PERF com erro (r.np) não.
// Fora dos slides: apontamento sem máquina e os processos de apoio (serviços gerais/diversos, auxiliando (na) mesa).
const PPT_PROC_FORA = /^(SERVICOS? (GERAIS|DIVERSOS)|AUXILIANDO (NA )?MESA)$/;
const pptFora = r => !String(r.m || "").trim() || MAQ_IGNORADAS.has(r.m) ||
  PPT_PROC_FORA.test(String(r.p || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase().replace(/\s+/g, " "));
const PPT_REG = REG.filter(r => PPT_AREAS.includes(r.a) && produtiva(r) && !pptFora(r));
const PPT_DIAS = [...new Set(PPT_REG.map(r => r.d))].sort();
const PPT_ULTIMO = PPT_DIAS[PPT_DIAS.length - 1] || "";
const media = v => v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
S.pptDia = PPT_ULTIMO;  // sempre abre no dia mais recente
S.pptHora = "";         // "" = todos os apontamentos lançados até agora
let pptAtual = 0, pptTimer = null;

function pptDados() {
  const doDia = PPT_REG.filter(r => r.d === S.pptDia);
  const horas = [...new Set(doDia.map(r => r.hf).filter(Boolean))].sort();
  if (S.pptHora && !horas.includes(S.pptHora)) S.pptHora = "";
  const lista = S.pptHora ? doDia.filter(r => !r.hf || r.hf <= S.pptHora) : doDia;
  return { lista, horas, hora: S.pptHora || horas[horas.length - 1] || "" };
}
function pptSlides(lista, hora) {
  const slides = [];
  for (const a of PPT_AREAS) {
    const la = lista.filter(r => r.a === a), nome = a.toUpperCase();
    // data ao lado do horário no título (dd/mm/aaaa)
    const quando = [S.pptDia.split("-").reverse().join("/"), hora].filter(Boolean).join(" ");
    const comE = la.filter(r => r.e != null), comP = la.filter(r => !r.np);
    const porItem = (l, chave, val) => [...agrupar(l, chave)].map(([nm, g]) => ({ nome: nm, v: media(g.map(val)), n: g.length, regs: g })).sort((x, y) => y.v - x.v);
    slides.push({ tipo: "oee", titulo: `Eficiência OEE máquina - ${quando} - ${nome}`, meta: METAS[a], rot: ["máquina", "máquinas"],
      itens: porItem(comE, r => r.m, r => r.e), apont: media(comE.map(r => r.e)), n: comE.length });
    slides.push({ tipo: "perf", titulo: `Performance processo - ${quando} - ${nome}`, meta: META_PERF, rot: ["processo", "processos"],
      itens: porItem(comP, r => r.p, r => r.P), apont: media(comP.map(r => r.P)), n: comP.length });
  }
  return slides;
}

function renderPPT() {
  fecharAtividades();
  const { lista, horas, hora } = pptDados();
  document.getElementById("pptDia").value = S.pptDia;
  document.getElementById("pptPrev").disabled = S.pptDia <= PPT_DIAS[0];
  document.getElementById("pptNext").disabled = S.pptDia >= PPT_ULTIMO;
  document.getElementById("pptHora").innerHTML = `<option value="">Agora${horas.length ? " (" + horas[horas.length - 1] + ")" : ""}</option>` +
    [...horas].reverse().map(h => `<option value="${h}" ${h === S.pptHora ? "selected" : ""}>${h}</option>`).join("");
  document.getElementById("pptInfo").textContent = `${lista.length} apontamento${lista.length === 1 ? "" : "s"}`;

  // só aparecem os slides que têm apontamentos; área sem dados (no dia ou até a hora escolhida) fica de fora
  const slides = pptSlides(lista, hora).filter(s => s.itens.length);
  const box = document.getElementById("pptSlides");
  if (!slides.length) {
    box.innerHTML = `<div class="slide"><div class="empty">Nenhuma área tem apontamentos${hora ? " até " + hora : " neste dia"}.</div></div>`;
    if (document.getElementById("tab-ppt").classList.contains("apresentando")) mostrarSlide(0);
    return;
  }
  box.innerHTML = slides.map((s, i) => {
    const m = media(s.itens.map(x => x.v));
    return `<div class="slide"><h4>${esc(s.titulo)}</h4>
      ${s.itens.length ? `<div class="chart-box" style="height:${Math.max(150, s.itens.length * 46 + 30)}px"><canvas id="pptCh${i}"></canvas></div>
        <div class="media ${classeOee(m, s.meta)}">MÉDIA: ${nf0.format(m * 100)}%</div>
        <div class="sub">Meta ${nf0.format(s.meta * 100)}% · ${s.itens.length} ${s.rot[s.itens.length === 1 ? 0 : 1]} · média dos ${s.n} apontamentos: ${pct(s.apont)}</div>`
      : `<div class="empty">Sem apontamentos${hora ? " até " + hora : " neste dia"}.</div>`}</div>`;
  }).join("");
  slides.forEach((s, i) => { if (s.itens.length) graficoSlide("pptCh" + i, s.itens, s.meta, (it, ev) => abrirPopPPT(s, it, hora, ev)); });
  if (document.getElementById("tab-ppt").classList.contains("apresentando")) mostrarSlide(pptAtual);
}
// tamanho das letras das barras: 17 px (nome) e 20 px (%) na tela normal; no modo apresentação crescem com a tela
// (em 1920 px de largura: 27 px e 35 px), como o título e a média do slide
function fonteSlide() {
  if (!document.getElementById("tab-ppt").classList.contains("apresentando")) return { nome: 17, pct: 20, barra: 34 };
  const w = innerWidth;
  return { nome: Math.round(Math.max(17, Math.min(32, w / 70))), pct: Math.round(Math.max(20, Math.min(42, w / 55))), barra: Math.round(Math.max(34, Math.min(70, w / 30))) };
}
function graficoSlide(id, itens, meta, aoClicar) {
  const v = itens.map(x => x.v);
  // clique na linha inteira (nome ou barra) abre o popover; no modo apresentação não, para não travar o slide
  const cv = document.getElementById(id);
  const linhaEm = e => {
    const ch = CH[id]; if (!ch || document.getElementById("tab-ppt").classList.contains("apresentando")) return -1;
    const r = cv.getBoundingClientRect(), y = e.clientY - r.top, a = ch.chartArea;
    if (y < a.top || y > a.bottom) return -1;
    const i = Math.round(ch.scales.y.getValueForPixel(y));
    return i >= 0 && i < itens.length ? i : -1;
  };
  cv.onclick = e => { const i = linhaEm(e); if (i >= 0) aoClicar(itens[i], e); };
  cv.onmousemove = e => cv.classList.toggle("clicavel", linhaEm(e) >= 0);
  grafico(id, {
    type: "bar",
    data: { labels: itens.map(x => x.nome), datasets: [{ data: v, backgroundColor: v.map(x => cor(COR_STATUS[classeOee(x, meta)])), borderRadius: 4, borderSkipped: false, maxBarThickness: () => fonteSlide().barra }] },
    options: {
      indexAxis: "y", maintainAspectRatio: false, animation: { duration: 300 }, layout: { padding: () => ({ right: fonteSlide().pct * 4 }) },
      scales: {
        x: { display: false, beginAtZero: true, suggestedMax: Math.max(1, ...v) * 1.05 },
        y: { grid: { display: false }, border: { display: false }, ticks: { color: cor("--ink"), font: () => ({ size: fonteSlide().nome, weight: "700" }),
          callback: function (val) { const t = this.getLabelForValue(val); return t.length > 30 ? t.slice(0, 29) + "…" : t; } } },
      },
      plugins: { legend: { display: false }, rotulos: { ativo: true, max: 60, fmt: x => nf0.format(x * 100) + "%", fonte: () => `700 ${fonteSlide().pct}px system-ui, sans-serif`, corTexto: "--ink" },
        tooltip: { ...tooltipBase(), callbacks: { title: it => itens[it[0].dataIndex].nome, label: c => ` ${pct(c.raw)} · ${itens[c.dataIndex].n} apontamento${itens[c.dataIndex].n === 1 ? "" : "s"}` } } },
    },
  });
}

// popover dos slides: quem trabalhou na máquina (OEE) ou no processo (PERF), com peças feitas x meta de peças
function abrirPopPPT(slide, it, hora, ev) {
  const oee = slide.tipo === "oee", el = elPopover();
  const linhas = [...agrupar(it.regs, r => (r.o || "Sem operador") + "|" + (oee ? r.p : r.m))].map(([, g]) => {
    let feitas = 0, meta = 0, feitasMeta = 0, horas = 0;
    for (const r of g) {
      const m = metaPecas(r);
      feitas += r.q; horas += r.h;
      if (m != null) { meta += m; feitasMeta += r.q; }
    }
    return { op: g[0].o || "Sem operador", det: (oee ? g[0].p : g[0].m) || "—", n: g.length, feitas, horas,
      meta: meta || null, perf: meta ? feitasMeta / meta : media(g.map(r => r.P)) };
  }).sort((a, b) => b.horas - a.horas || a.op.localeCompare(b.op));
  const tot = linhas.reduce((t, l) => { t.feitas += l.feitas; t.horas += l.horas; if (l.meta) { t.meta += l.meta; t.fm += l.perf * l.meta; } return t; }, { feitas: 0, meta: 0, fm: 0, horas: 0 });
  const chip = v => { if (v == null) return "—"; const s = statusPerf(v); return `<span class="chip ${s.cls}">${v >= META_PERF - 1e-4 ? "✓" : "✕"} ${nf0.format(v * 100)}%</span>`; };
  el.innerHTML = `<header><div><h4>${esc(it.nome)}</h4><p>${oee ? "OEE da máquina" : "PERF do processo"} ${pct(it.v)} · ${br(S.pptDia)}${hora ? " até " + hora : ""}</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="pop-resumo">
      <span>Peças feitas<b>${nf0.format(tot.feitas)}</b></span>
      <span>Deveria ter feito<b>${tot.meta ? nf0.format(tot.meta) : "—"}</b></span>
      <span>PERF<b>${tot.meta ? nf0.format(tot.fm / tot.meta * 100) + "%" : "—"}</b></span>
      <span>Horas trabalhadas<b>${hrs(tot.horas)}</b></span>
    </div>
    <div class="pop-corpo"><table>
      <thead><tr><th>Operador</th><th>${oee ? "Produto / processo" : "Máquina"}</th><th>Feitas</th><th>Deveria ter feito</th><th>PERF</th><th>Horas trabalhadas</th></tr></thead>
      <tbody>${linhas.map(l => `<tr>
        <td>${esc(l.op)}${l.n > 1 ? `<small>${l.n} apontamentos</small>` : ""}</td>
        <td>${esc(l.det)}</td>
        <td><b>${nf0.format(l.feitas)}</b></td>
        <td>${l.meta != null ? nf0.format(l.meta) : "—"}</td>
        <td>${chip(l.perf)}</td>
        <td>${hrs(l.horas)}</td></tr>`).join("")}</tbody>
    </table></div>
    <p class="pop-nota">Deveria ter feito = horas produzindo (horas trabalhadas × disponibilidade) × 3.600 s ÷ orçado × pçs/processo. PERF = feitas ÷ deveria ter feito.</p>`;
  el.setAttribute("aria-label", (oee ? "Operadores da máquina " : "Operadores do processo ") + it.nome);
  posicionarPopover(el, ev);
}

// modo apresentação: um slide por vez na tela inteira, trocando sozinho; ← → trocam, Esc sai
function mostrarSlide(i) {
  const ss = [...document.querySelectorAll("#pptSlides .slide")];
  if (!ss.length) return;
  pptAtual = (i + ss.length) % ss.length;
  ss.forEach((s, k) => s.classList.toggle("atual", k === pptAtual));
  document.getElementById("pptContador").textContent = `${pptAtual + 1} / ${ss.length} · ← → trocam o slide · F11 ou duplo clique: tela cheia · Esc sai`;
  try { sessionStorage.setItem("painel.pptSlide", pptAtual); } catch (e) {}
}
// loop: cada slide fica PPT_TEMPO_SLIDE na tela e depois do último volta ao primeiro (mostrarSlide dá a volta);
// trocar com as setas recomeça a contagem, para o slide escolhido também ficar o tempo inteiro
function reiniciarLoop() {
  clearInterval(pptTimer);
  pptTimer = setInterval(() => mostrarSlide(pptAtual + 1), PPT_TEMPO_SLIDE);
}
function apresentar(ligar, inicio) {
  fecharAtividades();
  document.getElementById("tab-ppt").classList.toggle("apresentando", ligar);
  document.body.classList.toggle("sem-rolagem", ligar);
  Object.keys(CH).filter(k => k.startsWith("pptCh")).forEach(k => CH[k] && CH[k].update("none"));  // letras maiores/menores
  clearInterval(pptTimer);
  try { ligar ? sessionStorage.setItem("painel.pptApres", "1") : sessionStorage.removeItem("painel.pptApres"); } catch (e) {}
  if (ligar) {
    mostrarSlide(inicio || 0);
    reiniciarLoop();
  } else {
    document.querySelectorAll("#pptSlides .slide").forEach(s => s.classList.remove("atual"));
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
}

function renderTelaPPT() {
  document.getElementById("titulo").innerHTML = `PPT Produção<span class="meta-pill">${S.pptDia ? br(S.pptDia) : "sem dados"}</span>`;
  const { hora } = pptDados();
  document.getElementById("subtitulo").textContent = `Injeção Plástica, Rebarbação, Usinagem e Estamparia${hora ? " · apontamentos até " + hora : ""}` +
    (DADOS.gerado ? ` · dados atualizados em ${DADOS.gerado}` : "");
  ["tabs", "opFilter", "periodoBar", "tab-ind", "tab-par", "tab-ret", "tab-rank", "tab-rel", "tab-disp", "tab-qual"].forEach(id => document.getElementById(id).classList.add("hidden"));
  document.getElementById("tab-ppt").classList.remove("hidden");
  renderMenu();
  renderPPT();
}

function barrasH(id, rotulos, valores, cores, fmtEixo, fmtValor, extras) {
  grafico(id, {
    type: "bar",
    data: { labels: rotulos, datasets: [{ data: valores, backgroundColor: cores, borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: "left", maxBarThickness: 22 }] },
    options: {
      indexAxis: "y", maintainAspectRatio: false, animation: { duration: 300 }, layout: { padding: { right: 56 } },
      scales: eixos(true, fmtEixo),
      plugins: { legend: { display: false }, rotulos: { ativo: true, max: 30, fmt: fmtValor },
        tooltip: { ...tooltipBase(), callbacks: { label: c => " " + fmtValor(c.raw), afterBody: it => extras(it[0].dataIndex) } } },
    },
  });
}

// Ao abrir uma tela (ou o painel), se o período escolhido for depois do último registro dela
// (ex.: hoje, antes de lançarem os dados), vai para o último dia com dados, no mesmo modo (dia, semana, mês...).
let telaAnterior = null;
function irParaUltimoRegistro(ultimo, temDados) {
  const [i, f] = intervalo();
  if (!ultimo || temDados || i <= ultimo) return false;
  if (S.modo === "periodo") { const n = Math.round((pd(f) - pd(i)) / 864e5); S.fim = ultimo; S.ini = addDias(ultimo, -n); }
  else S.ini = ultimo;
  return true;
}
const avisoUltimo = (pulou, ultimo) => pulou ? ` · mostrando o último período com dados (até ${br(ultimo)})` : "";

function renderTelaQualidade(entrou) {
  if (S.qSetor !== TODAS && !SETORES_Q.includes(S.qSetor)) S.qSetor = TODAS;
  const pulou = entrou && irParaUltimoRegistro(REF_ULTIMO, filtrarRefugo().length > 0);
  document.getElementById("titulo").innerHTML = "Qualidade" +
    (S.qSetor !== TODAS ? `<span class="meta-pill">${esc(S.qSetor)}</span>` : `<span class="meta-pill">Meta refugo ≤ 3%</span>`);
  const [i, f] = intervalo();
  const n = filtrarRefugo().length;
  document.getElementById("subtitulo").textContent = `Refugo · ${rotuloIntervalo(i, f)} · ${n ? nf0.format(n) + " ocorrências registradas" : "sem registros no período"}` + avisoUltimo(pulou, REF_ULTIMO);
  document.getElementById("qualFonte").textContent = DADOS.refugoFonte || "Controle Geral dos refugos";
  document.getElementById("tabs").classList.add("hidden");
  document.getElementById("opFilter").classList.add("hidden");  // o controle de refugo não tem operador
  ["ind", "par", "ret", "rank", "rel", "disp"].forEach(t => document.getElementById("tab-" + t).classList.add("hidden"));
  document.getElementById("tab-qual").classList.remove("hidden");
  renderMenu();
  renderPeriodo();
  renderQualidade();
}

function render() {
  const entrou = S.area !== telaAnterior;
  telaAnterior = S.area;
  if (entrou) fecharAtividades();
  document.getElementById("tab-vivo").classList.toggle("hidden", S.area !== VIVO);
  document.getElementById("tab-melh").classList.toggle("hidden", S.area !== MELH);
  if (S.area === PPT) return renderTelaPPT();
  if (document.getElementById("tab-ppt").classList.contains("apresentando")) apresentar(false);
  document.getElementById("tab-ppt").classList.add("hidden");
  document.getElementById("periodoBar").classList.remove("hidden");
  if (S.area === VIVO) return renderTelaVivo();
  if (S.area === QUAL) return renderTelaQualidade(entrou);
  document.getElementById("tab-qual").classList.add("hidden");
  if (S.area === MELH) return renderTelaMelhorias(entrou);
  if (S.area === MANUT) return renderTelaManutencao();
  document.getElementById("tabs").classList.remove("hidden");
  document.getElementById("opFilter").classList.remove("hidden");
  const naTela = daArea(S.area);
  const ultimo = REG.reduce((m, r) => naTela(r) && r.d > m ? r.d : m, "");
  const pulou = entrou && irParaUltimoRegistro(ultimo, filtrar(S.area, false).length > 0);
  const lista = filtrar(S.area);
  const meta = metaOee(S.area);
  const g = dataGerado(), min = g ? Math.max(0, Math.round((Date.now() - g) / 60000)) : null;
  const sync = g ? `<span class="sync${min > 25 ? " velho" : ""}" title="Horário em que os dados foram gerados"><i></i>dados das ${String(g.getHours()).padStart(2, "0")}:${String(g.getMinutes()).padStart(2, "0")}` +
    (min < 60 * 12 ? ` · há ${min < 60 ? min + " min" : Math.floor(min / 60) + "h" + String(min % 60).padStart(2, "0")}` : "") + `</span>` : "";
  document.getElementById("titulo").innerHTML = esc(nomeArea(S.area)) +
    (meta != null ? `<span class="meta-pill">Meta OEE ${nf0.format(meta * 100)}%</span>` : "") + sync;
  const [i, f] = intervalo();
  const dias = new Set(lista.map(r => r.d)).size;
  document.getElementById("subtitulo").textContent = `${br(i)} a ${br(f)} · ${dias} dia${dias === 1 ? "" : "s"} com apontamento` +
    (S.ops.size ? ` · filtrado por ${S.ops.size} operador${S.ops.size === 1 ? "" : "es"}` : "") + avisoUltimo(pulou, ultimo);
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.t === S.tab));
  ["ind", "par", "ret", "rank", "rel", "disp"].forEach(t => document.getElementById("tab-" + t).classList.toggle("hidden", t !== S.tab));
  renderMenu();
  renderPeriodo();
  renderFiltroOperadores();
  if (S.tab === "ind") renderIndicadores(lista);
  if (S.tab === "par") renderParadas(lista);
  if (S.tab === "ret") renderRetrabalho(lista);
  if (S.tab === "rank") renderRanking(lista);
  // relatório: tem o próprio seletor de dia (dia, semana seg–sex e mês saem dele) e não usa o filtro de operadores
  const rel = S.tab === "rel";
  document.getElementById("periodoBar").classList.toggle("hidden", rel);
  document.getElementById("opFilter").classList.toggle("hidden", rel);
  if (rel) { if (entrou) S.relDia = ""; renderRelatorio(); }
}

// ===================== MELHORIAS E PROCESSOS =====================
// Pedidos da planilha "Registro de melhoria e processos" (fonte independente: não entra no OEE).
// O mapeamento de colunas e o agrupamento de status ficam em MELHORIAS_CONFIG, no gerar_dados.py; aqui cada pedido já
// chega com a categoria c: "C" concluído, "A" em andamento, "P" pendente, "" não classificado (status fora do mapeamento).
// Campos: n nº, d abertura, s setor, so solicitante, t tipo, x descrição, o observação, r responsável, st status escrito,
// f conclusão (fe = 1 quando estimada: dia em que o painel viu o pedido concluído), pr prioridade 1 a 4.
const MELH_TODOS = DADOS.melhorias || [];
const MELH_REG = MELH_TODOS.filter(r => r.d);
const MELH_INFO = DADOS.melhoriasInfo || {};
const CAT_NOME = { C: "Concluído", A: "Em andamento", P: "Pendente", "": "Não classificado" };
const CAT_COR = { C: "--good", A: "--s1", P: "--warning", "": "--axis" };
const CAT_CLS = { C: "st-c", A: "st-a", P: "st-p", "": "st-x" };
const PRIO_NOME = { 1: "Crítico", 2: "Alto", 3: "Médio", 4: "Baixo" };
const CAMPO_NOME = { numero: "Nº do pedido", abertura: "Data de abertura", setor: "Setor solicitante", solicitante: "Solicitante",
  tipo: "Tipo", descricao: "Descrição", responsavel: "Responsável", status: "Status", conclusao: "Data de conclusão" };
const DIAS_ATENCAO = 30, DIAS_CRITICO = 60;
const emAberto = r => r.c === "A" || r.c === "P";
const MELH_SETORES = [...new Set(MELH_REG.map(r => r.s))].sort((a, b) => a.localeCompare(b, "pt-BR"));
const MELH_ULTIMO = MELH_REG.reduce((m, r) => r.d > m ? r.d : m, "");
const difDias = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const semAcento = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const mesCurto = m => MES_NOME[+m.slice(5, 7) - 1].slice(0, 3) + "/" + m.slice(2, 4);
const mesLongo = m => MES_NOME[+m.slice(5, 7) - 1] + " de " + m.slice(0, 4);
const fimMes = m => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)); return iso(d); };
const somaMes = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return iso(d).slice(0, 7); };
const diasTxt = n => n == null ? "—" : nf0.format(n) + (n === 1 ? " dia" : " dias");
S.mTab = lerLocal("mTab", "geral");
if (!["geral", "consulta", "mensal", "setor"].includes(S.mTab)) S.mTab = "geral";
S.mSetores = lerLocal("mSetores", []).filter(s => MELH_SETORES.includes(s));
S.mBusca = ""; S.mStatus = ""; S.mTipo = ""; S.mMes = ""; S.mPrio = "";

// dia de referência para "dias em aberto": a data em que os dados foram gerados
function hojeMelh() { const g = dataGerado() || new Date(); return iso(new Date(Date.UTC(g.getFullYear(), g.getMonth(), g.getDate()))); }
// idade: dias em aberto (em andamento/pendente) ou dias até concluir (concluído com data)
function comIdade(l, hoje) {
  return l.map(r => ({ ...r, idade: r.c === "C" ? (r.f ? difDias(r.d, r.f) : null) : difDias(r.d, hoje) }));
}
const faixaIdade = r => !emAberto(r) ? "" : r.idade > DIAS_CRITICO ? "v60" : r.idade > DIAS_ATENCAO ? "v30" : "";
const doSetorMelh = l => S.mSetores.length ? l.filter(r => S.mSetores.includes(r.s)) : l;
const chipSt = r => `<span class="chip ${CAT_CLS[r.c]}" title="Na planilha: ${esc(r.st || "(vazio)")}">${CAT_NOME[r.c]}</span>`;
const curta = (s, n = 90) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s;
const mediaDias = l => { const c = l.filter(r => r.c === "C" && r.f); return c.length ? c.reduce((t, r) => t + difDias(r.d, r.f), 0) / c.length : null; };

function contarCat(l) {
  const k = { tot: l.length, C: 0, A: 0, P: 0, X: 0 };
  for (const r of l) k[r.c || "X"]++;
  k.taxa = k.tot ? k.C / k.tot : null;
  return k;
}

function inconsistenciasMelh(hoje) {
  const out = [];
  for (const r of doSetorMelh(MELH_TODOS)) {
    if (!r.d) { out.push([r, "sem data de abertura (fica fora dos números)"]); continue; }
    if (r.d > hoje) out.push([r, "data de abertura depois de hoje"]);
    if (r.f && r.f < r.d) out.push([r, "data de conclusão antes da abertura"]);
    if (MELH_INFO.conclusaoReal) {
      if (r.f && r.c !== "C") out.push([r, `tem data de conclusão (${br(r.f)}), mas o status é "${r.st || "vazio"}"`]);
      if (r.c === "C" && !r.f) out.push([r, "status concluído, mas sem data de conclusão"]);
    }
  }
  return out;
}

function renderAvisosMelh(hoje) {
  const el = document.getElementById("melhAvisos"), itens = [];
  if (MELH_INFO.erro) itens.push(`Não foi possível ler a planilha: ${esc(MELH_INFO.erro)}.`);
  const falta = MELH_INFO.faltando || [];
  if (falta.length) {
    const extra = { numero: "o painel usa a posição do pedido na planilha (linha 2 = nº 1)",
      responsavel: "a coluna Responsável fica fora da tabela e da busca",
      conclusao: MELH_INFO.inicioEstimativa ? `o painel estima a conclusão pelo dia em que viu o pedido concluído, a partir de ${br(MELH_INFO.inicioEstimativa)}` : "sem tempo de conclusão" };
    itens.push(`Colunas que não existem na planilha: <b>${falta.map(c => CAMPO_NOME[c] || c).join(", ")}</b>.<ul>${falta.filter(c => extra[c]).map(c => `<li>${CAMPO_NOME[c]}: ${extra[c]}.</li>`).join("")}</ul>`);
  }
  const nc = {};
  doSetorMelh(MELH_REG).filter(r => !r.c).forEach(r => nc[r.st] = (nc[r.st] || 0) + 1);
  const ncLista = Object.entries(nc).sort((a, b) => b[1] - a[1]);
  if (ncLista.length) itens.push(`<b>Status não classificados</b> (contam no total, mas não em concluído, em andamento ou pendente; inclua no mapeamento do gerar_dados.py):
    <ul>${ncLista.map(([s, n]) => `<li>"${esc(s || "(vazio)")}": ${n} pedido${n > 1 ? "s" : ""}</li>`).join("")}</ul>`);
  const inc = inconsistenciasMelh(hoje);
  if (inc.length) itens.push(`<details><summary>${inc.length} inconsistência${inc.length > 1 ? "s" : ""} na planilha</summary><div class="table-wrap melh-tab"><table><thead><tr><th class="esq">Nº</th><th class="esq">Setor</th><th class="esq">Status</th><th class="desc">Problema</th></tr></thead><tbody>${
    inc.map(([r, p]) => `<tr data-n="${esc(r.n)}"><td class="esq">${esc(r.n)}</td><td class="esq">${esc(r.s)}</td><td class="esq">${chipSt(r)}</td><td class="desc">${esc(p)}</td></tr>`).join("")}</tbody></table></div></details>`);
  el.classList.toggle("hidden", !itens.length);
  el.innerHTML = itens.map(t => `<div>${t}</div>`).join("");
  el.querySelectorAll("tr[data-n]").forEach(tr => tr.onclick = ev => abrirPedido(tr.dataset.n, ev));
}

function abrirPedido(n, ev) {
  const r0 = MELH_TODOS.find(x => x.n === n); if (!r0) return;
  const [r] = r0.d ? comIdade([r0], hojeMelh()) : [{ ...r0, idade: null }];
  const el = elPopover();
  const quando = r.c === "C" ? (r.f ? `${br(r.f)}${r.fe ? " (estimada)" : ""}` : "sem data") : "—";
  el.innerHTML = `<header><div><h4>Pedido nº ${esc(r.n)} · ${esc(r.s)}</h4><p>${r.d ? "Aberto em " + br(r.d) : "Sem data de abertura"}${r.so ? " por " + esc(r.so) : ""} · ${esc(r.t || "Tipo não informado")}</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="pop-resumo">
      <span>Status<b>${CAT_NOME[r.c]}</b></span>
      <span>Prioridade<b>${r.pr ? r.pr + " · " + PRIO_NOME[r.pr] : "—"}</b></span>
      <span>${r.c === "C" ? "Dias até concluir" : "Dias em aberto"}<b>${r.idade == null ? "—" : nf0.format(r.idade)}</b></span>
      <span>Conclusão<b>${quando}</b></span>
      ${r.r ? `<span>Responsável<b>${esc(r.r)}</b></span>` : ""}
    </div>
    <div class="melh-det"><h5>Descrição</h5>${esc(r.x || "(sem descrição)")}${r.o ? `<h5>Observação</h5>${esc(r.o)}` : ""}${
      !r.c || r.st !== CAT_NOME[r.c] ? `<h5>Status escrito na planilha</h5>${esc(r.st || "(vazio)")}` : ""}</div>`;
  el.setAttribute("aria-label", "Pedido " + r.n);
  posicionarPopover(el, ev);
}

function barrasEmp(id, labels, series, horiz, fmtVal) {
  const sc = eixos(horiz, fmtVal || (v => nf0.format(v)));
  sc.x.stacked = sc.y.stacked = true;
  grafico(id, { type: "bar", data: { labels, datasets: series.map(s => ({ label: s.nome, data: s.dados, backgroundColor: cor(s.cor), borderRadius: 4, maxBarThickness: 46 })) },
    options: { indexAxis: horiz ? "y" : "x", responsive: true, maintainAspectRatio: false, scales: sc,
      plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), mode: "index", intersect: false } } } });
}

function renderTelaMelhorias(entrou) {
  const hoje = hojeMelh();
  const base = doSetorMelh(MELH_REG);
  const naPeriodo = () => { const [i, f] = intervalo(); return base.filter(r => r.d >= i && r.d <= f); };
  const pulou = entrou && irParaUltimoRegistro(MELH_ULTIMO, naPeriodo().length > 0);
  const [i, f] = intervalo();
  const L = comIdade(naPeriodo(), hoje);
  document.getElementById("titulo").innerHTML = "Melhorias e Processos" +
    `<span class="meta-pill">${S.mSetores.length ? esc(S.mSetores.join(" + ")) : "Todos os setores"}</span>`;
  document.getElementById("subtitulo").textContent = `${br(i)} a ${br(f)} · ${nf0.format(L.length)} pedido${L.length === 1 ? "" : "s"} aberto${L.length === 1 ? "" : "s"} no período (pela data de abertura)` + avisoUltimo(pulou, MELH_ULTIMO);
  document.getElementById("tabs").classList.add("hidden");
  document.getElementById("opFilter").classList.add("hidden");
  ["ind", "par", "ret", "rank", "rel", "disp"].forEach(t => document.getElementById("tab-" + t).classList.add("hidden"));
  renderMenu();
  renderPeriodo();

  // setores: "Todos" ou um ou mais setores (clique liga e desliga)
  const chips = document.getElementById("melhSetores");
  chips.innerHTML = `<button class="chip-btn ${S.mSetores.length ? "" : "on"}" data-s="" type="button">Todos</button>` +
    MELH_SETORES.map(s => `<button class="chip-btn ${S.mSetores.includes(s) ? "on" : ""}" data-s="${esc(s)}" type="button" aria-pressed="${S.mSetores.includes(s)}">${esc(s)}</button>`).join("");
  chips.querySelectorAll("button").forEach(b => b.onclick = () => {
    const s = b.dataset.s;
    S.mSetores = !s ? [] : S.mSetores.includes(s) ? S.mSetores.filter(x => x !== s) : [...S.mSetores, s];
    gravarLocal("mSetores", S.mSetores); render();
  });
  document.querySelectorAll("#melhTabs button").forEach(b => {
    b.classList.toggle("on", b.dataset.mt === S.mTab);
    b.onclick = () => { S.mTab = b.dataset.mt; gravarLocal("mTab", S.mTab); render(); };
  });
  ["geral", "consulta", "mensal", "setor"].forEach(t => document.getElementById("melh-" + t).classList.toggle("hidden", t !== S.mTab));
  document.getElementById("melhFonte").innerHTML = MELH_TODOS.length || MELH_INFO.fonte
    ? `<b>Fonte:</b> ${esc(MELH_INFO.fonte || "Registro de melhoria e processos")}${MELH_INFO.aba ? `, aba "${esc(MELH_INFO.aba)}"` : ""} · ${nf0.format(MELH_TODOS.length)} pedidos. Fonte independente da produção: não entra no OEE. O filtro de data vale sobre a data de abertura; "dias em aberto" contam até ${br(hoje)}.`
    : `A planilha "Registro de melhoria e processos" ainda não foi lida. Coloque um atalho para ela na pasta das planilhas e rode o gerar_dados.py.`;
  renderAvisosMelh(hoje);
  const mensal = mesesMelh(base, i, f, hoje);
  if (S.mTab === "geral") renderMelhGeral(L);
  if (S.mTab === "consulta") renderMelhConsulta(L);
  if (S.mTab === "mensal") renderMelhMensal(mensal);
  if (S.mTab === "setor") renderMelhSetor(L);
  renderLeituraMelh(L, mensal, hoje);
}

// rosca com legenda ao lado (mesmo visual das outras roscas do painel)
function roscaMelh(id, idLeg, itens) {
  const tot = itens.reduce((t, x) => t + x.v, 0);
  grafico(id, { type: "doughnut", data: { labels: itens.map(x => x.nome), datasets: [{ data: itens.map(x => x.v), backgroundColor: itens.map(x => cor(x.cor)), borderColor: cor("--surface"), borderWidth: 2 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: "62%",
      plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), callbacks: { label: c => ` ${c.label}: ${nf0.format(c.raw)} (${tot ? pct(c.raw / tot) : "—"})` } } } } });
  document.getElementById(idLeg).innerHTML = itens.map(x => `<li><i class="sw" style="background:var(${x.cor})"></i><span>${x.nome}</span><span class="v">${nf0.format(x.v)}</span><span class="p">${tot ? pct(x.v / tot) : "—"}</span></li>`).join("");
}
// valores escritos em cima de cada barra e de cada ponto da linha (todas as séries)
const rotulosTodos = {
  id: "rotulosTodos",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save(); ctx.font = "600 11px Barlow, system-ui, sans-serif"; ctx.fillStyle = cor("--chart-lbl"); ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = cor("--surface");
    chart.data.datasets.forEach((ds, i) => {
      const meta = chart.getDatasetMeta(i); if (meta.hidden) return;
      meta.data.forEach((el, j) => { const v = ds.data[j]; if (v) { const y = el.y - (ds.type === "line" ? 8 : 4), t = nf0.format(v); ctx.strokeText(t, el.x, y); ctx.fillText(t, el.x, y); } });
    });
    ctx.restore();
  }
};

// Blocos do relatório "Gestão de Processos e Melhorias" (Power BI): % concluído por mês, roscas de status e de tipo,
// solicitações por setor, tabela por setor e melhorias × processos por mês
function renderMelhRelatorio(L, k, nProc, nMel) {
  const meses = [...new Set(L.map(r => r.d.slice(0, 7)))].sort();
  const hojeM = hojeMelh().slice(0, 7);
  document.getElementById("melhMesesPct").innerHTML = meses.length ? meses.map(m => {
    const km = contarCat(L.filter(r => r.d.startsWith(m)));
    return `<div class="mm"><span>${MES_NOME[+m.slice(5, 7) - 1]}${m.slice(0, 4) !== hojeM.slice(0, 4) ? " " + m.slice(0, 4) : ""}</span><b>${km.taxa == null ? "—" : nf1.format(km.taxa * 100).replace(/,0$/, "") + "%"}</b><small>${km.C} de ${km.tot}${m === hojeM ? " · mês em andamento" : ""}</small></div>`;
  }).join("") : `<div class="empty" style="padding:12px">Nenhum pedido no período.</div>`;

  roscaMelh("chMelhStatus", "legMelhStatus", [
    { nome: "Concluídos", v: k.C, cor: "--good" }, { nome: "Pendentes", v: k.P, cor: "--warning" }, { nome: "Em andamento", v: k.A, cor: "--s1" },
    ...(k.X ? [{ nome: "Não classificados", v: k.X, cor: "--axis" }] : [])]);
  roscaMelh("chMelhTipo", "legMelhTipo", [{ nome: "Processos", v: nProc, cor: "--s3" }, { nome: "Melhorias", v: nMel, cor: "--s1" },
    ...(L.length - nProc - nMel ? [{ nome: "Tipo não informado", v: L.length - nProc - nMel, cor: "--axis" }] : [])]);

  // por setor, do maior para o menor total
  const ps = [...agrupar(L, r => r.s)].map(([s, l]) => ({ s, k: contarCat(l), mel: l.filter(r => semAcento(r.t) === "melhoria").length, proc: l.filter(r => semAcento(r.t) === "processo").length }))
    .sort((a, b) => b.k.tot - a.k.tot || a.s.localeCompare(b.s, "pt-BR"));
  grafico("chMelhSetorTot", { type: "bar", data: { labels: ps.map(x => x.s), datasets: [{ label: "Pedidos", data: ps.map(x => x.k.tot), backgroundColor: cor("--s4"), borderRadius: 4, maxBarThickness: 22 }] },
    options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, scales: eixos(true, v => nf0.format(v)),
      plugins: { legend: { display: false }, tooltip: tooltipBase(), rotulos: { ativo: true, max: 30, fmt: v => nf0.format(v) } } } });
  const z = n => n ? nf0.format(n) : `<span class="zero">–</span>`;
  const tb = document.getElementById("tabMelhSetorGeral");
  tb.innerHTML = ps.length ? `<table><thead><tr><th>Setor</th><th>Total de registros</th><th>Melhorias</th><th>Processos</th><th>Pendentes</th><th>Em andamento</th><th>Concluídos</th><th>Taxa de conclusão</th></tr></thead><tbody>${
    ps.map(x => `<tr data-s="${esc(x.s)}"><td><b>${esc(x.s)}</b></td><td><b>${x.k.tot}</b></td><td>${z(x.mel)}</td><td>${z(x.proc)}</td><td>${z(x.k.P)}</td><td>${z(x.k.A)}</td><td>${z(x.k.C)}</td><td>${pct(x.k.taxa)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td>Total</td><td>${k.tot}</td><td>${nMel}</td><td>${nProc}</td><td>${k.P}</td><td>${k.A}</td><td>${k.C}</td><td>${pct(k.taxa)}</td></tr></tfoot></table>`
    : `<div class="empty">Nenhum pedido no período.</div>`;
  tb.querySelectorAll("tr[data-s]").forEach(tr => tr.onclick = () => { S.mSetores = [tr.dataset.s]; gravarLocal("mSetores", S.mSetores); render(); });

  // por mês de abertura, como no Power BI: concluídos de melhoria e de processo (barras) e o total de concluídos (linha)
  const porMes = meses.map(m => L.filter(r => r.d.startsWith(m) && r.c === "C"));
  grafico("chMelhTipoMes", { type: "bar", plugins: [rotulosTodos], data: { labels: meses.map(m => mesCurto(m)), datasets: [
      { type: "line", label: "Concluídos", data: porMes.map(l => l.length), borderColor: cor("--s4"), backgroundColor: cor("--s4"), tension: .4, pointRadius: 3, borderWidth: 3, order: 0 },
      { label: "Melhoria", data: porMes.map(l => l.filter(r => semAcento(r.t) === "melhoria").length), backgroundColor: cor("--s1"), borderRadius: 4, maxBarThickness: 46, order: 1 },
      { label: "Processo", data: porMes.map(l => l.filter(r => semAcento(r.t) === "processo").length), backgroundColor: cor("--s3"), borderRadius: 4, maxBarThickness: 46, order: 1 }] },
    options: { responsive: true, maintainAspectRatio: false, layout: { padding: { top: 18 } }, scales: eixos(false, v => nf0.format(v)),
      plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), mode: "index", intersect: false } } } });
}

function renderMelhGeral(L) {
  const k = contarCat(L), ab = L.filter(emAberto);
  const a30 = ab.filter(r => r.idade > DIAS_ATENCAO).length, a60 = ab.filter(r => r.idade > DIAS_CRITICO).length;
  const med = mediaDias(L), comData = L.filter(r => r.c === "C" && r.f), est = comData.some(r => r.fe);
  const p = n => k.tot ? `<small>${pct(n / k.tot)}</small>` : "";
  const nT = t => L.filter(r => semAcento(r.t) === t).length, nProc = nT("processo"), nMel = nT("melhoria");
  const bloq = L.filter(r => r.c === "P" && semAcento(r.st).startsWith("bloqueado")).length;
  const critP = L.filter(r => r.pr === 1 && r.c === "P").length, critA = L.filter(r => r.pr === 1 && r.c === "A").length;
  // 1ª linha: os mesmos indicadores do relatório "Gestão de Processos e Melhorias" (Power BI)
  document.getElementById("cardsMelh").innerHTML =
    `<div class="card acc-neutral"><div class="lbl">Total de registros</div><div class="big">${nf0.format(k.tot)}</div><div class="foot">pedidos abertos no período${k.X ? ` · ${k.X} não classificado${k.X > 1 ? "s" : ""}` : ""}</div></div>` +
    `<div class="card acc-good"><div class="lbl">% de concluído</div><div class="big">${k.tot ? nf1.format(k.C / k.tot * 100).replace(/,0$/, "") + "%" : "—"}</div><div class="foot">concluídos ÷ total de registros</div></div>` +
    `<div class="card acc-good"><div class="lbl">Concluídos</div><div class="big">${nf0.format(k.C)}</div><div class="foot">do total do período</div></div>` +
    `<div class="card ${k.P ? "acc-bad" : "acc-good"}"><div class="lbl">Pendentes</div><div class="big">${nf0.format(k.P)}</div><div class="foot">${bloq ? `inclui ${bloq} bloqueado${bloq > 1 ? "s" : ""} aguardando Processos/Engenharia` : "aguardando início"}</div></div>` +
    `<div class="card ${critP ? "acc-bad" : "acc-good"}"><div class="lbl">Críticos pendentes</div><div class="big">${nf0.format(critP)}</div><div class="foot">prioridade Nível 1 · Crítico, ainda pendentes${critA ? ` · mais ${critA} em andamento` : ""}</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">Em andamento</div><div class="big">${nf0.format(k.A)}</div><div class="foot">do total do período</div></div>`;
  // 2ª linha: tipos, percentuais e prazos
  document.getElementById("cardsMelh2").innerHTML =
    `<div class="card acc-neutral"><div class="lbl">Processos</div><div class="big">${nf0.format(nProc)}${p(nProc)}</div><div class="foot">pedidos de processo</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">Melhorias</div><div class="big">${nf0.format(nMel)}${p(nMel)}</div><div class="foot">pedidos de melhoria</div></div>` +
    `<div class="card ${k.P ? "acc-bad" : "acc-good"}"><div class="lbl">% total pendente</div><div class="big">${k.tot ? pct(k.P / k.tot) : "—"}</div><div class="foot">pendentes ÷ total de registros</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">% total em andamento</div><div class="big">${k.tot ? pct(k.A / k.tot) : "—"}</div><div class="foot">em andamento ÷ total de registros</div></div>` +
    `<div class="card acc-neutral"><div class="lbl">Tempo médio de conclusão</div><div class="big">${med == null ? "—" : nf1.format(med) + "<small>dias</small>"}</div><div class="foot">${
      med == null ? (k.C ? "os concluídos deste período não têm data de conclusão" : "nenhum concluído no período") : `${comData.length} de ${k.C} concluídos com data${est ? " (estimada)" : ""}`}</div></div>` +
    `<div class="card ${a60 ? "acc-bad" : a30 ? "acc-neutral" : "acc-good"}"><div class="lbl">Pendentes antigos</div><div class="big">${nf0.format(a60)}<small>há mais de 60 dias</small></div><div class="foot">${nf0.format(a30)} em aberto há mais de 30 dias (inclui os de 60)</div></div>`;
  renderMelhRelatorio(L, k, nProc, nMel);
  // idade dos pedidos em aberto
  const faixas = [["até 7 dias", 0, 7], ["8–30 dias", 8, 30], ["31–60", 31, 60], ["61–90", 61, 90], ["90+ dias", 91, 1e9]];
  barrasEmp("chMelhIdade", faixas.map(x => x[0]), [
    { nome: "Pendente", cor: "--warning", dados: faixas.map(([, a, b]) => ab.filter(r => r.c === "P" && r.idade >= a && r.idade <= b).length) },
    { nome: "Em andamento", cor: "--s1", dados: faixas.map(([, a, b]) => ab.filter(r => r.c === "A" && r.idade >= a && r.idade <= b).length) }]);
  const ant = ab.sort((a, b) => b.idade - a.idade).slice(0, 10);
  const tb = document.getElementById("tabMelhAntigos");
  tb.innerHTML = ant.length ? `<table><thead><tr><th class="esq">Nº</th><th class="esq">Setor</th><th class="desc">Descrição</th><th class="esq">Status</th><th>Dias em aberto</th></tr></thead><tbody>${
    ant.map(r => `<tr class="${faixaIdade(r)}" data-n="${esc(r.n)}"><td class="esq"><b>${esc(r.n)}</b></td><td class="esq">${esc(r.s)}</td><td class="desc">${esc(curta(r.x, 70))}</td><td class="esq">${chipSt(r)}</td><td class="dias">${nf0.format(r.idade)}</td></tr>`).join("")}</tbody></table>`
    : `<div class="empty">Nenhum pedido em aberto entre os abertos no período.</div>`;
  tb.querySelectorAll("tr[data-n]").forEach(tr => tr.onclick = ev => abrirPedido(tr.dataset.n, ev));
}

function renderMelhConsulta(L) {
  const opc = (id, val, itens, todos) => {
    const el = document.getElementById(id);
    el.innerHTML = `<option value="">${todos}</option>` + itens.map(([v, t]) => `<option value="${esc(v)}" ${v === val ? "selected" : ""}>${esc(t)}</option>`).join("");
  };
  const meses = [...new Set(L.map(r => r.d.slice(0, 7)))].sort().reverse();
  if (S.mMes && !meses.includes(S.mMes)) S.mMes = "";
  opc("melhFStatus", S.mStatus, [["C", "Concluído"], ["A", "Em andamento"], ["P", "Pendente"], ...(L.some(r => !r.c) ? [["X", "Não classificado"]] : [])], "Todos");
  opc("melhFTipo", S.mTipo, [...new Set(L.map(r => r.t).filter(Boolean))].sort().map(t => [t, t]), "Todos");
  opc("melhFMes", S.mMes, meses.map(m => [m, mesCurto(m)]), "Todos");
  opc("melhFPrio", S.mPrio, [1, 2, 3, 4].map(n => [String(n), n + " · " + PRIO_NOME[n]]).concat([["0", "Sem prioridade"]]), "Todas");
  const busca = document.getElementById("melhBusca");
  if (busca.value !== S.mBusca) busca.value = S.mBusca;
  const ligar = (id, k) => document.getElementById(id).onchange = e => { S[k] = e.target.value; renderMelhConsulta(L); };
  ligar("melhFStatus", "mStatus"); ligar("melhFTipo", "mTipo"); ligar("melhFMes", "mMes"); ligar("melhFPrio", "mPrio");
  busca.oninput = () => { S.mBusca = busca.value; clearTimeout(busca._t); busca._t = setTimeout(() => renderMelhConsulta(L), 150); };
  const termos = semAcento(S.mBusca).split(/\s+/).filter(Boolean);
  const temResp = MELH_TODOS.some(r => r.r);
  const lista = L.filter(r =>
    (!S.mStatus || (r.c || "X") === S.mStatus) && (!S.mTipo || r.t === S.mTipo) && (!S.mMes || r.d.startsWith(S.mMes)) &&
    (!S.mPrio || String(r.pr || 0) === S.mPrio) &&
    (!termos.length || termos.every(t => semAcento(`${r.n} ${r.so} ${r.r || ""} ${r.x}`).includes(t)))
  ).sort((a, b) => b.d.localeCompare(a.d) || (+b.n || 0) - (+a.n || 0));
  document.getElementById("melhConsInfo").textContent = `${nf0.format(lista.length)} de ${nf0.format(L.length)} pedidos · clique num pedido para ver a descrição completa`;
  const tb = document.getElementById("tabMelh");
  if (!lista.length) { tb.innerHTML = `<div class="empty">Nenhum pedido com esses filtros.</div>`; return; }
  tb.innerHTML = `<table><thead><tr><th class="esq">Nº</th><th>Abertura</th><th class="esq">Setor</th><th class="esq">Tipo</th><th class="desc">Descrição</th><th class="esq">Solicitante</th>${temResp ? `<th class="esq">Responsável</th>` : ""}<th class="esq">Prioridade</th><th class="esq">Status</th><th>Dias em aberto / até concluir</th></tr></thead><tbody>${
    lista.map(r => `<tr class="${faixaIdade(r)}" data-n="${esc(r.n)}"><td class="esq"><b>${esc(r.n)}</b></td><td>${br(r.d)}</td><td class="esq">${esc(r.s)}</td><td class="esq">${esc(r.t || "—")}</td>
      <td class="desc">${esc(curta(r.x))}</td><td class="esq">${esc(r.so || "—")}</td>${temResp ? `<td class="esq">${esc(r.r || "—")}</td>` : ""}
      <td class="esq">${r.pr ? r.pr + " · " + PRIO_NOME[r.pr] : "—"}</td><td class="esq">${chipSt(r)}</td>
      <td class="dias">${r.idade == null ? "—" : emAberto(r) || !r.c ? `${nf0.format(r.idade)} em aberto` : `${nf0.format(r.idade)} até concluir${r.fe ? "*" : ""}`}</td></tr>`).join("")}</tbody></table>` +
    (lista.some(r => r.fe) ? `<p class="note" style="padding:0 10px">* data de conclusão estimada (dia em que o painel viu o pedido concluído).</p>` : "");
  tb.querySelectorAll("tr[data-n]").forEach(tr => tr.onclick = ev => abrirPedido(tr.dataset.n, ev));
}

// Meses do comparativo: do mês do início do período ao do fim (sem passar de hoje), sempre pelo menos os últimos 6.
// Usa todos os pedidos do setor escolhido, não só os do período.
function mesesMelh(base, i, f, hoje) {
  const ate = (f < hoje ? f : hoje).slice(0, 7);
  let de = i.slice(0, 7);
  if (de > somaMes(ate, -5)) de = somaMes(ate, -5);
  // meses antes do primeiro pedido da planilha ficam fora, desde que sobrem 6
  const prim = MELH_REG.reduce((m, r) => !m || r.d < m ? r.d : m, "").slice(0, 7);
  if (prim && de < prim) de = prim < somaMes(ate, -5) ? prim : somaMes(ate, -5);
  const meses = [];
  for (let m = de; m <= ate; m = somaMes(m, 1)) meses.push(m);
  let antAb = null;
  const ant = somaMes(de, -1);
  antAb = base.filter(r => r.d.startsWith(ant)).length;
  return meses.map(m => {
    const doMes = base.filter(r => r.d.startsWith(m)), k = contarCat(doMes);
    const fim = fimMes(m) < hoje ? fimMes(m) : hoje;
    const conc = base.filter(r => r.c === "C" && r.f && r.f.startsWith(m));
    // backlog no fim do mês: abertos até lá e ainda não concluídos naquela data. Um concluído sem data de conclusão
    // aberto até lá deixa o mês sem backlog (não se sabe se já estava concluído).
    // Com a coluna de conclusão na planilha, um concluído sem data é inconsistência: fica fora do backlog (vai na nota).
    const ateFim = base.filter(r => r.d <= fim);
    const incerto = !MELH_INFO.conclusaoReal && ateFim.some(r => r.c === "C" && !r.f);
    const backlog = incerto ? null : ateFim.filter(r => !(r.c === "C" && (!r.f || r.f <= fim))).length;
    const v = antAb ? (k.tot - antAb) / antAb : null;
    antAb = k.tot;
    return { m, k, conc: conc.length, concEst: conc.some(r => r.fe), backlog, v, parcial: fimMes(m) > hoje };
  });
}

function renderMelhMensal(meses) {
  const leg = document.getElementById("melhLegStatus");
  const comX = meses.some(x => x.k.X);
  leg.innerHTML = ["C", "A", "P", ...(comX ? [""] : [])].map(c => `<span><i class="sw" style="background:var(${CAT_COR[c]})"></i>${CAT_NOME[c]}</span>`).join("");
  const rot = meses.map(x => mesCurto(x.m) + (x.parcial ? "*" : ""));
  barrasEmp("chMelhMes", rot, ["C", "A", "P", ...(comX ? [""] : [])].map(c => ({ nome: CAT_NOME[c], cor: CAT_COR[c], dados: meses.map(x => x.k[c || "X"]) })));
  const g = cor("--grid"), t = { color: cor("--chart-tick"), font: { size: 11 } };
  grafico("chMelhLinhas", { type: "line", data: { labels: rot, datasets: [
      { label: "Abertos", data: meses.map(x => x.k.tot), borderColor: cor("--s1"), backgroundColor: cor("--s1"), tension: .25, pointRadius: 4 },
      { label: "Concluídos", data: meses.map(x => x.conc), borderColor: cor("--good"), backgroundColor: cor("--good"), tension: .25, pointRadius: 4 },
      { label: "Backlog no fim do mês", data: meses.map(x => x.backlog), borderColor: cor("--ink-2"), backgroundColor: cor("--ink-2"), borderDash: [5, 4], tension: .25, pointRadius: 3, spanGaps: false }] },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
      scales: { x: { grid: { display: false }, border: { color: cor("--axis") }, ticks: t }, y: { beginAtZero: true, grid: { color: g }, border: { display: false }, ticks: { ...t, precision: 0 } } },
      plugins: { legend: { display: false }, tooltip: tooltipBase() } } });
  const nota = [];
  if (!MELH_INFO.conclusaoReal) nota.push(`A planilha não tem data de conclusão: os concluídos por mês contam a partir de ${MELH_INFO.inicioEstimativa ? br(MELH_INFO.inicioEstimativa) : "a primeira leitura"}, pelo dia em que o painel viu cada pedido como concluído (data estimada).`);
  const semData = MELH_INFO.conclusaoReal ? doSetorMelh(MELH_REG).filter(r => r.c === "C" && !r.f).length : 0;
  if (semData) nota.push(`${semData} concluído${semData > 1 ? "s" : ""} sem data de conclusão fica${semData > 1 ? "m" : ""} fora dos concluídos por mês e do backlog (veja as inconsistências).`);
  if (meses.some(x => x.backlog == null)) nota.push("O backlog só aparece nos meses em que todos os concluídos têm data de conclusão; nos outros não dá para saber o que já estava concluído naquela data.");
  if (meses.some(x => x.parcial)) nota.push("* mês em andamento.");
  document.getElementById("melhNotaConc").textContent = nota.join(" ");
  document.getElementById("melhMesInfo").textContent = "Status de hoje dos pedidos abertos em cada mês · sempre os últimos 6 meses, pelo menos";
  const vr = v => v == null ? "—" : `<span class="${v > 0 ? "neg" : v < 0 ? "pos" : ""}">${v > 0 ? "▲ +" : v < 0 ? "▼ " : ""}${nf0.format(v * 100)}%</span>`;
  document.getElementById("tabMelhMes").innerHTML = `<table><thead><tr><th>Mês de abertura</th><th>Abertos</th><th>Concluídos no mês</th><th>Em andamento</th><th>Pendentes</th>${comX ? "<th>Não classificados</th>" : ""}<th>Taxa de conclusão</th><th>Variação dos abertos</th><th>Backlog no fim do mês</th></tr></thead><tbody>${
    meses.slice().reverse().map(x => `<tr><td><b>${mesCurto(x.m)}</b>${x.parcial ? " <span style='color:var(--muted)'>(em andamento)</span>" : ""}</td><td>${x.k.tot}</td><td>${x.conc}${x.concEst ? "*" : ""}</td>
      <td>${x.k.A}</td><td>${x.k.P}</td>${comX ? `<td>${x.k.X}</td>` : ""}<td>${pct(x.k.taxa)}</td><td>${vr(x.v)}</td><td>${x.backlog == null ? "—" : x.backlog}</td></tr>`).join("")}</tbody></table>` +
    `<p class="note" style="padding:0 10px">Taxa de conclusão = pedidos abertos no mês que já estão concluídos hoje ÷ abertos no mês. Variação = abertos no mês comparados com o mês anterior.${meses.some(x => x.concEst) ? " * inclui datas de conclusão estimadas." : ""}</p>`;
}

function porSetorMelh(L) {
  return [...agrupar(L, r => r.s)].map(([s, l]) => {
    const k = contarCat(l), ab = l.filter(emAberto);
    return { s, k, ab: ab.length, a60: ab.filter(r => r.idade > DIAS_CRITICO).length, a30: ab.filter(r => r.idade > DIAS_ATENCAO).length,
      med: mediaDias(l), comData: l.filter(r => r.c === "C" && r.f).length };
  }).sort((a, b) => b.ab - a.ab || b.a60 - a.a60 || a.s.localeCompare(b.s, "pt-BR"));
}

function renderMelhSetor(L) {
  const ps = porSetorMelh(L);
  const tb = document.getElementById("tabMelhSetor");
  if (!ps.length) { tb.innerHTML = `<div class="empty">Nenhum pedido aberto no período.</div>`; ["chMelhSetorAb", "chMelhSetorTx"].forEach(id => CH[id] && CH[id].destroy()); return; }
  barrasEmp("chMelhSetorAb", ps.map(x => x.s), [
    { nome: "Pendente", cor: "--warning", dados: ps.map(x => x.k.P) },
    { nome: "Em andamento", cor: "--s1", dados: ps.map(x => x.k.A) }], true);
  const tx = ps.slice().sort((a, b) => (b.k.taxa ?? -1) - (a.k.taxa ?? -1));
  grafico("chMelhSetorTx", { type: "bar", data: { labels: tx.map(x => x.s), datasets: [{ label: "Taxa de conclusão", data: tx.map(x => x.k.taxa == null ? null : x.k.taxa * 100), backgroundColor: cor("--good"), borderRadius: 4, maxBarThickness: 26 }] },
    options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, scales: eixos(true, v => v + "%", 100),
      plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), callbacks: { label: c => ` ${nf1.format(c.raw)}% concluídos (${tx[c.dataIndex].k.C} de ${tx[c.dataIndex].k.tot})` } },
        rotulos: { ativo: true, max: 20, fmt: v => nf0.format(v) + "%" } } } });
  const posTx = new Map(tx.map((x, i) => [x.s, i + 1]));
  tb.innerHTML = `<table><thead><tr><th style="text-align:center">#</th><th class="esq">Setor</th><th>Pedidos</th><th>Em aberto</th><th>Pendentes</th><th>Em andamento</th><th>Há mais de 60 dias</th><th>Há mais de 30 dias</th><th>Taxa de conclusão</th><th>Posição na taxa</th><th>Tempo médio de conclusão</th></tr></thead><tbody>${
    ps.map((x, i) => `<tr><td style="text-align:center"><b>${i + 1}º</b></td><td class="esq"><b>${esc(x.s)}</b></td><td>${x.k.tot}</td><td><b>${x.ab}</b></td><td>${x.k.P}</td><td>${x.k.A}</td>
      <td>${x.a60 ? `<span class="neg"><b>${x.a60}</b></span>` : "0"}</td><td>${x.a30}</td><td>${pct(x.k.taxa)}</td><td>${posTx.get(x.s)}º</td>
      <td>${x.med == null ? "—" : nf1.format(x.med) + " dias"}${x.med != null && x.comData < x.k.C ? ` <span style="color:var(--muted)">(${x.comData} de ${x.k.C})</span>` : ""}</td></tr>`).join("")}</tbody></table>` +
    `<p class="note" style="padding:0 10px">Em aberto = pendentes + em andamento. Tempo médio só dos concluídos com data de conclusão${MELH_INFO.conclusaoReal ? "" : " (estimada)"}.</p>`;
}

// 3 a 5 frases a partir dos números, para ler na reunião
function renderLeituraMelh(L, meses, hoje) {
  const fr = [], k = contarCat(L), ab = L.filter(emAberto);
  const plural = (n, s, p) => `${nf0.format(n)} ${n === 1 ? s : p}`;
  if (!L.length) fr.push({ nivel: "info", txt: "Nenhum pedido foi aberto no período escolhido." });
  else {
    const nP = L.filter(r => semAcento(r.t) === "processo").length, nM = L.filter(r => semAcento(r.t) === "melhoria").length;
    fr.push({ nivel: k.taxa >= .7 ? "good" : k.taxa >= .4 ? "warn" : "bad",
      txt: `No período foram abertos ${plural(k.tot, "pedido", "pedidos")} (${nP} de processo e ${nM} de melhoria); <b>${pct(k.taxa)}</b> já estão concluídos.` });
    const ps = porSetorMelh(L), p60 = ps.slice().sort((a, b) => b.a60 - a.a60)[0], p30 = ps.slice().sort((a, b) => b.a30 - a.a30)[0];
    if (p60 && p60.a60) {
      const outros = ps.filter(x => x !== p60 && x.a60).length;
      fr.push({ nivel: "bad", txt: `<b>${esc(p60.s)}</b> tem ${plural(p60.a60, "pedido", "pedidos")} em aberto há mais de 60 dias${outros ? `; mais ${plural(outros, "setor tem", "setores têm")} pedidos nessa situação` : ""}.` });
    } else if (p30 && p30.a30) fr.push({ nivel: "warn", txt: `<b>${esc(p30.s)}</b> tem ${plural(p30.a30, "pedido", "pedidos")} em aberto há mais de 30 dias.` });
    else if (ab.length) fr.push({ nivel: "good", txt: "Nenhum pedido em aberto passa de 30 dias." });
    if (ab.length) {
      const bloq = ab.filter(r => semAcento(r.st).startsWith("bloqueado")).length;
      fr.push({ nivel: "info", txt: `Dos pedidos do período, ${plural(ab.length, "está", "estão")} em aberto: ${k.P} pendente${k.P === 1 ? "" : "s"} e ${k.A} em andamento${bloq ? `; ${plural(bloq, "está bloqueado", "estão bloqueados")} aguardando Processos/Engenharia` : ""}.` });
    }
    const crit = ab.filter(r => r.pr === 1).sort((a, b) => b.idade - a.idade);
    if (crit.length) fr.push({ nivel: "bad", txt: `${plural(crit.length, "pedido de prioridade crítica está", "pedidos de prioridade crítica estão")} em aberto; o mais antigo (nº ${esc(crit[0].n)}, ${esc(crit[0].s)}) há ${diasTxt(crit[0].idade)}.` });
  }
  // backlog (quando dá para calcular) ou volume de abertos: último mês comparado com o anterior
  const comB = meses.filter(x => x.backlog != null);
  if (comB.length >= 2) {
    const [a, b] = comB.slice(-2), v = a.backlog ? (b.backlog - a.backlog) / a.backlog : null;
    if (v != null) fr.push({ nivel: v <= 0 ? "good" : "warn", txt: `O backlog ${v < 0 ? "caiu" : v > 0 ? "subiu" : "ficou estável"}${v ? " " + nf0.format(Math.abs(v) * 100) + "%" : ""} em ${mesLongo(b.m)} em relação a ${MES_NOME[+a.m.slice(5, 7) - 1]} (${a.backlog} → ${b.backlog} pedidos em aberto).` });
  } else if (meses.length >= 2) {
    const ult = meses[meses.length - 1].parcial && meses.length >= 3 ? meses.slice(-3, -1) : meses.slice(-2);
    const [a, b] = ult;
    if (a.k.tot) {
      const v = (b.k.tot - a.k.tot) / a.k.tot;
      fr.push({ nivel: "info", txt: `Em ${mesLongo(b.m)} foram abertos ${plural(b.k.tot, "pedido", "pedidos")}, ${v === 0 ? "o mesmo número de" : nf0.format(Math.abs(v) * 100) + "% " + (v > 0 ? "a mais que em" : "a menos que em")} ${MES_NOME[+a.m.slice(5, 7) - 1]} (${a.k.tot}).` });
    }
  }
  const med = mediaDias(L);
  if (med != null && fr.length < 5) fr.push({ nivel: "info", txt: `Tempo médio de conclusão: ${nf1.format(med)} dias${MELH_INFO.conclusaoReal ? "" : " (data de conclusão estimada)"}.` });
  const ICO = { bad: "✕", warn: "!", good: "✓", info: "i" };
  document.getElementById("melhLeitura").innerHTML = fr.slice(0, 5).map(x => `<li class="${x.nivel}"><span class="ic">${ICO[x.nivel]}</span><span>${x.txt}</span></li>`).join("");
  document.getElementById("melhLeituraInfo").textContent = `gerada a partir dos números · ${S.mSetores.length ? S.mSetores.join(", ") : "todos os setores"}`;
}

// ===================== RELATÓRIO PARA IMPRESSÃO =====================
// Aba "Relatório para impressão" de cada setor: folha pronta para imprimir ou salvar em PDF (A4 deitado).
// Capa com dia, semana (sempre de segunda a sexta) e mês até o dia escolhido, mais observações escritas
// automaticamente a partir dos números; depois uma página por período, no estilo do Power BI da Fundição.
S.relDia = "";
const diaUtil = s => { const w = pd(s).getUTCDay(); return w >= 1 && w <= 5; };
const DIA_LONGO = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const ddmm = s => s.slice(8, 10) + "/" + s.slice(5, 7);
const pct0 = v => v == null ? "—" : nf0.format(v * 100) + "%";
const pts = d => nf1.format(Math.abs(d * 100)) + " p.p.";
const sinalPts = d => (d >= 0 ? "+" : "−") + pts(d);
const juntar = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1];
const corSt = cls => ({ good: "var(--ok)", warn: "var(--at)", bad: "var(--cr)", info: "var(--ok)" })[cls] || "#a3a3a3";
const txtSt = cls => ({ good: "c-ok", warn: "c-at", bad: "c-cr", info: "c-ok" })[cls] || "";
const ST_CURTO = { bad: "Crítico", warn: "Atenção", good: "Normal", info: "Acima" };
const tipoOee = (v, meta) => meta == null || v == null ? "info" : ({ good: "ok", warn: "atencao", bad: "alerta" })[classeOee(v, meta)];
const vazioRel = t => `<div class="rel-vazio">${t}</div>`;
const nomeCurto = n => n.split(" ").slice(0, 2).join(" ");
const somaParReg = r => { let h = 0; for (const c in r.s) if (+c !== 1) h += r.s[c]; return h; };
const topChave = o => Object.keys(o).sort((a, b) => o[b] - o[a])[0];

function diasRel(area) { return [...new Set(REG.filter(daArea(area)).map(r => r.d))].sort(); }
function regsRel(area, i, f, uteis) {
  const ok = daArea(area);
  return REG.filter(r => ok(r) && r.d >= i && r.d <= f && (!uteis || diaUtil(r.d)));
}
// semana = segunda a sexta da semana do dia (até o dia escolhido); mês = do dia 1º até o dia escolhido
function periodosRel(dia) {
  const seg = segunda(dia), sex = addDias(seg, 4), d = pd(dia);
  const mAntFim = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)));
  return { dia: [dia, dia], sem: [seg, dia < sex ? dia : sex], semCheia: [seg, sex], semAnt: [addDias(seg, -7), addDias(seg, -3)],
    mes: [dia.slice(0, 8) + "01", dia], mesAnt: [mAntFim.slice(0, 8) + "01", mAntFim] };
}
// mesma nota da aba Ranking (performance, refugo, paradas do operador e horas)
function rankingRel(prod, todas) {
  const setorDe = g => { const h = {}; g.forEach(r => h[r.a] = (h[r.a] || 0) + r.h); return Object.keys(h).sort((a, b) => h[b] - h[a])[0]; };
  const todos = [...agrupar(prod.filter(r => r.o !== "SEM OPERADOR"), r => r.o)].map(([o, g]) => {
    const k = calc(g); let hp = 0;
    for (const r of g) if (r.s) for (const c of RANK_MOTIVOS_OP) hp += r.s[c] || 0;
    return { o, nome: nomeProprio(o), perf: k.perf || 0, qual: k.qual == null ? 1 : k.qual, h: k.plan, hp, par: k.plan ? hp / k.plan : 0, pecas: k.pecas, setor: setorDe(g) };
  }).filter(x => x.h > 0);
  const maxSetor = {};
  for (const x of todos) maxSetor[x.setor] = Math.max(maxSetor[x.setor] || 0, x.h);
  const lim = v => Math.max(0, Math.min(100, v));
  const entram = todas ? todos : todos.filter(x => x.h >= maxSetor[x.setor] * RANK_MIN_HORAS);
  for (const x of entram)
    x.nota = lim(x.perf / RANK_TETO_PERF * 100) * RANK_PESOS.perf + lim(100 - (1 - x.qual) * 100 * RANK_PTS_POR_PCT) * RANK_PESOS.qual
      + lim(100 - x.par * 100 * RANK_PTS_POR_PCT) * RANK_PESOS.par + lim(x.h / maxSetor[x.setor] * 100) * RANK_PESOS.h;
  return entram.sort((a, b) => b.nota - a.nota || b.h - a.h);
}
function resumoRel(regs, area) {
  const k = calc(regs);
  const run = k.plan * (k.disp || 0), ideal = run * (k.perf || 0), bom = ideal * (k.qual || 0);
  const chave = geral(area) ? (r => r.a) : (r => r.m);
  const par = {}, ocor = {}, parMaq = {}; let hPar = 0;
  for (const r of regs) for (const c in r.s) {
    if (+c === 1) continue;  // almoço não conta como parada
    const h = r.s[c], m = parMaq[chave(r)] || (parMaq[chave(r)] = { h: 0, mot: {} });
    par[c] = (par[c] || 0) + h; ocor[c] = (ocor[c] || 0) + 1; hPar += h; m.h += h; m.mot[c] = (m.mot[c] || 0) + h;
  }
  const soma = f => regs.reduce((a, r) => a + (f(r) ? r.h : 0), 0);
  const prod = regs.filter(produtiva);
  const porMaq = [...agrupar(prod, chave)].map(([n, g]) => ({ n, k: calc(g), meta: geral(area) ? METAS[n] : METAS[area] }))
    .filter(x => x.k.plan > 0).sort((a, b) => (b.k.oee ?? -1) - (a.k.oee ?? -1));
  const porOp = [...agrupar(prod.filter(r => r.o !== "SEM OPERADOR"), r => r.o)].map(([o, g]) => ({ o, nome: nomeProprio(o), k: calc(g) }))
    .filter(x => x.k.plan > 0).sort((a, b) => (b.k.perf || 0) - (a.k.perf || 0));
  const refMaq = {}; for (const r of prod) refMaq[chave(r)] = (refMaq[chave(r)] || 0) + (r.r || 0);
  const retOp = {}; for (const r of regs) if (r.t === "R" || r.t === "S") { const o = retOp[r.o] || (retOp[r.o] = { R: 0, S: 0 }); o[r.t] += r.h; }
  return { regs, prod, k, perdas: { disp: k.plan - run, perf: run - ideal, qual: ideal - bom }, par, ocor, hPar, parMaq, refMaq, retOp,
    hR: soma(r => r.t === "R"), hS: soma(r => r.t === "S"), hTot: soma(() => true), hBranco: soma(emBranco),
    semOp: soma(r => produtiva(r) && r.o === "SEM OPERADOR"),
    dias: [...new Set(regs.map(r => r.d))].sort(), diasProd: new Set(prod.map(r => r.d)).size,
    porMaq, porOp, rank: rankingRel(prod, geral(area)) };
}

// ---------- análise automática (o "analista" do relatório) ----------
function acaoMotivo(c) {
  c = +c;
  if (MOTIVOS_MANUT.has(c)) return "Cobrar a ordem de manutenção e investigar a causa raiz para a falha não voltar.";
  return ({
    15: "Rever a sequência de produção para reduzir trocas e deixar ferramenta e material prontos antes de parar a máquina.",
    3: "Combinar com a engenharia horários fixos para as amostras, fora dos picos de produção.",
    20: "Acompanhar a equipe de perto: atividade improdutiva costuma esconder espera por material, ferramenta ou instrução.",
    21: "Conversar com o operador e registrar o motivo real da parada.",
    25: "Reforçar o padrão de trabalho com o operador (instrução e folha de processo).",
    17: "Preparar a matéria-prima antes, fora do tempo de máquina.",
    13: "Alinhar com o PCP para ter a próxima OP liberada antes de terminar a atual.",
    11: "Alinhar com PCP e compras a reposição da matéria-prima.",
    10: "Rever a escala para cobrir as máquinas que ficaram sem operador.",
    14: "Conferir se a limpeza está dentro do tempo padrão e se pode ser feita na troca de turno.",
    2: "Conferir se o tempo de aquecimento está dentro do padrão.",
    16: "Planejar reuniões e treinamentos em horários de menor impacto na produção.",
  })[c] || "Levantar com o setor a causa e o que pode ser feito para reduzir.";
}
function analiseRel(area, P) {
  const { D, W, WA, M, MA, dia, per } = P, meta = metaOee(area);
  const sec = { res: [], prod: [], perdas: [], maq: [], pessoas: [], qual: [], apont: [] }, prio = [];
  const add = (s, tipo, html) => sec[s].push({ tipo, html });
  const COMP = { disp: "disponibilidade", perf: "performance", qual: "qualidade" };
  const temD = D.prod.length > 0, temW = W.prod.length > 0, temWA = WA.prod.length > 0;
  const nomeSem = `${ddmm(per.sem[0])} a ${ddmm(per.sem[1])}`;
  const maiorMudanca = (A, B) => ["disp", "perf", "qual"].map(c => ({ c, d: (A.k[c] ?? 0) - (B.k[c] ?? 0) })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
  const listaOps = xs => juntar(xs.slice(0, 6).map(x => `${x.nome} (${pct(x.k.perf)})`)) + (xs.length > 6 ? ` e mais ${xs.length - 6}` : "");

  // ---- resultado: dia × mês, semana × semana anterior, mês × mês anterior
  if (!temD) add("res", "atencao", `Não há apontamento de produção em ${br(dia)} (${DIA_LONGO[pd(dia).getUTCDay()]}). Os números da semana e do mês continuam valendo.`);
  else {
    let t = `OEE do dia em <b>${pct(D.k.oee)}</b>`;
    if (meta != null) t += `, ${pts(D.k.oee - meta)} ${D.k.oee >= meta ? "acima" : "abaixo"} da meta de ${pct0(meta)}.`; else t += ".";
    if (M.diasProd > 1 && M.k.oee != null) {
      const d = D.k.oee - M.k.oee;
      t += Math.abs(d) < 0.01 ? ` Ficou em linha com o acumulado do mês (${pct(M.k.oee)}).` : ` Foi ${d > 0 ? "melhor" : "pior"} que o acumulado do mês (${pct(M.k.oee)}) em ${pts(d)}.`;
    }
    // dia abaixo da meta: de onde veio a perda e qual máquina puxou para baixo
    if (meta != null && D.k.oee < meta) {
      const L = D.perdas, c0 = Object.keys(L).sort((a, b) => L[b] - L[a])[0], cd = topChave(D.par);
      t += ` A maior perda do dia foi a ${COMP[c0]}` + (c0 === "disp" && cd ? `: ${hrs(D.hPar)} de parada no setor, principalmente ${nomeMotivo(cd)} (${hrs(D.par[cd])})` : ` (${hrs(L[c0])})`) + ".";
      const pm = D.porMaq.filter(x => x.k.plan >= 1 && x.k.oee != null), pior = pm[pm.length - 1];
      if (pm.length > 1 && pior.meta != null && pior.k.oee < pior.meta) {
        const cm = D.parMaq[pior.n] && topChave(D.parMaq[pior.n].mot);
        t += ` Quem mais puxou para baixo foi a ${pior.n} (${pct(pior.k.oee)})` + (cm ? `, com ${hrs(D.parMaq[pior.n].mot[cm])} de ${nomeMotivo(cm)}` : "") + ".";
      }
    }
    add("res", tipoOee(D.k.oee, meta), t);
  }
  if (temW) {
    let t = `Semana de ${nomeSem}: OEE de <b>${pct(W.k.oee)}</b>`, tipo = tipoOee(W.k.oee, meta);
    if (temWA) {
      const d = W.k.oee - WA.k.oee, mm = maiorMudanca(W, WA);
      t += ` contra ${pct(WA.k.oee)} na semana anterior (${sinalPts(d)}).`;
      if (Math.abs(d) >= 0.01) t += ` O que mais pesou foi a ${COMP[mm.c]}, que ${mm.d > 0 ? "subiu" : "caiu"} ${pts(mm.d)}.`;
      if (d <= -0.03) tipo = "alerta";
    } else t += ". Não há dados da semana anterior para comparar.";
    add("res", tipo, t);
  }
  if (M.prod.length && MA.prod.length) {
    const d = M.k.oee - MA.k.oee, nomeMA = MES_NOME[+per.mesAnt[0].slice(5, 7) - 1];
    add("res", d <= -0.03 ? "alerta" : tipoOee(M.k.oee, meta),
      `No mês, até ${ddmm(dia)}: OEE de <b>${pct(M.k.oee)}</b> contra ${pct(MA.k.oee)} em ${nomeMA} (${sinalPts(d)})` +
      (meta == null ? "." : M.k.oee >= meta ? ". O mês está acima da meta." : `. Para chegar à meta de ${pct0(meta)} faltam ${pts(meta - M.k.oee)}.`));
  }

  // ---- produção: o dia contra a média diária do restante do mês, com as causas prováveis de uma queda
  const outros = M.regs.filter(r => r.d !== dia), diasOut = new Set(outros.filter(produtiva).map(r => r.d)).size;
  // dia de hoje ainda em andamento: a quantidade só pode ser comparada com a média no fim do turno
  const g = dataGerado(), hoje = g && `${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, "0")}-${String(g.getDate()).padStart(2, "0")}`;
  if (temD && hoje === dia) add("prod", "info", `O dia ainda está em andamento (dados das ${String(g.getHours()).padStart(2, "0")}:${String(g.getMinutes()).padStart(2, "0")}). Até agora foram ${nf0.format(D.k.pecas)} peças. A comparação com a média do mês só vale no fim do turno.`);
  else if (temD && diasOut >= 2) {
    const kO = calc(outros), mP = kO.pecas / diasOut, mH = kO.plan / diasOut, mPar = outros.reduce((a, r) => a + somaParReg(r), 0) / diasOut;
    const v = mP ? D.k.pecas / mP - 1 : 0;
    if (v <= -0.15) {
      const causas = [];
      if (D.k.plan < mH * 0.85) causas.push(`menos horas de máquina apontadas (${hrs(D.k.plan)} contra ${hrs(mH)} num dia normal, ou seja, menos máquinas ou pessoas trabalhando)`);
      if (D.hPar > mPar * 1.25 && D.hPar - mPar >= 0.5) { const c = topChave(D.par); causas.push(`mais tempo parado (${hrs(D.hPar)} contra ${hrs(mPar)} em média${c ? `, principalmente ${nomeMotivo(c)} com ${hrs(D.par[c])}` : ""})`); }
      if (kO.perf != null && D.k.perf != null && D.k.perf < kO.perf - 0.05) causas.push(`ritmo mais lento (performance de ${pct(D.k.perf)} contra ${pct(kO.perf)} no restante do mês)`);
      add("prod", "alerta", `<b>Queda na produção:</b> ${nf0.format(D.k.pecas)} peças no dia, ${nf0.format(-v * 100)}% abaixo da média diária do mês (${nf0.format(mP)} peças). ` +
        (causas.length ? `Causas prováveis: ${juntar(causas)}.`
          : `Horas, paradas e ritmo ficaram perto do normal, então a diferença vem do mix de peças: itens de ciclo mais longo rendem menos unidades por hora. Para comparar dias, o OEE e a performance são mais justos que a quantidade.`));
    } else if (v >= 0.15) add("prod", "ok", `Produção forte: ${nf0.format(D.k.pecas)} peças no dia, ${nf0.format(v * 100)}% acima da média diária do mês (${nf0.format(mP)} peças).` +
      (kO.perf != null && D.k.perf > kO.perf + 0.03 ? " O ritmo também ficou acima do normal." : ""));
    else add("prod", "info", `${nf0.format(D.k.pecas)} peças no dia, dentro da média diária do mês (${nf0.format(mP)} peças, diferença de ${v >= 0 ? "+" : "−"}${nf0.format(Math.abs(v) * 100)}%).`);
  }
  if (temW && temWA && W.diasProd && WA.diasProd) {
    const a = W.k.pecas / W.diasProd, b = WA.k.pecas / WA.diasProd, v = a / b - 1;
    add("prod", v <= -0.1 ? "atencao" : v >= 0.1 ? "ok" : "info", `Na semana, média de ${nf0.format(a)} peças por dia, ${Math.abs(v) < 0.02 ? "praticamente igual à" : `${nf0.format(Math.abs(v) * 100)}% ${v > 0 ? "acima" : "abaixo"} da`} semana anterior (${nf0.format(b)} por dia).`);
  }

  // ---- perdas e paradas (semana; sem semana, o mês)
  const B = temW ? W : M, quando = temW ? "na semana" : "no mês", Quando = temW ? "Na semana" : "No mês";
  if (B.prod.length) {
    const L = B.perdas, tot = L.disp + L.perf + L.qual, ord = Object.keys(L).sort((a, b) => L[b] - L[a]);
    const expl = { disp: "tempo de máquina parada", perf: "máquina rodando abaixo do tempo orçado", qual: "peças refugadas" };
    if (tot > 0.05) add("perdas", "info", `${Quando}, o OEE perdeu o equivalente a ${hrs(tot)} das ${hrs(B.k.plan)} planejadas. A maior perda foi a ${COMP[ord[0]]} (${hrs(L[ord[0]])}, ${expl[ord[0]]}), seguida da ${COMP[ord[1]]} (${hrs(L[ord[1]])}).`);
    const c = topChave(B.par);
    if (c) {
      const h = B.par[c], share = h / B.hPar;
      const maqs = Object.entries(B.parMaq).map(([n, x]) => ({ n, h: x.mot[c] || 0 })).filter(x => x.h > 0).sort((a, b) => b.h - a.h);
      let t = `Principal parada ${quando}: <b>${nomeMotivo(c)}</b>, ${hrs(h)} (${pct0(share)} do tempo parado, ${B.ocor[c]} ocorrência${B.ocor[c] > 1 ? "s" : ""})`;
      if (maqs.length === 1) t += `, toda na ${maqs[0].n}`;
      else if (maqs[0] && maqs[0].h / h >= 0.4) t += `, concentrada na ${maqs[0].n} (${hrs(maqs[0].h)})`;
      add("perdas", share >= 0.3 ? "alerta" : "atencao", t + ". " + acaoMotivo(c));
      prio.push({ peso: h, txt: `Reduzir as paradas por ${nomeMotivo(c)}${maqs[0] && maqs[0].h / h >= 0.4 ? ` na ${maqs[0].n}` : ""} (${hrs(h)} ${quando}). ${acaoMotivo(c)}` });
      const c2 = Object.keys(B.par).sort((a, b) => B.par[b] - B.par[a])[1];
      if (c2 && B.par[c2] >= 0.5) add("perdas", "info", `Em segundo lugar vem ${nomeMotivo(c2)}, com ${hrs(B.par[c2])} (${pct0(B.par[c2] / B.hPar)}).`);
      const hMan = [...MOTIVOS_MANUT].reduce((a, m) => a + (B.par[m] || 0), 0);
      if (hMan >= 1 && !MOTIVOS_MANUT.has(+c)) add("perdas", "atencao", `Paradas de manutenção (máquina, ferramenta, forno, robô, regulagem e utilidades) somaram ${hrs(hMan)} ${quando}.`);
    }
    if (temW && temWA && W.dias.length && WA.dias.length) {
      const a = W.hPar / W.dias.length, b = WA.hPar / WA.dias.length, v = b ? a / b - 1 : 0;
      if (b && Math.abs(v) >= 0.2 && Math.abs(a - b) >= 0.5) {
        let t = `O tempo parado por dia ${v > 0 ? "subiu" : "caiu"} ${nf0.format(Math.abs(v) * 100)}% em relação à semana anterior (${hrs(a)} contra ${hrs(b)} por dia).`;
        if (v > 0) {
          const alta = Object.keys(W.par).map(m => ({ m, d: W.par[m] / W.dias.length - (WA.par[m] || 0) / WA.dias.length })).sort((x, y) => y.d - x.d)[0];
          if (alta && alta.d > 0.25) t += ` A maior alta foi em ${nomeMotivo(alta.m)} (+${hrs(alta.d)} por dia).`;
        }
        add("perdas", v > 0 ? "alerta" : "ok", t);
      }
    }
  }

  // ---- máquinas
  if (B.porMaq.length > 1) {
    const minH = Math.max(1, Math.max(...B.porMaq.map(x => x.k.plan)) * 0.15);
    const cands = B.porMaq.filter(x => x.k.plan >= minH && x.k.oee != null);
    if (cands.length >= 2) {
      const pior = cands[cands.length - 1], melhor = cands[0];
      const fraco = ["disp", "perf", "qual"].sort((a, b) => (pior.k[a] ?? 1) - (pior.k[b] ?? 1))[0];
      const cm = B.parMaq[pior.n] && topChave(B.parMaq[pior.n].mot);
      let t = `${pior.n} teve o pior OEE ${quando} (${pct(pior.k.oee)} em ${hrs(pior.k.plan)}), puxado pela ${COMP[fraco]} (${pct(pior.k[fraco])})`;
      if (fraco === "disp" && cm) t += `; a parada que mais pesou foi ${nomeMotivo(cm)} (${hrs(B.parMaq[pior.n].mot[cm])})`;
      t += `. Melhor resultado: ${melhor.n}, com ${pct(melhor.k.oee)}.`;
      const tp = tipoOee(pior.k.oee, pior.meta);
      add("maq", tp, t);
      if (tp === "alerta") prio.push({ peso: (pior.meta - pior.k.oee) * pior.k.plan, txt: `Acompanhar a ${pior.n}: OEE de ${pct(pior.k.oee)} ${quando}, com a ${COMP[fraco]} como ponto fraco.` });
      const acima = cands.filter(x => x.meta != null && x.k.oee >= x.meta);
      if (meta != null || geral(area)) add("maq", "info", `${acima.length} de ${cands.length} ${geral(area) ? "áreas" : "máquinas"} ficaram na meta ou acima ${quando}.`);
    }
    if (temW && temWA) {
      const ant = new Map(WA.porMaq.map(x => [x.n, x]));
      const quedas = W.porMaq.filter(x => x.k.plan >= 2 && ant.get(x.n) && ant.get(x.n).k.plan >= 2 && x.k.oee != null)
        .map(x => ({ n: x.n, a: x.k.oee, b: ant.get(x.n).k.oee })).filter(x => x.b - x.a >= 0.1).sort((x, y) => (y.b - y.a) - (x.b - x.a));
      if (quedas.length) add("maq", "atencao", `Maior queda contra a semana anterior: ${juntar(quedas.slice(0, 3).map(x => `${x.n} (de ${pct(x.b)} para ${pct(x.a)})`))}.`);
    }
  }

  // ---- operadores
  const ops = B.porOp.filter(x => x.k.plan >= 1);
  if (ops.length) {
    const crit = ops.filter(x => x.k.perf < 0.8).reverse(), aten = ops.filter(x => x.k.perf >= 0.8 && x.k.perf < 0.95).reverse();
    const bateram = ops.filter(x => x.k.perf >= META_PERF - 1e-4).length;
    add("pessoas", bateram ? "ok" : "atencao", bateram
      ? `${bateram} de ${ops.length} operadores bateram a meta de performance (100%) ${quando}. Destaque para ${ops[0].nome}, com ${pct(ops[0].k.perf)}.`
      : `Nenhum operador bateu a meta de performance (100%) ${quando}. O melhor foi ${ops[0].nome}, com ${pct(ops[0].k.perf)}.`);
    if (crit.length) {
      add("pessoas", "alerta", `Performance crítica (abaixo de 80%): ${listaOps(crit)}. Antes de cobrar ritmo, vale conferir se o problema foi a peça, a máquina ou o método.`);
      prio.push({ peso: crit.reduce((a, x) => a + (1 - x.k.perf) * x.k.plan, 0), txt: `Conversar com ${juntar(crit.slice(0, 3).map(x => x.nome.split(" ")[0]))}${crit.length > 3 ? " e outros" : ""} sobre a performance abaixo de 80% e o que atrapalhou o ritmo.` });
    }
    if (aten.length) add("pessoas", "atencao", `Em atenção (80% a 95%): ${listaOps(aten)}.`);
    if (B.rank.length) add("pessoas", "info", `Líder do ranking ${quando}: ${B.rank[0].nome}, com ${nf0.format(B.rank[0].nota)} pontos.`);
    if (temW && temWA) {
      const ant = new Map(WA.porOp.map(x => [x.o, x]));
      const caiu = W.porOp.filter(x => x.k.plan >= 2 && ant.get(x.o) && ant.get(x.o).k.plan >= 2)
        .map(x => ({ nome: x.nome, a: x.k.perf, b: ant.get(x.o).k.perf })).filter(x => x.b - x.a >= 0.1).sort((x, y) => (y.b - y.a) - (x.b - x.a));
      if (caiu.length) add("pessoas", "atencao", `Queda de performance contra a semana anterior: ${juntar(caiu.slice(0, 3).map(x => `${x.nome} (de ${pct(x.b)} para ${pct(x.a)})`))}.`);
    }
  }

  // ---- qualidade, retrabalho e sem processo
  if (B.k.qual != null) {
    const rf = 1 - B.k.qual;
    if (rf > LIMITE_REFUGO) {
      const m = topChave(B.refMaq);
      add("qual", "alerta", `Refugo de ${pct(rf)} ${quando}, acima do limite de 3% (${nf0.format(B.k.ref)} peças).` + (m && B.refMaq[m] ? ` A ${m} concentra ${nf0.format(B.refMaq[m])} peças refugadas.` : ""));
      prio.push({ peso: B.perdas.qual, txt: `Atacar o refugo (${pct(rf)} ${quando})${m && B.refMaq[m] ? `, começando pela ${m}` : ""}.` });
    } else add("qual", "ok", `Refugo de ${pct(rf)} ${quando} (${nf0.format(B.k.ref)} peças), dentro do limite de 3%.`);
  }
  const hRS = B.hR + B.hS;
  if (hRS > 0) {
    const share = B.hTot ? hRS / B.hTot : 0;
    const top = Object.entries(B.retOp).map(([o, x]) => ({ o, h: x.R + x.S })).sort((a, b) => b.h - a.h)[0];
    let t = `Retrabalho e sem processo: ${hrs(hRS)} ${quando} (${pct(share)} das horas apontadas: ${hrs(B.hR)} de retrabalho e ${hrs(B.hS)} sem processo). Quem mais apontou foi ${nomeProprio(top.o)} (${hrs(top.h)}).`;
    if (temW && temWA && WA.dias.length && W.dias.length) {
      const a = hRS / W.dias.length, b = (WA.hR + WA.hS) / WA.dias.length;
      if (b > 0 && Math.abs(a / b - 1) >= 0.25) t += ` Por dia, ${a > b ? "subiu" : "caiu"} de ${hrs(b)} para ${hrs(a)} em relação à semana anterior.`;
      else if (!b) t += " Na semana anterior não houve esse tipo de apontamento.";
    }
    add("qual", share >= 0.1 ? "alerta" : share >= 0.04 ? "atencao" : "info", t);
    if (share >= 0.06) prio.push({ peso: hRS, txt: `Entender a origem do retrabalho e do sem processo (${hrs(hRS)} ${quando}): qual peça, qual defeito e de qual etapa veio.` });
  } else add("qual", "ok", `Sem retrabalho e sem "sem processo" apontados ${quando}.`);

  // ---- apontamentos
  if (temW || W.regs.length) {
    const faltam = [];
    for (let d = per.sem[0]; d <= per.sem[1]; d = addDias(d, 1)) if (!W.dias.includes(d)) faltam.push(`${DIA_LONGO[pd(d).getUTCDay()].split("-")[0]} ${ddmm(d)}`);
    if (faltam.length) add("apont", "atencao", `Sem apontamento em ${juntar(faltam)}. Confira se o setor não trabalhou ou se a planilha está atrasada.`);
    else add("apont", "ok", "Todos os dias úteis da semana têm apontamento.");
  }
  if (B.hBranco >= 1) add("apont", "atencao", `${hrs(B.hBranco)} ${quando} em linhas sem produto e sem peças (ex.: falta de operador ou de OP o dia todo). Essas horas ficam fora do OEE; se a máquina estava disponível, o OEE real é menor.`);
  if (B.semOp >= 0.5) add("apont", "atencao", `${hrs(B.semOp)} de produção apontadas como SEM OPERADOR ${quando}. Sem o nome, essas horas não entram na performance nem no ranking de ninguém.`);

  prio.sort((a, b) => b.peso - a.peso);
  while (prio.length > 1 && prio[prio.length - 1].peso < 1.5) prio.pop();  // não sugere prioridade para perdas pequenas
  const limpa = s => s.replace(/p\.p\.\./g, "p.p.");  // "3,0 p.p." no fim da frase não ganha outro ponto
  for (const k in sec) sec[k].forEach(x => x.html = limpa(x.html));
  return { sec, prio: prio.slice(0, 4).map(p => limpa(p.txt)) };
}

// ---------- peças visuais da folha ----------
let MARCA_REL = null;
function marcaRel() {
  if (MARCA_REL == null) {
    const s = document.querySelector(".brand .logo");
    if (!s) return MARCA_REL = "";
    const c = s.cloneNode(true); c.setAttribute("class", "rel-marca"); MARCA_REL = c.outerHTML;
  }
  return MARCA_REL;
}
function cabRel(area, tipo, valor) {
  return `<header class="rel-cab">${marcaRel()}<h2 class="rel-tit">Produção <strong>${esc(nomeArea(area))}</strong></h2>
    <div class="rel-per"><small>${tipo}</small><b>${valor}</b></div></header>`;
}
// medidor em meio círculo (0 a 120%), com o risco da meta
function gaugeRel(v, alvo, cls) {
  const ang = f => Math.PI * Math.max(0, Math.min(f / 1.2, 1));
  const pt = (a, r) => (60 - r * Math.cos(a)).toFixed(1) + " " + (58 - r * Math.sin(a)).toFixed(1);
  return `<svg class="rel-gauge" viewBox="0 0 120 64" aria-hidden="true">
    <path d="M14 58A46 46 0 0 1 106 58" fill="none" stroke="#e4e4e4" stroke-width="15"/>
    ${v ? `<path d="M14 58A46 46 0 0 1 ${pt(ang(v), 46)}" fill="none" stroke="${corSt(cls)}" stroke-width="15"/>` : ""}
    ${alvo != null ? `<path d="M${pt(ang(alvo), 35)}L${pt(ang(alvo), 57)}" stroke="#1b1b1b" stroke-width="2.2"/>` : ""}
  </svg>`;
}
function kpisRel(R, meta) {
  const k = R.k, cO = meta != null ? classeOee(k.oee, meta) : "none", cP = k.perf == null ? "none" : statusPerf(k.perf).cls;
  const kpi = (lbl, val, sub, extra = "") => `<div class="rel-kpi"><div><span>${lbl}</span><b>${val}</b><small>${sub}</small></div>${extra}</div>`;
  return `<div class="rel-kpis">
    ${kpi("OEE", pct(k.oee), meta != null ? "meta " + pct0(meta) : "&nbsp;", gaugeRel(k.oee, meta, cO))}
    ${kpi("Performance", pct(k.perf), "meta 100%", gaugeRel(k.perf, META_PERF, cP))}
    ${kpi("Qualidade", pct(k.qual), `${nf0.format(k.ref)} peças refugadas`)}
    ${kpi("Disponibilidade", pct(k.disp), `${hrs(k.plan)} planejadas`)}
    ${kpi("Peças feitas", nf0.format(k.pecas), R.diasProd > 1 ? `${nf0.format(k.pecas / R.diasProd)} por dia` : "&nbsp;")}
    ${kpi("Tempo parado", hrs(R.hPar), R.hTot ? `${pct(R.hPar / R.hTot)} das horas apontadas` : "&nbsp;")}
  </div>`;
}
// barras em coluna com o valor em cima e a meta tracejada (como no Power BI)
function barrasRel(itens) {
  if (!itens.length) return vazioRel("Sem apontamentos de produção.");
  const max = Math.max(...itens.map(x => Math.max(x.v || 0, x.meta || 0))) * 1.12 || 1, denso = itens.length > 12;
  const fmt = v => v == null ? "—" : (denso ? nf0 : nf1).format(v * 100) + "%";
  return `<div class="rel-barras${denso ? " denso" : ""}">${itens.map(x => `<div class="rb"><div class="rb-area">
      ${x.meta != null ? `<span class="rb-meta" style="bottom:${(x.meta / max * 100).toFixed(1)}%"></span>` : ""}
      <span class="rb-col" style="height:${((x.v || 0) / max * 100).toFixed(1)}%;background:${x.c}"><b>${fmt(x.v)}</b></span></div>
      <span class="rb-n" title="${esc(x.n)}">${esc(x.n)}</span></div>`).join("")}</div>`;
}
function legRel(oee) {
  const f = nf0.format(FAIXA_ATENCAO_OEE * 100);
  const itens = oee ? [["var(--ok)", "Na meta ou acima"], ["var(--at)", `Até ${f} p.p. abaixo`], ["var(--cr)", `Mais de ${f} p.p. abaixo`]]
    : [["var(--ok)", "95% ou mais"], ["var(--at)", "80% a 95%"], ["var(--cr)", "Abaixo de 80%"]];
  return `<div class="rel-leg">${itens.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join("")}<span><i class="tr"></i>Meta</span></div>`;
}
function matrizRel(R, area) {
  const lista = R.prod.filter(r => r.o !== "SEM OPERADOR");
  if (!lista.length) return vazioRel("Sem apontamentos de produção.");
  const chave = geral(area) ? (r => r.a) : (r => r.m), cmp = (a, b) => a.localeCompare(b, "pt-BR");
  const ops = [...new Set(lista.map(r => r.o))].sort(cmp), maqs = [...new Set(lista.map(chave))].sort(cmp);
  const idx = agrupar(lista, r => r.o + "|" + chave(r)), metaDe = m => geral(area) ? METAS[m] : METAS[area];
  let h = `<div class="rel-tw"><table class="rel-tab"><thead><tr><th>Operador</th>${maqs.map(m => `<th class="c">${esc(m)}</th>`).join("")}<th class="c">Geral</th></tr></thead><tbody>`;
  for (const o of ops) {
    h += `<tr><td>${esc(nomeCurto(nomeProprio(o)))}</td>` + maqs.map(m => {
      const g = idx.get(o + "|" + m); if (!g) return `<td></td>`;
      const k = calc(g); return `<td class="c ${txtSt(classeOee(k.oee, metaDe(m)))}">${pct(k.oee)}</td>`;
    }).join("");
    const kt = calc(lista.filter(r => r.o === o));
    h += `<td class="c"><b>${pct(kt.oee)}</b></td></tr>`;
  }
  return h + "</tbody></table></div>";
}
function tabPerfRel(R) {
  if (!R.porOp.length) return vazioRel("Sem apontamentos de produção.");
  const dif = p => p == null ? "—" : (p - META_PERF >= 0 ? "+" : "−") + nf1.format(Math.abs(p - META_PERF) * 100);
  const st = p => { if (p == null) return "—"; const s = statusPerf(p); return `${ST_CURTO[s.cls]}<i class="dt" style="background:${corSt(s.cls)}"></i>`; };
  const linha = (nome, k, tag = "td") => `<tr><${tag}>${nome}</${tag}><${tag}>${hrs(k.plan)}</${tag}><${tag}>${nf0.format(k.pecas)}</${tag}>
    <${tag} class="${k.perf == null ? "" : txtSt(statusPerf(k.perf).cls)}">${pct(k.perf)}</${tag}><${tag}>${dif(k.perf)}</${tag}><${tag} class="c">${st(k.perf)}</${tag}></tr>`;
  return `<div class="rel-tw"><table class="rel-tab"><thead><tr><th>Operador</th><th>Horas</th><th>Peças</th><th>Perf.</th><th>Dif. p/ meta (p.p.)</th><th class="c">Status</th></tr></thead>
    <tbody>${R.porOp.map(x => linha(esc(x.nome), x.k)).join("")}</tbody><tfoot>${linha("Total", R.k)}</tfoot></table></div>`;
}
function boxParadasRel(R) {
  const ord = Object.keys(R.par).sort((a, b) => R.par[b] - R.par[a]);
  if (!ord.length) return vazioRel("Nenhuma parada apontada (o almoço não conta).");
  const nOc = Object.values(R.ocor).reduce((a, b) => a + b, 0), top = ord.slice(0, 7), max = R.par[top[0]];
  let h = `<div class="rel-mini"><div><span>Tempo parado</span><b>${hrs(R.hPar)}</b></div><div><span>Das horas apontadas</span><b>${pct(R.hTot ? R.hPar / R.hTot : null)}</b></div>
    <div><span>Ocorrências</span><b>${nf0.format(nOc)}</b></div></div><div class="rel-hb">` +
    top.map((c, i) => `<span class="t">${esc(nomeMotivo(c))}</span><i class="${i === 0 ? "dest" : ""}" style="width:${(R.par[c] / max * 100).toFixed(1)}%"></i>
      <span class="v">${hrs(R.par[c])} <small>${pct0(R.par[c] / R.hPar)}</small></span>`).join("") + `</div>`;
  const maqs = Object.entries(R.parMaq).sort((a, b) => b[1].h - a[1].h).slice(0, 4);
  if (maqs.length) {
    const mx = maqs[0][1].h;
    h += `<div class="rel-sep">Onde mais parou</div><div class="rel-hb">` + maqs.map(([n, x]) => { const c = topChave(x.mot);
      return `<span class="t" title="${esc(nomeMotivo(c))}">${esc(n)} <small style="color:var(--p-mut)">· ${esc(nomeMotivo(c))}</small></span><i style="width:${(x.h / mx * 100).toFixed(1)}%"></i><span class="v">${hrs(x.h)}</span>`; }).join("") + `</div>`;
  }
  return h;
}
function boxRetRel(R) {
  const ops = Object.entries(R.retOp).map(([o, x]) => ({ nome: nomeCurto(nomeProprio(o)), R: x.R, S: x.S, t: x.R + x.S })).sort((a, b) => b.t - a.t);
  let h = `<div class="rel-mini"><div><span>Retrabalho</span><b>${hrs(R.hR)}</b></div><div><span>Sem processo</span><b>${hrs(R.hS)}</b></div>
    <div><span>Das horas apontadas</span><b>${pct(R.hTot ? (R.hR + R.hS) / R.hTot : null)}</b></div></div>`;
  if (!ops.length) return h + vazioRel("Nenhum apontamento de retrabalho ou sem processo.");
  h += `<table class="rel-tab"><thead><tr><th>Operador</th><th>Retrabalho</th><th>Sem processo</th><th>Total</th></tr></thead><tbody>` +
    ops.slice(0, 7).map(x => `<tr><td>${esc(x.nome)}</td><td>${x.R ? hrs(x.R) : "—"}</td><td>${x.S ? hrs(x.S) : "—"}</td><td><b>${hrs(x.t)}</b></td></tr>`).join("") + `</tbody></table>`;
  if (ops.length > 7) h += `<div class="rel-vazio">+ ${ops.length - 7} operador${ops.length - 7 > 1 ? "es" : ""} com menos horas.</div>`;
  return h;
}
function boxRankRel(R) {
  if (!R.rank.length) return vazioRel("Sem apontamentos de produção.");
  const n = 10;
  let h = `<table class="rel-tab"><thead><tr><th>Operador</th><th>Perf.</th><th>Refugo</th><th>Paradas dele</th><th>Nota</th></tr></thead><tbody>` +
    R.rank.slice(0, n).map((x, i) => `<tr class="${i < 3 ? "destaque" : ""}"><td>${i + 1}º ${esc(nomeCurto(x.nome))}</td><td class="${txtSt(statusPerf(x.perf).cls)}">${pct(x.perf)}</td>
      <td>${pct(1 - x.qual)}</td><td>${hrs(x.hp)}</td><td><b>${nf0.format(x.nota)}</b></td></tr>`).join("") + `</tbody></table>`;
  if (R.rank.length > n) h += `<div class="rel-vazio">+ ${R.rank.length - n} no ranking completo (aba Ranking de operadores).</div>`;
  return h;
}
function paginaRel(area, tipo, valor, sub, R) {
  const meta = metaOee(area), porArea = geral(area);
  const barMaq = R.porMaq.map(x => ({ n: x.n, v: x.k.oee, meta: x.meta, c: x.meta != null ? corSt(classeOee(x.k.oee, x.meta)) : "#7f7f7f" }));
  const barOp = R.porOp.map(x => ({ n: nomeCurto(x.nome), v: x.k.perf, meta: META_PERF, c: corSt(statusPerf(x.k.perf || 0).cls) }));
  return `<article class="rel-pag">
    ${cabRel(area, tipo, valor)}
    <p class="rel-sub">${sub}</p>
    ${R.regs.length ? `${kpisRel(R, meta)}
    <div class="rel-g2">
      <div class="rel-box"><h4>OEE por ${porArea ? "área" : "máquina"}</h4>${barrasRel(barMaq)}${barMaq.length ? legRel(true) : ""}</div>
      <div class="rel-box"><h4>Performance por operador</h4>${barrasRel(barOp)}${barOp.length ? legRel(false) : ""}</div>
    </div>
    <div class="rel-g2">
      <div class="rel-box"><h4>OEE por operador × ${porArea ? "área" : "máquina"}</h4>${matrizRel(R, area)}</div>
      <div class="rel-box"><h4>Performance dos operadores<small>meta 100%</small></h4>${tabPerfRel(R)}</div>
    </div>` : vazioRel("Nenhum apontamento neste período.")}
  </article>
  ${R.regs.length ? `<article class="rel-pag">
    ${cabRel(area, tipo, valor)}
    <p class="rel-sub">${sub} · paradas, retrabalho e ranking</p>
    <div class="rel-g3">
      <div class="rel-box"><h4>Paradas<small>sem almoço</small></h4>${boxParadasRel(R)}</div>
      <div class="rel-box"><h4>Retrabalho e sem processo</h4>${boxRetRel(R)}</div>
      <div class="rel-box"><h4>Ranking de operadores<small>nota de 0 a 100</small></h4>${boxRankRel(R)}</div>
    </div>
  </article>` : ""}`;
}
function tabResumoRel(P, meta) {
  const cols = [[P.D, "Dia", br(P.dia)], [P.W, "Semana", `${ddmm(P.per.sem[0])} a ${ddmm(P.per.sem[1])}`], [P.WA, "Semana anterior", `${ddmm(P.per.semAnt[0])} a ${ddmm(P.per.semAnt[1])}`],
    [P.M, "Mês", `${ddmm(P.per.mes[0])} a ${ddmm(P.per.mes[1])}`], [P.MA, "Mês anterior", MES_NOME[+P.per.mesAnt[0].slice(5, 7) - 1]]];
  const linhas = [
    ["OEE", R => R.k.oee, pct, v => meta != null ? txtSt(classeOee(v, meta)) : "", "pp"],
    ["Disponibilidade", R => R.k.disp, pct, null, "pp"],
    ["Performance", R => R.k.perf, pct, v => txtSt(statusPerf(v).cls), "pp"],
    ["Qualidade", R => R.k.qual, pct, null, "pp"],
    ["Peças produzidas", R => R.k.pecas, v => nf0.format(v)],
    ["Peças por dia", R => R.diasProd ? R.k.pecas / R.diasProd : null, v => nf0.format(v), null, "rel"],
    ["Refugo", R => R.k.qual == null ? null : 1 - R.k.qual, pct, v => v > LIMITE_REFUGO ? "c-cr" : ""],
    ["Horas planejadas", R => R.k.plan, hrs],
    ["Tempo parado (sem almoço)", R => R.hPar, hrs],
    ["Retrabalho", R => R.hR, hrs],
    ["Sem processo", R => R.hS, hrs],
    ["Dias com apontamento", R => R.dias.length, v => nf0.format(v)],
  ];
  const varia = (a, b, tipo) => {
    if (!tipo || a == null || b == null || (tipo === "rel" && !b)) return "";
    const d = tipo === "pp" ? a - b : a / b - 1;
    if (Math.abs(d) < 0.001) return `<span class="var" style="color:var(--p-mut)">= anterior</span>`;
    return `<span class="var ${d > 0 ? "c-ok" : "c-cr"}">${d > 0 ? "▲" : "▼"} ${tipo === "pp" ? pts(d) : nf0.format(Math.abs(d) * 100) + "%"}</span>`;
  };
  let h = `<div class="rel-tw"><table class="rel-tab"><thead><tr><th>Indicador</th>${cols.map(([, n, s]) => `<th>${n}<span class="sub">${s}</span></th>`).join("")}</tr></thead><tbody>`;
  for (const [nome, fn, fmt, cls, tipo] of linhas) {
    const vals = cols.map(([R]) => R.regs.length ? fn(R) : null);
    h += `<tr><td>${nome}</td>` + vals.map((v, i) => `<td class="${v != null && cls ? cls(v) : ""}">${v == null ? "—" : fmt(v)}${i === 1 ? varia(v, vals[2], tipo) : i === 3 ? varia(v, vals[4], tipo) : ""}</td>`).join("") + `</tr>`;
  }
  return h + `</tbody></table></div>`;
}
function capaRel(area, P, obs) {
  const meta = metaOee(area), { per, dia } = P;
  const tri = [[P.D, "Dia", br(dia)], [P.W, "Semana (segunda a sexta)", `${ddmm(per.sem[0])} a ${ddmm(per.sem[1])}`], [P.M, "Mês", `${MES_NOME[+dia.slice(5, 7) - 1]}, até ${ddmm(dia)}`]]
    .map(([R, n, s]) => `<div class="rel-box">${gaugeRel(R.k.oee, meta, meta != null ? classeOee(R.k.oee, meta) : "none")}
      <div class="q"><span>OEE · ${n}</span><b>${pct(R.k.oee)}</b><small>${s}${meta != null ? ` · meta ${pct0(meta)}` : ""}<br>
      Perf. ${pct(R.k.perf)} · Disp. ${pct(R.k.disp)} · Qual. ${pct(R.k.qual)}<br>${nf0.format(R.k.pecas)} peças</small></div></div>`).join("");
  const TIT = { res: "Resultado", prod: "Produção", perdas: "Perdas e paradas", maq: geral(area) ? "Áreas" : "Máquinas", pessoas: "Operadores", qual: "Qualidade e retrabalho", apont: "Apontamentos" };
  const blocos = Object.keys(TIT).filter(k => obs.sec[k].length).map(k => `<section><h5>${TIT[k]}</h5><ul>${obs.sec[k].map(x => `<li class="${x.tipo}">${x.html}</li>`).join("")}</ul></section>`).join("");
  return `<article class="rel-pag">
    ${cabRel(area, "Relatório do dia", br(dia))}
    <p class="rel-sub">${DIA_LONGO[pd(dia).getUTCDay()][0].toUpperCase() + DIA_LONGO[pd(dia).getUTCDay()].slice(1)} · semana de segunda a sexta (sábado e domingo não entram) · mês do dia 1º até ${ddmm(dia)} · dados atualizados em ${esc(DADOS.gerado || "—")}</p>
    <div class="rel-tri">${tri}</div>
    <div class="rel-box"><h4>Dia, semana e mês<small>▲▼ comparação com o período anterior</small></h4>${tabResumoRel(P, meta)}</div>
    ${obs.prio.length ? `<div class="rel-box"><h4>Prioridades sugeridas<small>da análise automática, pela quantidade de horas em jogo</small></h4><ol class="rel-prio">${obs.prio.map(t => `<li>${t}</li>`).join("")}</ol></div>` : ""}
  </article>
  <article class="rel-pag">
    ${cabRel(area, "Relatório do dia", br(dia))}
    <div class="rel-box"><h4>Observações da análise</h4>
      <p class="rel-nota">Escritas automaticamente a partir dos apontamentos: o dia comparado com o mês, a semana com a semana anterior e o mês com o mês anterior. Verde: bom resultado · amarelo: atenção · vermelho: precisa de ação.</p>
      <div class="rel-obs">${blocos}</div>
    </div>
    <div class="rel-box"><h4>Comentários do supervisor</h4><div class="rel-coment" id="relComent" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Comentários do supervisor" data-ph="Escreva aqui o que a análise automática não sabe: causas, combinados com a equipe, ações tomadas. Fica salvo neste aparelho e sai na impressão."></div></div>
  </article>`;
}
function renderRelatorio() {
  const area = S.area, dias = diasRel(area);
  if (!S.relDia) S.relDia = dias[dias.length - 1] || DATA_MAX;
  const dia = S.relDia, per = periodosRel(dia);
  const R = (p, uteis) => resumoRel(regsRel(area, p[0], p[1], uteis), area);
  const P = { dia, per, D: R(per.dia), W: R(per.sem, true), WA: R(per.semAnt, true), M: R(per.mes), MA: R(per.mesAnt) };
  const inp = document.getElementById("relDia");
  inp.value = dia; inp.min = dias[0] || ""; inp.max = DATA_MAX;
  document.getElementById("relAnt").disabled = !dias.some(d => d < dia);
  document.getElementById("relProx").disabled = !dias.some(d => d > dia);
  document.getElementById("relInfo").textContent = `${DIA_LONGO[pd(dia).getUTCDay()]} · ` +
    (P.D.regs.length ? `${nf0.format(P.D.regs.length)} apontamento${P.D.regs.length === 1 ? "" : "s"} no dia` : "sem apontamentos neste dia");
  document.getElementById("subtitulo").textContent = `Relatório de ${br(dia)} · semana de ${br(per.sem[0])} a ${br(per.sem[1])} (segunda a sexta) · mês até ${ddmm(dia)}`;
  const nomeMes = MES_NOME[+dia.slice(5, 7) - 1];
  const subSem = `Segunda ${ddmm(per.semCheia[0])} a sexta ${ddmm(per.semCheia[1])}` + (per.sem[1] < per.semCheia[1] ? ` · dados até ${ddmm(per.sem[1])}` : "") +
    ` · ${P.W.dias.length} dia${P.W.dias.length === 1 ? "" : "s"} com apontamento · sábado e domingo não entram`;
  document.getElementById("relFolha").innerHTML = capaRel(area, P, analiseRel(area, P)) +
    paginaRel(area, "Dia", br(dia), `${DIA_LONGO[pd(dia).getUTCDay()]}, ${br(dia)}`, P.D) +
    paginaRel(area, "Semana", `${ddmm(per.sem[0])} a ${ddmm(per.semCheia[1])}`, subSem, P.W) +
    paginaRel(area, "Mês", nomeMes[0].toUpperCase() + nomeMes.slice(1), `Do dia 1º até ${br(dia)} · ${P.M.dias.length} dia${P.M.dias.length === 1 ? "" : "s"} com apontamento`, P.M);
  const com = document.getElementById("relComent"), chave = "relObs." + (area === MULTI ? S.grupo.join("+") : area) + "." + dia;
  com.textContent = lerLocal(chave, "");
  com.oninput = () => gravarLocal(chave, com.innerText.trim());
}
document.getElementById("relDia").onchange = e => { if (e.target.value) { S.relDia = e.target.value; render(); } };
document.getElementById("relAnt").onclick = () => { const d = diasRel(S.area).filter(x => x < S.relDia).pop(); if (d) { S.relDia = d; render(); } };
document.getElementById("relProx").onclick = () => { const d = diasRel(S.area).find(x => x > S.relDia); if (d) { S.relDia = d; render(); } };
// Painel aberto direto (arquivo local, aba própria): usa a impressão do navegador ("Salvar como PDF").
// Dentro do link compartilhado do claude.ai a impressão é bloqueada; lá o PDF é montado aqui mesmo
// (html2canvas + jsPDF, carregados só no clique) e entregue pelo recurso de downloads do artifact.
const embutidoRel = () => { try { return window.self !== window.top; } catch (e) { return true; } };
const nomeArqRel = () => `Relatório ${S.area === TODAS ? "geral" : nomeArea(S.area).replace(/ \+ /g, ", ")} ${br(S.relDia).replace(/\//g, "-")}`;
addEventListener("beforeprint", () => document.getElementById("relFolha").classList.add("largo"));
addEventListener("afterprint", () => document.getElementById("relFolha").classList.remove("largo"));
const carregarJs = src => new Promise((ok, erro) => {
  if (document.querySelector(`script[src="${src}"]`)) return ok();
  const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => erro(new Error("falha ao carregar " + src));
  document.head.appendChild(s);
});
async function gerarPdfRel() {
  await carregarJs("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js");
  await carregarJs("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  // cópia fora da tela, na largura da folha A4 deitada, para o PDF sair igual em qualquer aparelho
  const caixa = document.createElement("div");
  caixa.style.cssText = "position:fixed;left:-12000px;top:0;width:1180px;background:#fff";
  const folha = document.getElementById("relFolha").cloneNode(true);
  folha.removeAttribute("id"); folha.classList.add("largo", "pdf");
  folha.querySelectorAll("[id]").forEach(e => e.removeAttribute("id"));
  caixa.appendChild(folha); document.body.appendChild(caixa);
  try {
    const pdf = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
    const W = 297, H = 210, M = 8, LW = W - 2 * M, LH = H - 2 * M;
    const pags = [...folha.querySelectorAll(".rel-pag")];
    for (let i = 0; i < pags.length; i++) {
      const cv = await window.html2canvas(pags[i], { scale: 2, backgroundColor: "#ffffff", logging: false, useCORS: true });
      const r = cv.height / cv.width;
      let w = LW, h = LW * r;
      if (h > LH) { h = LH; w = LH / r; }
      if (i) pdf.addPage();
      pdf.addImage(cv.toDataURL("image/jpeg", 0.9), "JPEG", M + (LW - w) / 2, M, w, h);
    }
    return pdf.output("blob");
  } finally { caixa.remove(); }
}
document.getElementById("relImprimir").onclick = async () => {
  const btn = document.getElementById("relImprimir");
  if (!embutidoRel()) {
    const t = document.title;
    document.title = nomeArqRel();  // nome sugerido do PDF
    addEventListener("afterprint", () => document.title = t, { once: true });
    window.print();
    return;
  }
  const downloads = window.claude && window.claude.use ? await window.claude.use("downloads").catch(() => null) : null;
  if (!downloads) { aviso("Este navegador não deixa salvar arquivos por aqui. Abra o painel no computador da fábrica para imprimir o relatório."); return; }
  const txt = btn.textContent;
  btn.disabled = true; btn.textContent = "Gerando PDF…";
  try {
    const blob = await gerarPdfRel();
    await downloads.save({ filename: nomeArqRel() + ".pdf", data: blob });
  } catch (e) {
    if (!e || e.code !== "declined") aviso("Não foi possível gerar o PDF" + (e && e.code === "rate_limited" ? ": já há um pedido aberto, tente de novo em instantes." : ". Tente de novo."));
  } finally { btn.disabled = false; btn.textContent = txt; }
};
document.getElementById("relImprimir").textContent = embutidoRel() ?"Baixar PDF para imprimir" : "Imprimir ou salvar PDF";

// tela Manutenção (menu Análises): paradas por máquina da Fundição, 2025 e 2026, com período De/Até próprio
function renderTelaManutencao() {
  ["tabs", "periodoBar", "opFilter"].forEach(id => document.getElementById(id).classList.add("hidden"));
  ["ind", "par", "ret", "rank", "rel"].forEach(t => document.getElementById("tab-" + t).classList.add("hidden"));
  document.getElementById("tab-disp").classList.remove("hidden");
  document.getElementById("titulo").innerHTML = `Manutenção<span class="meta-pill">Fundição</span>`;
  renderMenu();
  renderDisponibilidade();
  document.getElementById("subtitulo").textContent = `${rotPeriodoManut()} · horas paradas e % de parada por máquina`;
}

// ===================== PARADAS AO VIVO =====================
// Tela simples para a manutenção acompanhar as paradas do dia: estado de cada máquina, últimas paradas e linha do tempo.
// Horário do apontamento: fim = HRS/FIM (r.hf); início = fim − horas disponíveis (r.h). O almoço nunca conta.
const MOTIVOS_MANUT = new Set([4, 5, 6, 7, 8, 9, 12, 18, 22, 23, 24]);  // máquina, ferramenta, pistão, utilidades, regulagem, forno, robô, granulado
const VIVO_REG = REG.filter(r => !MAQ_IGNORADAS.has(r.m));
const VIVO_DIAS = [...new Set(VIVO_REG.map(r => r.d))].sort();
S.vivoTipo = lerLocal("vivoTipo", "manut") === "todas" ? "todas" : "manut";
S.vivoArea = TODAS;
S.vivoDia = "";  // vazio = último dia com apontamento (acompanha os dados novos)
const minDe = hf => +hf.slice(0, 2) * 60 + +hf.slice(3, 5);
const hhmm = m => { m = Math.max(0, Math.round(m)); return String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
const vivoDia = () => S.vivoDia || VIVO_DIAS[VIVO_DIAS.length - 1] || "";
const nomeMotivo = c => MOTIVOS[c] || "Motivo " + c;
// paradas do apontamento que contam na tela (conforme "Paradas de manutenção" / "Todas as paradas")
function paradasVivo(r) {
  const o = {};
  for (const c in r.s) {
    const n = +c;
    if (n === PARADA_ALMOCO || (S.vivoTipo === "manut" && !MOTIVOS_MANUT.has(n))) continue;
    o[c] = r.s[c];
  }
  return o;
}
const somaVals = o => Object.values(o).reduce((a, b) => a + b, 0);
const textoMotivos = o => Object.keys(o).sort((a, b) => o[b] - o[a]).map(c => `${nomeMotivo(c)} ${hrs(o[c])}`).join(" · ");
// "12/11/2026 09:45" -> Date
function dataGerado() {
  const m = /(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/.exec(DADOS.gerado || "");
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : null;
}
let VIVO_ATUAL = null;  // dados da tela, usados pelos popovers

function montarVivo() {
  const dia = vivoDia();
  const doDia = VIVO_REG.filter(r => r.d === dia);
  const areasDia = [...new Set(doDia.map(r => r.a))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  if (S.vivoArea !== TODAS && !areasDia.includes(S.vivoArea)) S.vivoArea = TODAS;
  const regs = doDia.filter(r => S.vivoArea === TODAS || r.a === S.vivoArea).map(r => {
    const par = paradasVivo(r), hp = somaVals(par);
    const fim = r.hf ? minDe(r.hf) : null, ini = fim != null ? Math.max(0, fim - r.h * 60) : null;
    return { r, par, hp, fim, ini, frac: r.h ? Math.min(1, hp / r.h) : 0 };
  });
  const maqs = [...agrupar(regs, x => x.r.a + "|" + x.r.m)].map(([, g]) => {
    g.sort((a, b) => (a.fim ?? -1) - (b.fim ?? -1));
    const hp = g.reduce((t, x) => t + x.hp, 0), h = g.reduce((t, x) => t + x.r.h, 0);
    const ult = g[g.length - 1], ultParada = [...g].reverse().find(x => x.hp > 0);
    const par = {};
    g.forEach(x => { for (const c in x.par) par[c] = (par[c] || 0) + x.par[c]; });
    const estado = ult.hp > 0 ? "bad" : hp > 0 ? "warn" : "good";
    return { m: g[0].r.m, a: g[0].r.a, regs: g, hp, h, pct: h ? hp / h : null, ult, ultParada, par, estado };
  }).sort((a, b) => ({ bad: 0, warn: 1, good: 2 })[a.estado] - ({ bad: 0, warn: 1, good: 2 })[b.estado] || b.hp - a.hp || ordemMaq(a.m, b.m));
  return { dia, doDia, areasDia, regs, maqs };
}

function renderTelaVivo() {
  ["tabs", "periodoBar", "opFilter", "tab-ind", "tab-par", "tab-ret", "tab-rank", "tab-rel", "tab-disp", "tab-qual"].forEach(id => document.getElementById(id).classList.add("hidden"));
  const V = VIVO_ATUAL = montarVivo();
  const { dia, regs, maqs } = V;
  const ultimoDia = dia === VIVO_DIAS[VIVO_DIAS.length - 1];
  document.getElementById("titulo").innerHTML = `Paradas ao vivo<span class="meta-pill">${dia ? br(dia) : "sem dados"}</span>`;
  document.getElementById("subtitulo").textContent = (S.vivoTipo === "manut" ? "Paradas de manutenção" : "Todas as paradas (menos almoço)") +
    ` · ${S.vivoArea === TODAS ? "todas as áreas" : S.vivoArea}` + (dia && !ultimoDia ? " · dia anterior (não é o mais recente)" : "");
  renderMenu();

  // controles
  document.querySelectorAll("#vivoTipo button").forEach(b => b.classList.toggle("on", b.dataset.t === S.vivoTipo));
  const di = document.getElementById("vivoDia");
  di.value = dia; di.min = VIVO_DIAS[0] || ""; di.max = VIVO_DIAS[VIVO_DIAS.length - 1] || "";
  document.getElementById("vivoAnt").disabled = !VIVO_DIAS.some(d => d < dia);
  document.getElementById("vivoProx").disabled = !VIVO_DIAS.some(d => d > dia);
  document.getElementById("vivoHoje").classList.toggle("on", ultimoDia);
  document.getElementById("vivoAreas").innerHTML = [TODAS, ...V.areasDia].map(a =>
    `<button class="chip-btn ${a === S.vivoArea ? "on" : ""}" data-a="${esc(a)}" type="button">${a === TODAS ? "Todas" : esc(a)}</button>`).join("");
  atualizarRelogioVivo();

  // cards
  const hpTot = regs.reduce((t, x) => t + x.hp, 0), hTot = regs.reduce((t, x) => t + x.r.h, 0);
  const agora = maqs.filter(x => x.estado === "bad"), comParada = maqs.filter(x => x.hp > 0);
  const par = {};
  regs.forEach(x => { for (const c in x.par) par[c] = (par[c] || 0) + x.par[c]; });
  const motTop = Object.keys(par).sort((a, b) => par[b] - par[a])[0];
  const ultima = regs.filter(x => x.hp > 0 && x.fim != null).sort((a, b) => b.fim - a.fim)[0];
  document.getElementById("cardsVivo").innerHTML =
    `<div class="card ${agora.length ? "acc-bad" : "acc-good"}"><div class="lbl">Parou no último apontamento</div><div class="big">${agora.length}<small style="font-size:16px;color:var(--muted)"> de ${maqs.length} máquinas</small></div><div class="foot">${agora.length ? esc(agora.slice(0, 4).map(x => x.m).join(", ")) + (agora.length > 4 ? "…" : "") : "nenhuma máquina parada agora"}</div></div>` +
    `<div class="card ${hpTot ? "acc-bad" : "acc-good"}"><div class="lbl">Horas paradas no dia</div><div class="big">${hrs(hpTot)}</div><div class="foot">${pct(hTot ? hpTot / hTot : null)} do tempo apontado · ${comParada.length} máquina${comParada.length === 1 ? "" : "s"} com parada</div></div>` +
    `<div class="card ${motTop ? "acc-bad" : "acc-good"}"><div class="lbl">Motivo que mais parou</div><div class="big" style="font-size:22px">${motTop ? esc(nomeMotivo(motTop)) : "—"}</div><div class="foot">${motTop ? `${hrs(par[motTop])} no dia` : "sem paradas"}</div></div>` +
    `<div class="card ${ultima ? "acc-bad" : "acc-good"}"><div class="lbl">Última parada lançada</div><div class="big" style="font-size:22px">${ultima ? esc(ultima.r.m) : "—"}</div><div class="foot">${ultima ? `até ${hhmm(ultima.fim)} · ${esc(textoMotivos(ultima.par))}` : "nenhuma ainda"}</div></div>`;

  // máquinas
  document.getElementById("vivoMaqs").innerHTML = maqs.length ? maqs.map((x, i) => {
    const ult = x.ult.fim != null ? `último apont. até ${hhmm(x.ult.fim)}` : "sem horário";
    const linha = x.estado === "bad" ? `${esc(textoMotivos(x.ult.par))}` : x.ultParada ? `parou ${x.ultParada.fim != null ? "até " + hhmm(x.ultParada.fim) : ""} · ${esc(nomeMotivo(Object.keys(x.ultParada.par)[0]))}` : ult;
    return `<button class="maq-tile ${x.estado}" data-i="${i}" type="button" title="Ver o dia da ${esc(x.m)}">
      <div class="nm">${esc(x.m)}${S.vivoArea === TODAS ? `<small>${esc(x.a)}</small>` : ""}</div>
      <div class="hp">${x.hp ? hrs(x.hp) : "0"}<small> parada${x.hp ? "s" : ""}</small></div>
      <div class="ult">${linha}</div>
      <div class="mini" title="${pct(x.pct)} do tempo parado"><i style="width:${((x.pct || 0) * 100).toFixed(1)}%"></i></div>
    </button>`;
  }).join("") : `<div class="empty">Nenhum apontamento ${dia ? "em " + br(dia) : ""}.</div>`;

  // feed: últimas paradas
  const feed = regs.filter(x => x.hp > 0).sort((a, b) => (b.fim ?? -1) - (a.fim ?? -1));
  document.getElementById("vivoFeed").innerHTML = feed.length ? feed.map(x => `<li><button type="button" data-k="${regs.indexOf(x)}">
      <span class="hora">${x.fim != null ? hhmm(x.fim) : "—"}</span>
      <span class="q"><b>${esc(x.r.m)}</b> · ${esc(textoMotivos(x.par))}<small>${S.vivoArea === TODAS ? esc(x.r.a) + " · " : ""}${x.ini != null ? `${hhmm(x.ini)}–${hhmm(x.fim)} · ` : ""}${esc(nomeProprio(x.r.o))}</small></span>
      <span class="dur">${hrs(x.hp)}</span></button></li>`).join("")
    : `<li class="empty" style="padding:18px 6px">Nenhuma parada ${S.vivoTipo === "manut" ? "de manutenção " : ""}lançada neste dia.</li>`;

  renderLinhaTempoVivo(V);
}

function renderLinhaTempoVivo(V) {
  const box = document.getElementById("vivoTL");
  const comHora = V.regs.filter(x => x.fim != null);
  if (!comHora.length) { box.innerHTML = `<div class="empty">Sem apontamentos com horário (HRS/FIM) neste dia.</div>`; return; }
  let ini = Math.floor(Math.min(...comHora.map(x => x.ini)) / 60) * 60, fim = Math.ceil(Math.max(...comHora.map(x => x.fim)) / 60) * 60;
  if (fim - ini < 8 * 60) fim = ini + 8 * 60;
  const pos = m => ((m - ini) / (fim - ini) * 100).toFixed(2) + "%";
  const passo = fim - ini > 12 * 60 ? 120 : 60;
  let eixo = "";
  for (let m = ini; m <= fim; m += passo) eixo += `<span style="left:${pos(m)}">${hhmm(m)}</span>`;
  // linha "agora" só no dia de hoje
  const hoje = iso(new Date(Date.now() - new Date().getTimezoneOffset() * 60e3)) === V.dia;
  const agoraMin = new Date().getHours() * 60 + new Date().getMinutes();
  const linhaAgora = hoje && agoraMin > ini && agoraMin < fim ? `<i class="tl-agora" style="left:${pos(agoraMin)}" title="Agora"></i>` : "";
  const maqs = [...V.maqs].sort((a, b) => a.a.localeCompare(b.a, "pt-BR") || ordemMaq(a.m, b.m));
  box.innerHTML = `<div class="tl-inner">` + maqs.map(x => {
    const segs = x.regs.filter(s => s.fim != null).map(s => {
      const cls = s.frac >= 0.5 ? "bad" : s.hp > 0 ? "warn" : "good";
      const w = Math.max(0.4, (s.fim - s.ini) / (fim - ini) * 100);
      const dica = `${hhmm(s.ini)}–${hhmm(s.fim)} · ${s.hp ? hrs(s.hp) + " parada: " + textoMotivos(s.par) : "sem parada"}`;
      return `<button class="tl-seg ${cls}" type="button" data-k="${V.regs.indexOf(s)}" style="left:${pos(s.ini)};width:${w.toFixed(2)}%" title="${esc(dica)}" aria-label="${esc(x.m + " " + dica)}"></button>`;
    }).join("");
    return `<div class="tl"><div class="tl-nome">${esc(x.m)}${S.vivoArea === TODAS ? `<small>${esc(x.a)}</small>` : ""}</div><div class="tl-trilho">${segs}${linhaAgora}</div></div>`;
  }).join("") + `<div class="tl"><div></div><div class="tl-eixo">${eixo}</div></div></div>`;
}

// relógio e "dados de HH:MM (há N min)"; fica amarelo se os dados estiverem com mais de 25 min
function atualizarRelogioVivo() {
  if (S.area !== VIVO) return;
  const agora = new Date(), g = dataGerado();
  document.getElementById("vivoRelogio").textContent = hhmm(agora.getHours() * 60 + agora.getMinutes());
  const min = g ? Math.max(0, Math.round((agora - g) / 60e3)) : null;
  const txt = g ? `Dados das ${hhmm(g.getHours() * 60 + g.getMinutes())}${min != null && min < 24 * 60 ? ` · há ${min < 1 ? "menos de 1" : min} min` : ` · ${DADOS.gerado}`}` : "Sem horário dos dados";
  document.getElementById("vivoAtual").textContent = txt;
  document.getElementById("vivoStatus").classList.toggle("velho", min == null || min > 25);
}
setInterval(atualizarRelogioVivo, 20e3);

// ---------- popovers da tela ao vivo ----------
function popApontamento(x, ev) {
  const el = elPopover(), r = x.r;
  const outros = (VIVO_ATUAL.maqs.find(m => m.m === r.m && m.a === r.a) || { regs: [] }).regs.filter(s => s !== x && s.hp > 0);
  const linhas = Object.keys(x.par).sort((a, b) => x.par[b] - x.par[a]).map(c => `<tr><td>${esc(nomeMotivo(c))}<small>código ${dois(c)}${MOTIVOS_MANUT.has(+c) ? " · manutenção" : ""}</small></td>
      <td><b>${hrs(x.par[c])}</b></td><td><span class="peso"><i style="width:${(r.h ? x.par[c] / r.h * 100 : 0).toFixed(1)}%"></i></span>${pct(r.h ? x.par[c] / r.h : null)}</td></tr>`).join("");
  el.innerHTML = `<header><div><h4>${esc(r.m)} · ${x.ini != null ? `${hhmm(x.ini)} às ${hhmm(x.fim)}` : "sem horário"}</h4><p>${esc(r.a)} · ${br(r.d)} · ${esc(nomeProprio(r.o))}</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="pop-resumo">
      <span>Tempo parado<b>${hrs(x.hp)}</b></span>
      <span>Tempo do apontamento<b>${hrs(r.h)}</b></span>
      <span>Parte parada<b>${pct(r.h ? x.hp / r.h : null)}</b></span>
      <span>Peças feitas<b>${nf0.format(r.q || 0)}</b></span>
    </div>
    <div class="pop-corpo"><table>
      <thead><tr><th>Motivo da parada</th><th>Tempo</th><th>Parte do apontamento</th></tr></thead>
      <tbody>${linhas || `<tr><td colspan="3">Sem paradas ${S.vivoTipo === "manut" ? "de manutenção " : ""}neste apontamento: a máquina estava produzindo.</td></tr>`}</tbody>
    </table></div>
    <p class="pop-nota">Peça / processo: ${esc(r.p || "não informado")}.${outros.length ? ` A ${esc(r.m)} teve mais ${outros.length} apontamento${outros.length > 1 ? "s" : ""} com parada neste dia (${hrs(outros.reduce((t, s) => t + s.hp, 0))}).` : ""}</p>`;
  el.setAttribute("aria-label", `Apontamento da ${r.m}`);
  posicionarPopover(el, ev);
}
function popMaquinaVivo(x, ev) {
  const el = elPopover();
  const est = { bad: "Parou no último apontamento", warn: "Teve parada hoje, voltou a produzir", good: "Sem parada no dia" }[x.estado];
  const linhas = [...x.regs].reverse().map(s => `<tr class="${s.hp ? "" : "sem-par"}"><td><b>${s.ini != null ? `${hhmm(s.ini)}–${hhmm(s.fim)}` : "sem horário"}</b><small>${esc(nomeProprio(s.r.o))}${s.r.p ? " · " + esc(s.r.p) : ""}</small></td>
      <td>${s.hp ? esc(textoMotivos(s.par)) : `<span style="color:var(--good-ink)">produzindo</span>`}</td><td>${s.hp ? `<b>${hrs(s.hp)}</b>` : "—"}</td></tr>`).join("");
  const motivos = Object.keys(x.par).sort((a, b) => x.par[b] - x.par[a]);
  el.innerHTML = `<header><div><h4>${esc(x.m)} · ${esc(est)}</h4><p>${esc(x.a)} · ${br(VIVO_ATUAL.dia)}</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="pop-resumo">
      <span>Tempo parado<b>${hrs(x.hp)}</b></span>
      <span>Parte do dia parada<b>${pct(x.pct)}</b></span>
      <span>Apontamentos<b>${x.regs.length}</b></span>
      <span>Último apontamento<b>${x.ult.fim != null ? "até " + hhmm(x.ult.fim) : "—"}</b></span>
    </div>
    ${motivos.length ? `<div class="geral-txt"><p><b>Motivos no dia:</b> ${motivos.map(c => `${esc(nomeMotivo(c))} <b>${hrs(x.par[c])}</b>`).join(" · ")}</p></div>` : ""}
    <div class="pop-corpo"><table>
      <thead><tr><th>Horário</th><th>O que aconteceu</th><th>Parado</th></tr></thead>
      <tbody>${linhas}</tbody>
    </table></div>
    <p class="pop-nota">Do apontamento mais recente para o mais antigo.</p>`;
  el.setAttribute("aria-label", `Dia da ${x.m}`);
  posicionarPopover(el, ev);
}
function popStatusVivo(ev) {
  const el = elPopover(), g = dataGerado();
  el.innerHTML = `<header><div><h4>Como a tela se atualiza</h4><p>${DADOS.gerado ? "Planilhas lidas em " + esc(DADOS.gerado) : "Sem horário dos dados"}</p></div>
      <button class="fechar" aria-label="Fechar">×</button></header>
    <div class="geral-txt">
      <p>As planilhas de apontamento são lidas <b>a cada 10 minutos</b>. Esta página confere os dados <b>a cada 2 minutos</b> e se atualiza sozinha quando chegam dados novos; pode deixar aberta numa TV.</p>
      <p>Um apontamento só aparece depois de lançado na planilha. Por isso a tela mostra o que já foi apontado, não o que está acontecendo neste segundo.</p>
      <p>A bolinha fica <b style="color:var(--good-ink)">verde</b> quando os dados têm até 25 minutos e <b style="color:var(--warning-ink)">amarela</b> quando estão mais velhos (planilha sem lançamentos novos ou computador das planilhas desligado).</p>
    </div>`;
  el.setAttribute("aria-label", "Como a tela se atualiza");
  posicionarPopover(el, ev);
}

// ===================== EVENTOS =====================
document.getElementById("vivoTipo").onclick = e => { const b = e.target.closest("[data-t]"); if (b) { S.vivoTipo = b.dataset.t; gravarLocal("vivoTipo", S.vivoTipo); render(); } };
document.getElementById("vivoAreas").onclick = e => { const b = e.target.closest("[data-a]"); if (b) { S.vivoArea = b.dataset.a; render(); } };
document.getElementById("vivoDia").onchange = e => { if (e.target.value) { S.vivoDia = e.target.value >= VIVO_DIAS[VIVO_DIAS.length - 1] ? "" : e.target.value; render(); } };
document.getElementById("vivoAnt").onclick = () => { const d = VIVO_DIAS.filter(x => x < vivoDia()).pop(); if (d) { S.vivoDia = d; render(); } };
document.getElementById("vivoProx").onclick = () => { const d = VIVO_DIAS.find(x => x > vivoDia()); if (d) { S.vivoDia = d === VIVO_DIAS[VIVO_DIAS.length - 1] ? "" : d; render(); } };
document.getElementById("vivoHoje").onclick = () => { S.vivoDia = ""; render(); };
document.getElementById("vivoMaqs").onclick = e => { const b = e.target.closest(".maq-tile"); if (b) popMaquinaVivo(VIVO_ATUAL.maqs[+b.dataset.i], e); };
document.getElementById("vivoFeed").onclick = e => { const b = e.target.closest("button[data-k]"); if (b) popApontamento(VIVO_ATUAL.regs[+b.dataset.k], e); };
document.getElementById("vivoTL").onclick = e => { const b = e.target.closest(".tl-seg"); if (b) popApontamento(VIVO_ATUAL.regs[+b.dataset.k], e); };
const vivoStatus = document.getElementById("vivoStatus");
vivoStatus.onclick = e => popStatusVivo(e);
vivoStatus.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); const r = vivoStatus.getBoundingClientRect(); popStatusVivo({ clientX: r.left, clientY: r.bottom }); } };
document.querySelectorAll("#modos button").forEach(b => b.onclick = () => {
  const novo = b.dataset.m;
  if (novo === "periodo" && S.modo !== "periodo") { const [i, f] = intervalo(); S.ini = i; S.fim = f; }
  S.modo = novo; gravarLocal("modo", S.modo); render();
});
// escolher uma data de início ou de fim passa para o modo "Período" (intervalo livre)
function escolherData(campo, valor) {
  if (!valor) return;
  const [i, f] = intervalo();
  S.ini = i; S.fim = f; S[campo] = valor;
  S.modo = "periodo"; gravarLocal("modo", S.modo);
  render();
}
document.getElementById("dIni").onchange = e => escolherData("ini", e.target.value);
document.getElementById("dFim").onchange = e => escolherData("fim", e.target.value);
document.getElementById("prev").onclick = () => { deslocar(-1); render(); };
document.getElementById("next").onclick = () => { deslocar(1); render(); };
document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => { S.tab = b.dataset.t; gravarLocal("tab", S.tab); render(); });
document.querySelectorAll("[data-chartby] button").forEach(b => b.onclick = () => { S.chartBy = b.dataset.b; if (S.modo === "dia" && S.chartBy === "tempo") S.modo = "semana"; render(); });
document.getElementById("chkAlmoco").onchange = e => { S.almoco = e.target.checked; gravarLocal("almoco", S.almoco); render(); };
document.getElementById("themeBtn").onclick = document.getElementById("temaBtn").onclick = () => {
  const r = document.documentElement;
  const escuro = r.dataset.theme ? r.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  r.dataset.theme = escuro ? "light" : "dark"; gravarLocal("tema", r.dataset.theme); render();
};
(() => { const t = lerLocal("tema", null); if (t) document.documentElement.dataset.theme = t; })();
// botão Home da barra lateral: esconde e mostra o menu. Padrão: escondido (só os ícones);
// se a pessoa abrir o menu, a escolha fica salva neste navegador
function aplicarMenu(oculto) {
  document.body.classList.toggle("menu-oculto", oculto);
  const b = document.getElementById("menuBtn"), txt = oculto ? "Mostrar menu" : "Esconder menu";
  b.setAttribute("aria-expanded", String(!oculto)); b.setAttribute("aria-label", txt); b.title = txt;
}
// estado inicial sem animação, para o menu não "fechar" na frente da pessoa toda vez que a página abre
document.body.classList.add("sem-transicao");
aplicarMenu(lerLocal("menuOculto", true));
setTimeout(() => document.body.classList.remove("sem-transicao"), 120);  // setTimeout também roda em aba de fundo
// botão de atualizar: busca o dados.js mais recente (gerado pela tarefa agendada a cada 10 min);
// se mudou, recarrega a página com os dados novos; se não mudou, redesenha e avisa quando foi a última leitura
document.getElementById("atualizarBtn").onclick = () => {
  const b = document.getElementById("atualizarBtn");
  if (b.classList.contains("girando")) return;
  b.classList.add("girando");
  const atual = DADOS.gerado;
  const s = document.createElement("script");
  s.src = "dados.js?v=" + Date.now();
  const fim = () => { s.remove(); setTimeout(() => b.classList.remove("girando"), 500); };
  s.onload = () => {
    const novo = window.DADOS && window.DADOS.gerado;
    if (novo && novo !== atual) { location.reload(); return; }
    window.DADOS = DADOS; fim(); render();
    aviso(`Os dados já são os mais recentes: planilhas lidas em ${atual || "—"}. ` +
      (EMBUTIDO ? "No link compartilhado os dados mudam quando o painel é publicado de novo."
                : "As planilhas são lidas sozinhas a cada 10 minutos e a página se atualiza quando chegam dados novos."));
  };
  s.onerror = () => { fim(); aviso("Não foi possível buscar os dados agora. Tente de novo em instantes."); };
  document.head.appendChild(s);
};
document.getElementById("menuBtn").onclick = () => {
  const oculto = !document.body.classList.contains("menu-oculto");
  aplicarMenu(oculto); gravarLocal("menuOculto", oculto);
};
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);

document.getElementById("opBtn").onclick = e => {
  e.stopPropagation();
  const p = document.getElementById("opPanel");
  p.classList.toggle("hidden");
  if (!p.classList.contains("hidden")) {
    const busca = document.getElementById("opBusca");
    busca.value = ""; renderFiltroOperadores(); busca.focus();
  }
};
document.getElementById("opPanel").onclick = e => e.stopPropagation();
document.addEventListener("click", () => document.getElementById("opPanel").classList.add("hidden"));
document.addEventListener("keydown", e => { if (e.key === "Escape") document.getElementById("opPanel").classList.add("hidden"); });
document.getElementById("opBusca").oninput = renderFiltroOperadores;
// todos começam marcados (internamente, conjunto vazio = todos); desmarcar um passa a filtrar pelos que restam
document.getElementById("opLista").onchange = e => mudarOperadores(() => {
  const todos = new Set(); for (const r of filtrar(S.area, false)) if (r.o !== "SEM OPERADOR") todos.add(r.o);
  if (!S.ops.size) todos.forEach(o => S.ops.add(o));
  if (e.target.checked) S.ops.add(e.target.value); else S.ops.delete(e.target.value);
  if (!S.ops.size) { S.ops = new Set(todos); S.ops.add(e.target.value); }  // não deixa desmarcar o último
  if ([...todos].every(o => S.ops.has(o))) S.ops.clear();
});
document.getElementById("opTodos").onclick = () => mudarOperadores(() => S.ops.clear());
document.getElementById("opLimpar").classList.add("hidden");

// ---------- disponibilidade de máquinas ----------
document.getElementById("dispAnos").onclick = e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  if (b.dataset.a === "todos") { S.dispDe = MANUT_MESES[0]; S.dispAte = MANUT_MESES[MANUT_MESES.length - 1]; }
  else { S.dispDe = b.dataset.a + "-01"; S.dispAte = b.dataset.a + "-12"; }
  render();
};
document.getElementById("dispDe").onchange = e => { if (e.target.value) { S.dispDe = e.target.value; render(); } };
document.getElementById("dispAte").onchange = e => { if (e.target.value) { S.dispAte = e.target.value; render(); } };
document.getElementById("dispModos").onclick = e => { const b = e.target.closest("[data-v]"); if (b) { S.dispModo = b.dataset.v; gravarLocal("dispModo", S.dispModo); render(); } };
document.getElementById("dispMotivo").onchange = e => { S.dispMotivo = +e.target.value; render(); };
document.getElementById("dispMaqs").onclick = e => { const b = e.target.closest("[data-m]"); if (b) { S.dispMaq = b.dataset.m; render(); } };
document.getElementById("dispMes").onchange = e => { if (e.target.value) { S.dispMes = e.target.value; render(); } };
document.getElementById("dispDia").onchange = e => { if (e.target.value) { S.dispDia = e.target.value; S.dispMes = S.dispDia.slice(0, 7); render(); } };
document.getElementById("dispEscala").onclick = e => {
  const b = e.target.closest("[data-e]"); if (!b) return;
  S.dispEscala = b.dataset.e; gravarLocal("dispEscala", S.dispEscala);
  // ao trocar, o dia vai para o mês que estava aberto (e vice-versa)
  if (S.dispEscala === "dia" && S.dispDia.slice(0, 7) !== S.dispMes) S.dispDia = MANUT_DIAS.filter(d => d.startsWith(S.dispMes)).pop() || S.dispDia;
  if (S.dispEscala === "mes") S.dispMes = S.dispDia.slice(0, 7);
  render();
};
const dispPularMes = dir => {
  if (S.dispEscala === "dia") {
    const d = dir > 0 ? MANUT_DIAS.find(x => x > S.dispDia) : MANUT_DIAS.filter(x => x < S.dispDia).pop();
    if (d) { S.dispDia = d; S.dispMes = d.slice(0, 7); render(); }
    return;
  }
  const j = MANUT_MESES.indexOf(S.dispMes) + dir; if (MANUT_MESES[j]) { S.dispMes = MANUT_MESES[j]; render(); }
};
document.getElementById("dispMesAnt").onclick = () => dispPularMes(-1);
document.getElementById("dispMesProx").onclick = () => dispPularMes(1);

// ---------- PPT produção ----------
const pptPular = dir => {
  const i = PPT_DIAS.indexOf(S.pptDia), j = i < 0 ? PPT_DIAS.findIndex(d => d > S.pptDia) - (dir > 0 ? 0 : 1) : i + dir;
  if (PPT_DIAS[j]) { S.pptDia = PPT_DIAS[j]; S.pptHora = ""; render(); }
};
document.getElementById("pptPrev").onclick = () => pptPular(-1);
document.getElementById("pptNext").onclick = () => pptPular(1);
document.getElementById("pptDia").onchange = e => { if (e.target.value) { S.pptDia = e.target.value; S.pptHora = ""; render(); } };
document.getElementById("pptHora").onchange = e => { S.pptHora = e.target.value; render(); };
const telaCheia = () => {
  try {
    if (document.fullscreenElement) return document.exitFullscreen();
    const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p) p.catch(() => {});
  } catch (e) {}
};
// abre a apresentação numa aba nova (para arrastar ao segundo monitor); se o navegador não deixar abrir abas
// (ex.: no link compartilhado, que roda isolado), avisa e apresenta aqui mesmo em tela cheia
function aviso(texto) {
  let el = document.getElementById("avisoFlutuante");
  if (!el) {
    el = document.createElement("div");
    el.id = "avisoFlutuante";
    el.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;max-width:min(560px,calc(100vw - 32px));" +
      "padding:12px 16px;border-radius:10px;background:var(--side);color:var(--side-ink);font-size:14px;line-height:1.4;box-shadow:0 6px 24px rgba(0,0,0,.25)";
    document.body.appendChild(el);
  }
  el.textContent = texto;
  el.style.display = "block";
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.display = "none"; }, 9000);
}
// no link compartilhado o painel roda dentro de um quadro do claude.ai; o endereço desse quadro não abre
// sozinho numa aba nova (claude.ai recusa a conexão), então lá a apresentação é sempre na própria tela
const EMBUTIDO = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
document.getElementById("pptApresentar").onclick = () => {
  if (EMBUTIDO && !JANELA_APRES) {
    aviso("No link compartilhado a apresentação abre nesta tela. Para usar no segundo monitor, " +
      "abra o link numa janela nova do navegador, arraste para o segundo monitor e clique em Apresentar lá. Esc sai.");
  } else if (!JANELA_APRES) {
    let w = null;
    try { w = window.open(location.href.split("#")[0] + "#apresentacao", "_blank"); } catch (e) {}
    if (w) { try { w.focus(); } catch (e) {} return; }
    aviso("O navegador não deixou abrir uma aba nova (no link compartilhado isso é bloqueado). " +
      "Para usar no segundo monitor: abra este painel em outra aba ou janela, arraste para o segundo monitor e clique em Apresentar lá. " +
      "Por enquanto a apresentação começou aqui; Esc sai.");
  }
  apresentar(true);
  telaCheia();
};
document.getElementById("pptSlides").ondblclick = () => { if (document.getElementById("tab-ppt").classList.contains("apresentando")) telaCheia(); };
document.addEventListener("keydown", e => {
  if (!document.getElementById("tab-ppt").classList.contains("apresentando")) return;
  if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); mostrarSlide(pptAtual + 1); reiniciarLoop(); }
  if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); mostrarSlide(pptAtual - 1); reiniciarLoop(); }
  if (e.key === "Escape") apresentar(false);
});
// sair da tela cheia encerra a apresentação na janela principal; na janela da apresentação ela continua na janela
document.addEventListener("fullscreenchange", () => { if (!JANELA_APRES && !document.fullscreenElement && document.getElementById("tab-ppt").classList.contains("apresentando")) apresentar(false); });
// Atualização automática: de tempos em tempos relê o dados.js (sem cache) e, se a tarefa agendada gravou dados novos,
// recarrega a página em qualquer aba. A tela, os filtros e o modo apresentação continuam onde estavam.
function verificarDadosNovos() {
  const atual = DADOS.gerado;
  const s = document.createElement("script");
  s.src = "dados.js?v=" + Date.now();
  s.onload = () => { s.remove(); if (window.DADOS && window.DADOS.gerado && window.DADOS.gerado !== atual) location.reload(); else window.DADOS = DADOS; };
  s.onerror = () => s.remove();
  document.head.appendChild(s);
}
setInterval(verificarDadosNovos, PPT_RECARREGA);

document.getElementById("gerado").textContent = DADOS.gerado ? "Dados atualizados em " + DADOS.gerado : "Rode gerar_dados_ficticios.py para gerar o dados.js de exemplo.";
if (!window.Chart) document.body.innerHTML = '<div class="empty" style="grid-column:1/-1">Não foi possível carregar a biblioteca de gráficos. Verifique a conexão com a internet.</div>';
else {
  render();
  // a janela da apresentação já abre apresentando; nas outras, volta para o modo apresentação depois da recarga automática
  let retomar = JANELA_APRES, slide = 0;
  try { retomar = retomar || (S.area === PPT && !!sessionStorage.getItem("painel.pptApres")); slide = +sessionStorage.getItem("painel.pptSlide") || 0; } catch (e) {}
  if (JANELA_APRES) document.title = "PPT Produção · apresentação";
  if (retomar) apresentar(true, slide);
}
