/* Prancheta Celeste — finanças da SAF e campanha na Libertadores (interface e regras por rodada) */

/* ================= Finanças ================= */
const payroll = () => S.squad.reduce((s, id) => s + (PLAYER[id].sal || 0), 0) / 1000 + (typeof coachWageDelta === 'function' ? coachWageDelta() : 0); // R$ mi por mês (inclui a diferença de salário do técnico)
const squadValue = () => S.squad.reduce((s, id) => s + (PLAYER[id].valor || 0), 0); // € mi
function finExtra(k, v) { S.fin.extra.push({ k, v }); S.fin.caixa = r1(S.fin.caixa + v); }

// Fecha o caixa da rodada: receitas, folha, juros, parcelas, prêmios, aportes e empréstimo se faltar dinheiro
function financeRound(sim, r) {
  const F = S.fin; const d = F.divida; const pos = posOf(CRU);
  const opp = sim.oppId;
  const demand = sim.home ? clamp(0.8 + (pos <= 4 ? 0.2 : 0) + (club(opp).classico ? 0.6 : 0) + (['FLA', 'PAL'].includes(opp) ? 0.3 : 0), 0.5, 1.8) : 0;
  const tk = mgrTicket(); const tf = mgrTorcidaFactor(); const mx = S.mgr || {};
  const ent = { tv: FIN_REC.tv / 38, patrocinio: (FIN_REC.patrocinio + (mx.patro || 0)) / 38, socio: (FIN_REC.socio / 38) * tf * (1 + (mx.socio || 0) / 100), royalties: FIN_REC.royalties / 38, bilheteria: TICKET * demand * tk.preco * tk.publico * tf };
  const sai = {
    folha: payroll() * 12 / 38, estrutura: FIXED_COST_MONTH * 12 / 38,
    juros: (d.curto * RATES.cdi + d.longo * RATES.longo + d.acionista * RATES.cdi + d.banco * RATES.banco * mgrBankFactor()) / 38,
    rj: Math.min(d.rj, RJ_YEAR / 38), transf: d.transf / Math.max(6, 38 - r),
  };
  d.rj = r1(d.rj - sai.rj); d.transf = Math.max(0, d.transf - sai.transf);
  const e = Object.values(ent).reduce((a, b) => a + b, 0), o = Object.values(sai).reduce((a, b) => a + b, 0);
  F.caixa = F.caixa + e - o;
  if (typeof deptCost === 'function' && deptCost()) finExtra('departamentos', -r1(deptCost()));
  // movimentos avulsos da rodada (prêmios, compras, vendas) já entraram no caixa
  const extra = {}; F.extra.forEach((x) => { extra[x.k] = (extra[x.k] || 0) + x.v; }); F.extra = [];
  // aportes programados na semana anterior
  let aporte = 0;
  F.pend.forEach((a) => {
    F.caixa += a.valor; aporte += a.valor; F.aportes += a.valor;
    if (typeof donoOnAporte === 'function') donoOnAporte(a);
    if (a.tipo === 'emprestimo') d.acionista = r1(d.acionista + a.valor);
    pushNews({ tag: 'win', kicker: 'Finanças', title: `Pedro Lourenço injeta ${money(a.valor)} no Cruzeiro`, dek: a.tipo === 'emprestimo' ? `O dinheiro entra como empréstimo do acionista, corrigido pelo CDI (${Math.round(RATES.cdi * 100)}% ao ano), e soma na dívida.` : 'O aporte entra como adiantamento para futuro aumento de capital, o mesmo mecanismo usado em 2025, e não vira dívida.' });
  });
  F.pend = [];
  let loan = 0;
  if (F.caixa < 0) {
    loan = Math.ceil(-F.caixa + 10);
    d.banco = r1(d.banco + loan); F.caixa += loan;
    pushNews({ tag: 'alert', kicker: 'Finanças', title: `Sem caixa, Cruzeiro toma empréstimo bancário de ${money(loan)}`, dek: `A dívida com bancos custa ${Math.round(RATES.banco * 100)}% ao ano. Um aporte do acionista ou uma venda aliviam a conta.` });
  }
  F.caixa = r1(F.caixa); d.transf = r1(d.transf);
  F.ent += e; F.sai += o;
  F.hist.push({ r, caixa: F.caixa, divida: r1(debtTotal(d)), e: r1(e), o: r1(o), ent, sai, extra, aporte, loan });
}
function finalPrize() {
  const pos = posOf(CRU); const v = PRIZE_BR[pos - 1];
  if (v) { finExtra('premios', v); pushNews({ tag: 'win', kicker: 'Finanças', title: `Cruzeiro recebe ${money(v)} de premiação pelo ${pos}º lugar`, dek: 'Valor estimado pelo jogo para a cota de desempenho do Brasileirão.' }); }
}
function scheduleAporte(valor, tipo) {
  if (typeof donoLeft === 'function' && valor > donoLeft()) { toast(donoLeft() >= 5 ? `O acionista só libera mais ${money(donoLeft())} nesta temporada.` : 'O acionista não coloca mais dinheiro nesta temporada. O teto volta a ser definido na virada do ano.'); return false; }
  S.fin.pend.push({ valor, tipo, id: `a${Date.now()}` });
  save(); renderFinance(); renderMasthead();
  toast(`Aporte de ${money(valor)} programado. Entra no caixa depois da próxima rodada.`);
}
function amortize(valor) {
  const d = S.fin.divida; let left = Math.min(valor, S.fin.caixa);
  const paid = left;
  for (const k of ['banco', 'curto', 'acionista', 'longo']) { const x = Math.min(d[k], left); d[k] = r1(d[k] - x); left = r1(left - x); if (left <= 0) break; }
  S.fin.caixa = r1(S.fin.caixa - (paid - left));
  pushNews({ tag: 'info', kicker: 'Finanças', title: `Cruzeiro amortiza ${money(r1(paid - left))} da dívida`, dek: 'A diretoria usa o caixa para quitar primeiro os empréstimos mais caros.' });
  save(); renderAll();
}

