/* Prancheta Celeste — centro de treinamento e rede de olheiros.
   Treino individual: até 4 jogadores ganham um plano próprio. Ou puxam um atributo para cima (mais rápido
   nos jovens), ou aprendem uma posição vizinha, que passa a render como posição secundária. A carga
   extra cobra energia a cada jogo. A evolução normal (dev.js) continua por baixo.
   Olheiros: você manda observar uma região, uma posição e um perfil. Em algumas rodadas chega um
   relatório com os nomes que mais valem a pena e o potencial real de cada um. Sem olheiro, o potencial
   dos jovens do mercado aparece só como estimativa larga, que pode estar errada para cima ou para baixo. */

const TRN_MAX = 4, TRN_ATTR_CAP = 8, TRN_POS_JOGOS = 12, TRN_ENERGIA = 2;
const TRN_NEAR = {
  ZAG: ['VOL', 'LD', 'LE'], LD: ['ZAG', 'PD', 'LE'], LE: ['ZAG', 'PE', 'LD'], VOL: ['ZAG', 'MEI'],
  MEI: ['VOL', 'PE', 'PD', 'ATA'], PE: ['PD', 'ATA', 'MEI', 'LE'], PD: ['PE', 'ATA', 'MEI', 'LD'], ATA: ['PE', 'PD', 'MEI'],
};
const OLH_MAX = 2;
const OLH_REG = {
  A: { nome: 'Série A', dur: 2, custo: 0.25, f: (p) => S.divs && S.divs.A.includes(p.clubeId) },
  B: { nome: 'Série B', dur: 2, custo: 0.2, f: (p) => S.divs && S.divs.B.includes(p.clubeId) },
  gringos: { nome: 'Estrangeiros no Brasil', dur: 3, custo: 0.35, f: (p) => p.nat && p.nat !== 'Brasil' },
  fim: { nome: 'Contratos no fim', dur: 2, custo: 0.2, f: (p) => typeof p.ate === 'number' && p.ate <= S.yr },
};
const OLH_PERF = {
  promessa: { nome: 'Jovem promessa', f: (p) => ageOf(p) <= 22, score: (p) => potentialOf(p) * 1.4 - ovr(p) * 0.4 - Math.sqrt(p.preco || 0) * 2 },
  pronto: { nome: 'Pronto para jogar', f: (p) => ageOf(p) >= 22 && ageOf(p) <= 30, score: (p) => ovr(p) - Math.sqrt(p.preco || 0) * 1.6 },
  barato: { nome: 'Bom e barato', f: (p) => (p.preco || 0) <= 6, score: (p) => ovr(p) + (potentialOf(p) - ovr(p)) * 0.3 - (p.preco || 0) * 0.8 },
};

const trn = () => S.tr || (S.tr = { plans: [] });
const olh = () => S.olh || (S.olh = { miss: [], rel: [], know: {}, seq: 0 });
const trnLabels = (p) => (isGK(p.pos) ? ATTR.gol : ATTR.linha);
const trnAgeMul = (a) => (a <= 20 ? 1.25 : a <= 23 ? 1 : a <= 27 ? 0.75 : a <= 30 ? 0.5 : 0.3);
const trnPlanOf = (pid) => trn().plans.find((x) => x.pid === pid);
const fmt1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');

/* ---------- evolução: atributos treinados e posições aprendidas entram por cima do dev.js ---------- */
const _trnDevApply = devApply;
devApply = function (pid) {
  _trnDevApply(pid);
  const p = PLAYER[pid]; if (!p) return;
  const b = devBaseOf(p); if (!b.alt0) b.alt0 = p.alt.slice();
  const d = S.dev && S.dev[pid];
  if (d && d.a) p.attrs = b.attrs.map((v, i) => Math.round(clamp(v + (d.g || 0) + (d.a[i] || 0), 22, 99)));
  p.alt = b.alt0.concat(((d && d.alt) || []).filter((x) => !b.alt0.includes(x) && x !== p.pos));
};

function trnStart(pid, k, v) {
  const T = trn(); const p = PLAYER[pid]; if (!p || !inSquad(pid)) return 'Jogador fora do elenco.';
  if (trnPlanOf(pid)) return `${p.nome} já tem um plano.`;
  if (T.plans.length >= TRN_MAX) return `Já são ${TRN_MAX} planos. Encerre um antes.`;
  const d = S.dev[pid] || (S.dev[pid] = { g: 0, h: [] });
  if (k === 'attr') {
    const i = +v; if (!(i >= 0 && i < 6)) return 'Escolha um atributo.';
    if (!d.a) d.a = [0, 0, 0, 0, 0, 0];
    if (d.a[i] >= TRN_ATTR_CAP) return `${p.nome} já tirou tudo o que dava desse treino.`;
    T.plans.push({ pid, k, i, a0: d.a[i], r0: S.round, yr: S.yr });
  } else {
    if (!(TRN_NEAR[p.pos] || []).includes(v) || p.alt.includes(v)) return 'Posição indisponível para ele.';
    T.plans.push({ pid, k: 'pos', pos: v, prog: 0, r0: S.round, yr: S.yr });
  }
  return '';
}
function trnStop(pid) { const T = trn(); T.plans = T.plans.filter((x) => x.pid !== pid); }

// depois de cada jogo do Cruzeiro
function trnTick(sim) {
  const T = trn(); if (!T.plans.length) return;
  const played = new Set((sim.ratings || []).map((r) => r.pid));
  const done = [];
  T.plans.forEach((pl) => {
    const p = PLAYER[pl.pid]; const ps = S.ps[pl.pid];
    if (!p || !inSquad(pl.pid) || !ps) { pl.out = true; return; }
    if (ps.lesao > 0 && !played.has(pl.pid)) return; // lesionado não treina
    const d = S.dev[pl.pid] || (S.dev[pl.pid] = { g: 0, h: [] });
    if (pl.k === 'attr') {
      if (!d.a) d.a = [0, 0, 0, 0, 0, 0];
      let r = 0.1 * trnAgeMul(ageOf(p)) * (played.has(pl.pid) ? 1 : 0.75);
      if (ovr(p) >= potentialOf(p) + 1) r *= 0.5; // passou do teto: rende menos
      const before = p.attrs[pl.i];
      d.a[pl.i] = Math.min(TRN_ATTR_CAP, Math.round((d.a[pl.i] + r) * 1000) / 1000);
      devApply(pl.pid);
      if (d.a[pl.i] >= TRN_ATTR_CAP || p.attrs[pl.i] >= 95) { pl.out = true; done.push({ pl, p, before }); }
    } else {
      pl.prog = (pl.prog || 0) + (played.has(pl.pid) ? 1 : 0.7);
      if (pl.prog >= TRN_POS_JOGOS) {
        d.alt = (d.alt || []).concat([pl.pos]); devApply(pl.pid);
        pl.out = true; done.push({ pl, p });
      }
    }
    ps.energia = clamp(ps.energia - TRN_ENERGIA, 0, 100);
  });
  T.plans = T.plans.filter((x) => !x.out);
  done.forEach(({ pl, p }) => {
    const nm = trnLabels(p);
    pushNews(pl.k === 'pos'
      ? { tag: 'club', kicker: 'Centro de treinamento', title: `${p.nome} aprende a jogar como ${(POS_LABEL[pl.pos] || pl.pos).toLowerCase()}`, pid: p.id, img: 'cru',
        dek: `Depois de semanas de treino específico na Toca da Raposa II, ${p.nome} já rende na nova função quase como na de origem. A comissão técnica ganha mais uma opção para escalar.` }
      : { tag: 'club', kicker: 'Centro de treinamento', title: `${p.nome} chega a ${p.attrs[pl.i]} de ${nm[pl.i].toLowerCase()}`, pid: p.id, img: 'cru',
        dek: `O plano individual terminou: ${p.nome} ganhou ${Math.round(S.dev[p.id].a[pl.i] - (pl.a0 || 0))} pontos de ${nm[pl.i].toLowerCase()} com treino extra. A nota geral está em ${ovr(p)}.` });
  });
}