/* ---------- Render das finanças ---------- */
let finAporte = { valor: 50, tipo: 'capital' }; let finAmort = 10;
function renderFinance() {
  const F = S.fin; const d = F.divida; const total = debtTotal(d);
  const res = F.ent - F.sai;
  $('#finKpis').innerHTML = `
    <div><dt>Caixa</dt><dd class="${F.caixa < 10 ? 'neg' : ''}">${money(F.caixa)}</dd></div>
    <div><dt>Dívida total</dt><dd>${money(r1(total))}</dd></div>
    <div><dt>Folha do elenco</dt><dd>${money(r1(payroll()))}<small>/mês</small></dd></div>
    <div><dt>Operação na temporada</dt><dd class="${res < 0 ? 'neg' : 'pos'}">${res >= 0 ? '+' : '−'}${money(r1(Math.abs(res)))}</dd></div>`;
  // composição da dívida: barra empilhada com legenda e valores (sem depender só da cor)
  const parts = DEBT_PARTS.map(([k, label, color]) => ({ k, label, color, v: k === 'bancoAcionista' ? d.banco + d.acionista : d[k] }));
  $('#finDebt').innerHTML = `
    <div class="debtbar" role="img" aria-label="Composição da dívida de ${money(r1(total))}">${parts.filter((x) => x.v > 0.05).map((x) => `<span style="flex:${x.v};background:${x.color}" title="${esc(x.label)}: ${money(r1(x.v))}"></span>`).join('')}</div>
    <ul class="debtlist">${parts.map((x) => `<li><i style="background:${x.color}"></i><span>${esc(x.label)}</span><b>${money(r1(x.v))}</b><small>${total ? Math.round((x.v / total) * 100) : 0}%</small></li>`).join('')}</ul>
    <p class="fin__note">Ponto de partida: R$ 1,28 bi em 31/12/2025, segundo a agência da CBF; cerca de R$ 500 mi vêm da recuperação judicial da associação. A dívida de transferências cresce a cada compra parcelada e cai a cada rodada.</p>`;
  renderCashChart();
  const f2 = document.getElementById('fin2'); if (f2) f2.remove();
  if (typeof finPanelsHtml === 'function') $('#finKpis').insertAdjacentHTML('afterend', finPanelsHtml());
  const last = F.hist[F.hist.length - 1];
  const row = (label, v, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th><td>${v >= 0 ? '' : '−'}${money(r1(Math.abs(v)))}</td></tr>`;
  $('#finRound').innerHTML = last ? `<table class="fintable"><caption>Caixa da ${last.r + 1}ª rodada</caption><tbody>
      ${row('TV e direitos', last.ent.tv)}${row('Patrocínio', last.ent.patrocinio)}${row('Sócio-torcedor', last.ent.socio)}${row('Royalties', last.ent.royalties)}${last.ent.bilheteria ? row('Bilheteria', last.ent.bilheteria) : ''}
      ${Object.entries(last.extra).map(([k, v]) => row({ premios: 'Prêmios', compras: 'Entradas de compras', vendas: 'Vendas de atletas', libBilheteria: 'Bilheteria da Libertadores', copaBilheteria: 'Bilheteria das copas', gestao: 'Decisões da gestão', departamentos: 'Departamentos (médico e mercado)', tecnico: 'Troca de técnico', rescisao: 'Rescisões de contrato', luvas: 'Luvas e renovações', fpf: 'Multa do fair play financeiro', olheiro: 'Olheiros' }[k] || k, v)).join('')}
      ${row('Folha salarial', -last.sai.folha)}${row('Estrutura, comissão e base', -last.sai.estrutura)}${row('Juros', -last.sai.juros)}${row('Parcela da recuperação judicial', -last.sai.rj)}${row('Parcelas de transferências', -last.sai.transf)}
      ${last.aporte ? row('Aporte do acionista', last.aporte, 'is-hl') : ''}${last.loan ? row('Empréstimo bancário', last.loan, 'is-warn') : ''}
    </tbody></table>` : `<p class="fin__note">Por rodada, o clube recebe cerca de ${money(r1((FIN_REC.tv + FIN_REC.patrocinio + FIN_REC.socio + FIN_REC.royalties) / 38))} de TV, patrocínio, sócios e royalties, mais a bilheteria nos jogos em casa. Saem a folha (${money(r1(payroll()))} por mês), a estrutura, os juros e as parcelas da recuperação judicial e das transferências.</p>`;
  // aportes
  const pend = F.pend.map((a) => `<li>${money(a.valor)} · ${a.tipo === 'emprestimo' ? 'empréstimo do acionista' : 'aporte de capital'} <button class="linkbtn" data-cancelaporte="${a.id}">Cancelar</button></li>`).join('');
  if (S.mgr && S.mgr.role === 'tecnico') {
    const wait = S.mgr.seen.verba != null && S.round - S.mgr.seen.verba < 5;
    $('#finAporte').innerHTML = `<p class="fin__note">Como técnico, você não mexe no dinheiro do acionista. Dá para pedir verba à diretoria; a chance de sair depende da confiança dela em você (hoje ${S.mgr.conf} de 100).</p>
      <button class="btn btn--primary" data-act="pedir-verba" ${wait ? 'disabled' : ''}>Pedir R$ 30 mi para reforços</button>
      ${wait ? `<p class="fin__note">Novo pedido só depois da ${S.mgr.seen.verba + 5}ª rodada.</p>` : ''}
      ${pend ? `<ul class="pendlist"><li class="eyebrow">Programado para a próxima rodada</li>${pend}</ul>` : ''}`;
    $('#finSources').innerHTML = 'Fontes: ' + FIN_SOURCES.concat(MARKET_SOURCES).map((x) => `<a href="${x.url}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join(' · ');
    return;
  }
  $('#finAporte').innerHTML = `
    <label class="deal__lbl" for="aporteRange">Valor do aporte: <b id="aporteVal">${money(finAporte.valor)}</b></label>
    ${(() => { const mx = typeof donoLeft === 'function' ? donoLeft() : 300; finAporte.valor = Math.max(5, Math.min(finAporte.valor, Math.floor(mx / 5) * 5 || 5)); return `<input id="aporteRange" type="range" min="5" max="${Math.max(5, Math.min(300, Math.floor(mx / 5) * 5))}" step="5" value="${finAporte.valor}" ${mx < 5 ? 'disabled' : ''}>`; })()}
    <div class="seg seg--wide" role="radiogroup" aria-label="Tipo de aporte">
      <button role="radio" data-aportetipo="capital" aria-pressed="${finAporte.tipo === 'capital'}" aria-checked="${finAporte.tipo === 'capital'}">Aporte de capital</button>
      <button role="radio" data-aportetipo="emprestimo" aria-pressed="${finAporte.tipo === 'emprestimo'}" aria-checked="${finAporte.tipo === 'emprestimo'}">Empréstimo do acionista</button>
    </div>
    <p class="fin__note">${finAporte.tipo === 'capital' ? 'Como os R$ 156,3 mi de 2025: adiantamento para futuro aumento de capital. Não vira dívida.' : `Vira dívida com o acionista, corrigida pelo CDI (${Math.round(RATES.cdi * 100)}% ao ano).`} O dinheiro entra no caixa na semana que vem, depois da próxima rodada.</p>
    <button class="btn btn--primary" data-act="aporte" ${S.round >= 38 || (typeof donoLeft === 'function' && donoLeft() < 5) ? 'disabled' : ''}>Programar aporte de ${money(finAporte.valor)}</button>
    ${pend ? `<ul class="pendlist"><li class="eyebrow">Programado para a próxima rodada</li>${pend}</ul>` : ''}
    <p class="fin__total">Aportes na temporada: <b>${money(r1(F.aportes))}</b>${typeof donoLeft === 'function' ? ` · o acionista ainda libera <b>${money(donoLeft())}</b>` : ''}</p>
    <hr>
    <label class="deal__lbl" for="amortRange">Amortizar dívida: <b id="amortVal">${money(Math.min(finAmort, Math.max(0, F.caixa)))}</b></label>
    <input id="amortRange" type="range" min="1" max="${Math.max(1, Math.floor(F.caixa))}" step="1" value="${Math.min(finAmort, Math.max(1, Math.floor(F.caixa)))}" ${F.caixa < 1 ? 'disabled' : ''}>
    <button class="btn btn--ghost" data-act="amortizar" ${F.caixa < 1 ? 'disabled' : ''}>Pagar agora</button>
    <p class="fin__note">Paga primeiro os empréstimos bancários, depois o curto prazo, o acionista e o longo prazo.</p>`;
  const ar = $('#aporteRange'); ar.addEventListener('input', () => { finAporte.valor = +ar.value; $('#aporteVal').textContent = money(finAporte.valor); $('[data-act="aporte"]').textContent = `Programar aporte de ${money(finAporte.valor)}`; });
  $('#finSources').innerHTML = 'Fontes: ' + FIN_SOURCES.concat(MARKET_SOURCES).map((x) => `<a href="${x.url}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join(' · ') + '. Receitas de 2027, juros, parcelas e prêmios do Brasileirão são projeções do jogo.';
  const am = $('#amortRange'); am.addEventListener('input', () => { finAmort = +am.value; $('#amortVal').textContent = money(finAmort); });
}
// Caixa rodada a rodada: linha única, sem legenda, com leitura por toque/hover
function renderCashChart() {
  const H = S.fin.hist; const box = $('#finChart');
  if (H.length < 2) { box.innerHTML = '<p class="fin__empty">O gráfico do caixa aparece depois da 2ª rodada.</p>'; return; }
  const W = 560, Ht = 200, L = 46, Rp = 10, T = 12, B = 26;
  const pts = [{ r: -1, caixa: FIN0.caixa }].concat(H);
  const vals = pts.map((p) => p.caixa); let lo = Math.min(0, ...vals), hi = Math.max(...vals);
  const span = hi - lo || 1; const step = span > 300 ? 100 : span > 120 ? 50 : span > 50 ? 20 : 10;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x = (i) => L + (i / (pts.length - 1)) * (W - L - Rp); const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
  const grid = []; for (let v = lo; v <= hi; v += step) grid.push(`<line x1="${L}" x2="${W - Rp}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? 'zero' : ''}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.caixa).toFixed(1)}`).join('');
  const area = `${line}L${x(pts.length - 1).toFixed(1)} ${y(Math.max(lo, 0))}L${L} ${y(Math.max(lo, 0))}Z`;
  const ticks = pts.map((p, i) => (p.r >= 0 && ((p.r + 1) % 5 === 0) ? `<text x="${x(i)}" y="${Ht - 8}" text-anchor="middle">${p.r + 1}ª</text>` : '')).join('');
  box.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Caixa do Cruzeiro por rodada, de ${money(FIN0.caixa)} para ${money(H[H.length - 1].caixa)}">
    <g class="chart__grid">${grid.join('')}</g><g class="chart__x">${ticks}</g>
    <path d="${area}" class="chart__area"/><path d="${line}" class="chart__line"/>
    <line class="chart__cross" x1="0" x2="0" y1="${T}" y2="${Ht - B}" visibility="hidden"/><circle class="chart__dot" r="4.5" visibility="hidden"/>
    <rect class="chart__hit" x="${L}" y="0" width="${W - L - Rp}" height="${Ht}"/></svg><div class="chart__tip" hidden></div></div>
    <p class="chart__cap">Caixa em R$ milhões, rodada a rodada</p>`;
  const svg = $('svg', box), tip = $('.chart__tip', box), cross = $('.chart__cross', box), dot = $('.chart__dot', box);
  const show = (ev) => {
    const rc = svg.getBoundingClientRect(); const px = ((ev.clientX - rc.left) / rc.width) * W;
    const i = clamp(Math.round(((px - L) / (W - L - Rp)) * (pts.length - 1)), 0, pts.length - 1); const p = pts[i];
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(p.caixa)); dot.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.innerHTML = p.r < 0 ? `<b>Início</b><span>Caixa ${money(p.caixa)}</span>` : `<b>${p.r + 1}ª rodada</b><span>Caixa ${money(p.caixa)}</span><span>Entradas ${money(p.e)} · saídas ${money(p.o)}</span>${p.aporte ? `<span>Aporte ${money(p.aporte)}</span>` : ''}${p.loan ? `<span>Empréstimo ${money(p.loan)}</span>` : ''}`;
    const left = (x(i) / W) * rc.width; tip.style.left = `${clamp(left, 70, rc.width - 70)}px`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', show); svg.addEventListener('pointerleave', hide);
}

/* ================= Libertadores ================= */
const libCtx = () => ({ cruR: Math.log(Math.max(20, squadValue())) + (lineupStrength(S).ovr - refStrength().ovr) / 10 });
const libName = (id) => (id === 'CO4' && S.lib.colSlot === 'SFE' ? 'América de Cali' : LIB_T[id].n);
const libTag = (id) => `<span class="lbadge lbadge--${LIB_T[id].c.toLowerCase()}" aria-hidden="true">${id === 'CRU' ? 'CRU' : LIB_T[id].c}</span>`;
function libScorers(n) {
  const slots = FORMATIONS[S.formation]; const w = { ATA: 5, PE: 3, PD: 3, MEI: 2.4, VOL: 0.9, LD: 0.6, LE: 0.6, ZAG: 0.8, GOL: 0 };
  const xi = S.lineup.map((pid, i) => ({ pid, pos: slots[i][0] })).filter((x) => x.pid);
  return Array.from({ length: n }, () => PLAYER[weightedPick(xi, (x) => w[x.pos] || 0.3).pid].nome);
}
function libCruGame(h, a, label) {
  const ctx = libCtx(); const [hg, ag] = libGame(h, a, ctx, label === 'final');
  const home = h === 'CRU'; const gc = home ? hg : ag, go = home ? ag : hg;
  S.lineup.forEach((pid) => { if (pid && S.ps[pid]) S.ps[pid].energia = clamp(S.ps[pid].energia - 8, 0, 100); });
  if (home && label !== 'final') finExtra('libBilheteria', r1(TICKET * 1.3));
  const opp = libName(home ? a : h); const sc = libScorers(gc);
  const res = gc > go ? 'win' : gc === go ? 'draw' : 'loss';
  const verb = res === 'win' ? 'vence' : res === 'draw' ? 'empata com' : 'perde para';
  pushNews({
    tag: res, kicker: `Libertadores · ${label}`, title: `Cruzeiro ${verb} o ${opp} ${res === 'draw' ? `em ${gc} a ${go}` : `por ${gc} a ${go}`}${home ? ' no Mineirão' : ' fora de casa'}`,
    dek: `${home ? 'Cruzeiro' : opp} ${hg} x ${ag} ${home ? opp : 'Cruzeiro'}.${sc.length ? ` Gols celestes: ${listJoin(sc)}.` : ''} O time titular perdeu energia no jogo do meio de semana.`,
  });
  return [hg, ag];
}
function libPrize(usd, what) {
  const v = r1(usd * FX_USD); S.lib.prize = r1(S.lib.prize + v); finExtra('premios', v);
  return `${money(v)} (US$ ${String(usd).replace('.', ',')} mi) por ${what}`;
}
function libDoDraw(auto) {
  const L = S.lib; if (L.groups) return;
  const ctx = libCtx();
  L.colSlot = rand() < 0.5 ? 'BUC' : 'SFE'; L.quals = libPrelim(ctx);
  L.groups = libDraw(L.quals, L.colSlot);
  L.gi = L.groups.findIndex((g) => g.includes('CRU'));
  L.fx = L.groups.map(libGroupFixtures);
  L.stage = 'grupos';
  const rivals = L.groups[L.gi].filter((t) => t !== 'CRU').map(libName);
  pushNews({ tag: 'info', kicker: 'Libertadores · Sorteio', title: `Cruzeiro cai no Grupo ${LIB_GROUPS[L.gi]} com ${listJoin(rivals)}`, dek: `${auto ? 'O sorteio foi feito na data prevista, 17 de março. ' : ''}Vindos da fase prévia: ${listJoin(L.quals.map(libName))}. A estreia é depois da 8ª rodada do Brasileirão.`, sources: LIB_SOURCES });
}
function libMatchday(md, cru) {
  const L = S.lib; const ctx = libCtx();
  L.fx.forEach((games, gi) => games.filter((m) => m.md === md).forEach((m) => {
    if (m.h === 'CRU' || m.a === 'CRU') {
      [m.hg, m.ag] = cru || libCruGame(m.h, m.a, `${md + 1}ª rodada do Grupo ${LIB_GROUPS[gi]}`);
      const home = m.h === 'CRU'; const won = home ? m.hg > m.ag : m.ag > m.hg;
      if (home) libPrize(LIB_PRIZE.casa, 'jogo em casa');
      if (won) libPrize(LIB_PRIZE.vitoria, 'vitória');
    } else [m.hg, m.ag] = libGame(m.h, m.a, ctx);
  }));
}
function libCloseGroups() {
  const L = S.lib; const firsts = [], seconds = [];
  L.seed = {};
  L.groups.forEach((g, gi) => { const tb = libGroupTable(g, L.fx[gi]); firsts.push(tb[0].id); seconds.push(tb[1].id); L.seed[tb[0].id] = 100 - tb[0].pts; L.seed[tb[1].id] = 200 - tb[1].pts; });
  const tb = libGroupTable(L.groups[L.gi], L.fx[L.gi]); const pos = tb.findIndex((t) => t.id === 'CRU') + 1;
  if (pos <= 2) {
    L.stage = 'oitavas';
    L.ties = libR16(firsts, seconds).map(([a, b]) => ({ a, b, l1: null, l2: null, w: null, pen: false }));
    const t = L.ties.find((x) => x.a === 'CRU' || x.b === 'CRU'); const opp = libName(t.a === 'CRU' ? t.b : t.a);
    pushNews({ tag: 'win', kicker: 'Libertadores', title: `Cruzeiro avança em ${pos}º no Grupo ${LIB_GROUPS[L.gi]} e pega o ${opp} nas oitavas`, dek: `Premiação: ${libPrize(LIB_PRIZE.oitavas, 'chegar às oitavas')}. ${t.b === 'CRU' ? 'O Cruzeiro decide em casa.' : 'A volta é fora de casa.'}` });
  } else {
    L.stage = 'eliminado';
    pushNews({ tag: 'loss', kicker: 'Libertadores', title: `Cruzeiro termina em ${pos}º e cai na fase de grupos`, dek: pos === 3 ? 'O terceiro lugar leva o time para os playoffs da Copa Sul-Americana, em julho.' : 'A Raposa se despede do continente em 2027.' });
    if (pos === 3 && typeof sulaStart === 'function') sulaStart();
  }
}
function libKOLeg(phase, leg, cru, penW) {
  const L = S.lib; const ctx = libCtx(); const name = LIB_PHASE_NAME[phase];
  if (phase === 'final') {
    const t = L.ties[0]; const isCru = t.a === 'CRU' || t.b === 'CRU';
    const [hg, ag] = isCru ? (cru || libCruGame(t.a, t.b, 'final')) : libGame(t.a, t.b, ctx, true);
    t.l1 = [hg, ag]; t.pen = hg === ag; t.w = hg > ag ? t.a : ag > hg ? t.b : (isCru && penW ? penW : rand() < 0.5 ? t.a : t.b);
    L.done.push({ phase, ties: [t] });
    if (t.w === 'CRU') { L.stage = 'campeao'; pushNews({ tag: 'win', kicker: 'Libertadores', title: `CRUZEIRO É CAMPEÃO DA LIBERTADORES DE ${SEASON.yr}`, dek: `${t.pen ? 'Nos pênaltis, depois do empate. ' : ''}Premiação: ${libPrize(LIB_PRIZE.campeao, 'o título')}. É a terceira Libertadores da história celeste.` }); }
    else { L.stage = 'vice'; pushNews({ tag: 'loss', kicker: 'Libertadores', title: `Cruzeiro perde a final para o ${libName(t.w)}`, dek: `${t.pen ? 'A decisão foi para os pênaltis. ' : ''}Premiação: ${libPrize(LIB_PRIZE.vice, 'o vice-campeonato')}.` }); }
    return;
  }
  L.ties.forEach((t) => {
    const isCru = t.a === 'CRU' || t.b === 'CRU';
    if (leg === 0) t.l1 = isCru ? (cru || libCruGame(t.a, t.b, `ida das ${name}`)) : libGame(t.a, t.b, ctx);
    else {
      t.l2 = isCru ? (cru || libCruGame(t.b, t.a, `volta das ${name}`)) : libGame(t.b, t.a, ctx);
      const ga = t.l1[0] + t.l2[1], gb = t.l1[1] + t.l2[0];
      t.w = ga > gb ? t.a : gb > ga ? t.b : null;
      if (!t.w) { t.pen = true; t.w = isCru && penW ? penW : rand() < 0.5 + 0.05 * Math.sign(libR(t.a, ctx) - libR(t.b, ctx)) ? t.a : t.b; }
    }
  });
  if (leg === 0) return;
  L.done.push({ phase, ties: L.ties.map((t) => ({ ...t })) });
  const t = L.ties.find((x) => x.a === 'CRU' || x.b === 'CRU');
  const next = { oitavas: 'quartas', quartas: 'semi', semi: 'final' }[phase];
  if (t.w !== 'CRU') {
    L.stage = 'eliminado';
    pushNews({ tag: 'loss', kicker: 'Libertadores', title: `Cruzeiro é eliminado pelo ${libName(t.w)} nas ${name}`, dek: t.pen ? 'A vaga foi decidida nos pênaltis.' : `No agregado, ${t.l1[0] + t.l2[1]} a ${t.l1[1] + t.l2[0]} para o ${libName(t.a)}.` });
    return;
  }
  const winners = L.ties.map((x) => x.w); L.ties = [];
  for (let i = 0; i < winners.length; i += 2) { const [a, b] = libSeedPair(winners[i], winners[i + 1], (x) => L.seed[x] || 300); L.ties.push({ a, b, l1: null, l2: null, w: null, pen: false }); }
  L.stage = next;
  const nt = L.ties.find((x) => x.a === 'CRU' || x.b === 'CRU'); const opp = libName(nt.a === 'CRU' ? nt.b : nt.a);
  const usd = { quartas: LIB_PRIZE.quartas, semi: LIB_PRIZE.semi, final: 0 }[next];
  pushNews({ tag: 'win', kicker: 'Libertadores', title: `Cruzeiro elimina o ${libName(t.a === 'CRU' ? t.b : t.a)} e vai ${next === 'final' ? 'à final' : `às ${LIB_PHASE_NAME[next]}`}${next === 'final' ? '' : ` contra o ${opp}`}`, dek: `${t.pen ? 'Classificação nos pênaltis. ' : ''}${usd ? `Premiação: ${libPrize(usd, `chegar às ${LIB_PHASE_NAME[next]}`)}.` : `A final, em jogo único e campo neutro, será contra o ${opp}.`}` });
}
// Chamado depois de cada rodada do Brasileirão
function libAfterRound() {
  const L = S.lib; const r = S.round;
  if (r === LIB_SORTEIO && !L.groups && L.stage !== 'fora') libDoDraw(true);
}
// A partida do Cruzeiro é jogada como as do Brasileirão; aqui entram o resultado e o resto da rodada continental
function libApplyCru(c, cru, penW) {
  if (c.kind === 'grupo') {
    libMatchday(c.md, cru); // prêmios de jogo em casa e vitória já são pagos aqui
    if (c.md === 5) libCloseGroups();
    return;
  }
  libKOLeg(c.phase, c.leg, cru, penW);
}
function libNextLine() {
  const L = S.lib; const r = S.round + 1;
  if (LIB_MD[r] != null && L.groups && L.stage === 'grupos') {
    const m = L.fx[L.gi].find((x) => x.md === LIB_MD[r] && (x.h === 'CRU' || x.a === 'CRU'));
    return `No meio de semana tem Libertadores: ${libName(m.h)} x ${libName(m.a)}, ${LIB_MD[r] + 1}ª rodada do grupo.`;
  }
  const ko = LIB_KO[r];
  if (ko && L.stage === ko[0]) { const t = L.ties.find((x) => x.a === 'CRU' || x.b === 'CRU'); if (t) return `No meio de semana tem Libertadores: ${ko[0] === 'final' ? 'a final' : `${ko[1] ? 'volta' : 'ida'} das ${LIB_PHASE_NAME[ko[0]]}`} contra o ${libName(t.a === 'CRU' ? t.b : t.a)}.`; }
  return '';
}

/* ---------- Monte Carlo (em segundo plano, com cache) ---------- */
let libMC = { key: '', data: null, busy: false, draw: null };
function libKey() { return `${S.lib.groups ? S.lib.groups.flat().join('') : 'x'}|${Math.round(squadValue())}|${Math.round(lineupStrength(S).ovr)}`; }
function libEnsureMC() {
  const key = libKey(); if (libMC.key === key || libMC.busy) return;
  libMC.busy = true;
  const fixed = S.lib.groups && S.lib.stage === 'grupos' && !S.lib.fx.some((g) => g.some((m) => m.hg != null)) ? S.lib.groups : null;
  const ctx = libCtx(); const job = { ctx, fixed, drawN: S.lib.groups ? 0 : 12000, passN: 900, mcN: fixed ? 2500 : 3000 };
  // em paralelo, sem travar a tela; se o worker não der, calcula aqui mesmo
  const p = typeof LibWorker !== 'undefined' ? LibWorker.run(job) : null;
  if (p) {
    p.then((r) => { libMC = { key, data: r.data, busy: false, draw: r.draw }; if (libKey() === key) renderLib(); else libEnsureMC(); })
      .catch(() => { libMC.busy = false; libMC.key = ''; if (typeof LibWorker !== 'undefined') libEnsureMC(); });
    return;
  }
  setTimeout(() => {
    const draw = S.lib.groups ? null : libDrawStats(ctx, 12000);
    if (draw) draw.top.forEach((t) => { Object.assign(t, libGroupPass([t.ids[0], 'CRU', t.ids[1], t.ids[2]], ctx, 900)); });
    libMC = { key, data: libMonteCarlo(ctx, fixed ? 2500 : 3000, fixed), busy: false, draw };
    renderLib();
  }, 30);
}

/* ---------- Render da Libertadores ---------- */
function renderLib() {
  const L = S.lib; const box = $('#libBody');
  if (L.stage === 'fora') { box.innerHTML = `<div class="cup__out"><p class="eyebrow">Libertadores ${SEASON.yr}</p><h3>O Cruzeiro não disputa a Libertadores neste ano</h3><p>A vaga vem do G-6 do Brasileirão ou do título da Copa do Brasil. ${S.cups && S.cups.sula && S.cups.sula.stage ? 'Em compensação, a Raposa está na Sul-Americana.' : 'Neste ano a temporada é o Brasileirão e a Copa do Brasil.'}</p></div>`; return; }
  const started = L.groups && L.fx.some((g) => g.some((m) => m.hg != null));
  if (!started) libEnsureMC();
  const mc = libMC.key === libKey() ? libMC.data : null;
  const pct = (v) => `${v < 0.005 ? '<1' : Math.round(v * 100)}%`;
  const reach = mc ? [['Passar do grupo', mc.reach.oitavas], ['Quartas', mc.reach.quartas], ['Semifinal', mc.reach.semi], ['Final', mc.reach.final], ['Título', mc.reach.campeao]] : null;
  const status = {
    pre: `Sorteio em 17 de março, depois da ${LIB_SORTEIO}ª rodada`,
    grupos: `Fase de grupos · Grupo ${LIB_GROUPS[L.gi]}`, oitavas: 'Classificado para as oitavas de final', quartas: 'Nas quartas de final', semi: 'Na semifinal', final: 'Na final',
    eliminado: 'Eliminado', campeao: `Campeão da Libertadores de ${SEASON.yr}`, vice: 'Vice-campeão',
  }[L.stage];
  $('#libStatus').textContent = status;
  $('#libAct').innerHTML = !L.groups && S.round < LIB_SORTEIO ? '<button class="btn btn--primary" data-act="lib-draw">Fazer o sorteio agora</button>' : '';
  let html = '';
  if (!started) {
    html += reach ? `<dl class="lib__kpis">${reach.map(([l, v]) => `<div><dt>${l}</dt><dd>${pct(v)}</dd></div>`).join('')}</dl>` : '<p class="fin__note">Calculando milhares de Libertadores simuladas…</p>';
    html += `
      <p class="lib__how">${mc ? `${mc.n.toLocaleString('pt-BR')} simulações completas${L.groups ? ' a partir do grupo sorteado' : ': pré-Libertadores, sorteio com as regras da Conmebol, grupos e mata-mata'}.` : ''} A força de cada time vem do valor de mercado do elenco; o Cruzeiro usa o elenco e o onze que você montou. Mandante tem vantagem, e a altitude de La Paz, El Alto e Quito pesa.</p>`;
  }
  if (!L.groups && libMC.draw && libMC.key === libKey()) html += libAnalysis(libMC.draw);
  if (!L.groups) {
    const dr0 = libMC.key === libKey() && libMC.draw; const pv = (id) => (dr0 ? dr0.opp[id] || 0 : mc ? mc.opp[id] || 0 : 0);
    const col = (title, ids, note) => `<div class="pot"><h3>${title}</h3>${note ? `<p class="pot__note">${note}</p>` : ''}<ol>${ids.sort((a, b) => (pv(b) - pv(a)) || LIB_T[b].v - LIB_T[a].v).map((id) => {
      const v = pv(id); const t = LIB_T[id]; const veto = t.c === 'BRA' && !t.pre;
      return `<li title="${esc(t.how)}" class="${veto ? 'is-veto' : ''}">${libTag(id)}<span class="pot__name">${esc(libName(id))}<small>${esc(t.how)}${t.rk ? ` · ranking Conmebol ${t.rk}º` : ''}</small></span><span class="pot__val">${eur(t.v)}</span><span class="pot__bar"><i style="width:${Math.min(100, v * 400)}%"></i></span><b class="pot__pct">${veto ? '—' : mc ? pct(v) : '…'}</b></li>`;
    }).join('')}</ol></div>`;
    const pre = LIB_PRE2.concat(LIB_PRE1).filter((id) => !mc || (mc.opp[id] || 0) >= 0.01);
    html += `<div class="pots">
      ${col('Pote 1', LIB_POTS[0].filter((t) => LIB_T[t].c !== 'BRA').concat(LIB_POTS[0].filter((t) => LIB_T[t].c === 'BRA')), 'Palmeiras, Flamengo e Fluminense não podem cair com o Cruzeiro (mesmo país).')}
      ${col('Pote 3', LIB_POTS[2].filter((t) => t !== 'COLSLOT').concat(['BUC', 'SFE']), 'Bahia é brasileiro e fica fora. A vaga colombiana sai da final entre Bucaramanga e Santa Fe.')}
      ${col('Pote 4', LIB_POTS[3].concat(pre), 'Quatro vagas vêm da fase prévia, com Santos e Athletico. Esses podem cair com compatriotas.')}
    </div>
    <p class="pot__note">Pote 2, o do Cruzeiro: ${LIB_POTS[1].filter((t) => t !== 'CRU').map(libName).join(', ')}. Times do mesmo pote não se enfrentam na fase de grupos.</p>`;
  } else {
    const g = L.groups[L.gi]; const tb = started ? libGroupTable(g, L.fx[L.gi]) : g.map((id) => ({ id, pts: 0, j: 0, gp: 0, gc: 0 }));
    html += `<div class="libgrid"><div class="libgroup"><h3>Grupo ${LIB_GROUPS[L.gi]}</h3>
      <table class="standings standings--lib"><thead><tr><th>#</th><th>Clube</th><th>P</th><th>J</th><th>SG</th><th>Elenco</th></tr></thead><tbody>
      ${tb.map((t, i) => `<tr class="${t.id === 'CRU' ? 'is-cru' : ''} ${i < 2 ? 'z-lib' : ''}"><td class="pos">${i + 1}</td><td class="club">${libTag(t.id)}<span>${esc(libName(t.id))}</span></td><td class="pts">${t.pts}</td><td>${t.j}</td><td>${t.gp - t.gc > 0 ? '+' : ''}${t.gp - t.gc}</td><td>${eur(t.id === 'CRU' ? squadValue() : LIB_T[t.id].v)}</td></tr>`).join('')}
      </tbody></table>
      <ol class="libfx">${L.fx[L.gi].map((m) => { const rd = Object.keys(LIB_MD).find((k) => LIB_MD[k] === m.md); return `<li class="${m.h === 'CRU' || m.a === 'CRU' ? 'is-cru' : ''}"><span class="libfx__md">${m.md + 1}ª · após a ${rd}ª rod.</span><span>${esc(libName(m.h))}</span><b>${m.hg == null ? 'x' : `${m.hg} – ${m.ag}`}</b><span>${esc(libName(m.a))}</span></li>`; }).join('')}</ol></div>
      <div class="libko"><h3>Mata-mata</h3>${L.done.length || L.ties.length ? '' : '<p class="fin__note">Os dois primeiros de cada grupo vão às oitavas, em agosto. Ida e volta até a semifinal; final em jogo único.</p>'}
      ${L.done.map((ph) => `<p class="eyebrow">${LIB_PHASE_NAME[ph.phase]}</p><ul class="kolist">${ph.ties.map(koRow).join('')}</ul>`).join('')}
      ${L.ties.length && !['eliminado', 'campeao', 'vice'].includes(L.stage) ? `<p class="eyebrow">${LIB_PHASE_NAME[L.stage]} · em andamento</p><ul class="kolist">${L.ties.map(koRow).join('')}</ul>` : ''}
      ${L.prize ? `<p class="fin__total">Premiação acumulada: <b>${money(L.prize)}</b></p>` : ''}</div></div>`;
    if (!started && mc) {
      html += `<p class="lib__how">Outros grupos: ${L.groups.map((gr, i) => (i === L.gi ? '' : `<span class="libother"><b>${LIB_GROUPS[i]}</b> ${gr.map(libName).join(', ')}</span>`)).join('')}</p>`;
    }
  }
  box.innerHTML = html;
  $('#libSources').innerHTML = 'Fontes: ' + LIB_SOURCES.map((x) => `<a href="${x.url}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join(' · ') + '. Vagas ainda abertas aparecem como "a confirmar". Premiação de referência: edição 2025, convertida a R$ 5,50 por dólar.';
}
function koRow(t) {
  const sc = (l) => (l ? `${l[0]}–${l[1]}` : '–');
  const agg = t.l2 ? ` · agregado ${t.l1[0] + t.l2[1]}–${t.l1[1] + t.l2[0]}` : '';
  const cru = t.a === 'CRU' || t.b === 'CRU';
  return `<li class="${cru ? 'is-cru' : ''}"><span class="${t.w === t.a ? 'w' : ''}">${esc(libName(t.a))}</span><b>${sc(t.l1)}${t.l2 ? ` / ${t.l2[1]}–${t.l2[0]}` : ''}</b><span class="${t.w === t.b ? 'w' : ''}">${esc(libName(t.b))}</span><small>${agg}${t.pen ? ' · pênaltis' : ''}</small></li>`;
}

// Técnico pede verba: a diretoria decide pela confiança
function askBudget() {
  const m = S.mgr; if (!m || m.role !== 'tecnico') return;
  m.seen.verba = S.round;
  if (typeof donoLeft === 'function' && donoLeft() < 30) { toast('A diretoria avisa: o acionista já chegou ao teto de aportes desta temporada.'); save(); renderAll(); return; }
  if (rand() < 0.15 + (m.conf / 100) * 0.7) {
    S.fin.pend.push({ valor: 30, tipo: 'capital', id: `v${Date.now()}` }); m.conf = clamp100(m.conf - 2);
    pushNews({ tag: 'win', kicker: 'Bastidores', title: 'Diretoria libera R$ 30 milhões para reforços', dek: 'O pedido do técnico foi atendido. O dinheiro entra depois da próxima rodada.', img: 'cru' });
    toast('Pedido aceito: R$ 30 mi entram depois da próxima rodada.');
  } else { m.conf = clamp100(m.conf - 4); toast('A diretoria negou o pedido. A confiança caiu um pouco.'); }
  save(); renderAll();
}

/* Leitura do sorteio: grupos completos mais prováveis, perfil do grupo e favoritos por pote */
function libAnalysis(d) {
  const pct = (v) => `${v < 0.005 ? '<1' : v >= 0.995 ? '>99' : Math.round(v * 100)}%`;
  const best = (ids) => ids.slice().sort((a, b) => (d.opp[b] || 0) - (d.opp[a] || 0))[0];
  const p1 = best(LIB_POTS[0].filter((t) => LIB_T[t].c !== 'BRA'));
  const p3 = best(LIB_POTS[2].filter((t) => t !== 'COLSLOT' && LIB_T[t].c !== 'BRA').concat(['BUC', 'SFE']));
  const p4 = best(LIB_POTS[3].concat(LIB_PRE1, LIB_PRE2));
  const fav = (id, pot) => `<li><span class="lib__pot">Pote ${pot}</span>${libTag(id)}<b>${esc(libName(id))}</b><em>${pct(d.opp[id] || 0)}</em></li>`;
  const prop = (label, v) => `<li><span>${label}</span><b>${pct(v)}</b><i style="width:${Math.round(v * 100)}%"></i></li>`;
  const quals = Object.entries(d.quals).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return `<div class="libx">
    <div class="libx__fav"><h3>O adversário mais provável de cada pote</h3><ul class="libx__favs">${fav(p1, 1)}${fav(p3, 3)}${fav(p4, 4)}</ul>
      <p class="lib__how">Nenhum time é favorito de verdade: num pote de oito, a média seria 12,5%. Quem tem mais chance é quem tem menos restrição de país para cair no grupo do Cruzeiro.</p></div>
    <div class="libx__top"><h3>Os grupos completos mais prováveis</h3>
      <ol class="libx__groups">${d.top.map((t) => `<li><span class="libx__teams">${t.ids.map((id) => `${libTag(id)}<b>${esc(libName(id))}</b>`).join('')}</span><span class="libx__nums"><em>${(t.p * 100).toFixed(1).replace('.', ',')}% de sair</em><small>passa em ${pct(t.pass)} · 1º em ${pct(t.first)}</small></span></li>`).join('')}</ol>
      <p class="lib__how">Há ${d.distinct.toLocaleString('pt-BR')} grupos possíveis nos ${d.n.toLocaleString('pt-BR')} sorteios simulados, por isso nenhum passa de poucos por cento. A chance de passar vem de 900 fases de grupos simuladas para cada um.</p></div>
    <div class="libx__props"><h3>Como deve ser o grupo</h3><ul class="libx__bars">
      ${prop('Pelo menos um argentino', d.props.arg)}${prop('Boca Juniors ou River Plate', d.props.bocaRiver)}${prop('Jogo na altitude', d.props.alt)}${prop('Um colombiano', d.props.colombia)}${prop('Viagem para o norte do continente', d.props.longe)}${prop('Um brasileiro vindo da fase prévia', d.props.bra)}
    </ul>
    <h3>Quem deve sair da fase prévia</h3><ul class="libx__bars">${quals.map(([id, v]) => prop(esc(libName(id)), v)).join('')}</ul></div>
  </div>`;
}