/* ---------- olheiros ---------- */
const olhKnow = (pid) => (S.olh && S.olh.know[pid]) || 0;
function olhPool(m) {
  const R = OLH_REG[m.reg], P = OLH_PERF[m.perf];
  return TM_PLAYERS.filter((p) => p.clubeId !== CRU && !inSquad(p.id) && !(S.mk.gone && S.mk.gone[p.id]) && R.f(p) && P.f(p) && (!m.pos || p.pos === m.pos));
}
function olhSend(reg, pos, perf) {
  const O = olh(); const R = OLH_REG[reg];
  if (!R || !OLH_PERF[perf]) return 'Escolha a região e o perfil.';
  if (O.miss.length >= OLH_MAX) return `Os ${OLH_MAX} olheiros já estão em campo.`;
  if (S.fin.caixa < R.custo) return 'Sem caixa para a viagem do olheiro.';
  finExtra('olheiro', -R.custo);
  O.miss.push({ id: ++O.seq, reg, pos: pos || '', perf, ini: S.round, fim: S.round + R.dur, yr: S.yr, custo: R.custo });
  return '';
}
function olhFinish(m) {
  const O = olh(); const P = OLH_PERF[m.perf];
  const pids = olhPool(m).map((p) => [p, P.score(p) + Math.random() * 3]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p]) => p.id);
  pids.forEach((pid) => { O.know[pid] = 1; });
  O.rel.unshift({ id: m.id, reg: m.reg, pos: m.pos, perf: m.perf, at: S.round, yr: S.yr, pids });
  O.rel = O.rel.slice(0, 6);
  const what = `${P.nome.toLowerCase()}${m.pos ? ` para ${(POS_LABEL[m.pos] || m.pos).toLowerCase()}` : ''} (${OLH_REG[m.reg].nome})`;
  const best = pids.map((id) => PLAYER[id]).filter(Boolean);
  pushNews({ tag: 'club', kicker: 'Mercado · olheiros', img: 'cru', pid: best[0] ? best[0].id : null,
    title: best.length ? `Olheiro entrega relatório: ${best.length} nomes de ${what}` : `Olheiro volta sem nomes de ${what}`,
    dek: best.length ? `${listJoin(best.map((p) => `${p.nome} (${p.clube}, ${ageOf(p)} anos)`))}. O relatório completo, com o potencial de cada um, está em Mercado › Olheiros.`
      : 'Nenhum jogador com esse perfil está disponível agora. Vale tentar outra região ou outra posição.' });
}
function olhTick() {
  const O = olh(); if (!O.miss.length) return;
  const due = O.miss.filter((m) => m.yr !== S.yr || S.round >= m.fim);
  O.miss = O.miss.filter((m) => !due.includes(m));
  due.forEach(olhFinish);
}

// potencial que o clube enxerga nos jovens de outros clubes: largo e fora do centro sem olheiro
const _trnPotLabel = potentialLabel;
potentialLabel = function (p) {
  if (!p || p.potH || inSquad(p.id) || ageOf(p) > 25) return _trnPotLabel(p);
  const pot = potentialOf(p); const now = ovr(p);
  if (olhKnow(p.id) >= 1) return String(Math.max(pot, now));
  const c = pot + (devHash(p.id + 'olh') - 0.5) * 8; const lo = Math.max(now, Math.round(c - 4)); const hi = Math.max(lo, Math.min(95, Math.round(c + 4)));
  return `${lo}–${hi}`;
};
const _trnMarketCard = marketCard;
marketCard = function (p, actions, extra = '') {
  if (p && p.id && !p.potH && !inSquad(p.id) && PLAYER[p.id] && ageOf(p) <= 25) {
    const k = olhKnow(p.id) >= 1;
    extra += `<p class="mcard__pot${k ? ' is-known' : ''}">Potencial <b>${esc(potentialLabel(PLAYER[p.id]))}</b> <small>${k ? 'relatório do olheiro' : 'estimativa, sem olheiro'}</small></p>`;
  }
  return _trnMarketCard(p, actions, extra);
};

// liga o treino e os olheiros ao fim de cada jogo
const _trnDevAfter = devAfterMatch;
devAfterMatch = function (sim) {
  const r = _trnDevAfter(sim);
  try { trnTick(sim); olhTick(); } catch (e) { console.error('treino', e); }
  return r;
};

/* ---------- tela: centro de treinamento ---------- */
let trnSel = '';
function trnOptions(p) {
  if (!p) return '';
  const d = S.dev[p.id]; const labels = trnLabels(p);
  const attrs = labels.map((l, i) => { const used = d && d.a ? d.a[i] : 0; return `<option value="attr:${i}" ${used >= TRN_ATTR_CAP ? 'disabled' : ''}>${esc(l)} · hoje ${p.attrs[i]}${used ? ` (+${fmt1(used)} já treinado)` : ''}</option>`; }).join('');
  const pos = isGK(p.pos) ? '' : (TRN_NEAR[p.pos] || []).filter((x) => !p.alt.includes(x)).map((x) => `<option value="pos:${x}">Aprender a jogar de ${esc((POS_LABEL[x] || x).toLowerCase())}</option>`).join('');
  return `<optgroup label="Puxar um atributo">${attrs}</optgroup>${pos ? `<optgroup label="Nova posição">${pos}</optgroup>` : ''}`;
}
function trnPlanHtml(pl) {
  const p = PLAYER[pl.pid]; const ps = S.ps[pl.pid]; if (!p) return '';
  const stopped = ps && ps.lesao > 0;
  let what, pct, info;
  if (pl.k === 'attr') {
    const a = (S.dev[pl.pid] && S.dev[pl.pid].a) || []; const got = (a[pl.i] || 0) - (pl.a0 || 0);
    what = `${trnLabels(p)[pl.i]} · ${p.attrs[pl.i]}`; pct = clamp((a[pl.i] || 0) / TRN_ATTR_CAP, 0, 1);
    info = `+${fmt1(got)} desde o início do plano · ${ageOf(p) <= 23 ? 'jovem, aprende rápido' : ageOf(p) <= 27 ? 'ritmo normal' : 'veterano, aprende devagar'}`;
  } else {
    what = `Nova posição: ${(POS_LABEL[pl.pos] || pl.pos).toLowerCase()}`; pct = clamp((pl.prog || 0) / TRN_POS_JOGOS, 0, 1);
    info = `faltam cerca de ${Math.max(1, Math.ceil(TRN_POS_JOGOS - (pl.prog || 0)))} jogos`;
  }
  return `<li class="trn__plan${stopped ? ' is-stopped' : ''}">${avatar(p, 'sm')}
    <div class="trn__who"><b>${esc(p.nome)}</b><small>${ageOf(p)} anos · nota ${ovr(p)} · potencial ${esc(potentialLabel(p))}</small></div>
    <div class="trn__what"><span>${esc(what)}</span><i class="trn__bar" style="--k:${Math.round(pct * 100)}%"></i><small>${stopped ? 'Parado: lesionado' : esc(info)}</small></div>
    <button class="btn btn--ghost" type="button" data-trn="stop:${p.id}">Encerrar</button></li>`;
}
function renderTreino() {
  const box = document.getElementById('trnBody'); if (!box) return;
  const T = trn();
  const free = S.squad.filter((id) => PLAYER[id] && !trnPlanOf(id)).sort((a, b) => ageOf(PLAYER[a]) - ageOf(PLAYER[b]) || ovr(PLAYER[b]) - ovr(PLAYER[a]));
  if (!free.includes(trnSel)) trnSel = free[0] || '';
  const full = T.plans.length >= TRN_MAX;
  const form = `<form class="trn__form" data-trnform>
      <label><span>Jogador</span><select id="trnPid" ${full ? 'disabled' : ''}>${free.map((id) => { const p = PLAYER[id]; return `<option value="${id}" ${id === trnSel ? 'selected' : ''}>${esc(p.nome)} · ${p.pos} · ${ageOf(p)} anos · ${ovr(p)} (pot. ${esc(potentialLabel(p))})</option>`; }).join('')}</select></label>
      <label><span>Foco</span><select id="trnFoco" ${full ? 'disabled' : ''}>${trnOptions(PLAYER[trnSel])}</select></label>
      <button class="btn btn--primary" type="submit" ${full || !trnSel ? 'disabled' : ''}>${full ? `${TRN_MAX} planos em andamento` : 'Começar plano'}</button>
    </form>`;
  const ev = S.squad.map((id) => (typeof devInfo === 'function' ? devInfo(id) : null) && { id, ...devInfo(id) }).filter(Boolean);
  const up = ev.filter((x) => x.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 5);
  const down = ev.filter((x) => x.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 3);
  const row = (x) => `<li><button class="who__btn" type="button" data-ficha="${x.id}">${avatar(PLAYER[x.id], 'sm')}<span>${esc(PLAYER[x.id].nome)}</span></button><b class="${x.diff > 0 ? 'is-up' : 'is-down'}">${x.start} → ${x.now}</b></li>`;
  box.innerHTML = `<div class="car__grid">
    <article class="car__card trn__main">
      <p class="eyebrow">Planos individuais · ${T.plans.length} de ${TRN_MAX}</p>
      <h3>Treino extra na Toca</h3>
      <p class="trn__dek">Cada plano dá treino a mais a um jogador a cada jogo do Cruzeiro, de qualquer competição. Jovens aprendem bem mais rápido. A carga extra custa ${TRN_ENERGIA} pontos de energia por jogo, e lesionado não treina.</p>
      ${T.plans.length ? `<ul class="trn__plans">${T.plans.map(trnPlanHtml).join('')}</ul>` : '<p class="mk__empty">Nenhum plano ainda. Escolha um jogador e o que ele deve treinar.</p>'}
      ${form}
    </article>
    <article class="car__card">
      <p class="eyebrow">Temporada ${S.yr}</p>
      <h3>Quem evoluiu</h3>
      ${up.length ? `<ul class="trn__ev">${up.map(row).join('')}</ul>` : '<p class="trn__dek">Ninguém subiu de nota ainda. Jovens crescem com minutos em campo, boas atuações e treino extra.</p>'}
      ${down.length ? `<p class="eyebrow trn__evh">Em queda</p><ul class="trn__ev">${down.map(row).join('')}</ul>` : ''}
      <p class="trn__dek">A carga e o foco tático do time ficam em <a href="#gestao">Gestão</a>, quando você é o técnico. Para achar reforços com potencial, mande os olheiros em <a href="#mercado" data-mktab-go="olheiros">Mercado › Olheiros</a>.</p>
    </article>
  </div>`;
}
document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'trnPid') { trnSel = e.target.value; const f = document.getElementById('trnFoco'); if (f) f.innerHTML = trnOptions(PLAYER[trnSel]); }
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest && e.target.closest('[data-trnform]'); if (!f) return;
  e.preventDefault();
  const pid = document.getElementById('trnPid').value; const [k, v] = (document.getElementById('trnFoco').value || '').split(':');
  const err = trnStart(pid, k, v); if (err) return toast(err);
  const p = PLAYER[pid]; trnSel = '';
  toast(k === 'pos' ? `${p.nome} começa a treinar como ${(POS_LABEL[v] || v).toLowerCase()}.` : `${p.nome} começa o treino extra de ${trnLabels(p)[+v].toLowerCase()}.`);
  save(); renderTreino();
});

/* ---------- tela: olheiros (aba do mercado) ---------- */
const olhSel = { reg: 'A', pos: '', perf: 'promessa' };
function olhActs(p) {
  if (inSquad(p.id)) return '<span class="badge badge--ink">No elenco</span>';
  if (S.mk.gone && S.mk.gone[p.id]) return '<span class="badge">Negociado</span>';
  if (!canNegotiate(p)) return '<span class="badge">Janela fechada</span>';
  if (S.mk.closed && S.mk.closed[p.id]) return '<span class="badge">Negociação encerrada nesta janela</span>';
  return `<button class="btn btn--primary" data-deal="${p.id}">${isFreeAgent(p) ? 'Contratar sem custo de transferência' : isPreDeal(p) ? 'Fazer pré-acordo' : 'Fazer proposta'}</button>`;
}
function olhHtml() {
  const O = olh(); const R = OLH_REG[olhSel.reg];
  const posOpts = [['', 'Qualquer posição']].concat(['GOL', 'ZAG', 'LD', 'LE', 'VOL', 'MEI', 'PE', 'PD', 'ATA'].map((x) => [x, POS_LABEL[x] || x]));
  const sel = (id, opts, cur) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const n = olhPool(olhSel).length;
  const busy = O.miss.length >= OLH_MAX;
  const head = `<div class="olh__head"><p class="eyebrow">Departamento de análise</p><h3>Rede de olheiros</h3>
    <p>Sem olheiro, o potencial dos jovens de outros clubes é só uma estimativa larga, que pode estar errada. Mande observar: em algumas rodadas chega um relatório com os melhores nomes do perfil e o potencial real de cada um. Você tem ${OLH_MAX} olheiros.</p></div>
    <form class="olh__form" data-olhform>
      <label><span>Onde</span>${sel('olhReg', Object.entries(OLH_REG).map(([k, r]) => [k, `${r.nome} · ${r.dur} rodadas · ${money(r.custo)}`]), olhSel.reg)}</label>
      <label><span>Posição</span>${sel('olhPos', posOpts, olhSel.pos)}</label>
      <label><span>Perfil</span>${sel('olhPerf', Object.entries(OLH_PERF).map(([k, r]) => [k, r.nome]), olhSel.perf)}</label>
      <button class="btn btn--primary" type="submit" ${busy ? 'disabled' : ''}>${busy ? 'Olheiros ocupados' : `Mandar observar · ${money(R.custo)}`}</button>
      <small class="olh__n">${n} jogador${n === 1 ? '' : 'es'} nesse perfil agora</small>
    </form>`;
  const miss = O.miss.length ? `<ul class="olh__miss">${O.miss.map((m) => `<li><b>${esc(OLH_PERF[m.perf].nome)}${m.pos ? ` · ${esc(POS_LABEL[m.pos] || m.pos)}` : ''}</b><span>${esc(OLH_REG[m.reg].nome)} · relatório depois da ${m.fim}ª rodada</span></li>`).join('')}</ul>` : '';
  const rel = O.rel.map((r) => {
    const ps = r.pids.map((id) => PLAYER[id]).filter(Boolean);
    return `<section class="olh__rel"><h4>${esc(OLH_PERF[r.perf].nome)}${r.pos ? ` · ${esc(POS_LABEL[r.pos] || r.pos)}` : ''} <small>${esc(OLH_REG[r.reg].nome)} · ${r.at ? `${r.at}ª rodada de ` : ''}${r.yr}</small></h4>
      ${ps.length ? ps.map((p) => marketCard(p, olhActs(p), `<p class="mcard__price">Pedida: <b>${money(p.preco)}</b> · Valor: <b>${eur(p.valor)}</b><br>Salário estimado: <b>${salTxt(p.sal)}</b></p>`)).join('') : '<p class="mk__empty">Ninguém com esse perfil estava disponível.</p>'}</section>`;
  }).join('');
  return head + miss + (rel || '<p class="mk__empty">Nenhum relatório ainda. O primeiro chega depois que um olheiro voltar de viagem.</p>');
}
document.addEventListener('change', (e) => {
  const id = e.target && e.target.id; if (!['olhReg', 'olhPos', 'olhPerf'].includes(id)) return;
  olhSel[{ olhReg: 'reg', olhPos: 'pos', olhPerf: 'perf' }[id]] = e.target.value; renderMarket();
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest && e.target.closest('[data-olhform]'); if (!f) return;
  e.preventDefault();
  const err = olhSend(olhSel.reg, olhSel.pos, olhSel.perf); if (err) return toast(err);
  const m = olh().miss[olh().miss.length - 1];
  toast(`Olheiro a caminho. O relatório chega depois da ${m.fim}ª rodada.`);
  save(); renderMarket(); if (typeof renderFinance === 'function') renderFinance();
});
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-trn],[data-mktab-go]'); if (!b) return;
  if (b.dataset.mktabGo) { mkTab = b.dataset.mktabGo; renderMarket(); return; }
  const [act, pid] = b.dataset.trn.split(':');
  if (act === 'stop') { const p = PLAYER[pid]; trnStop(pid); save(); renderTreino(); if (p) toast(`Plano de ${p.nome} encerrado. O que ele já ganhou fica.`); }
});

const _trnRenderAll = renderAll;
renderAll = function () { _trnRenderAll(); try { renderTreino(); } catch (e) { console.error('treino', e); } };
