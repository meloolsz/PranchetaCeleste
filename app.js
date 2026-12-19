/* Prancheta Celeste — interface */

const KEY = 'prancheta-celeste-2027-v2';
const r1 = (v) => Math.round(v * 10) / 10;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (v) => `R$ ${Math.abs(v) >= 1000 ? (v / 1000).toFixed(2).replace('.', ',') + ' bi' : (Number.isInteger(v) ? v : v.toFixed(1).replace('.', ',')) + ' mi'}`;
const eur = (v) => `€ ${v >= 1 ? (Number.isInteger(v) ? v : v.toFixed(1).replace('.', ',')) + ' mi' : Math.round(v * 1000) + ' mil'}`;
const salTxt = (v) => (v >= 1000 ? `R$ ${(v / 1000).toFixed(2).replace('.', ',')} mi/mês` : `R$ ${v} mil/mês`);

let S; // estado da temporada
let filter = 'todos';
let mkTab = 'todos';
let mkQ = { pos: '', club: '', sort: 'valor', q: '', fit: false, n: 24 };
let storageOK = true;

/* ================= Estado ================= */
const freshPs = () => ({ energia: 100, amarelos: 0, suspenso: 0, lesao: 0, gols: 0, assist: 0, jogos: 0, notas: 0 });
function freshState() {
  const ps = {};
  const realInj = typeof injMode !== 'function' || injMode() === 'real'; // escolha feita ao reiniciar
  SQUAD0.forEach((p) => { ps[p.id] = freshPs(); if (p.lesao && realInj) ps[p.id].lesao = p.lesao; });
  const table = {};
  Object.keys(TEAMS).forEach((id) => (table[id] = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0, forma: [] }));
  const st = {
    v: 3, formation: '4-2-3-1', lineup: Array(11).fill(null), estilo: 'equilibrado', pressao: 'media', round: 0,
    ps, table, cru: [], news: preseasonNews(), lastRound: null, rotate: false,
    squad: SQUAD0_IDS.slice(), nums: Object.fromEntries(SQUAD0.map((p) => [p.id, p.num])),
    fin: freshFin(), lib: freshLib(), mgr: freshMgr(), view: 'lista', mk: { tries: {}, closed: {}, offers: [], offersWindow: -1, renewed: {}, bought: {}, gone: {} },
    sel: null, selP: null, cups: freshCups(), min: typeof freshMin === 'function' ? freshMin() : null, upd: {}, cupGames: [], lastDate: null, pre: [], coach: null, coachLog: [], coachTries: {},
  };
  autoXI(st);
  return st;
}
function freshFin() { return { caixa: FIN0.caixa, divida: { ...FIN0.divida }, hist: [], pend: [], extra: [], aportes: 0, ent: 0, sai: 0 }; }
function freshLib() { return { groups: null, gi: -1, fx: [], stage: 'pre', ties: [], done: [], prize: 0, quals: null, colSlot: null }; }
function save() {
  if (!storageOK) return;
  const data = JSON.stringify({ ...S, sel: null, selP: null });
  if (!PCDB.set(KEY, data)) {
    // o jogo atual vem primeiro: se o espaço acabar, as cópias automáticas mais antigas dão lugar a ele
    if (!(typeof trimAuto === 'function' && trimAuto() && PCDB.set(KEY, data))) { storageOK = false; renderStorageNote(); return; }
  }
  if (typeof savesTick === 'function') savesTick(); // cópia automática a cada rodada jogada
}
function load() {
  try {
    const raw = PCDB.get(KEY); if (!raw) return null;
    const st = JSON.parse(raw);
    if (!st || ![2, 3].includes(st.v) || !FORMATIONS[st.formation]) return null;
    if (st.v === 2) { st.fin = freshFin(); st.fin.caixa = st.budget != null ? st.budget : FIN0.caixa; st.lib = freshLib(); delete st.budget; st.v = 3; }
    if (!st.mgr) st.mgr = freshMgr();
    if (!st.cups) { st.cups = freshCups(); st.cupGames = []; }
    // saves de antes do Mineiro: só entra quem ainda não jogou nada na temporada
    if (st.min === undefined) st.min = typeof freshMin === 'function' && !st.round && !(st.cupGames || []).length ? freshMin(st.yr || 2027) : { yr: st.yr || 2027, stage: 'skip' };
    if (!st.upd) st.upd = {};
    if (!st.pre) st.pre = [];
    if (st.coach === undefined) st.coach = null;
    if (!st.coachLog) st.coachLog = [];
    if (!st.coachTries) st.coachTries = {};
    if (!st.view) st.view = st.view2d ? '2d' : 'lista';
    if (typeof youthRegister === 'function') youthRegister(st);
    st.squad = st.squad.filter((id) => PLAYER[id]);
    st.squad.forEach((id) => { if (!st.ps[id]) st.ps[id] = freshPs(); });
    st.lineup = st.lineup.map((pid) => (pid && st.squad.includes(pid) ? pid : null));
    st.sel = null; st.selP = null;
    // matérias fixas da pré-temporada sempre na versão mais recente
    const pre = Object.fromEntries(preseasonNews().map((n) => [n.id, n]));
    st.news = st.news.map((n) => pre[n.id] || n);
    return st;
  } catch (e) { return null; }
}
function checkStorage() {
  if (PCDB.mode() === 'idb') { storageOK = true; return; }
  try { const k = '__pc_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); storageOK = true; } catch (e) { storageOK = false; }
}

const squadPlayers = (st = S) => st.squad.map((id) => PLAYER[id]);
const numOf = (pid) => (S && S.nums[pid]) || PLAYER[pid].num || '';
const inSquad = (pid) => S.squad.includes(pid);

/* ================= Escalação ================= */
function slotOrder(formation) {
  const pri = { GOL: 0, ATA: 1, ZAG: 2, MEI: 3, VOL: 4, LD: 5, LE: 6, PE: 7, PD: 8 };
  return FORMATIONS[formation].map((s, i) => i).sort((a, b) => pri[FORMATIONS[formation][a][0]] - pri[FORMATIONS[formation][b][0]]);
}
function bestFor(st, pos, used) {
  let best = null, bv = -1;
  st.squad.forEach((id) => {
    if (used.has(id) || !isAvailable(st, id)) return;
    const v = effectiveRating(st, id, pos); if (v > bv) { bv = v; best = id; }
  });
  return best;
}
function autoXI(st) {
  const used = new Set(); st.lineup = Array(11).fill(null);
  slotOrder(st.formation).forEach((i) => { const pid = bestFor(st, FORMATIONS[st.formation][i][0], used); if (pid) { st.lineup[i] = pid; used.add(pid); } });
}
function autoFix(st) {
  st.lineup = st.lineup.map((pid) => (pid && st.squad.includes(pid) && isAvailable(st, pid) ? pid : null));
  const used = new Set(st.lineup.filter(Boolean));
  slotOrder(st.formation).forEach((i) => { if (st.lineup[i]) return; const pid = bestFor(st, FORMATIONS[st.formation][i][0], used); if (pid) { st.lineup[i] = pid; used.add(pid); } });
}
function lineupProblems() {
  const probs = [];
  const n = S.lineup.filter(Boolean).length;
  if (n < 11) probs.push(`Faltam ${11 - n} jogador${11 - n > 1 ? 'es' : ''} na escalação.`);
  S.lineup.forEach((pid) => {
    if (!pid) return; const ps = S.ps[pid];
    if (suspendedFor(ps, curComp(S))) probs.push(`${PLAYER[pid].nome} está suspenso ${compIn(curComp(S))}.`);
    if (ps.lesao) probs.push(`${PLAYER[pid].nome} está lesionado.`);
  });
  return probs;
}
function placePlayer(pid, slot) {
  if (!isAvailable(S, pid)) { toast(`${PLAYER[pid].nome} não pode jogar: ${S.ps[pid].lesao ? 'está lesionado' : `está suspenso ${compIn(curComp(S))}`}.`); return; }
  const cur = S.lineup.indexOf(pid);
  if (cur === slot) { S.sel = null; S.selP = null; renderLineupArea(); return; }
  const prev = S.lineup[slot];
  if (cur >= 0) S.lineup[cur] = prev; // troca de posição dentro do campo
  S.lineup[slot] = pid;
  S.sel = null; S.selP = null; save(); renderLineupArea();
}
function swapSlots(a, b) { [S.lineup[a], S.lineup[b]] = [S.lineup[b], S.lineup[a]]; S.sel = null; S.selP = null; save(); renderLineupArea(); }
function onPlayerClick(pid) {
  if (S.sel != null) return placePlayer(pid, S.sel);
  const cur = S.lineup.indexOf(pid);
  if (S.selP === pid) { S.selP = null; return renderLineupArea(); }
  if (cur >= 0 && S.selP == null) { S.sel = cur; return renderLineupArea(); }
  if (!isAvailable(S, pid)) return toast(`${PLAYER[pid].nome} não pode jogar: ${S.ps[pid].lesao ? 'está lesionado' : `está suspenso ${compIn(curComp(S))}`}.`);
  const p = PLAYER[pid]; const slots = FORMATIONS[S.formation];
  const empty = slots.findIndex(([pos], i) => !S.lineup[i] && (pos === p.pos || p.alt.includes(pos)));
  if (empty >= 0) return placePlayer(pid, empty);
  S.selP = pid; renderLineupArea();
}
function onSlotClick(i) {
  if (S.selP) return placePlayer(S.selP, i);
  if (S.sel === i) S.sel = null;
  else if (S.sel != null) return swapSlots(S.sel, i);
  else S.sel = i;
  renderLineupArea();
}
function refit(prev) {
  const slots = FORMATIONS[S.formation]; const pool = prev.filter(Boolean);
  slotOrder(S.formation).forEach((i) => {
    let bi = -1, bv = -1;
    pool.forEach((pid, k) => { const v = ovrAt(PLAYER[pid], slots[i][0]); if (v > bv) { bv = v; bi = k; } });
    if (bi >= 0) { S.lineup[i] = pool[bi]; pool.splice(bi, 1); }
  });
}

/* ================= Rodada ================= */
function standings() {
  return Object.entries(S.table).map(([id, t]) => ({ id, ...t, sg: t.gp - t.gc }))
    .sort((a, b) => b.pts - a.pts || b.v - a.v || b.sg - a.sg || b.gp - a.gp || TEAMS[a.id].nome.localeCompare(TEAMS[b.id].nome));
}
const posOf = (id) => standings().findIndex((r) => r.id === id) + 1;
function applyResult(h, a, hg, ag) {
  const H = S.table[h], A = S.table[a];
  H.j++; A.j++; H.gp += hg; H.gc += ag; A.gp += ag; A.gc += hg;
  if (hg > ag) { H.v++; A.d++; H.pts += 3; H.forma.push('V'); A.forma.push('D'); }
  else if (hg < ag) { A.v++; H.d++; A.pts += 3; A.forma.push('V'); H.forma.push('D'); }
  else { H.e++; A.e++; H.pts++; A.pts++; H.forma.push('E'); A.forma.push('E'); }
  H.forma = H.forma.slice(-5); A.forma = A.forma.slice(-5);
}
// Próximo compromisso do Cruzeiro: um jogo de copa no meio de semana ou a rodada do Brasileirão
function nextFixture() {
  if (S.round >= 38) return null;
  const c = cupPending();
  const cup = c ? { ...c, date: slotDate(S.round) } : null;
  // Campeonato Mineiro: entra quando a data dele vem antes do próximo jogo de copa ou do Brasileirão
  if (typeof minFixture === 'function' && S.min) {
    const lim = (cup ? cup.date : roundDate(S.round)).getTime();
    minCatchUp(lim); const m = minFixture(); if (m && m.date.getTime() < lim) return m;
  }
  if (cup) return cup;
  const g = cruzeiroGame(S.round); const home = g.h === CRU;
  return { comp: 'br', home, oppId: home ? g.a : g.h, round: S.round, date: roundDate(S.round), label: `Brasileirão · Rodada ${S.round + 1} de 38` };
}
// Recuperação: cerca de 2,1 pontos de energia por dia entre um jogo e outro (uma semana cheia devolve ~18)
const REC_PER_DAY = 2.1;
function recoverAfter(fromDate) {
  const nx = nextFixture(); if (!nx) return;
  const days = clamp((nx.date - fromDate) / 864e5, 2, 14);
  S.squad.forEach((id) => { const ps = S.ps[id]; ps.energia = clamp(ps.energia + days * REC_PER_DAY + mgrRecovery(), 0, 100); });
}
// Efeitos da partida no elenco: suspensões, lesões, cansaço e números
function postMatch(sim, league) {
  const newsOut = [];
  const comp = sim.comp || 'br';
  // suspensão só se cumpre em jogo da mesma competição; lesão passa com o tempo, em qualquer jogo
  S.squad.forEach((id) => { const ps = S.ps[id]; if (ps.suspenso && (ps.suspC || 'br') === comp) ps.suspenso--; if (ps.lesao) { ps.lesao--; if (ps.lesao && rand() < mgrMedHeal()) ps.lesao--; } });
  const drain = 15 + TACTICS.pressao[S.pressao].drain;
  sim.ratings.forEach(({ pid, nota }) => {
    const ps = S.ps[pid]; const pf = sim.perf[pid];
    ps.jogos++; ps.gols += pf.g; ps.assist += pf.a; ps.notas += nota;
    if (!league) { ps.cj = (ps.cj || 0) + 1; ps.cg = (ps.cg || 0) + pf.g; }
    ps.energia = clamp(ps.energia - drain * (pf.sub ? 0.5 : 1), 0, 100);
    // regra de cada competição: vermelho tira do próximo jogo; o terceiro amarelo também (contagem separada por torneio)
    if (pf.r) { ps.suspenso = 1; ps.suspC = comp; newsOut.push({ type: 'susp', pid, why: pf.y === 2 ? 'expulsão por dois amarelos' : 'cartão vermelho direto', comp }); }
    else if (pf.y) {
      const n = yellowsIn(ps, comp) + pf.y;
      if (n >= 3) { setYellows(ps, comp, 0); ps.suspenso = 1; ps.suspC = comp; newsOut.push({ type: 'susp', pid, why: 'terceiro cartão amarelo', comp }); }
      else setYellows(ps, comp, n);
    }
    if (pf.inj) { ps.lesao = pf.inj; newsOut.push({ type: 'inj', pid, n: pf.inj }); }
  });
  if (typeof devAfterMatch === 'function') devAfterMatch(sim); // jovens crescem, veteranos caem
  return newsOut;
}
function setYellows(ps, comp, n) { if (comp === 'br') ps.amarelos = n; else { ps.cAm = ps.cAm || {}; ps.cAm[comp] = n; } }
function compIn(comp) { return comp === 'br' ? 'no Brasileirão' : comp === 'min' ? 'no Campeonato Mineiro' : `na ${CARD_COMP[comp]}`; }
// guarda a competição do próximo jogo (vale para suspensões) e zera os amarelos da Libertadores antes da semifinal
function syncComp(nx) {
  S.nextComp = nx ? nx.comp : 'br';
  if (nx && nx.comp === 'lib' && nx.phase === 'semi' && nx.leg === 0 && !S.libCardReset) {
    S.libCardReset = true; S.squad.forEach((id) => { const ps = S.ps[id]; if (ps && ps.cAm) ps.cAm.lib = 0; });
    pushNews({ tag: 'club', kicker: 'Libertadores', title: 'Cartões amarelos zerados para a semifinal', dek: 'Pelo regulamento de 2026, os amarelos acumulados até as quartas não contam mais. Só cumpre suspensão quem já estava suspenso.', img: 'cru' });
  }
}
function playRound(opts = {}) {
  const nx = nextFixture(); if (!nx) return null;
  syncComp(nx);
  const probs = lineupProblems();
  if (probs.length) { openFixDlg(probs); return null; }
  if (S.mgr.role && S.mgr.fired) { toast('Você foi demitido. Decida o seu futuro na seção Gestão.'); goTo('gestao'); return null; }
  if (S.mgr.role && S.mgr.ev) { openMgrEvent(); return null; }
  S.lastDate = nx.date.getTime();
  if (nx.comp !== 'br') return playCup(nx, opts);
  const sim = simulateCruzeiroMatch(S, S.round);
  sim.nx = nx;
  return opts.defer ? sim : commitMatch(sim);
}
// Aplica o resultado: tabela, elenco, notícias e dinheiro. Ao vivo, roda só no apito final.
function commitMatch(sim) {
  if (sim.committed || sim.amistoso) return sim; // amistoso online não entra na temporada
  sim.committed = true;
  if (sim.nx.comp !== 'br') return commitCup(sim);
  const nx = sim.nx; const r = sim.round;
  const wasLeader = posOf(CRU) === 1 && r > 0;
  const roundResults = FIXTURES[r].map((m) => {
    if (m.h === CRU || m.a === CRU) return { h: m.h, a: m.a, hg: sim.hg, ag: sim.ag };
    return { h: m.h, a: m.a, ...quickSim(m.h, m.a) };
  });
  roundResults.forEach((g) => { learnGame(S, g.h, g.a, g.hg, g.ag); applyResult(g.h, g.a, g.hg, g.ag); });
  S.lastRound = roundResults;
  if (typeof leagueRecord === 'function') leagueRecord(sim, roundResults, r); // artilharia, médias e seleção da rodada
  const newsOut = postMatch(sim, true);
  S.cru.push({ round: r, h: sim.h, a: sim.a, hg: sim.hg, ag: sim.ag, gc: sim.gc, go: sim.go, oppId: sim.oppId, home: sim.home, comp: 'br' });
  S.round++;
  const pos = posOf(CRU);
  S.news.unshift(...extraNews(newsOut, r));
  S.news.unshift(chronicle(sim, pos));
  if (typeof resultCardData === 'function') S.news[0].card = resultCardData(sim); // dados do card do resultado
  if (pos === 1 && !wasLeader && S.round >= 2) S.news.unshift(leaderNews());
  contractEvents();
  if (typeof marketTick === 'function') marketTick(); // propostas espontâneas e validade das ofertas
  libAfterRound();
  if (S.round === 38) { finalPrize(); S.news.unshift(finalNews()); }
  financeRound(sim, r);
  if (typeof fpfCheck === 'function') fpfCheck(r); // fair play financeiro ao fim de cada turno
  mgrAfterRound(sim);
  if (typeof carreiraAfterMatch === 'function') carreiraAfterMatch(sim); // desafio, histórias e conquistas
  if (typeof pressPrepare === 'function') pressPrepare(sim); // coletiva depois do jogo
  recoverAfter(nx.date);
  projCache = null;
  S.news = compactNews(S.news);
  save();
  return sim;
}
// Jogo de copa: o resultado alimenta a chave, a premiação e as notícias
function playCup(nx, opts = {}) {
  const sim = simulateMatch(S, { oppId: nx.oppId, home: nx.home, neutral: !!nx.neutral, comp: nx.comp, label: nx.label, venue: nx.venue || null, round: S.round });
  sim.nx = nx;
  return opts.defer ? sim : commitMatch(sim);
}
function commitCup(sim) {
  const nx = sim.nx;
  cupResolve(nx, sim);
  learnGame(S, sim.h, sim.a, sim.hg, sim.ag, !!nx.neutral);
  const newsOut = postMatch(sim, false);
  S.cupGames.push({ comp: nx.comp, key: nx.key, date: nx.date.getTime(), label: nx.label, h: sim.h, a: sim.a, hg: sim.hg, ag: sim.ag, gc: sim.gc, go: sim.go, oppId: sim.oppId, home: sim.home, pens: sim.pens || null });
  S.news.unshift(...extraNews(newsOut, S.round));
  S.news.unshift(cupNews(sim, nx));
  if (typeof resultCardData === 'function') S.news[0].card = resultCardData(sim);
  mgrAfterRound(sim);
  if (typeof carreiraAfterMatch === 'function') carreiraAfterMatch(sim);
  if (typeof pressPrepare === 'function') pressPrepare(sim);
  recoverAfter(nx.date);
  S.news = compactNews(S.news);
  save();
  return sim;
}
// Fim de contrato do Cássio, fim dos empréstimos e abertura da janela
function contractEvents() {
  SQUAD0.forEach((p) => {
    if (!p.saiNaRodada || S.round !== p.saiNaRodada || !inSquad(p.id) || (S.yr || 2027) > 2027) return;
    if (p.id === 'cassio' && S.mk.renewed.cassio) return;
    if (p.compra && S.mk.bought[p.id]) return;
    removeFromSquad(p.id);
    const why = p.emprestimo ? `O empréstimo terminou em ${p.emprestimo} e ele volta ao clube de origem.` : `O contrato terminou em ${p.contrato} sem renovação.`;
    pushNews({ tag: 'alert', kicker: 'Elenco', title: `${p.nome} deixa o Cruzeiro`, dek: why });
  });
  if (S.round === WIN2[0]) arrivePreDeals();
  if (S.round === WIN2[0]) pushNews({ tag: 'info', kicker: 'Mercado', title: 'Janela do meio do ano está aberta', dek: `Até 11 de setembro, a ${WIN2[1]}ª rodada, dá para contratar e vender atletas de qualquer clube.`, img: 'cru' });
  if (S.round === WIN1_END + 1) pushNews({ tag: 'info', kicker: 'Mercado', title: 'Fecha a primeira janela de transferências', dek: 'A partir de agora, só atletas sem contrato podem ser registrados até 20 de julho.', img: 'cru' });
  const back = MARKET.filter((p) => p.tipo === 'cedido' && p.volta === S.round);
  if (back.length) pushNews({ tag: 'info', kicker: 'Elenco', title: `Fim dos empréstimos: ${listJoin(back.map((p) => p.nome))} voltam ao Cruzeiro`, dek: 'Eles podem ser reintegrados ao elenco na aba Emprestados do mercado.', pid: back[0].id });
}

/* ================= Mercado ================= */
// Janelas da CBF, estimadas pelo calendário de 2026: até 3 de março e de 20 de julho a 11 de setembro.
// Na tabela do jogo, isso dá até a 4ª rodada e da 19ª à 25ª. Atleta sem contrato pode ser registrado a qualquer momento.
const WIN1_END = 4, WIN2 = [19, 25];
const SQUAD_MIN = 20; // abaixo disso não dá para liberar ninguém
const windowOpen = () => S.round <= WIN1_END || (S.round >= WIN2[0] && S.round <= WIN2[1]);
const windowId = () => (S.round <= WIN1_END ? 0 : 1);
const isFreeAgent = (p) => ['base', 'retorno', 'renovar'].includes(p.tipo) || (p.tipo === 'livre' && p.ate <= 2026);
// Fora da janela dá para negociar: o acordo é fechado e o atleta chega quando a janela abrir (pré-acordo)
const canNegotiate = (p) => windowOpen() || isFreeAgent(p) || nextWindowRound() != null;
const nextWindowRound = () => (S.round < WIN2[0] ? WIN2[0] : null);
const isPreDeal = (p) => !windowOpen() && !isFreeAgent(p);
function windowText() {
  if (S.round <= WIN1_END) return `Janela aberta até 3 de março · faltam ${WIN1_END - S.round + 1} rodada${WIN1_END - S.round ? 's' : ''}`;
  if (windowOpen()) return `Janela do meio do ano aberta até 11 de setembro · faltam ${WIN2[1] - S.round + 1} rodada${WIN2[1] - S.round ? 's' : ''}`;
  if (S.round < WIN2[0]) return `Janela fechada até 20 de julho (${WIN2[0]}ª rodada). Dá para fechar pré-acordos agora: o jogador chega quando a janela abrir. Livres assinam na hora`;
  return 'Janela fechada até 2028. Jogadores livres ainda podem assinar';
}
function ensureOffers() {
  if (!windowOpen() || S.mk.offersWindow === windowId()) return;
  S.mk.offersWindow = windowId();
  S.mk.offers = S.mk.offers.filter((o) => o.status === 'aceita' || (o.exp != null && o.status === 'aberta')); // espontâneas seguem até expirar
  OFFER_DEF.forEach((o) => {
    if (!inSquad(o.pid) || rand() > o.p) return;
    const valor = Math.round(o.min + rand() * (o.max - o.min));
    S.mk.offers.push({ id: `${o.pid}-${windowId()}`, pid: o.pid, clube: o.clube, valor, status: 'aberta', pediu: false });
  });
  save();
}
function freeNumber(pref) {
  const used = new Set(S.squad.map((id) => S.nums[id]));
  if (pref && !used.has(pref)) return pref;
  return FREE_NUMS.find((n) => !used.has(n)) || 90 + S.squad.length;
}
function addToSquad(pid) {
  const p = PLAYER[pid];
  S.squad.push(pid);
  S.nums[pid] = freeNumber(p.num);
  if (!S.ps[pid]) { S.ps[pid] = freshPs(); if (p.lesionado) S.ps[pid].lesao = 3; }
  S.mk.gone[pid] = false;
}
function removeFromSquad(pid) {
  S.squad = S.squad.filter((id) => id !== pid);
  S.lineup = S.lineup.map((id) => (id === pid ? null : id));
  S.mk.gone[pid] = true;
  autoFix(S);
}
function pushNews(n) { S.news.unshift({ id: `n${Date.now()}${Math.floor(rand() * 1e4)}`, round: S.round, body: [], ...n }); }
function marketList(tab) {
  if (tab === 'alvos') return MARKET.filter((p) => p.tipo === 'alvo');
  if (tab === 'contratos') return MARKET.filter((p) => p.tipo === 'renovar' || p.tipo === 'base');
  if (tab === 'emprestados') return MARKET.filter((p) => p.tipo === 'retorno' || p.tipo === 'cedido');
  return [];
}
function canAdd() { return S.squad.length + (S.pre ? S.pre.length : 0) < SQUAD_MAX; }

// Chance de o clube aceitar a proposta
function acceptChance(p, valor) {
  const ratio = valor / (p.preco * (1 - scoutDisc()));
  let c = clamp((ratio - 0.8) / 0.3, 0, 1) * (p.interesse || 0.7);
  if (ratio >= 1) c += 0.2;
  return clamp(c, 0, 0.95);
}
function chanceLabel(c) { return c >= 0.7 ? 'alta' : c >= 0.4 ? 'média' : c >= 0.15 ? 'baixa' : 'muito baixa'; }

// Compra: entrada à vista e o restante vira dívida de transferência, paga ao longo da temporada
const entradaOf = (valor) => r1(valor * UPFRONT);
function payTransfer(valor) {
  const e = entradaOf(valor);
  S.fin.caixa = r1(S.fin.caixa - e); S.fin.divida.transf = r1(S.fin.divida.transf + valor - e);
  if (valor) S.fin.extra.push({ k: 'compras', v: -e });
  return e;
}
function sign(pid, valor, verbo) {
  const p = PLAYER[pid];
  if (typeof fpfBlocks === 'function' && fpfBlocks(p)) return;
  if (isPreDeal(p) && !verbo) return preSign(pid, valor);
  const e = payTransfer(valor);
  addToSquad(pid);
  const titles = {
    alvo: `Cruzeiro anuncia a contratação de ${p.nome}`,
    renovar: `${p.nome} fica no Cruzeiro em 2027`,
    base: `${p.nome} é promovido ao elenco profissional`,
    retorno: `${p.nome} é reintegrado ao elenco celeste`,
    cedido: `${p.nome} volta de empréstimo e é reintegrado ao elenco`,
    livre: `Cruzeiro anuncia ${p.nome}, ex-${p.clube}`,
  };
  pushNews({
    tag: 'win', kicker: 'Mercado', pid, title: verbo || titles[p.tipo] || titles.alvo,
    dek: `${POS_LABEL[p.pos]}, ${ROLES[p.funcao].nome.toLowerCase()}${p.clube && p.tipo === 'livre' ? `, ex-${p.clube}` : ''}. ${valor ? `Custo de ${money(valor)}: ${money(e)} de entrada e ${money(r1(valor - e))} parcelados.` : 'Sem custo de transferência.'} Salário estimado de ${salTxt(p.sal)}. Vai usar a camisa ${S.nums[pid]}.`,
  });
  if (p.tipo !== 'base') mgrOnSign();
  save(); renderAll();
  toast(`${p.nome} chegou ao elenco com a camisa ${S.nums[pid]}.`);
}
// Pré-acordo: paga a entrada agora, o atleta é registrado na abertura da janela
function preSign(pid, valor) {
  const p = PLAYER[pid]; const e = payTransfer(valor); const when = nextWindowRound();
  S.pre.push({ pid, valor, r: when });
  pushNews({ tag: 'win', kicker: 'Mercado', pid, title: `Cruzeiro fecha pré-acordo com ${p.nome}`, dek: `O ${p.clube} aceitou ${money(valor)}: ${money(e)} de entrada agora e ${money(r1(valor - e))} parcelados. ${p.nome} se apresenta na abertura da janela, antes da ${when + 1}ª rodada.` });
  mgrOnSign(); save(); renderAll();
  toast(`Pré-acordo fechado: ${p.nome} chega antes da ${when + 1}ª rodada.`);
}
const preDealOf = (pid) => S.pre.find((x) => x.pid === pid);
function arrivePreDeals() {
  const due = S.pre.filter((x) => S.round >= x.r); if (!due.length) return;
  S.pre = S.pre.filter((x) => S.round < x.r);
  due.forEach((x) => addToSquad(x.pid));
  pushNews({ tag: 'win', kicker: 'Mercado', title: `${listJoin(due.map((x) => PLAYER[x.pid].nome))} ${due.length > 1 ? 'são registrados' : 'é registrado'} e já ${due.length > 1 ? 'podem' : 'pode'} jogar`, dek: 'A janela abriu e os pré-acordos foram confirmados na CBF.', pid: due[0].pid });
}
function sell(pid, valor, clube) {
  const p = PLAYER[pid];
  if (inSquad(pid)) removeFromSquad(pid); else S.mk.gone[pid] = true;
  S.fin.caixa = r1(S.fin.caixa + valor); S.fin.extra.push({ k: 'vendas', v: valor });
  pushNews({ tag: 'info', kicker: 'Mercado', pid, title: `${p.nome} é negociado com ${clube.startsWith('Clube') ? 'um ' + clube.toLowerCase() : 'o ' + clube}`, dek: `O Cruzeiro recebe ${money(valor)} e reforça o caixa para buscar reposições.` });
  save(); renderAll();
}

/* ================= Notícias ================= */
function preseasonNews() {
  return [
    {
      id: 'pre-mercado', round: -1, tag: 'info', img: 'cru', kicker: 'Mercado · 14 de dezembro',
      title: 'Cruzeiro prioriza a defesa e quer enxugar o ataque para 2027',
      dek: 'A diretoria busca laterais e zagueiro. Wanderson e Marquinhos estão na lista de negociáveis, e o clube quer reduzir a folha salarial.',
      body: [
        'Depois de sofrer mais gols em 2026 do que em 2025, o Cruzeiro definiu o sistema defensivo como prioridade no mercado. O presidente Pedro Lourenço disse que, do meio para frente, o time está bem servido e só contrata se alguém sair.',
        'Para a lateral direita, o clube aposta em William, que renovou por um ano, e em Kauã Moraes, mas quer mais uma peça. Vitinho, do Botafogo, cria da Toca, é o nome que mais agrada. Na esquerda, o Cuiabá recusou uma oferta de US$ 2 milhões pelo jovem Lorenzo.',
        'No ataque, a ideia é negociar atletas com pouco protagonismo, como Wanderson e Marquinhos. Wesley, João Costa e Lucho Rodríguez estão emprestados por clubes sauditas até o meio de 2027.',
        'Na Prancheta, a primeira janela vai até 3 de março (4ª rodada) e a segunda de 20 de julho a 11 de setembro (19ª à 25ª rodada), datas estimadas pelo calendário da CBF de 2026. Atletas sem contrato assinam a qualquer momento. Preços, chances de acerto e propostas recebidas são simulações do jogo.',
      ],
      sources: SOURCES.slice(0, 2).concat(SOURCES[7]),
    },
    {
      id: 'pre-elenco', round: -1, tag: 'info', pid: 'william', kicker: 'Elenco',
      title: 'Fagner se despede; William renova e Villalba acerta até 2028',
      dek: 'Dos cinco jogadores em fim de contrato, dois laterais ficam. Viña tende a voltar ao Flamengo, e Bruno Rodrigues depende de acordo com o Palmeiras.',
      body: [
        'O Cruzeiro oficializou em 10 de dezembro a saída do lateral-direito Fagner, de 37 anos, depois de duas temporadas e 49 jogos. No mesmo dia, anunciou a renovação de William até dezembro de 2027.',
        'Lucas Villalba, que joga na zaga e na lateral esquerda, chegou a acordo para renovar até o fim de 2028. O uruguaio Matías Viña, emprestado pelo Flamengo, deve voltar ao clube carioca porque o Cruzeiro teria de pagar o salário integral.',
        'Bruno Rodrigues tem o aval de Artur Jorge para ficar, mas a permanência depende de um novo acordo com o Palmeiras. Na Prancheta, Viña e Bruno aparecem no mercado, na aba de contratos.',
      ],
      sources: [SOURCES[2], SOURCES[3], SOURCES[4]],
    },
    {
      id: 'pre-gabigol', round: -1, tag: 'info', pid: 'gabigol', kicker: 'Mercado',
      title: 'Santos quer manter Gabigol, e o Cruzeiro pede compensação',
      dek: 'O atacante estava emprestado até dezembro e tem contrato com a Raposa até 2028. Na Prancheta, você decide se ele volta ou é negociado.',
      body: [
        'O Santos trata a permanência de Gabigol como prioridade e deve marcar uma reunião com a diretoria celeste. O Cruzeiro admite negociar, mas não nos mesmos moldes de 2026, quando pagou parte do salário, e quer uma compensação financeira.',
        'Kaio Jorge, artilheiro com 26 gols em 2026, não recebeu proposta até agora. O presidente disse que só vende com uma oferta "fora do normal".',
      ],
      sources: [SOURCES[5], SOURCES[8]],
    },
    {
      id: 'pre-serie-a', round: -1, tag: 'info', kicker: 'Brasileirão 2027',
      title: 'Série A 2027 está fechada: Novorizontino, Juventude, Fortaleza e Vila Nova sobem',
      dek: 'Botafogo, Internacional, Remo e Chapecoense caem. O Cruzeiro, 3º colocado em 2026, terá 19 adversários pela frente.',
      body: [
        'O Cruzeiro terminou o Brasileirão de 2026 em terceiro, com 72 pontos, depois de somar só 4 nas oito primeiras rodadas, e está garantido na fase de grupos da Libertadores de 2027.',
        'A CBF ainda não divulgou a tabela oficial de 2027. A sequência de jogos desta página é uma tabela simulada de turno e returno, e as datas são estimadas.',
      ],
      sources: [SOURCES[10]],
    },
    {
      id: 'pre-como', round: -1, tag: 'info', pid: 'mpereira', kicker: 'Como jogar',
      title: 'Cada jogador tem função e seis atributos, e os jogos seguem os números reais de 2026',
      dek: 'A nota em cada posição sai dos atributos pela mesma regra para todos. A função muda o setor em que o jogador mais ajuda.',
      body: [
        'Um zagueiro de combate fortalece a defesa; um zagueiro construtor ajuda o meio-campo a sair jogando. Um lateral apoiador ataca mais e marca menos. Toque em "Ficha" para ver atributos, função e a nota do jogador em cada posição.',
        'O encaixe tático mede quantas funções combinam com o estilo e a pressão escolhidos. Encaixe alto dá um bônus pequeno ao time inteiro; jogar no ofensivo sem um volante que proteja a zaga derruba o encaixe.',
        'As partidas são simuladas chute a chute. A força de cada adversário sai de um modelo de Poisson (Dixon-Coles) ajustado nos 380 jogos da Série A e nos 384 da Série B de 2026, com placares da ESPN e o xG (gols esperados) de cada partida pelo SofaScore, misturado ao valor do elenco no Transfermarkt. Ela se atualiza a cada resultado de 2027. O Cruzeiro parte do ritmo de 2026 sob Artur Jorge, e o seu onze, a energia, a tática, o técnico e o encaixe sobem ou descem essa base.',
        'Energia, suspensões e lesões continuam valendo. As notas dos atletas são estimativas editoriais do jogo.',
      ],
      sources: SOURCES_2026,
    },
  ];
}
function scoreLine(m) { return `${TEAMS[m.h].nome} ${m.hg} x ${m.ag} ${TEAMS[m.a].nome}`; }
// "Fulano (12' e 80') e Beltrano (45')": um nome por autor, com os minutos juntos
function byScorer(evs, key) {
  const m = new Map(); evs.forEach((e) => { if (!m.has(e[key])) m.set(e[key], []); m.get(e[key]).push(e.min); });
  return listJoin([...m].map(([pid, mins]) => `${PLAYER[pid].nome} (${listJoin(mins)})`));
}
function chronicle(sim, pos) {
  const opp = TEAMS[sim.oppId];
  const diff = sim.gc - sim.go;
  const res = diff > 0 ? 'win' : diff === 0 ? 'draw' : 'loss';
  const local = sim.home ? 'no Mineirão' : 'fora de casa';
  const scorers = sim.events.filter((e) => e.type === 'golC');
  const topId = scorers.length ? mostFrequent(scorers.map((e) => e.pid)) : null;
  const top = topId ? PLAYER[topId].nome : null;
  const placar = `${sim.gc} a ${sim.go}`;
  const cl = sim.classico ? 'No clássico, ' : '';
  let title;
  if (res === 'win' && diff >= 3) title = `${sim.classico ? 'Clássico é celeste: ' : 'Show azul: '}Cruzeiro atropela o ${opp.nome} por ${placar}`;
  else if (res === 'win' && topId && scorers.filter((e) => e.pid === topId).length >= 2) title = `${cl}${top} marca duas vezes e o Cruzeiro vence o ${opp.nome}`;
  else if (res === 'win') title = `${cl}${top ? `${top} decide e ` : ''}Cruzeiro vence o ${opp.nome} ${local}`;
  else if (res === 'draw' && sim.gc === 0) title = `${cl}Cruzeiro e ${opp.nome} ficam no 0 a 0 ${sim.home ? 'no Mineirão' : `em ${opp.cidade}`}`;
  else if (res === 'draw') title = `${cl}Cruzeiro empata em ${placar} com o ${opp.nome}`;
  else if (diff <= -3) title = `${cl}Noite para esquecer: Cruzeiro é goleado pelo ${opp.nome}`;
  else title = `${cl}Cruzeiro perde para o ${opp.nome} ${sim.home ? 'em casa' : `em ${opp.cidade}`}`;
  title = title.charAt(0).toUpperCase() + title.slice(1);
  const best = sim.ratings.slice().sort((a, b) => b.nota - a.nota)[0];
  const t = S.table[CRU];
  const next = S.round < 38 ? cruzeiroGame(S.round) : null;
  const gols = scorers.length
    ? `Os gols celestes foram marcados por ${byScorer(scorers, 'pid')}.`
    : `O Cruzeiro não conseguiu balançar as redes${sim.go ? '' : ', e o placar ficou zerado'}.`;
  const oppGoals = sim.events.filter((e) => e.type === 'golO' && e.op && PLAYER[e.op]);
  const golsO = oppGoals.length ? ` Pelo ${opp.nome}, ${new Set(oppGoals.map((e) => e.op)).size > 1 ? 'marcaram' : 'marcou'} ${byScorer(oppGoals, 'op')}.` : '';
  const cq = typeof matchCraque === 'function' ? matchCraque(sim) : null;
  const verb = res === 'win' ? 'venceu' : res === 'draw' ? 'empatou com' : 'perdeu para';
  const body = [
    `O Cruzeiro ${verb} o ${opp.nome} por ${placar}, ${sim.home ? 'no Mineirão' : `no ${sim.venue}`}, pela ${sim.round + 1}ª rodada ${SEASON.div === 'B' ? 'da Série B' : 'do Brasileirão'} ${SEASON.yr}. ${gols}${golsO}`,
    `A Raposa teve ${sim.posse}% de posse e finalizou ${sim.stats.shotsC} vezes, ${sim.stats.onC} no alvo. O ${opp.nome} chutou ${sim.stats.shotsO} vezes.${sim.stats.rC ? ' A expulsão pesou no resultado.' : ''}`,
    cq && cq.club !== CRU ? `Craque do jogo pela avaliação da Prancheta: ${PLAYER[cq.pid].nome}, do ${opp.nome}, nota ${cq.nota.toFixed(1)}. No Cruzeiro, o melhor foi ${PLAYER[best.pid].nome}, nota ${best.nota.toFixed(1)}.`
      : `Craque do jogo pela avaliação da Prancheta: ${PLAYER[best.pid].nome}, nota ${best.nota.toFixed(1)}.`,
    `Com o resultado, o Cruzeiro chega a ${t.pts} pontos e ocupa a ${pos}ª colocação.${next ? ` O próximo adversário é o ${TEAMS[next.h === CRU ? next.a : next.h].nome}, ${next.h === CRU ? 'no Mineirão' : `em ${TEAMS[next.h].estadio}`}, em ${fmtDateLong(roundDate(S.round))}.` : ''}`,
  ];
  const kicker = `Rodada ${sim.round + 1} · ${sim.classico ? 'Clássico Mineiro' : sim.home ? 'Mineirão' : 'Fora de casa'}`;
  return { id: `r${sim.round}`, round: sim.round, tag: res, kicker, title, match: { h: sim.h, a: sim.a, hg: sim.hg, ag: sim.ag }, pid: topId || best.pid, dek: `${sim.home ? 'Cruzeiro' : opp.nome} ${sim.hg} x ${sim.ag} ${sim.home ? opp.nome : 'Cruzeiro'} · ${sim.venue}`, body, ratings: sim.ratings };
}
function mostFrequent(arr) { const c = {}; let b = arr[0]; arr.forEach((x) => { c[x] = (c[x] || 0) + 1; if (c[x] > c[b]) b = x; }); return b; }
function listJoin(a) { return a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; }
function extraNews(list, r) {
  return list.map((n, i) => {
    const p = PLAYER[n.pid];
    if (n.type === 'inj') return { id: `i${r}${i}`, round: r, pid: n.pid, tag: 'alert', kicker: 'Departamento médico', title: `${p.nome} se lesiona e desfalca o Cruzeiro por ${n.n} rodada${n.n > 1 ? 's' : ''}`, dek: `O ${POS_LABEL[p.pos].toLowerCase()} deixou o campo na ${r + 1}ª rodada e vai para o tratamento.`, body: [] };
    const c = n.comp || 'br';
    return { id: `s${r}${i}`, round: r, pid: n.pid, tag: 'alert', kicker: `Suspensão · ${CARD_COMP[c]}`, title: `${p.nome} está fora do próximo jogo ${c === 'br' ? 'do Brasileirão' : `da ${CARD_COMP[c]}`}`, dek: `Motivo: ${n.why}. ${c === 'br' ? 'Nas copas ele segue liberado' : 'No Brasileirão e nas outras copas ele segue liberado'}, porque cada competição conta os seus cartões.`, body: [] };
  });
}
function leaderNews() {
  const t = S.table[CRU];
  return { id: `l${S.round}`, round: S.round - 1, tag: 'win', kicker: 'Classificação', title: 'Cruzeiro assume a liderança do Brasileirão', dek: `Com ${t.pts} pontos em ${t.j} jogos, a Raposa vai para o topo da tabela.`, body: [] };
}
function finalNews() {
  const pos = posOf(CRU); const t = S.table[CRU]; const art = topScorer();
  let title, tag = 'info';
  const Y = SEASON.yr;
  if (SEASON.div === 'B') {
    if (pos === 1) { title = `CRUZEIRO É CAMPEÃO DA SÉRIE B DE ${Y}`; tag = 'win'; }
    else if (pos <= 4) { title = `Cruzeiro termina em ${pos}º e volta à Série A`; tag = 'win'; }
    else title = `Cruzeiro termina a Série B em ${pos}º e fica mais um ano`;
  } else if (pos === 1) { title = `CRUZEIRO É CAMPEÃO BRASILEIRO DE ${Y}`; tag = 'win'; }
  else if (pos <= 6) title = `Cruzeiro termina em ${pos}º e garante vaga na Libertadores`;
  else if (pos <= 12) title = `Cruzeiro fecha ${Y} em ${pos}º, na faixa da Sul-Americana`;
  else if (pos <= 16) title = `Cruzeiro termina em ${pos}º e escapa do rebaixamento`;
  else { title = `Cruzeiro termina em ${pos}º e é rebaixado`; tag = 'loss'; }
  return { id: 'final', round: 37, tag, kicker: 'Fim de temporada', title, dek: `Campanha: ${t.pts} pontos, ${t.v} vitórias, ${t.e} empates e ${t.d} derrotas. Saldo de ${t.gp - t.gc}.${art ? ` Artilheiro: ${PLAYER[art].nome}, com ${S.ps[art].gols} gols.` : ''}`, body: [] };
}
function topScorer() { let b = null; Object.keys(S.ps).forEach((id) => { if (S.ps[id].gols && (!b || S.ps[id].gols > S.ps[b].gols)) b = id; }); return b; }

/* ================= Probabilidades ================= */
function matchOdds(nx = nextFixture()) {
  if (!nx) return null;
  const xg = expectedGoals(S, nx.oppId, nx.home, nx.neutral); const RU = matchRules(S);
  const lc = xg.lc * RU.atk, lo = xg.lo * RU.def;
  const p = matchProbs(lc, lo);
  return { w: p.w, d: p.d, l: p.l, lc, lo, top: p.top };
}

function form2026(id) {
  const r = REAL_2026[id]; const st = STATS_2026[id];
  if (st) return `Em 2026${r ? `, ${r[1]}º na Série ${r[0]}` : `, Série ${st[0]}`}: ${st[5]} gols pró e ${st[6]} contra, xG ${String(st[7]).replace('.', ',')} a ${String(st[8]).replace('.', ',')}`;
  const L = LIB_T[id] || SULA_T[id]; return L ? `${L.how || 'Clube estrangeiro'}. Elenco de € ${String(L.v).replace('.', ',')} mi no Transfermarkt` : '';
}

/* ================= Peças visuais ================= */
const KITS = {
  CRU: ['solid', '#1D3FC4', '#1D3FC4', '#FFFFFF'], FLA: ['hoops', '#C8102E', '#161616', '#FFFFFF'], PAL: ['solid', '#0B6B3A', '#0B6B3A', '#FFFFFF'],
  FLU: ['tri', '#7A1E3A', '#FFFFFF', '#FFFFFF', '#0B7A47'], CAM: ['stripes', '#161616', '#FFFFFF', '#FFFFFF'], SAO: ['band', '#FFFFFF', '#D7192D', '#161616', '#161616'],
  BAH: ['band', '#FFFFFF', '#1560B5', '#D7192D', '#D7192D'], COR: ['solid', '#FFFFFF', '#FFFFFF', '#161616'], GRE: ['stripes3', '#0D80BF', '#161616', '#FFFFFF', '#FFFFFF'],
  MIR: ['solid', '#E8C300', '#E8C300', '#0B7A47'], RBB: ['band', '#FFFFFF', '#D2002E', '#D2002E', '#D2002E'], CAP: ['hoops', '#C8102E', '#161616', '#FFFFFF'],
  VAS: ['sash', '#161616', '#FFFFFF', '#FFFFFF'], SAN: ['solid', '#FFFFFF', '#FFFFFF', '#161616'], FOR: ['hoops3', '#0A3A8C', '#D7192D', '#FFFFFF', '#FFFFFF'],
  VIT: ['hoops', '#D00000', '#161616', '#FFFFFF'], CFC: ['hoops', '#00553A', '#FFFFFF', '#FFFFFF'], JUV: ['stripes', '#00833E', '#FFFFFF', '#FFFFFF'],
  NOV: ['solid', '#E8B800', '#E8B800', '#161616'], VNO: ['solid', '#C8102E', '#C8102E', '#FFFFFF'],
};
const SHIELD = 'M2 2H38V20C38 32 30 40 20 44C10 40 2 32 2 20Z';
let crestN = 0;
function kitFill(pat, c1, c2, c3) {
  const r = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
  if (pat === 'stripes') return [1, 3, 5].map((i) => r(i * 40 / 7, 0, 40 / 7, 46, c2)).join('');
  if (pat === 'stripes3') return [0, 1, 2, 3, 4, 5, 6].map((i) => r(i * 40 / 7, 0, 40 / 7, 46, [c1, c2, c3][i % 3])).join('');
  if (pat === 'hoops') return [1, 3, 5].map((i) => r(0, i * 46 / 7, 40, 46 / 7, c2)).join('');
  if (pat === 'hoops3') return r(0, 46 / 3, 40, 46 / 3, c2) + r(0, 92 / 3, 40, 46 / 3, c3);
  if (pat === 'tri') return r(40 / 3, 0, 40 / 3, 46, c2) + r(80 / 3, 0, 40 / 3, 46, c3);
  if (pat === 'band') return r(0, 15, 40, 9, c2) + r(0, 25, 40, 3, c3);
  if (pat === 'sash') return `<path d="M-4 6L6-4L46 36L36 46Z" fill="${c2}"/>`;
  return '';
}
function crest(id, size = 'md') {
  const img = CREST_IMG[id] ? `<img src="${CREST_IMG[id]}" alt="" loading="lazy" draggable="false" onerror="this.remove()">` : '';
  return `<span class="crest crest--${size}" aria-hidden="true">${drawnCrest(id)}${img}</span>`;
}
function clubCrest(nome, id) {
  if (id && CREST_IMG[id]) return `<span class="crest crest--sm" aria-hidden="true"><img src="${CREST_IMG[id]}" alt="" loading="lazy" draggable="false" onerror="this.remove()"></span>`;
  const code = CLUB_CREST[nome];
  if (!code) return `<span class="club-dot" aria-hidden="true">${esc(nome.replace(/[^A-Za-zÀ-ú ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase())}</span>`;
  return `<span class="crest crest--sm" aria-hidden="true"><img src="https://a.espncdn.com/i/teamlogos/soccer/500/${code}.png" alt="" loading="lazy" draggable="false" onerror="this.remove()"></span>`;
}
function drawnCrest(id) {
  const cc = club(id).cores || ['#5E6A8A', '#FFFFFF'];
  const [pat, c1, c2, ink, c3] = KITS[id] || ['band', cc[0], cc[1], /^#(F|E)/i.test(cc[0]) ? '#161616' : '#FFFFFF', cc[1]];
  const ab = id === 'VNO' ? 'VIL' : id; const cid = `sh${++crestN}`; const light = /^#F/i.test(ink);
  return `<svg viewBox="0 0 40 46"><defs><clipPath id="${cid}"><path d="${SHIELD}"/></clipPath></defs>`
    + `<g clip-path="url(#${cid})"><rect width="40" height="46" fill="${c1}"/>${kitFill(pat, c1, c2, c3)}<path d="${SHIELD}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4"/></g>`
    + `<path d="${SHIELD}" fill="none" stroke="#0B1635" stroke-opacity=".55" stroke-width="1.1"/>`
    + `<text x="20" y="25.5" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-weight="800" font-size="11" letter-spacing=".4" fill="${ink}" stroke="${light ? '#0B1635' : '#FFFFFF'}" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke">${ab}</text></svg>`;
}
const isHeadshot = (p) => p.foto && p.foto.startsWith(FOTO_CT);
const photoClass = (p) => (isHeadshot(p) ? 'is-head' : p.foto.startsWith(TM_IMG) ? 'is-tm' : 'is-action');
function avatar(p, size = '') {
  const img = p.foto ? `<img class="${photoClass(p)}" src="${p.foto}" alt="" loading="lazy" draggable="false" onerror="this.remove()">` : '';
  return `<span class="avatar ${size}" aria-hidden="true">${drawnAvatar(p)}${img}</span>`;
}
function drawnAvatar(p) {
  const shirt = p.pos === 'GOL' ? '#E59A1A' : '#1D3FC4';
  const n = (S && S.nums[p.id]) || p.num || '';
  return `<svg viewBox="0 0 40 40"><rect width="40" height="40" fill="#E4EAFB"/>`
    + `<path d="M3 41C3 31 10 26.5 20 26.5S37 31 37 41Z" fill="${shirt}"/><path d="M15.5 27L20 31.5L24.5 27" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>`
    + `<rect x="17" y="21" width="6" height="6" rx="2" fill="#AEBBDD"/><circle cx="20" cy="15.5" r="7.2" fill="#AEBBDD"/><path d="M12.8 14.5C13 9.5 16.3 7.6 20 7.6S27 9.5 27.2 14.5C25 12 22.6 11.3 20 11.3S15 12 12.8 14.5Z" fill="#8293C2"/>`
    + `<text x="20" y="39" text-anchor="middle" font-family="'Big Shoulders Display', Arial, sans-serif" font-weight="900" font-size="9" fill="#fff">${n}</text></svg>`;
}
const roleName = (p) => ROLES[p.funcao].nome;

/* ================= Render: escalação ================= */
function renderPitch() {
  const slots = FORMATIONS[S.formation];
  $('#pitchSlots').innerHTML = slots.map(([pos, x, y], i) => {
    const pid = S.lineup[i]; const p = pid && PLAYER[pid];
    const ps = pid && S.ps[pid];
    const bad = p && !isAvailable(S, pid);
    const here = p ? Math.round(ovrAt(p, pos)) : 0;
    const off = p && here < ovr(p) - 2;
    const sel = S.sel === i;
    const target = S.selP != null;
    const label = p ? `${POS_LABEL[pos]}: ${p.nome}, nota ${here} nesta posição${off ? ', fora da posição de origem' : ''}${bad ? ', indisponível' : ''}` : `${POS_LABEL[pos]}: posição vazia`;
    return `<button class="slot ${p ? '' : 'slot--empty'} ${sel ? 'is-sel' : ''} ${target ? 'is-target' : ''} ${bad ? 'is-bad' : ''} ${off ? 'is-off' : ''}" style="left:${x}%;top:${y}%" data-slot="${i}" draggable="${!!p}" aria-pressed="${sel}" aria-label="${esc(label)}">
      <span class="slot__disc">${p ? `${p.foto ? `<img class="${photoClass(p)}" src="${p.foto}" alt="" draggable="false" onerror="this.remove()">` : ''}<b>${numOf(pid)}</b>` : pos}</span>
      <span class="slot__name">${p ? esc(p.nome) : POS_LABEL[pos]}</span>
      ${p ? `<span class="slot__meta"><b>${pos}</b> <i>${here}</i><span class="slot__energy" style="--e:${ps.energia}%"></span></span>` : ''}
    </button>`;
  }).join('');
  $$('.formation-btn').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === S.formation));
  $$('[data-estilo]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.estilo === S.estilo));
  $$('[data-pressao]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pressao === S.pressao));
  const hint = $('#boardHint');
  if (S.selP) {
    hint.innerHTML = `<b>${esc(PLAYER[S.selP].nome)}</b> selecionado. Toque na posição do campo onde ele vai jogar. <button class="linkbtn" data-act="cancel-sel">Cancelar</button>`;
  } else if (S.sel != null) {
    const pos = slots[S.sel][0];
    hint.innerHTML = `<b>${POS_LABEL[pos]}</b> selecionado. Escolha um jogador na lista ou outra posição para trocar. <button class="linkbtn" data-act="clear-slot">Tirar do time</button> <button class="linkbtn" data-act="cancel-sel">Cancelar</button>`;
  } else {
    const probs = lineupProblems();
    hint.innerHTML = probs.length ? `<span class="warn">${esc(probs[0])}</span> <button class="linkbtn" data-act="fix">Completar desfalques</button>` : 'Toque em um jogador da lista e depois na posição. No computador, também dá para arrastar.';
  }
}
function meter(label, v, cmp) {
  const pct = clamp((v - 55) / 40, 0, 1) * 100;
  const cpct = cmp != null ? clamp((cmp - 55) / 40, 0, 1) * 100 : null;
  return `<div class="meter"><div class="meter__top"><span>${label}</span><b>${Math.round(v)}</b></div><div class="meter__bar"><span style="width:${pct}%"></span>${cpct != null ? `<i style="left:${cpct}%" title="Adversário: ${Math.round(cmp)}"></i>` : ''}</div></div>`;
}
function renderStrength() {
  const s = lineupStrength(S);
  const g = S.round < 38 ? cruzeiroGame(S.round) : null;
  const opp = g ? TEAMS[g.h === CRU ? g.a : g.h] : null;
  const ch = s.chem;
  const chTxt = [
    ch.plus.length ? `Combinam com o plano: ${esc(listJoin(ch.plus))}.` : 'Nenhuma função combina com o estilo e a pressão escolhidos.',
    ch.minus.length ? `Jogam contra o plano: ${esc(listJoin(ch.minus))}.` : '',
    ...ch.warn.map(esc),
  ].filter(Boolean).join(' ');
  $('#strength').innerHTML = `${meter('Defesa', s.def, opp && opp.atk)}${meter('Meio-campo', s.mid, opp && opp.mid)}${meter('Ataque', s.atk, opp && opp.def)}
    <div class="strength__ovr"><span>Força geral</span><b>${Math.round(s.ovr)}</b>${opp ? `<small>${esc(opp.nome)}: ${Math.round((opp.atk + opp.def + opp.mid) / 3)}</small>` : ''}</div>
    <div class="chem"><div class="meter__top"><span>Encaixe tático</span><b>${ch.q}%</b></div><div class="meter__bar chem__bar"><span style="width:${ch.q}%"></span></div><p>${chTxt}</p></div>
    ${opp ? '<p class="strength__legend"><i></i> marca o setor correspondente do próximo adversário</p>' : ''}`;
}
// setinha ao lado da nota: quanto o jogador subiu ou caiu desde o início da temporada
function devMark(pid) {
  const d = typeof devInfo === 'function' && S.dev && S.dev[pid] ? devInfo(pid) : null;
  if (!d || !d.diff) return '';
  return `<i class="${d.diff > 0 ? 'dev-up' : 'dev-down'}" title="${d.diff > 0 ? 'Subiu' : 'Caiu'} ${Math.abs(d.diff)} desde o início da temporada">${d.diff > 0 ? '▲' : '▼'}${Math.abs(d.diff)}</i>`;
}
function renderSquad() {
  const groups = { todos: POS_ORDER, defesa: ['GOL', 'LD', 'ZAG', 'LE'], meio: ['VOL', 'MEI'], ataque: ['PE', 'PD', 'ATA'] }[filter];
  const list = squadPlayers().filter((p) => groups.includes(p.pos)).sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));
  $$('.chip[data-filter]').forEach((c) => c.setAttribute('aria-pressed', c.dataset.filter === filter));
  $('#squadCount').textContent = `${S.squad.length} atletas`;
  $('#squadList').innerHTML = list.map((p) => {
    const ps = S.ps[p.id]; const inXI = S.lineup.includes(p.id); const av = isAvailable(S, p.id);
    const badges = [];
    if (ps.suspenso) badges.push(suspendedFor(ps, curComp(S)) ? `<span class="badge badge--red">Suspenso ${compIn(curComp(S))}</span>` : `<span class="badge badge--amber">Suspenso ${compIn(ps.suspC)}</span>`);
    if (ps.lesao) badges.push(`<span class="badge badge--red">Lesão · ${ps.lesao} rod.</span>`);
    ['br', 'lib', 'cdb', 'sula'].forEach((c) => { if (yellowsIn(ps, c) === 2) badges.push(`<span class="badge badge--amber" title="Mais um amarelo ${compIn(c)} e ele cumpre suspensão">Pendurado${c === 'br' ? '' : ` · ${CARD_COMP[c]}`}</span>`); });
    if (p.emprestimo) badges.push('<span class="badge badge--ink">Emprestado</span>');
    return `<li class="row ${S.selP === p.id ? 'is-picked' : ''}">
      <button class="player ${inXI ? 'is-in' : ''} ${av ? '' : 'is-out'}" data-pid="${p.id}" draggable="${av}" aria-pressed="${S.selP === p.id}"
        aria-label="${esc(`${p.nome}, ${POS_LABEL[p.pos]}, ${roleName(p)}, nota ${ovr(p)}, energia ${Math.round(ps.energia)}%${inXI ? ', titular' : ''}${av ? '' : ', indisponível'}`)}">
        ${avatar(p)}<span class="player__pos">${p.pos}</span>
        <span class="player__name"><span>${esc(p.nome)} ${badges.join('')}</span><small>${esc(roleName(p))}</small></span>
        <span class="player__energy" title="Energia ${Math.round(ps.energia)}%"><span style="width:${ps.energia}%" class="${ps.energia < 60 ? 'low' : ''}"></span></span>
        <span class="player__ovr">${ovr(p)}${devMark(p.id)}</span><span class="player__in" aria-hidden="true">${inXI ? 'XI' : ''}</span>
      </button>
      <button class="info" data-ficha="${p.id}" aria-label="Ficha de ${esc(p.nome)}">Ficha</button>
    </li>`;
  }).join('');
}
function renderLineupArea() { renderPitch(); renderSquad(); renderStrength(); renderNext(); }
function renderNext() {
  const box = $('#nextMatch');
  const nx = nextFixture();
  if (!nx) {
    const pos = posOf(CRU); const t = S.table[CRU];
    box.innerHTML = `<div class="final"><p class="eyebrow">Temporada encerrada</p><h3 class="final__title">${pos === 1 ? (SEASON.div === 'B' ? 'Campeão da Série B' : 'Campeão brasileiro') : `${pos}º lugar`}</h3><p>${t.pts} pontos · ${t.v}V ${t.e}E ${t.d}D · saldo ${t.gp - t.gc}</p><button class="btn btn--primary" type="button" data-season="open">Balanço e temporada ${S.yr + 1}</button><button class="btn btn--ghost" type="button" data-act="reset-all">Recomeçar em 2027</button></div>`;
    $('#playActions').hidden = true; renderFixBar(); return;
  }
  $('#playActions').hidden = false;
  const g = nx.home ? { h: CRU, a: nx.oppId } : { h: nx.oppId, a: CRU };
  const opp = club(nx.oppId); const o = matchOdds(nx);
  const venue = nx.venue || (nx.home ? TEAMS[CRU].estadio : opp.estadio || 'casa do adversário');
  const city = nx.venue ? '' : nx.home ? TEAMS[CRU].cidade : opp.cidade;
  const agg = cupAggregate(nx);
  const pc = (x) => `${Math.round(x * 100)}%`;
  const sc = o.top.map(([i, j, p]) => `<span>${nx.home ? `${i}–${j}` : `${j}–${i}`} <b>${Math.round(p * 100)}%</b></span>`).join('');
  box.innerHTML = `<p class="eyebrow"><span class="comp comp--${nx.comp}">${esc(COMP_NAME[nx.comp])}</span> ${esc(nx.label.replace(/^[^·]+· /, ''))}${opp.classico ? ' · <span class="hot">Clássico Mineiro</span>' : ''}</p>
    <div class="fixture">
      <div class="fixture__team">${crest(g.h, 'lg')}<span>${esc(club(g.h).nome)}</span></div>
      <div class="fixture__vs"><b>x</b><small>${fmtDateLong(nx.date)}</small><small>${esc(venue)}${city ? `, ${esc(city)}` : ''}</small></div>
      <div class="fixture__team">${crest(g.a, 'lg')}<span>${esc(club(g.a).nome)}</span></div>
    </div>
    ${agg ? `<p class="xg-line xg-line--lib">Jogo de volta. Ida: Cruzeiro ${agg.c} x ${agg.o} ${esc(opp.nome)}. ${agg.c > agg.o ? `Empate classifica o Cruzeiro.` : agg.c < agg.o ? `O Cruzeiro precisa vencer por ${agg.o - agg.c + 1} gols, ou por ${agg.o - agg.c} para levar aos pênaltis.` : 'Quem vencer avança; empate leva aos pênaltis.'}</p>` : ''}
    <div class="odds" role="img" aria-label="Probabilidades estimadas: vitória do Cruzeiro ${pc(o.w)}, empate ${pc(o.d)}, derrota ${pc(o.l)}">
      <div class="odds__bar"><span class="w" style="flex:${o.w}"></span><span class="d" style="flex:${o.d}"></span><span class="l" style="flex:${o.l}"></span></div>
      <div class="odds__lbl"><span>Vitória celeste <b>${pc(o.w)}</b></span><span>Empate <b>${pc(o.d)}</b></span><span>Derrota <b>${pc(o.l)}</b></span></div>
    </div>
    <p class="xg-line">Gols esperados: Cruzeiro <b>${o.lc.toFixed(2).replace('.', ',')}</b> × <b>${o.lo.toFixed(2).replace('.', ',')}</b> ${esc(opp.nome)}</p>
    <p class="xg-line xg-line--sc">Placares mais prováveis: ${sc}</p>
    <details class="why"><summary>Como a conta é feita</summary>${probExplain(nx, o)}</details>`;
  renderFixBar(); renderRulesLine();
}
/* ================= Regras da partida =================
   Como as configurações de jogo dos games de futebol: nível do adversário, lesões, cartões e pênaltis,
   além de quem bate e se você cobra os pênaltis na partida ao vivo. Valem para todos os jogos até você mudar.
   O departamento médico mexe no próprio save: cura ou tira um jogador de combate antes da partida. */
const RULE_OPTS = {
  nivel: { label: 'Nível do adversário', opts: [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil'], ['lenda', 'Lenda']], help: { facil: 'O Cruzeiro cria 22% a mais e o adversário 20% a menos.', normal: 'A força real dos dois times, calculada com os dados de 2026.', dificil: 'O Cruzeiro cria 12% a menos e o adversário 20% a mais.', lenda: 'O Cruzeiro cria 20% a menos e o adversário 38% a mais.' } },
  lesoes: { label: 'Lesões', opts: [['off', 'Desligadas'], ['normal', 'Normais'], ['alta', 'Muitas']], help: { off: 'Ninguém se machuca durante as partidas.', normal: 'Risco de cada jogador pelo histórico, pelo cansaço e pela posição.', alta: 'O triplo do risco normal.' } },
  cartoes: { label: 'Cartões', opts: [['off', 'Sem cartões'], ['normal', 'Normais'], ['rigoroso', 'Árbitro rigoroso']], help: { off: 'Nenhum amarelo ou vermelho, para nenhum dos lados.', normal: 'A taxa de cada jogador no SofaScore 2026.', rigoroso: '70% a mais de cartões para os dois times.' } },
  penaltis: { label: 'Pênaltis', opts: [['off', 'Sem pênaltis'], ['normal', 'Normais'], ['mais', 'Muitos']], help: { off: 'O árbitro não marca pênalti durante o jogo. Disputas de copa continuam.', normal: '0,16 por time a cada jogo, como na Série A.', mais: 'O triplo: quase um pênalti por jogo.' } },
};
function rules() { S.rules = { ...RULES0, ...(S.rules || {}) }; return S.rules; }
function renderRulesLine() {
  const el = $('#rulesLine'); if (!el) return;
  const r = rules(); const ch = rulesChanged(S);
  const parts = ch.map((k) => `${RULE_OPTS[k].label}: ${RULE_OPTS[k].opts.find((o) => o[0] === r[k])[1].toLowerCase()}`);
  if (!r.cobrar) parts.push('pênaltis automáticos');
  el.innerHTML = parts.length ? `<b>Regras da casa</b> ${esc(parts.join(' · '))}` : 'Regras oficiais. Na partida ao vivo, você bate e defende os pênaltis.';
  el.classList.toggle('is-custom', parts.length > 0);
}
function renderRules() {
  const r = rules();
  const seg = (k) => { const o = RULE_OPTS[k]; return `<fieldset class="rule"><legend>${o.label}</legend><div class="seg" role="group" aria-label="${o.label}">${o.opts.map(([v, l]) => `<button type="button" data-rule="${k}:${v}" aria-pressed="${r[k] === v}">${l}</button>`).join('')}</div><p class="rule__help">${esc(o.help[r[k]])}</p></fieldset>`; };
  const field = S.squad.filter((id) => !isGK(PLAYER[id].pos)).sort((a, b) => PLAYER[b].attrs[1] - PLAYER[a].attrs[1]);
  const hurt = S.squad.filter((id) => S.ps[id] && S.ps[id].lesao);
  const fit = S.squad.filter((id) => S.ps[id] && !S.ps[id].lesao);
  $('#rulesBody').innerHTML = `${['nivel', 'lesoes', 'cartoes', 'penaltis'].map(seg).join('')}
    <fieldset class="rule"><legend>Cobranças</legend>
      <label class="check"><input type="checkbox" id="ruleCobrar" ${r.cobrar ? 'checked' : ''}> Eu bato e defendo os pênaltis na partida ao vivo, inclusive nas disputas de copa</label>
      <label class="rule__sel">Batedor oficial <select id="ruleCobrador"><option value="">Automático: o melhor finalizador em campo</option>${field.map((id) => `<option value="${id}" ${r.cobrador === id ? 'selected' : ''}>${esc(PLAYER[id].nome)} · finalização ${PLAYER[id].attrs[1]}</option>`).join('')}</select></label>
    </fieldset>
    <fieldset class="rule rule--med"><legend>Departamento médico <small>muda o seu save</small></legend>
      ${hurt.length ? `<ul class="med">${hurt.map((id) => `<li>${avatar(PLAYER[id], 'sm')}<span>${esc(PLAYER[id].nome)}<small>fora por ${S.ps[id].lesao} jogo${S.ps[id].lesao > 1 ? 's' : ''}</small></span><button type="button" class="btn btn--ghost" data-heal="${id}">Recuperar</button></li>`).join('')}</ul>
        ${hurt.length > 1 ? '<button type="button" class="btn btn--ghost" data-heal="all">Recuperar todos</button>' : ''}` : '<p class="rule__help">Nenhum jogador no departamento médico.</p>'}
      <div class="med__add"><label>Tirar de combate <select id="medPid">${fit.map((id) => `<option value="${id}">${esc(PLAYER[id].nome)}</option>`).join('')}</select></label>
        <label>Por <select id="medN"><option value="1">1 jogo</option><option value="2">2 jogos</option><option value="4">4 jogos</option><option value="8">8 jogos</option></select></label>
        <button type="button" class="btn btn--ghost" data-hurt>Lesionar</button></div>
    </fieldset>`;
}
function openRules() { renderRules(); openDlg('rulesDlg'); }
function setRule(k, v) {
  rules()[k] = v; save(); renderRules(); renderRulesLine(); renderNext();
}
function heal(id) {
  const ids = id === 'all' ? S.squad.filter((x) => S.ps[x] && S.ps[x].lesao) : [id];
  ids.forEach((x) => { S.ps[x].lesao = 0; });
  save(); renderRules(); renderLineupArea();
  toast(ids.length > 1 ? `${ids.length} jogadores liberados pelo departamento médico.` : `${PLAYER[ids[0]].nome} está liberado para jogar.`);
}
function hurtPlayer() {
  const id = $('#medPid').value; const n = +$('#medN').value; if (!id) return;
  S.ps[id].lesao = n;
  const i = S.lineup.indexOf(id); if (i >= 0) S.lineup[i] = null;
  save(); renderRules(); renderLineupArea();
  toast(`${PLAYER[id].nome} fica fora por ${n} jogo${n > 1 ? 's' : ''}.${i >= 0 ? ' Saiu da escalação.' : ''}`);
}
// Explicação do cálculo, com os números reais por trás da probabilidade
function probExplain(nx, o) {
  const m = teamModel(nx.oppId); const st = STATS_2026[nx.oppId]; const u = S.upd[nx.oppId]; const cf = coachFx();
  const R = refStrength(); const sNow = lineupStrength(S);
  const fmt = (x) => x.toFixed(2).replace('.', ',');
  return `<ul class="why__list">
    <li><b>Base de 2026:</b> os 380 jogos da Série A e os 384 da Série B, com placar (ESPN) e o xG de cada partida (SofaScore). A força mistura ${Math.round(100 - FIT.wX * 100)}% gols e ${Math.round(FIT.wX * 100)}% xG, peso escolhido por teste: ajustado no 1º turno, foi o que melhor previu os placares do 2º. ${st ? `${esc(club(nx.oppId).nome)} fez ${st[5]} gols e sofreu ${st[6]} em ${st[1]} jogos (xG ${String(st[7]).replace('.', ',')} a ${String(st[8]).replace('.', ',')}); em casa, ${st[13][0]}V ${st[13][1]}E ${st[13][2]}D, fora, ${st[14][0]}V ${st[14][1]}E ${st[14][2]}D.` : `${esc(club(nx.oppId).nome)} é estrangeiro: a força vem do valor de elenco no Transfermarkt, convertido pela mesma regressão.`}</li>
    <li><b>Força para 2027:</b> ataque ${fmt(m.att)} e defesa ${fmt(m.def)} (1 = média da Série A; defesa acima de 1 sofre mais gols). Mistura ${Math.round(FIT.wPerf * 100)}% desempenho de 2026, encolhido para a média, e ${Math.round(100 - FIT.wPerf * 100)}% valor do elenco (R² ${String(FIT.reg.r2a).replace('.', ',')} no ataque).${u && u.n ? ` Já atualizada com ${u.n} jogo${u.n > 1 ? 's' : ''} de 2027.` : ''}</li>
    <li><b>Cruzeiro escalado:</b> ataque ${Math.round(sNow.atk)}, meio ${Math.round(sNow.mid)} e defesa ${Math.round(sNow.def)} contra ${Math.round(R.atk)}, ${Math.round(R.mid)} e ${Math.round(R.def)} do time-base, mais tática, cansaço${cf.att !== 1 || cf.def !== 1 ? ', técnico' : ''} e clima do vestiário.</li>
    <li><b>Mando:</b> ${nx.neutral ? 'campo neutro' : nx.home ? `em casa, ${Math.round((LEAGUE.home - 1) * 100)}% a mais de gols` : `fora, ${Math.round((1 - LEAGUE.away) * 100)}% a menos`}${club(nx.oppId).alt && !nx.home ? ', com altitude' : ''}. Média da Série A: ${fmt(LEAGUE.mu * 2)} gols por jogo.</li>
    <li><b>Placar:</b> Poisson com a correção de Dixon-Coles para placares baixos (ρ = ${String(LEAGUE.rho).replace('.', ',')}). Daí saem os ${Math.round(o.w * 100)}%, ${Math.round(o.d * 100)}% e ${Math.round(o.l * 100)}%.</li>
  </ul>`;
}
// Barra fixa no celular: avisa desfalques e resolve sem precisar subir a página
function renderFixBar() {
  let bar = $('#fixBar');
  const probs = S.round < 38 ? lineupProblems() : [];
  document.body.classList.toggle('has-fixbar', !!probs.length);
  if (!probs.length) { if (bar) bar.hidden = true; return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'fixBar'; bar.className = 'fixbar'; bar.setAttribute('data-in', 'jogo'); document.body.appendChild(bar); }
  bar.hidden = false;
  bar.innerHTML = `<p><b>${probs.length === 1 ? 'Um problema' : `${probs.length} problemas`} na escalação.</b> ${esc(probs[0])}</p><button class="btn btn--primary" data-act="fix-lineup">Trocar desfalques</button><button class="btn btn--ghost" data-act="fix-open">Ver</button>`;
}
// Diálogo que aparece ao tentar jogar com desfalques: mostra quem sai e quem entra
function fixPreview() {
  const before = S.lineup.slice(); const st = { ...S, lineup: S.lineup.slice() }; autoFix(st);
  const slots = FORMATIONS[S.formation];
  return before.map((pid, i) => ({ out: pid, inn: st.lineup[i], pos: slots[i][0] })).filter((x) => x.out !== x.inn);
}
function openFixDlg(probs) {
  const ch = fixPreview();
  $('#fixBody').innerHTML = `<ul class="fixlist">${probs.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    ${ch.length ? `<h3>Trocas sugeridas</h3><ul class="swaps">${ch.map((x) => `<li><span class="pos">${x.pos}</span>${x.out ? `<span class="out">${esc(PLAYER[x.out].nome)}</span>` : '<span class="out">vaga</span>'}<span aria-hidden="true">→</span>${x.inn ? `<span class="in">${esc(PLAYER[x.inn].nome)}</span>` : '<span class="in">sem opção</span>'}</li>`).join('')}</ul>` : ''}`;
  openDlg('fixDlg');
}
function applyFix() { autoFix(S); S.sel = null; S.selP = null; save(); renderAll(); }

/* ================= Render: mercado ================= */
function marketCard(p, actions, extra = '') {
  return `<article class="mcard">
    <div class="mcard__top">${avatar(p, 'lg')}
      <div><h3>${esc(p.nome)}</h3><p class="mcard__meta">${POS_LABEL[p.pos]} · ${esc(roleName(p))}</p>
      <p class="mcard__club">${clubCrest(p.clube || 'Cruzeiro', p.clubeId)}<span>${esc(p.clube || 'Cruzeiro')}</span></p>${sfChip(p.id)}</div>
      <b class="mcard__ovr">${ovr(p)}</b></div>
    <p class="mcard__note">${p.nota ? esc(p.nota) : esc(`${p.idade} anos · ${p.nat} · contrato até ${p.ate <= 2026 ? 'dezembro de 2026 (livre em janeiro)' : p.ate}${p.lesionado ? ' · lesionado' : ''}`)}</p>${extra}
    <div class="mcard__act">${actions}<button class="btn btn--ghost" data-ficha="${p.id}">Ficha</button></div>
  </article>`;
}
function renderMarket() {
  ensureOffers();
  const open = windowOpen();
  $('#mkBudget').textContent = money(S.fin.caixa);
  $('#mkWindow').textContent = windowText();
  $('#mkWindow').className = `mk__win ${open ? 'is-open' : ''}`;
  $('#mkSquad').textContent = `${S.squad.length} de ${SQUAD_MAX}`;
  $$('[data-mktab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.mktab === mkTab));
  const nOffers = S.mk.offers.filter((o) => o.status === 'aberta' && inSquad(o.pid)).length;
  $('#offerCount').textContent = nOffers ? nOffers : '';
  let html = '';
  if (mkTab === 'propostas') {
    const list = S.mk.offers.filter((o) => inSquad(o.pid) || o.status === 'aceita');
    html = list.length ? list.map((o) => {
      const p = PLAYER[o.pid];
      const st = o.status === 'aceita' ? '<span class="badge badge--ink">Vendido</span>' : o.status === 'recusada' ? '<span class="badge">Recusada</span>' : o.status === 'retirada' ? '<span class="badge">Retirada</span>' : o.status === 'expirada' ? '<span class="badge">Expirou</span>' : '';
      const act = o.status === 'aberta' && open
        ? `<button class="btn btn--primary" data-offer="${o.id}" data-do="aceitar">Aceitar ${money(o.valor)}</button>${o.pediu ? '' : `<button class="btn btn--ghost" data-offer="${o.id}" data-do="contra">Fazer contraproposta</button>`}<button class="btn btn--ghost" data-offer="${o.id}" data-do="recusar">Recusar</button>`
        : st;
      return marketCard({ ...p, clube: o.clube }, act, `<p class="mcard__price">Proposta: <b>${money(o.valor)}</b>${o.exp != null && o.status === 'aberta' ? ` · vale até a ${o.exp}ª rodada` : ''}</p>`);
    }).join('') : `<p class="mk__empty">${open ? 'Nenhuma proposta pelos seus jogadores nesta janela.' : 'As propostas chegam quando a janela abrir.'}</p>`;
  } else if (mkTab === 'radar') {
    html = radarHtml(open);
  } else if (mkTab === 'olheiros') {
    html = olhHtml();
  } else if (mkTab === 'academia') {
    html = youthHtml();
  } else if (mkTab === 'todos') {
    html = openMarketHtml(open);
  } else {
    const list = marketList(mkTab);
    html = list.map((p) => {
      const signed = inSquad(p.id); const gone = S.mk.gone[p.id] && !signed;
      const closed = S.mk.closed[p.id]; const tries = S.mk.tries[p.id] || 0;
      let act = '';
      if (signed) act = '<span class="badge badge--ink">No elenco</span>';
      else if (preDealOf(p.id)) act = `<span class="badge badge--win">Pré-acordo · chega antes da ${preDealOf(p.id).r + 1}ª rodada</span>`;
      else if (gone) act = '<span class="badge">Negociado</span>';
      else if (p.tipo === 'cedido' && S.round < p.volta) act = `<span class="badge">Volta após a ${p.volta}ª rodada</span>`;
      else if (!canNegotiate(p) && p.tipo !== 'cedido') act = '<span class="badge">Janela fechada</span>';
      else if (closed) act = '<span class="badge">Negociação encerrada nesta janela</span>';
      else if (p.tipo === 'base') act = `<button class="btn btn--primary" data-deal="${p.id}">Promover ao profissional</button>`;
      else if (p.tipo === 'retorno' || p.tipo === 'cedido') act = `<button class="btn btn--primary" data-reint="${p.id}">Reintegrar ao elenco</button>${p.venda ? `<button class="btn btn--ghost" data-sellret="${p.id}">Vender ao ${esc(p.venda.clube)} por ${money(p.venda.valor)}</button>` : ''}`;
      else act = `<button class="btn btn--primary" data-deal="${p.id}">${p.tipo === 'renovar' ? 'Negociar permanência' : isPreDeal(p) ? 'Fazer pré-acordo' : 'Fazer proposta'}</button>${tries ? `<small class="mcard__tries">${tries} de 3 tentativas</small>` : ''}`;
      const price = `<p class="mcard__price">${p.preco ? `Pedida: <b>${money(p.preco)}</b> · ` : ''}Valor: <b>${eur(p.valor)}</b> · Salário: <b>${salTxt(p.sal)}</b></p>`;
      return marketCard(p, act, price);
    }).join('');
    if (mkTab === 'contratos') html += contractCards();
  }
  $('#mkFilters').hidden = mkTab !== 'todos';
  if (mkTab === 'todos') renderMkFilters();
  $('#mkList').innerHTML = html;
}
/* Mercado aberto: qualquer jogador da Série A 2026 e dos promovidos */
const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function openMarketList() {
  const q = norm(mkQ.q.trim());
  let list = TM_PLAYERS.filter((p) => !inSquad(p.id) && !S.mk.gone[p.id] && !preDealOf(p.id)
    && (!mkQ.pos || p.pos === mkQ.pos) && (!mkQ.club || p.clubeId === mkQ.club)
    && (!q || norm(p.nome).includes(q)) && (!mkQ.fit || entradaOf(p.preco) <= S.fin.caixa));
  const by = { valor: (a, b) => b.valor - a.valor, nota: (a, b) => ovr(b) - ovr(a) || b.valor - a.valor, preco: (a, b) => a.preco - b.preco, idade: (a, b) => a.idade - b.idade || b.valor - a.valor }[mkQ.sort];
  return list.sort(by);
}
function openMarketHtml(open) {
  const list = openMarketList();
  if (!list.length) return '<p class="mk__empty">Nenhum jogador com esses filtros. Tente outra posição ou clube.</p>';
  const cards = list.slice(0, mkQ.n).map((p) => {
    const closed = S.mk.closed[p.id]; const tries = S.mk.tries[p.id] || 0;
    let act;
    if (!canNegotiate(p)) act = '<span class="badge">Janela fechada</span>';
    else if (closed) act = '<span class="badge">Negociação encerrada nesta janela</span>';
    else act = `<button class="btn btn--primary" data-deal="${p.id}">${isFreeAgent(p) ? 'Contratar sem custo de transferência' : isPreDeal(p) ? 'Fazer pré-acordo' : 'Fazer proposta'}</button>${tries ? `<small class="mcard__tries">${tries} de 3 tentativas</small>` : ''}`;
    return marketCard(p, act, `<p class="mcard__price">Pedida: <b>${money(p.preco)}</b> · Valor: <b>${eur(p.valor)}</b><br>Salário estimado: <b>${salTxt(p.sal)}</b></p>`);
  }).join('');
  const more = list.length > mkQ.n ? `<div class="mk__more"><button class="btn btn--ghost" data-act="mk-more">Mostrar mais (${list.length - mkQ.n} restantes)</button></div>` : '';
  return `<p class="mk__count">${list.length} jogadores encontrados</p>${cards}${more}`;
}
function renderMkFilters() {
  const box = $('#mkFilters');
  if (box.dataset.ready) { const f = $('#mkFit', box); if (f) f.checked = mkQ.fit; return; }
  box.dataset.ready = '1';
  const clubs = [...new Set(TM_PLAYERS.map((p) => p.clubeId))].sort((a, b) => clubName(a).localeCompare(clubName(b)));
  box.innerHTML = `
    <label>Buscar<input id="mkSearch" type="search" placeholder="Nome do jogador" autocomplete="off"></label>
    <label>Posição<select id="mkPos"><option value="">Todas</option>${POS_ORDER.map((x) => `<option value="${x}">${POS_LABEL[x]}</option>`).join('')}</select></label>
    <label>Clube<select id="mkClub"><option value="">Todos</option>${clubs.map((c) => `<option value="${c}">${esc(clubName(c))}</option>`).join('')}</select></label>
    <label>Ordenar<select id="mkSort"><option value="valor">Maior valor</option><option value="nota">Maior nota</option><option value="preco">Menor preço</option><option value="idade">Mais jovens</option></select></label>
    <label class="check"><input type="checkbox" id="mkFit"> Só quem cabe no caixa</label>`;
  const upd = () => { mkQ = { ...mkQ, q: $('#mkSearch').value, pos: $('#mkPos').value, club: $('#mkClub').value, sort: $('#mkSort').value, fit: $('#mkFit').checked, n: 24 }; renderMarket(); };
  box.addEventListener('input', upd); box.addEventListener('change', upd);
}
function contractCards() {
  let html = '';
  const c = PLAYER.cassio;
  if (inSquad('cassio') && S.round < c.saiNaRodada) {
    const act = S.mk.renewed.cassio ? '<span class="badge badge--ink">Renovado até dezembro de 2027</span>' : '<button class="btn btn--primary" data-renew="cassio">Renovar até dezembro de 2027</button>';
    html += marketCard({ ...c, clube: 'Cruzeiro' }, act, `<p class="mcard__price">Sai após a ${c.saiNaRodada}ª rodada se não renovar.</p>`);
  }
  SQUAD0.filter((p) => p.compra && inSquad(p.id)).forEach((p) => {
    const act = S.mk.bought[p.id] ? '<span class="badge badge--ink">Comprado em definitivo</span>' : `<button class="btn btn--primary" data-buy="${p.id}">Exercer compra por ${money(p.compra)}</button>`;
    html += marketCard({ ...p, clube: 'Cruzeiro' }, act, `<p class="mcard__price">Empréstimo até ${p.emprestimo}. Sem compra, sai após a ${p.saiNaRodada}ª rodada.</p>`);
  });
  return html;
}

/* ================= Render: resto ================= */
/* ---------- Projeção: 2.000 temporadas simuladas a partir da tabela atual ----------
   Cada jogo que falta é sorteado da matriz de placares de Dixon-Coles do modelo, com a força atualizada
   de cada clube. Jogos do Cruzeiro usam o melhor onze do elenco atual, com a tática escolhida. */
let projCache = null;
function projections(n = 2000) {
  if (projCache && projCache.round === S.round && projCache.n === n) return projCache;
  const ids = Object.keys(TEAMS); const idx = Object.fromEntries(ids.map((id, i) => [id, i]));
  const games = [];
  // Cruzeiro: o melhor onze do elenco atual, com a tática escolhida (um desfalque de hoje não dura a temporada toda)
  const xi = { ...S, lineup: Array(11).fill(null), ps: Object.fromEntries(Object.entries(S.ps).map(([k, v]) => [k, { ...v, lesao: 0, suspenso: 0, energia: 90 }])) };
  autoXI(xi);
  for (let r = S.round; r < 38; r++) FIXTURES[r].forEach((m) => {
    let lh, la;
    if (m.h === CRU || m.a === CRU) { const home = m.h === CRU; const x = expectedGoals(xi, home ? m.a : m.h, home); [lh, la] = home ? [x.lc, x.lo] : [x.lo, x.lc]; }
    else [lh, la] = quickLambdas(m.h, m.a);
    const M = scoreMatrix(lh, la); const cum = []; let acc = 0;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { acc += M[i][j]; cum.push(acc); }
    games.push([idx[m.h], idx[m.a], cum, acc]);
  });
  const K = ids.length; const res = ids.map(() => ({ t: 0, g6: 0, sula: 0, z4: 0, pts: 0, pos: Array(K).fill(0) }));
  const base = ids.map((id) => S.table[id]);
  const pts = new Float64Array(K), sg = new Float64Array(K), gp = new Float64Array(K), w = new Float64Array(K);
  const order = ids.map((_, i) => i);
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < K; i++) { pts[i] = base[i].pts; sg[i] = base[i].gp - base[i].gc; gp[i] = base[i].gp; w[i] = base[i].v; }
    for (const [h, a, cum, tot] of games) {
      const x = rand() * tot; let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < x) lo = mid + 1; else hi = mid; }
      const hg = (lo / 8) | 0, ag = lo % 8;
      sg[h] += hg - ag; sg[a] += ag - hg; gp[h] += hg; gp[a] += ag;
      if (hg > ag) { pts[h] += 3; w[h]++; } else if (hg < ag) { pts[a] += 3; w[a]++; } else { pts[h]++; pts[a]++; }
    }
    order.sort((x, y) => pts[y] - pts[x] || w[y] - w[x] || sg[y] - sg[x] || gp[y] - gp[x] || rand() - 0.5);
    order.forEach((t, p) => { const r = res[t]; r.pos[p]++; if (p === 0) r.t++; if (p < 6) r.g6++; else if (p < 12) r.sula++; if (p >= 16) r.z4++; });
    for (let i = 0; i < K; i++) res[i].pts += pts[i];
  }
  const out = {}; ids.forEach((id, i) => { const r = res[i]; out[id] = { t: r.t / n, g6: r.g6 / n, sula: r.sula / n, z4: r.z4 / n, pts: r.pts / n, pos: r.pos.map((x) => x / n) }; });
  projCache = { round: S.round, n, data: out };
  return projCache;
}
function renderProj() {
  const box = $('#proj'); if (!box) return;
  if (S.round >= 38) { box.innerHTML = ''; return; }
  box.innerHTML = '<p class="proj__wait">Calculando 2.000 temporadas…</p>';
  setTimeout(() => {
    const P = projections().data; const c = P[CRU]; const pc = (x) => (x >= 0.995 ? '>99%' : x < 0.005 ? '<1%' : `${Math.round(x * 100)}%`);
    const fav = Object.entries(P).sort((a, b) => b[1].t - a[1].t).slice(0, 4);
    const bars = c.pos.map((p, i) => `<i style="height:${Math.round(p * 100 / Math.max(...c.pos) * 100) / 100}%" title="${i + 1}º: ${pc(p)}" class="${i < 6 ? 'g6' : i >= 16 ? 'z4' : ''}"></i>`).join('');
    box.innerHTML = `<h3>Projeção do Cruzeiro</h3>
      <div class="proj__row"><div><span>Título</span><b>${pc(c.t)}</b></div><div><span>G6</span><b>${pc(c.g6)}</b></div><div><span>Rebaixamento</span><b>${pc(c.z4)}</b></div><div><span>Pontos esperados</span><b>${Math.round(c.pts)}</b></div></div>
      <div class="proj__dist" role="img" aria-label="Distribuição da posição final do Cruzeiro">${bars}</div><div class="proj__axis"><span>1º</span><span>10º</span><span>20º</span></div>
      <p class="proj__fav">Favoritos ao título: ${fav.map(([id, v]) => `${esc(club(id).nome)} <b>${pc(v.t)}</b>`).join(' · ')}</p>
      <p class="fine">2.000 temporadas simuladas com o modelo de Poisson (Dixon-Coles) ajustado nos jogos reais de 2026 e atualizado com os resultados de 2027. Para o Cruzeiro, vale o melhor onze do elenco atual com a sua tática.</p>`;
  }, 30);
}
function renderTable() {
  $('#tableBody').innerHTML = standings().map((r, i) => {
    const zone = i < 6 ? 'z-lib' : i < 12 ? 'z-sul' : i >= 16 ? 'z-reb' : '';
    return `<tr class="${r.id === CRU ? 'is-cru' : ''} ${zone}"><td class="pos">${i + 1}</td><td class="club">${crest(r.id, 'sm')}<span>${esc(TEAMS[r.id].nome)}</span></td><td class="pts">${r.pts}</td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.sg > 0 ? '+' : ''}${r.sg}</td><td class="forma">${r.forma.map((f) => `<i class="f-${f}">${f}</i>`).join('')}</td></tr>`;
  }).join('');
  $('#tableRound').textContent = S.round ? `Após a ${S.round}ª rodada` : 'Antes da 1ª rodada';
  renderProj();
}
function storyHtml(n, cls = '') {
  // a matéria inteira abre na página da notícia (article.js), com comentários e "Leia também"
  const id = registerArticle(n); const nc = fakeComments(n).length + cmState(id).mine.length;
  return `<article class="story story--${n.tag} ${cls}">
      ${newsMedia(n, cls === 'story--lead')}
      <p class="story__kicker">${esc(n.kicker)}</p><h3 class="story__title"><a class="story__link" href="#materia" data-article="${id}">${esc(n.title)}</a></h3><p class="story__dek">${esc(n.dek)}</p>
      <p class="story__foot"><a class="story__read" href="#materia" data-article="${id}">Ler matéria</a><span class="story__nc">${nc} comentário${nc === 1 ? '' : 's'}</span></p>
    </article>`;
}
function renderNews() {
  const list = S.news;
  $('#newsLead').innerHTML = list[0] ? storyHtml(list[0], 'story--lead') : '';
  $('#newsList').innerHTML = list.slice(1, 13).map((n) => storyHtml(n)).join('');
}

/* ================= Áreas do site: Notícias · Jogo · Como jogar ================= */
const AREA_KEY = 'prancheta-celeste-area';
const AREAS = ['noticias', 'jogo', 'ajuda', 'novidades'];
function setArea(a, keepScroll) {
  if (!AREAS.includes(a)) a = 'jogo';
  document.body.dataset.area = a;
  try { localStorage.setItem(AREA_KEY, a); } catch (e) { /* sem armazenamento */ }
  $$('.areas [data-area]').forEach((b) => b.setAttribute('aria-current', b.dataset.area === a ? 'page' : 'false'));
  if (a === 'noticias') renderContexto();
  if (!keepScroll) window.scrollTo({ top: 0 });
}
// Leva até uma seção, trocando de área se ela estiver em outra
function goTo(id) {
  const el = document.getElementById(id); if (!el) return;
  const box = el.closest('[data-in]'); const a = box && box.dataset.in;
  if (a && a !== document.body.dataset.area) setArea(a, true);
  requestAnimationFrame(() => el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
}
function renderContexto() {
  const box = $('#ctxGrid'); if (!box || box.dataset.done) return;
  box.innerHTML = preseasonNews().map((n, i) => storyHtml(n, i === 0 ? 'story--lead' : '')).join('');
  box.dataset.done = '1';
}
function resetAll() {
  if (live) closeLive();
  if (typeof autoSnap === 'function') autoSnap('Antes de reiniciar'); // reiniciar também tem volta
  if (typeof seasonReset === 'function') seasonReset();
  S = freshState(); libMC = { key: '', data: null, busy: false, draw: null };
  if (typeof seasonBoot === 'function') seasonBoot();
  if (typeof devSync === 'function') devSync();
  save(); renderAll(); setArea('noticias');
  toast('Jogo reiniciado. Tudo voltou para 14 de dezembro de 2026.');
}
function renderCalendar() {
  const cal = seasonCalendar(); let nextMarked = false;
  $('#calendar').innerHTML = cal.map((g) => {
    let badge = '<span class="res res--tbd">—</span>';
    if (g.res) { const k = g.res.gc > g.res.go ? 'v' : g.res.gc === g.res.go ? 'e' : 'd'; badge = `<span class="res res--${k}">${g.res.gc}–${g.res.go}${g.res.pens ? '<small>p</small>' : ''}</span>`; }
    const isNext = !g.played && !g.tbd && !nextMarked && (g.next || (g.comp === 'br' && g.i === S.round && !cupPending()));
    if (isNext) nextMarked = true;
    const tag = `<span class="comp comp--${g.comp}" title="${esc(COMP_NAME[g.comp])}">${{ br: 'BR', lib: 'LIB', cdb: 'CDB', sula: 'SUL', min: 'MG' }[g.comp]}</span>`;
    const who = g.oppId ? `${crest(g.oppId, 'sm')}<span class="cal__opp">${esc(club(g.oppId).nome)}<small>${esc(g.label)}</small></span>` : `<span class="cal__opp cal__opp--tbd">${esc(g.label)}<small>${g.cond ? 'se o Cruzeiro avançar' : 'adversário a definir'}</small></span>`;
    return `<li class="${isNext ? 'is-next' : ''} ${g.tbd ? 'is-tbd' : ''}">${tag}<span class="cal__d">${fmtDate(g.date)}</span><span class="cal__ha" title="${g.oppId ? (g.home ? 'Em casa' : 'Fora') : ''}">${g.oppId ? (g.home ? 'C' : 'F') : ''}</span>${who}${badge}</li>`;
  }).join('');
}
function renderStats() {
  const ids = Object.keys(S.ps).filter((id) => PLAYER[id] && (inSquad(id) || S.ps[id].jogos));
  const rows = ids.map((id) => PLAYER[id]).filter((p) => S.ps[p.id].jogos || S.round === 0)
    .sort((a, b) => S.ps[b.id].gols - S.ps[a.id].gols || S.ps[b.id].assist - S.ps[a.id].assist || S.ps[b.id].jogos - S.ps[a.id].jogos || ovr(b) - ovr(a));
  $('#statsBody').innerHTML = rows.map((p) => {
    const ps = S.ps[p.id]; const media = ps.jogos ? (ps.notas / ps.jogos).toFixed(2) : '–';
    return `<tr><td class="who"><button class="who__btn" data-ficha="${p.id}">${avatar(p, 'sm')}<span>${esc(p.nome)}${inSquad(p.id) ? '' : ' <small>(saiu)</small>'}</span></button></td><td>${p.pos}</td><td class="role">${esc(roleName(p))}</td><td>${ps.jogos}</td><td><b>${ps.gols}</b></td><td>${ps.assist}</td><td>${media}</td><td>${inSquad(p.id) ? Math.round(ps.energia) + '%' : '–'}</td></tr>`;
  }).join('');
  const t = S.table[CRU]; const art = topScorer();
  $('#campaign').innerHTML = `<div><span>Pontos</span><b>${t.pts}</b></div><div><span>Aproveitamento</span><b>${t.j ? Math.round((t.pts / (t.j * 3)) * 100) : 0}%</b></div><div><span>Gols pró / contra</span><b>${t.gp} / ${t.gc}</b></div><div><span>Artilheiro</span><b>${art ? `${esc(PLAYER[art].nome)} · ${S.ps[art].gols}` : '—'}</b></div>`;
}
function renderTicker() {
  let items;
  if (S.lastRound) items = S.lastRound.map((m) => `<span class="${m.h === CRU || m.a === CRU ? 'is-cru' : ''}">${esc(TEAMS[m.h].nome)} <b>${m.hg} x ${m.ag}</b> ${esc(TEAMS[m.a].nome)}</span>`);
  else items = ['Fagner se despede do Cruzeiro', 'William renova até dez/2027', 'Villalba acerta renovação até 2028', 'Santos quer manter Gabigol', 'Cruzeiro prioriza laterais e zagueiro', 'Sobem: Novorizontino, Juventude, Fortaleza e Vila Nova'].map((t) => `<span>${esc(t)}</span>`);
  const label = S.lastRound ? `Rodada ${S.round}` : 'Pré-temporada';
  $('#ticker').innerHTML = `<b class="ticker__label">${label}</b><div class="ticker__track"><div class="ticker__move">${items.join('')}${items.join('')}</div></div>`;
}
function renderMasthead() {
  const t = S.table[CRU];
  $('#edition').textContent = S.round === 0 ? 'Edição de pré-temporada' : S.round >= 38 ? 'Edição de fim de temporada' : `Edição da ${S.round}ª rodada`;
  $('#mastPos').innerHTML = S.round ? `CRU ${posOf(CRU)}º · ${t.pts} pts<span class="mast__cash"> · caixa ${esc(money(S.fin.caixa))}</span>` : `Caixa ${esc(money(S.fin.caixa))}`;
}
function renderStorageNote() { $('#storageNote').hidden = storageOK; }
function renderAll() { syncComp(nextFixture()); renderCups(); renderCoaches(); renderMgr(); renderMgrPending(); renderMasthead(); renderTicker(); renderLineupArea(); renderMarket(); renderFinance(); renderLib(); renderTable(); renderNews(); renderCalendar(); renderStats(); renderStorageNote(); if (typeof renderLeagueStats === 'function') renderLeagueStats(); if (typeof renderPressPending === 'function') renderPressPending(); if (typeof renderPoll === 'function') renderPoll(); if (typeof renderArqLink === 'function') renderArqLink(); if (typeof renderCapa === 'function') renderCapa(); }

/* ================= Diálogos ================= */
function openDlg(id) {
  $$('dialog[open]').forEach((d) => { if (d.id !== id && d.id !== 'matchCenter') d.close(); });
  const d = $('#' + id);
  try { if (!d.open) d.showModal(); } catch (e) { d.setAttribute('open', ''); }
  const f = d.querySelector('[data-autofocus]') || d.querySelector('button');
  if (f) f.focus();
}
function closeDlg(id) { const d = $('#' + id); if (d.open) d.close(); }

function showFicha(pid) {
  const p = PLAYER[pid]; const r = ROLES[p.funcao]; const gk = p.pos === 'GOL';
  const labels = gk ? ATTR.gol : ATTR.linha;
  const ps = S.ps[pid]; const own = inSquad(pid);
  const poss = gk ? ['GOL'] : POS_ORDER.filter((x) => x !== 'GOL');
  const chips = poss.map((pos) => { const v = Math.round(ovrAt(p, pos)); return `<span class="pchip ${pos === p.pos ? 'is-main' : p.alt.includes(pos) ? 'is-alt' : ''}"><b>${pos}</b>${v}</span>`; }).join('');
  const status = own ? [
    `Energia ${Math.round(ps.energia)}%`, !ps.lesao ? `Risco de lesão ${injuryRiskLabel(S, p.id)}` : '', ps.lesao ? `Lesionado por ${ps.lesao} rodada${ps.lesao > 1 ? 's' : ''}` : '', ps.suspenso ? `Suspenso no próximo jogo ${ps.suspC && ps.suspC !== 'br' ? `da ${CARD_COMP[ps.suspC]}` : 'do Brasileirão'}` : '',
    ...['br', 'lib', 'cdb', 'sula'].map((c) => { const n = yellowsIn(ps, c); return n ? `${n} de 3 amarelos ${compIn(c)}` : ''; }), `${ps.jogos} jogos, ${ps.gols} gols, ${ps.assist} assistências`,
  ].filter(Boolean).join(' · ') : `${esc(p.clube || '')}${p.preco ? ` · pedida ${money(p.preco)}` : ''}`;
  const lgl = typeof leagueLine === 'function' ? leagueLine(pid) : '';
  const dv = typeof devInfo === 'function' ? devInfo(pid) : null;
  const contrato = p.contrato ? `Contrato até ${p.contrato}.` : p.emprestimo ? `Empréstimo até ${p.emprestimo}.` : '';
  $('#fichaBody').innerHTML = `
    <div class="ficha__head">${avatar(p, 'xl')}
      <div><p class="eyebrow">${own ? `Camisa ${numOf(pid)} · ` : ''}${POS_LABEL[p.pos]}${p.alt.length ? ` · também ${p.alt.join(', ')}` : ''}</p>
      <h2 id="fichaTitle">${esc(p.nome)}</h2><p class="ficha__role"><b>${esc(r.nome)}</b> ${esc(r.desc)}</p></div>
      <div class="ficha__ovr"><b>${ovr(p)}</b><span>nota</span>${dv ? `<em class="ficha__pot" title="Potencial: até onde ele pode chegar">POT ${dv.pot}</em>` : ''}</div></div>
    ${dv && own ? `<p class="ficha__dev">${dv.age} anos${dv.diff ? ` · <b class="${dv.diff > 0 ? 'up' : 'down'}">${dv.diff > 0 ? '▲' : '▼'} ${Math.abs(dv.diff)} na temporada</b> (${dv.start} → ${dv.now})` : dv.potN > dv.now ? ' · cresce com minutos e boas notas' : dv.age >= 30 ? ' · a partir dos 30, a nota cai aos poucos' : ''}</p>` : ''}
    <div class="ficha__attrs">${p.attrs.map((v, i) => `<div class="attr"><span>${labels[i]}</span><div class="attr__bar"><i style="width:${v}%" class="${v >= 80 ? 'hi' : v < 50 ? 'lo' : ''}"></i></div><b>${v}</b></div>`).join('')}</div>
    <p class="eyebrow">Nota por posição</p><div class="pchips">${chips}</div>
    <p class="ficha__fx">Na função de ${esc(r.nome.toLowerCase())}, ele ${fxText(r)}. Combina com ${AF_LABEL[r.af]}.</p>
    <p class="ficha__status">${status}${contrato ? ` · ${contrato}` : ''}${p.ate && !own ? ` · contrato até ${p.ate}` : ''}</p>
    ${lgl ? `<p class="ficha__lg">${esc(lgl)}.</p>` : ''}
    <p class="ficha__money">Valor de mercado <b>${eur(p.valor)}</b> (≈ ${money(r1(p.valor * FX_EUR))}) · salário estimado <b>${salTxt(p.sal)}</b>${p.idade ? ` · ${p.idade} anos · ${esc(p.nat)}` : ''}</p>
    ${p.nota ? `<p class="ficha__news"><b>No noticiário:</b> ${esc(p.nota)}</p>` : ''}
    ${histBlock(p.id)}`;
  const acts = [];
  if (own && isAvailable(S, pid)) acts.push(`<button class="btn btn--primary" data-escalar="${pid}" data-autofocus>Escalar</button>`);
  if (own && typeof canRenewNow === 'function' && canRenewNow(pid)) acts.push(`<button class="btn btn--primary" data-renovar="${pid}">Renovar contrato</button>`);
  // rescisão vale o ano todo (não depende da janela); só trava se o elenco ficar curto demais
  const mul = own && typeof releaseCost === 'function' ? releaseCost(pid) : 0;
  if (own) acts.push(S.squad.length > SQUAD_MIN
    ? `<button class="btn btn--ghost" data-liberar="${pid}">Liberar do elenco${mul ? ` · multa ${money(mul)}` : ''}</button>`
    : `<button class="btn btn--ghost" type="button" disabled title="O elenco precisa ter pelo menos ${SQUAD_MIN} jogadores">Liberar do elenco</button><small class="ficha__why">Para liberar, o elenco precisa ficar com pelo menos ${SQUAD_MIN} jogadores.</small>`);
  if (!own && canNegotiate(p) && !(p.tipo === 'cedido' && S.round < p.volta) && !S.mk.gone[pid] && !S.mk.closed[pid] && p.tipo && p.tipo !== 'retorno') acts.push(`<button class="btn btn--primary" data-deal="${pid}" data-autofocus>${p.tipo === 'base' ? 'Promover' : 'Negociar'}</button>`);
  acts.push('<button class="btn btn--ghost" data-close="fichaDlg">Fechar</button>');
  $('#fichaActs').innerHTML = acts.join('');
  openDlg('fichaDlg');
  histInit($('#fichaBody'));
}
function fxText(r) {
  const name = { def: 'a defesa', mid: 'o meio-campo', atk: 'o ataque' };
  const up = Object.entries(r.mod).filter(([, v]) => v > 0).map(([k]) => name[k]);
  const lose = { def: 'proteção atrás', mid: 'controle do meio', atk: 'presença no ataque' };
  const down = Object.entries(r.mod).filter(([, v]) => v < 0).map(([k]) => lose[k]);
  const extra = [];
  if ((r.gol || 1) > 1.1) extra.push('finaliza mais');
  if ((r.ast || 1) > 1.1) extra.push('dá mais assistências');
  let t = listJoin([up.length ? `reforça ${listJoin(up)}` : 'equilibra o time', ...extra]);
  if (down.length) t += `, mas o time perde ${listJoin(down)}`;
  return t;
}

let deal = null;
function openDeal(pid) {
  const p = PLAYER[pid];
  if (!canNegotiate(p)) return toast(`A janela está fechada. ${windowText()}.`);
  if (!canAdd()) return toast(`O elenco já tem ${SQUAD_MAX} atletas. Libere alguém antes.`);
  if (p.tipo === 'base') return confirmBox(`Promover ${p.nome} ao elenco profissional?`, 'Ele passa a contar para a escalação, sem custo.', 'Promover', () => sign(pid, 0));
  deal = { pid, valor: Math.min(p.preco, Math.max(1, Math.floor(S.fin.caixa / UPFRONT))), counter: null };
  if (deal.valor < p.preco * 0.7) deal.valor = Math.round(p.preco * 0.7);
  renderDeal(); openDlg('dealDlg');
}
function renderDeal(msg = '') {
  const p = PLAYER[deal.pid];
  const min = Math.max(0.5, Math.round(p.preco * 0.6)), max = Math.max(1, Math.round(p.preco * 1.4));
  const step = p.preco < 10 ? 0.5 : 1;
  const tries = S.mk.tries[deal.pid] || 0;
  const afford = entradaOf(deal.valor) <= S.fin.caixa;
  $('#dealBody').innerHTML = `
    <div class="ficha__head">${avatar(p, 'xl')}<div><p class="eyebrow">${esc(p.clube)} · ${POS_LABEL[p.pos]}</p><h2 id="dealTitle">${esc(p.nome)}</h2><p class="ficha__role"><b>${esc(roleName(p))}</b> Nota ${ovr(p)}</p></div></div>
    <p class="deal__ask">O ${esc(p.clube)} pede <b>${money(p.preco)}</b>.${p.valor != null ? ` Valor de mercado: <b>${eur(p.valor)}</b> (≈ ${money(r1(p.valor * FX_EUR))}).` : ''} Seu caixa: <b>${money(S.fin.caixa)}</b>.</p>
    <p class="deal__terms" id="dealTerms">${termsHtml(p, deal.counter || deal.valor)}</p>
    ${isPreDeal(p) ? `<p class="deal__pre">Janela fechada: se o ${esc(p.clube)} aceitar, é um <b>pré-acordo</b>. A entrada sai do caixa agora e ${esc(p.nome)} é registrado na abertura da janela, antes da ${nextWindowRound() + 1}ª rodada.</p>` : ''}
    ${deal.counter ? `<p class="deal__counter">Contraproposta: o ${esc(p.clube)} aceita por <b>${money(deal.counter)}</b>.</p>` : `
    <label class="deal__lbl" for="dealRange">Sua proposta: <b id="dealVal">${money(deal.valor)}</b></label>
    <input id="dealRange" type="range" min="${min}" max="${max}" step="${step}" value="${deal.valor}">
    <p class="deal__chance" id="dealChance">${chanceHtml(p, tries)}</p>`}
    <p class="deal__short" id="dealShort" ${afford || deal.counter ? 'hidden' : ''}>${shortHtml(deal.valor)}</p>
    ${msg ? `<p class="deal__msg">${msg}</p>` : ''}`;
  $('#dealActs').innerHTML = deal.counter
    ? `<button class="btn btn--primary" data-dealdo="aceitar-contra" data-autofocus ${entradaOf(deal.counter) > S.fin.caixa ? 'disabled' : ''}>Aceitar ${money(deal.counter)}</button><button class="btn btn--ghost" data-dealdo="recusar-contra">Recusar</button>`
    : `<button class="btn btn--primary" data-dealdo="enviar" data-autofocus ${afford ? '' : 'disabled'}>Enviar proposta</button><button class="btn btn--ghost" data-close="dealDlg">Fechar</button>`;
  const range = $('#dealRange');
  if (range) range.addEventListener('input', () => {
    deal.valor = +range.value;
    $('#dealVal').textContent = money(deal.valor);
    $('#dealChance').innerHTML = chanceHtml(p, tries);
    $('#dealTerms').innerHTML = termsHtml(p, deal.valor);
    const send = $('[data-dealdo="enviar"]'); const ok = entradaOf(deal.valor) <= S.fin.caixa; if (send) send.disabled = !ok;
    $('#dealShort').hidden = ok; $('#dealShort').innerHTML = shortHtml(deal.valor);
  });
}
const shortHtml = (v) => `Faltam <b>${money(Math.max(0, r1(entradaOf(v) - S.fin.caixa)))}</b> no caixa para a entrada. Baixe a proposta ou <button class="linkbtn" data-act="go-fin">programe um aporte</button>.`;
function chanceHtml(p, tries) {
  const c = acceptChance(p, deal.valor); const lbl = chanceLabel(c);
  return `Chance estimada de acerto: <b class="ch-${lbl.replace(' ', '-')}">${lbl}</b> · tentativa ${tries + 1} de 3${entradaOf(deal.valor) <= S.fin.caixa ? '' : ' · <span class="warn">entrada acima do seu caixa</span>'}`;
}
function termsHtml(p, valor) {
  const e = entradaOf(valor);
  return `Entrada à vista: <b>${money(e)}</b> · parcelado na dívida: <b>${money(r1(valor - e))}</b> · salário estimado: <b>${salTxt(p.sal)}</b>`;
}
function sendDeal() {
  const p = PLAYER[deal.pid];
  if (entradaOf(deal.valor) > S.fin.caixa) return renderDeal('Você não tem caixa para a entrada dessa proposta. Programe um aporte na seção de finanças.');
  S.mk.tries[deal.pid] = (S.mk.tries[deal.pid] || 0) + 1;
  const c = acceptChance(p, deal.valor);
  if (rand() < c) { closeDlg('dealDlg'); sign(deal.pid, deal.valor); deal = null; return; }
  const ratio = deal.valor / p.preco;
  if (ratio >= 0.85 && rand() < 0.6) {
    deal.counter = Math.round(Math.max(deal.valor, p.preco) * (1.02 + rand() * 0.08));
  } else if (S.mk.tries[deal.pid] >= 3) {
    S.mk.closed[deal.pid] = true; save(); renderMarket();
    return renderDeal(`O ${esc(p.clube)} recusou e encerrou a conversa nesta janela.`);
  }
  save(); renderMarket();
  renderDeal(deal.counter ? '' : `O ${esc(p.clube)} recusou a proposta de ${money(deal.valor)}. Dá para tentar de novo.`);
}

let confirmFn = null;
function confirmBox(title, text, okLabel, fn) {
  $('#confirmTitle').textContent = title; $('#confirmText').textContent = text; $('#confirmOk').textContent = okLabel;
  confirmFn = fn; openDlg('confirmDlg'); $('#confirmOk').focus();
}

/* ================= Toast ================= */
let toastTimer;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3600); }

/* ================= Partida ao vivo ================= */
let live = null;
function clockFor(sim, tick) {
  if (tick <= 0) return "0'";
  const h1 = sim.events.find((e) => e.min === 'INT').t;
  if (tick < h1) return minuteLabel(1, tick);
  if (tick === h1) return 'INT';
  if (tick >= sim.totalTicks) return 'FIM';
  return minuteLabel(2, 45 + (tick - h1));
}
function openLive(sim) {
  $('#mcKicker').textContent = `${sim.comp === 'br' ? `${SEASON.div === 'B' ? 'Série B' : 'Brasileirão'} ${SEASON.yr} · Rodada ${sim.round + 1}` : sim.label} · ${sim.venue}${sim.classico ? ' · Clássico Mineiro' : ''}`;
  $('#mcHome').innerHTML = `${crest(sim.h, 'lg')}<span>${esc(club(sim.h).nome)}</span>`;
  $('#mcAway').innerHTML = `${crest(sim.a, 'lg')}<span>${esc(club(sim.a).nome)}</span>`;
  $('#mcFeed').innerHTML = ''; $('#mcAfter').hidden = true; $('#mcControls').hidden = false;
  $('#mcScore').textContent = '0 : 0'; $('#mcClock').textContent = "0'"; $('#mcProgress').style.width = '0%';
  live = { sim, tick: -1, fast: false, timer: null, hs: 0, as: 0, pend: null, view: S.view || 'lista' };
  $$('[data-speed]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.speed === 'normal'));
  $('#mcCap').textContent = '';
  openDlg('matchCenter');
  setLiveView(live.view, true);
  renderSoundBtn(); renderNarrBtn(); SFX.crowdStart(sim.home); toggleVolPanel(false);
  if ($('#mcPress')) $('#mcPress').hidden = true; // a coletiva só aparece depois do apito final
  if ($('#mcCard')) $('#mcCard').hidden = true; SFX.whistle('long');
  SFX.say(`Rola a bola! ${club(sim.h).nome} e ${club(sim.a).nome}${sim.venue ? `, ${sim.venue}` : ''}.`, 1);
  stepLive();
}
// Ritmo da transmissão: no campo 2D cada minuto dura mais, para dar tempo de ver as jogadas
function liveSpeed() {
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (live.view !== 'lista') return live.fast ? 140 : 380;
  return rm ? 35 : live.fast ? 30 : 110;
}
function setLiveView(view, silent) {
  if (!live) return;
  live.view = view; S.view = view; if (!silent) save();
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
  const wrap = $('#mcPitchWrap'); wrap.hidden = view === 'lista'; wrap.classList.toggle('is-3d', view === '3d');
  $('#mcCams').hidden = view !== '3d';
  if (view !== 'lista' && !live.done) {
    if (M2D.active()) M2D.setMode(view);
    else { const h1 = live.sim.events.find((e) => e.min === 'INT').t; M2D.init(live.sim, $('#mcPitch'), live.tick >= h1 ? 2 : 1, view); }
  } else { M2D.stop(); if (live.pend) { addFeed(live.pend); live.pend = null; } }
}
function stepLive() {
  if (!live || live.done) return;
  live.tick++;
  const { sim } = live;
  $('#mcClock').textContent = clockFor(sim, live.tick);
  $('#mcProgress').style.width = `${Math.min(100, (live.tick / sim.totalTicks) * 100)}%`;
  runTick(sim.events.filter((e) => e.t === live.tick), 0);
}
const pkInteractive = () => (S.rules || {}).cobrar !== false && typeof PK !== 'undefined';
function runTick(list, i) {
  if (!live || live.done) return;
  const { sim } = live;
  const twoD = live.view !== 'lista';
  let hold = 0;
  for (; i < list.length; i++) {
    const e = list[i];
    if (e.pk && !e.user && pkInteractive()) { live.rest = list.slice(i); return livePenalty(e, () => runTick(list, i + 1)); }
    if (e.fk && e.type.endsWith('C') && !e.user && pkInteractive() && PK.freekick) { live.rest = list.slice(i); return liveFreeKick(e, () => runTick(list, i + 1)); }
    if (e.ck && e.type.endsWith('C') && !e.user && pkInteractive() && PK.corner) { live.rest = list.slice(i); return liveCorner(e, () => runTick(list, i + 1)); }
    const shot = /^(gol|chance)/.test(e.type);
    if (twoD && shot && !hold) {
      live.pend = e; $('#mcCap').textContent = e.pk ? 'Pênalti!' : e.type.endsWith('C') ? 'Ataque do Cruzeiro…' : `Ataque do ${club(sim.oppId).nome}…`;
      hold = M2D.play(e, () => { if (live && live.pend === e) { live.pend = null; addFeed(e); } });
    } else { addFeed(e); if (twoD) M2D.onEvent(e); }
  }
  live.rest = null;
  const gol = list.find((e) => e.type === 'golC' && !e.pen && !e.celeb);
  if (gol) { gol.celeb = true; live.timer = setTimeout(() => liveCelebrate(gol, () => afterTick(0)), hold + 450); return; }
  afterTick(hold);
}
function afterTick(hold) {
  if (!live || live.done) return;
  const { sim } = live;
  if (live.tick >= sim.totalTicks) {
    if (needsShootout(sim) && pkInteractive() && !sim.pensForced) { live.timer = setTimeout(liveShootout, hold + 900); return; }
    live.timer = setTimeout(finishLive, hold); return;
  }
  live.timer = setTimeout(stepLive, Math.max(liveSpeed(), hold));
}
// Pênalti no meio do jogo: a transmissão para e você bate (ou defende, se for contra)
function pkTaker(pid) { const p = PLAYER[pid]; if (!p) return { pid, name: 'o cobrador', num: 9, fin: 70, ava: '' }; return { pid, name: p.nome, num: numOf(pid), fin: isGK(p.pos) ? 40 : p.attrs[1], ava: avatar(p, 'sm') }; }
function pkKeeper(pid) { const p = pid && PLAYER[pid]; return p ? { pid, name: p.nome, num: numOf(pid), rating: isGK(p.pos) ? ovrAt(p, 'GOL') : 60, ava: avatar(p, 'sm') } : { name: 'o goleiro', num: 1, rating: 66 }; }
function livePenalty(e, next) {
  const { sim } = live; const opp = club(sim.oppId).nome; const mine = e.type.endsWith('C');
  SFX.whistle('short'); SFX.crowdLevel && SFX.crowdLevel(1.8, 0.6); SFX.say(e.type.endsWith('C') ? 'Pênalti! Pênalti para o Cruzeiro!' : 'Pênalti contra o Cruzeiro.', 2);
  $('#mcCap').textContent = mine ? `${e.min} · Pênalti para o Cruzeiro!` : `${e.min} · Pênalti para o ${opp}.`;
  const o = { oppId: sim.oppId, home: sim.home, conv: e.conv, kicker: `${e.min} · ${mine ? 'Pênalti para o Cruzeiro' : `Pênalti para o ${opp}`}` };
  const p = mine
    ? PK.kick({ ...o, taker: pkTaker(e.pid), keeper: { rating: 76, num: 1 }, title: PLAYER[e.pid].nome, sub: `Conversão esperada ${Math.round(e.conv * 100)}%`, ava: avatar(PLAYER[e.pid], 'sm'), pressure: Math.abs(sim.gc - sim.go) <= 1 ? 0.6 : 0.2 })
    : PK.save({ ...o, taker: { name: opp, num: 9, fin: 76 }, keeper: pkKeeper(e.gk), title: `Você é ${pkKeeper(e.gk).name}`, sub: `Conversão esperada do batedor ${Math.round(e.conv * 100)}%`, ava: e.gk ? avatar(PLAYER[e.gk], 'sm') : '', hint: 'O goleiro pula antes de ver a bola: escolha um lado e torça.' });
  live.pkWait = true;
  p.then((res) => {
    live && (live.pkWait = false);
    if (!live || live.done) return;
    applyPk(sim, e, res);
    live.rest = null;
    addFeed(e);
    if (live.view !== 'lista') M2D.afterPk && M2D.afterPk(e);
    live.timer = setTimeout(next, 500);
  });
}
// O resultado da sua cobrança substitui o da simulação: placar, gols do batedor, defesas e notas
function applyPk(sim, e, res) { return applyShot(sim, e, res); }
function applyShot(sim, e, res) {
  const C = e.type.endsWith('C'); const was = e.type.startsWith('gol'); const now = res === 'goal';
  const onT = (r) => r === 'goal' || r === 'save';
  const r0 = e.res || (was ? 'goal' : 'off');
  const dOn = onT(res) - onT(r0); const dSv = !C && e.gk ? (res === 'save') - (r0 === 'save') : 0; const dG = (now ? 1 : 0) - (was ? 1 : 0);
  if (e.type0 == null) { e.type0 = e.type; e.res0 = r0; }
  const fix = (o, perf) => {
    if (C) o.st.onC += dOn; else o.st.onO += dOn;
    if (dSv && perf[e.gk]) perf[e.gk].sv += dSv;
    if (dG) { if (C) { o.gc += dG; if (perf[e.pid]) perf[e.pid].g += dG; } else o.go += dG; }
  };
  fix({ st: sim.stats, get gc() { return sim.gc; }, set gc(v) { sim.gc = v; }, get go() { return sim.go; }, set go(v) { sim.go = v; } }, sim.perf);
  // fotos do jogo a partir deste lance, para as mudanças táticas retomarem com o placar certo
  if (sim.snaps) { const seen = new Set(); for (let t = e.t; t < sim.snaps.length; t++) { const o = sim.snaps[t]; if (!o || seen.has(o)) continue; seen.add(o); o.st = { ...o.st }; const pf = JSON.parse(o.perf); fix(o, pf); o.perf = JSON.stringify(pf); } }
  if (dG) {
    const before = Math.sign(sim.gc - dG * (C ? 1 : 0) - (sim.go - dG * (C ? 0 : 1)));
    sim.hg = sim.home ? sim.gc : sim.go; sim.ag = sim.home ? sim.go : sim.gc;
    const after = Math.sign(sim.gc - sim.go);
    sim.ratings.forEach((x) => {
      let n = x.nota + (after - before) * (x.sub ? 0.3 : 0.45);
      if (C && x.pid === e.pid) n += dG; if (!C && x.pos === 'GOL') n -= dG * 0.5;
      x.nota = Math.round(clamp(n, 3, 10) * 10) / 10;
    });
    e.type = (now ? 'gol' : 'chance') + (C ? 'C' : 'O');
    sim.pkPatched = true;
  }
  e.res = res; e.user = true;
  const opp = club(sim.oppId).nome;
  const who = C ? PLAYER[e.pid].nome : e.gk ? PLAYER[e.gk].nome : 'o goleiro';
  if (e.ck) e.text = ckText(C ? 'C' : 'O', res, who, e.taker && PLAYER[e.taker] ? PLAYER[e.taker].nome : '', opp);
  else if (e.fk) e.text = fkText(C ? 'C' : 'O', res, who, opp, e.dist);
  else e.text = res === 'post' ? (C ? `PÊNALTI para o Cruzeiro! ${who} bate e acerta a trave!` : `Pênalti para o ${opp}, e a bola explode na trave!`) : pkText(C ? 'C' : 'O', res, who, opp);
}
// Falta perigosa: a transmissão para e você cobra, com barreira, curva e força
function liveFreeKick(e, next) {
  const { sim } = live; const opp = club(sim.oppId);
  SFX.whistle('short'); SFX.crowdLevel && SFX.crowdLevel(1.6, 0.6); SFX.say('Falta perigosa para o Cruzeiro!', 1);
  $('#mcCap').textContent = `${e.min} · Falta perigosa para o Cruzeiro!`;
  const t = pkTaker(e.pid); const p = PLAYER[e.pid];
  t.pas = p && !isGK(p.pos) ? p.attrs[2] : 60;
  live.pkWait = true;
  PK.freekick({ oppId: sim.oppId, home: sim.home, conv: e.conv, dist: e.dist, side: e.side, taker: t, keeper: { rating: opp.gk || 76, num: 1 },
    kicker: `${e.min} · Falta para o Cruzeiro, ${Math.round(e.dist)} m`, title: p ? p.nome : 'Cobrança', sub: `Chance média de gol ${Math.round(e.conv * 100)}%`, ava: p ? avatar(p, 'sm') : '',
    pressure: Math.abs(sim.gc - sim.go) <= 1 ? 0.6 : 0.2 }).then((res) => {
    live && (live.pkWait = false);
    if (!live || live.done) return;
    applyShot(sim, e, res);
    live.rest = null;
    addFeed(e);
    if (live.view !== 'lista') M2D.afterPk && M2D.afterPk(e);
    live.timer = setTimeout(next, 500);
  });
}

// Escanteio perigoso: você escolhe quem cabeceia, mira e acerta o tempo do salto
function liveCorner(e, next) {
  const { sim } = live; const opp = club(sim.oppId);
  SFX.whistle('short'); SFX.crowdLevel && SFX.crowdLevel(1.5, 0.6); SFX.say('Escanteio para o Cruzeiro.', 1);
  $('#mcCap').textContent = `${e.min} · Escanteio para o Cruzeiro!`;
  const tk = PLAYER[e.taker];
  const on = lineupAt(sim, e.t).filter((id) => id && id !== e.taker && PLAYER[id] && !isGK(PLAYER[id].pos));
  let targets = on.map((id) => ({ pid: id, name: PLAYER[id].nome, num: numOf(id), head: headOf(id) })).sort((a, b) => b.head - a.head).slice(0, 4);
  if (!targets.some((t) => t.pid === e.pid) && PLAYER[e.pid]) targets[targets.length - 1] = { pid: e.pid, name: PLAYER[e.pid].nome, num: numOf(e.pid), head: headOf(e.pid) };
  const fav = rules().alvoEscanteio; let sel = targets.findIndex((t) => t.pid === fav); if (sel < 0) sel = Math.max(0, targets.findIndex((t) => t.pid === e.pid));
  live.pkWait = true;
  PK.corner({ oppId: sim.oppId, home: sim.home, conv: e.conv, side: e.side, taker: { name: tk ? tk.nome : '', pas: tk ? tk.attrs[2] : 70 }, targets, sel,
    keeper: { rating: opp.gk || 76, num: 1 }, oppDef: opp.def || 76,
    kicker: `${e.min} · Escanteio para o Cruzeiro`, title: tk ? `Cobrança de ${tk.nome}` : 'Escanteio', sub: 'Toque 1: quem cabeceia · 2: força do cruzamento · 3: tempo do salto', ava: tk ? avatar(tk, 'sm') : '',
    pressure: Math.abs(sim.gc - sim.go) <= 1 ? 0.6 : 0.2 }).then((out) => {
    live && (live.pkWait = false);
    if (!live || live.done) return;
    const res = out && out.res ? out.res : out; const pid = (out && out.pid) || e.pid;
    if (pid !== e.pid && PLAYER[pid]) movePid(sim, e, pid);
    applyShot(sim, e, res);
    live.rest = null;
    addFeed(e);
    if (live.view !== 'lista') M2D.afterPk && M2D.afterPk(e);
    live.timer = setTimeout(next, 500);
  });
}
// o gol do lance passa para quem você escolheu cabecear (no jogo e nas fotos de cada minuto)
function movePid(sim, e, pid) {
  const old = e.pid; e.pid = pid;
  if (!e.type.startsWith('gol')) return;
  const mv = (perf) => { if (perf[old]) perf[old].g--; if (perf[pid]) perf[pid].g++; };
  mv(sim.perf);
  if (sim.snaps) { const seen = new Set(); for (let t = e.t; t < sim.snaps.length; t++) { const o = sim.snaps[t]; if (!o || seen.has(o)) continue; seen.add(o); const pf = JSON.parse(o.perf); mv(pf); o.perf = JSON.stringify(pf); } }
}

/* ---------- Mexer no time durante o jogo ----------
   Pausa a transmissão para trocar até 5 jogadores e mudar estilo e pressão, como nos games.
   A simulação é refeita dali em diante com o placar, os cartões e o árbitro de antes. */
const SUB_MAX = 5;
const EST_TXT = { defensivo: 'Defensivo', equilibrado: 'Equilibrado', ofensivo: 'Ofensivo' };
const PRE_TXT = { baixa: 'Baixa', media: 'Média', alta: 'Alta' };
function lineupAt(sim, tick) {
  const L = sim.lineup.slice();
  sim.events.forEach((e) => { if (e.t <= tick && (e.type === 'inj' || e.type === 'sub')) { const i = L.indexOf(e.pid); if (i >= 0) L[i] = e.inId || null; } });
  return L;
}
const subsUsed = (sim, tick) => sim.events.filter((e) => e.t <= tick && ((e.type === 'inj' && e.inId) || e.type === 'sub')).length;
function resumeFrom(sim, T) {
  const sn = T > 0 && sim.snaps && sim.snaps[T];
  const zero = { shotsC: 0, shotsO: 0, onC: 0, onO: 0, xgC: 0, xgO: 0, yC: 0, yO: 0, rC: 0, rO: 0 };
  return {
    tick: T, ...sim._r, snaps: sim.snaps, ev: sim.events.filter((e) => e.t <= T), fresh: !sn,
    gc: sn ? sn.gc : 0, go: sn ? sn.go : 0, st: sn ? { ...sn.st } : zero, perf: sn ? JSON.parse(sn.perf) : {}, redC: sn ? sn.redC : 1, redO: sn ? sn.redO : 1,
  };
}
function tacRoot() {
  let el = $('#tacPanel');
  if (!el) { el = document.createElement('div'); el.id = 'tacPanel'; el.className = 'tac'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tacTitle'); $('#matchCenter').appendChild(el); }
  return el;
}
function openTactics() {
  if (!live || live.done || live.pkWait || live.tacOpen) return;
  clearTimeout(live.timer); live.tacOpen = true;
  live.tac = live.tac || { estilo: S.estilo, pressao: S.pressao };
  live.draft = { estilo: live.tac.estilo, pressao: live.tac.pressao, swaps: {} };
  SFX.crowdLevel && SFX.crowdLevel(0.6, 0.5);
  renderTactics();
  const el = tacRoot(); el.hidden = false; $('#matchCenter').classList.add('has-tac');
  setTimeout(() => { const f = el.querySelector('[data-tacdo="ok"]'); if (f) f.focus({ preventScroll: true }); }, 30);
}
function renderTactics() {
  const { sim } = live; const T = Math.max(0, live.tick); const d = live.draft;
  const L = lineupAt(sim, T); const slots = FORMATIONS[sim.formation];
  const used = subsUsed(sim, T); const draftN = Object.values(d.swaps).filter(Boolean).length; const left = SUB_MAX - used - draftN;
  const played = new Set(Object.keys((sim.snaps && T > 0 && sim.snaps[T] && JSON.parse(sim.snaps[T].perf)) || {}));
  const perfT = T > 0 && sim.snaps && sim.snaps[T] ? JSON.parse(sim.snaps[T].perf) : {};
  const chosen = new Set(Object.values(d.swaps).filter(Boolean));
  const bench = S.squad.filter((id) => !L.includes(id) && !played.has(id) && isAvailable(S, id));
  const seg = (k, opts, cur) => `<div class="seg" role="group">${Object.entries(opts).map(([v, l]) => `<button type="button" data-tac${k}="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  const rows = L.map((pid, i) => {
    if (!pid) return '';
    const pos = slots[i][0]; const p = PLAYER[pid]; const pf = perfT[pid] || {};
    const red = pf.r; const inn = d.swaps[i];
    const opts = bench.filter((id) => id === inn || !chosen.has(id)).map((id) => ({ id, v: effectiveRating(S, id, pos) })).sort((a, b) => b.v - a.v)
      .map(({ id, v }) => `<option value="${id}" ${id === inn ? 'selected' : ''}>${esc(PLAYER[id].nome)} · ${PLAYER[id].pos} · ${Math.round(v)}</option>`).join('');
    const can = !red && (inn || left > 0);
    const en = S.ps[pid] ? Math.round(S.ps[pid].energia) : 100;
    return `<li class="tac__row ${inn ? 'is-swap' : ''} ${red ? 'is-red' : ''}"><span class="pos">${pos}</span>${avatar(p, 'sm')}
      <span class="tac__who"><b>${esc(p.nome)}</b><small>${red ? 'Expulso' : `${pf.y ? '🟨 ' : ''}Energia ${en}%${pf.g ? ` · ${pf.g} gol${pf.g > 1 ? 's' : ''}` : ''}`}</small></span>
      <select data-tacsub="${i}" aria-label="Substituir ${esc(p.nome)}" ${can ? '' : 'disabled'}><option value="">${red ? '—' : 'Fica em campo'}</option>${opts}</select></li>`;
  }).join('');
  tacRoot().innerHTML = `<div class="tac__in">
    <header class="tac__head"><div><p class="eyebrow">${esc(clockFor(sim, T))} · ${esc($('#mcScore').textContent)}</p><h3 id="tacTitle">Mexer no time</h3>
      <p class="tac__dek">A partida fica parada. O que você mudar vale daqui até o apito final.</p></div></header>
    <div class="tac__grid">
      <div class="tac__box"><p class="eyebrow">Estilo</p>${seg('est', EST_TXT, d.estilo)}</div>
      <div class="tac__box"><p class="eyebrow">Pressão</p>${seg('pre', PRE_TXT, d.pressao)}</div>
    </div>
    <p class="eyebrow tac__subs">Substituições · ${used + draftN} de ${SUB_MAX}${left <= 0 ? ' (acabaram)' : ''}</p>
    <ol class="tac__list">${rows}</ol>
    <div class="tac__acts"><button class="btn btn--primary" type="button" data-tacdo="ok">Voltar ao jogo</button><button class="btn btn--ghost" type="button" data-tacdo="cancel">Cancelar</button></div>
  </div>`;
}
function closeTactics() { const el = $('#tacPanel'); if (el) el.hidden = true; $('#matchCenter').classList.remove('has-tac'); }
function applyTactics(cancel) {
  if (!live || !live.tacOpen) return;
  const d = live.draft; const { sim } = live; const T = Math.max(0, live.tick);
  closeTactics(); live.tacOpen = false;
  const swaps = cancel ? [] : Object.entries(d.swaps).filter(([, pid]) => pid);
  const tacCh = !cancel && (d.estilo !== live.tac.estilo || d.pressao !== live.tac.pressao);
  if (swaps.length || tacCh) {
    const L = lineupAt(sim, T); const newL = L.slice(); const evs = []; const min = clockFor(sim, T) === 'INT' ? 'INT' : clockFor(sim, T);
    swaps.forEach(([i, pid]) => { const out = newL[i]; newL[i] = pid; evs.push({ t: T, min, type: 'sub', pid: out, inId: pid, user: true, text: `Substituição no Cruzeiro: sai ${PLAYER[out].nome}, entra ${PLAYER[pid].nome}.` }); });
    if (tacCh) evs.push({ t: T, min, type: 'info', tac: true, user: true, text: `O Cruzeiro muda a postura: estilo ${EST_TXT[d.estilo].toLowerCase()}, pressão ${PRE_TXT[d.pressao].toLowerCase()}.` });
    live.tac = { estilo: d.estilo, pressao: d.pressao };
    const R = resumeFrom(sim, T); R.ev.push(...evs);
    R.subIn = R.ev.filter((e) => e.inId).map((e) => e.inId);
    const ns = simulateMatch({ ...S, lineup: newL, estilo: d.estilo, pressao: d.pressao }, sim.fx, R);
    Object.assign(ns, { nx: sim.nx, lineup: sim.lineup.slice(), formation: sim.formation, pkPatched: sim.pkPatched, label: sim.label });
    live.sim = ns;
    evs.forEach(addFeed);
    if (live.view !== 'lista') evs.forEach((e) => M2D.onEvent(e));
  }
  live.timer = setTimeout(stepLive, 450);
}
function needsShootout(sim) {
  const c = sim.nx; if (!c || !c.decisive || sim.comp === 'br') return false;
  const agg = cupAggregate(c);
  return sim.gc + (agg ? agg.c : 0) === sim.go + (agg ? agg.o : 0);
}
// Disputa por pênaltis na copa: você bate as nossas e defende as deles
function liveShootout() {
  if (!live || live.done) return;
  const { sim } = live; const opp = club(sim.oppId).nome;
  const out = new Set(Object.keys(sim.perf).filter((pid) => sim.perf[pid].r || sim.perf[pid].inj || sim.perf[pid].knock));
  const onPitch = sim.ratings.map((r) => r.pid).filter((pid) => !out.has(pid));
  const gk = onPitch.find((pid) => isGK(PLAYER[pid].pos)) || null;
  const takers = onPitch.filter((pid) => pid !== gk).map(pkTaker).sort((a, b) => b.fin - a.fin);
  if (gk) takers.push(pkTaker(gk));
  $('#mcCap').textContent = 'Disputa por pênaltis!';
  addFeed({ t: live.tick, min: 'PÊN', type: 'info', text: `Empate no ${cupAggregate(sim.nx) ? 'agregado' : 'tempo normal'}. A vaga vai ser decidida nos pênaltis.` });
  SFX.whistle('long');
  live.pkWait = true;
  PK.shootout({ oppId: sim.oppId, home: sim.home, oppName: opp, takers, keeper: pkKeeper(gk) }).then((p) => {
    if (!live) return; live.pkWait = false;
    sim.pensForced = p;
    finishLive();
  });
}
function addFeed(e) {
  const { sim } = live;
  if (e.type === 'golC' && !e.pen) { if (sim.home) live.hs++; else live.as++; }
  if (e.type === 'golO' && !e.pen) { if (sim.home) live.as++; else live.hs++; }
  $('#mcScore').textContent = `${live.hs} : ${live.as}`;
  if (e.type === 'golC' || e.type === 'golO') { const sb = $('#mcBoard'); sb.classList.remove('flash', 'flash--o'); void sb.offsetWidth; sb.classList.add(e.type === 'golC' ? 'flash' : 'flash--o'); }
  if (sim.pkPatched && (e.type === 'end' || (e.min === 'INT' && e.type === 'info'))) {
    const pl = `${club(sim.h).nome} ${live.hs} x ${live.as} ${club(sim.a).nome}`;
    e.text = e.type === 'end' ? `Apita o árbitro! Final: ${pl}.` : `Fim do primeiro tempo: ${pl}.`;
  }
  if (live.view !== 'lista') $('#mcCap').textContent = `${e.min} · ${e.text}`;
  const li = document.createElement('li');
  li.className = `ev ev--${e.type}${e.pk ? ' ev--pk' : ''}${e.fk ? ' ev--fk' : ''}${e.ck ? ' ev--ck' : ''}${e.user ? ' ev--user' : ''}${e.tac ? ' ev--tac' : ''}`;
  li.innerHTML = `<span class="ev__min">${esc(e.min)}</span><span class="ev__ico" aria-hidden="true"></span><p>${esc(e.text)}</p>`;
  $('#mcFeed').prepend(li);
  if (!live.bulk) feedSound(e);
}
// Som de cada lance da narração (gol, chance, cartão, intervalo)
function feedSound(e) {
  const { sim } = live;
  if (live.view === 'lista' && /^(gol|chance)/.test(e.type) && !e.pen) SFX.kick(e.type.startsWith('gol') ? 1.4 : 1.1);
  if (e.type === 'golC') { SFX.goal(true); SFX.clip('gol'); }
  else if (e.type === 'golO') SFX.goal(!sim.home);
  else if (e.type === 'chanceC') SFX.ooh(e.res === 'save' ? 1 : 0.8);
  else if (e.type === 'chanceO') SFX.ooh(0.5);
  else if (/^(yellow|red)/.test(e.type)) SFX.whistle('short');
  else if (e.min === 'INT') SFX.whistle('double');
  narrate(e);
}
// Narração dos lances principais, com a voz em português do navegador
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
function liveScoreTxt() {
  const { sim } = live; const c = sim.home ? live.hs : live.as, o = sim.home ? live.as : live.hs;
  const opp = club(sim.oppId).nome;
  return c === o ? `Tudo igual: ${c} a ${o}.` : c > o ? `Cruzeiro ${c}, ${opp} ${o}.` : `${opp} ${o}, Cruzeiro ${c}.`;
}
function narrate(e) {
  if (!live || live.bulk) return;
  const { sim } = live; const opp = club(sim.oppId).nome;
  const nm = e.pid && PLAYER[e.pid] ? PLAYER[e.pid].nome : '';
  const gkId = e.gk || (lineupAt(sim, e.t).find((id) => id && PLAYER[id] && isGK(PLAYER[id].pos)));
  const gk = gkId && PLAYER[gkId] ? PLAYER[gkId].nome : 'o goleiro';
  const big = e.pk || e.fk || e.ck || e.res === 'post' || e.res === 'save';
  if (e.type === 'golC') {
    const how = e.pk ? 'de pênalti' : e.fk ? 'de falta' : e.ck ? 'de cabeça' : '';
    SFX.say(`${pickOne(['Gooool! É do Cruzeiro!', 'Gol! Gol da Raposa!', 'É gol! É gol do Cruzeiro!'])} ${nm}${how ? `, ${how}` : ''}! ${sim.home ? pickOne(['Explode o Mineirão!', 'O Mineirão vem abaixo!', '']) : ''} ${liveScoreTxt()}`, 2);
  } else if (e.type === 'golO') {
    SFX.say(`${pickOne(['Gol do', 'Marca o', 'Balança a rede o'])} ${opp}. ${liveScoreTxt()}`, 2, { pitch: 0.95, rate: 1.05 });
  } else if (e.type === 'chanceC') {
    if (live.fast && !big) return;
    const t = e.res === 'save' ? pickOne([`Que defesa do goleiro do ${opp}!`, `${nm} bate e o goleiro espalma!`, 'Defendeu o goleiro!'])
      : e.res === 'post' ? pickOne([`Na trave! ${nm} quase marca!`, 'Bola no poste!'])
      : e.res === 'clear' ? 'A zaga afasta o escanteio.'
      : e.res === 'wall' ? 'Na barreira.'
      : pickOne(['Uuuh! Passou raspando!', `${nm} arrisca... para fora!`, 'Por pouco!', 'Quase!']);
    SFX.say(t, big ? 1 : 0);
  } else if (e.type === 'chanceO') {
    if (live.fast && !big) return;
    SFX.say(e.res === 'save' ? pickOne([`Defende ${gk}!`, `Grande defesa de ${gk}!`]) : e.res === 'post' ? `Na trave! Escapou o Cruzeiro!` : pickOne([`Perigo do ${opp}... para fora.`, `O ${opp} assusta, mas a bola sai.`]), big ? 1 : 0);
  } else if (e.type === 'red' && nm) SFX.say(`Cartão vermelho! ${nm} está expulso!`, 1);
  else if (e.type === 'redO') SFX.say(`Expulso um jogador do ${opp}!`, 1);
  else if (e.type === 'yellow' && nm && !live.fast) SFX.say(`Amarelo para ${nm}.`, 0);
  else if (e.min === 'INT') SFX.say(`Fim do primeiro tempo. ${liveScoreTxt()}`, 1);
  else if (e.type === 'sub' && e.user && PLAYER[e.inId]) SFX.say(`Mexe o Cruzeiro: sai ${nm}, entra ${PLAYER[e.inId].nome}.`, 0);
}
function renderNarrBtn() {
  const b = $('#mcNarr'); if (!b) return;
  b.setAttribute('aria-pressed', SFX.narrEnabled()); b.textContent = SFX.narrEnabled() ? 'Narração dos gols ligada' : 'Narração dos gols desligada';
  b.title = SFX.clipCount() ? `${SFX.clipCount()} áudio(s) de gol na pasta sons/` : 'Ponha seus áudios de gol em sons/gol1.mp3, gol2.mp3... para ouvir a cada gol do Cruzeiro';
}
/* Volumes separados: torcida, hino, narração e chute. O painel abre sob o botão e fecha com Esc ou clique fora. */
const VOL_ROWS = [['torcida', 'Torcida'], ['hino', 'Hino'], ['narr', 'Narração'], ['chute', 'Chute']];
function renderVolPanel() {
  const box = $('#mcVol'); if (!box) return;
  box.innerHTML = `<p class="mcc__voltitle">Volumes</p>${VOL_ROWS.map(([k, l]) => {
    const v = Math.round(SFX.vol(k) * 100); const miss = SFX.clipsReady() && ((k === 'hino' && !SFX.hasAnthem()) || (k === 'narr' && !SFX.clipCount()) || (k === 'torcida' && !SFX.hasCrowdRec()));
    return `<label class="mcc__volrow"><span>${l}${miss ? ' <small>sem arquivo</small>' : ''}</span><input type="range" min="0" max="100" step="5" value="${v}" data-vol="${k}" aria-valuetext="${v}%"><output>${v}%</output></label>`;
  }).join('')}<button type="button" class="linkbtn" data-act="vol-reset">Voltar ao padrão</button>`;
}
function toggleVolPanel(force) {
  const box = $('#mcVol'), b = $('#mcVolBtn'); if (!box || !b) return;
  const open = force != null ? force : box.hidden;
  if (open) { renderVolPanel(); box.hidden = false; b.setAttribute('aria-expanded', 'true'); const f = box.querySelector('input'); if (f) f.focus(); }
  else { box.hidden = true; b.setAttribute('aria-expanded', 'false'); }
}
document.addEventListener('input', (e) => {
  const r = e.target.closest('[data-vol]'); if (!r) return;
  const v = +r.value; SFX.setVol(r.dataset.vol, v / 100); r.setAttribute('aria-valuetext', `${v}%`); r.nextElementSibling.textContent = `${v}%`;
});
document.addEventListener('change', (e) => { const r = e.target.closest('[data-vol="chute"]'); if (r && SFX.enabled()) SFX.kick(0.7); }); // amostra do chute ao soltar
document.addEventListener('pointerdown', (e) => { const box = $('#mcVol'); if (box && !box.hidden && !e.target.closest('#mcVol, #mcVolBtn')) toggleVolPanel(false); });
document.addEventListener('keydown', (e) => { const box = $('#mcVol'); if (e.key === 'Escape' && box && !box.hidden) { e.preventDefault(); e.stopPropagation(); toggleVolPanel(false); $('#mcVolBtn').focus(); } }, true);
function renderSoundBtn() {
  const b = $('#mcSound'); if (!b) return;
  const onS = SFX.enabled(); b.setAttribute('aria-pressed', onS); b.setAttribute('aria-label', onS ? 'Som ligado' : 'Som desligado');
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/>${onS ? '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : '<path d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg><span>${onS ? 'Som' : 'Mudo'}</span>`;
}
// Gol do Cruzeiro: comemorar (hino por alguns segundos), pular (hino curto e o jogo segue) ou não comemorar
const CELEB_SECS = 9;
function liveCelebrate(e, done) {
  if (!live || live.done) return;
  const { sim } = live; const p = PLAYER[e.pid]; const nm = p ? p.nome : 'Cruzeiro';
  const box = $('#mcCeleb'); const opp = club(sim.oppId).nome;
  const c = sim.home ? live.hs : live.as, o = sim.home ? live.as : live.hs;
  let finished = false, wasList = false;
  const end = (stopMusic) => {
    if (finished) return; finished = true;
    clearTimeout(live && live.celebT); document.removeEventListener('keydown', onKey, true);
    if (stopMusic) SFX.musicStop(0.8);
    if (M2D.celebrating && M2D.celebrating()) M2D.celebEnd();
    if (wasList && live && !live.done) setLiveView('lista', true);
    box.hidden = true; box.classList.remove('is-party'); box.innerHTML = ''; if (live) { live.celeb = null; done(); }
  };
  const choose = (k) => {
    if (k === 'festa') {
      const secs = Math.max(SFX.anthem({ dur: CELEB_SECS }) || 0, CELEB_SECS);
      // a comemoração acontece no campo: na lista de lances, a TV 3D abre só para ela
      if (live.view === 'lista') { wasList = true; setLiveView('3d', true); }
      const onPitch = M2D.celebrate && M2D.celebrate(e.pid, nm);
      box.classList.add('is-party');
      box.innerHTML = `<div class="celeb__strip" role="status"><span class="celeb__tag">Comemoração</span><b>${esc(nm)}</b><div class="celeb__bar"><i style="animation-duration:${secs}s"></i></div><button type="button" class="celeb__skip" data-celeb="skip">Pular <kbd>Esc</kbd></button></div>`;
      if (onPitch) $('#mcPitchWrap').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      box.querySelector('[data-celeb="skip"]').focus({ preventScroll: true });
      live.celebT = setTimeout(() => end(false), secs * 1000 + 300);
    } else if (k === 'pular') { SFX.anthem({ dur: 4 }); end(false); }
    else if (k === 'nao') {
      if (p) addFeed({ t: live.tick, min: e.min, type: 'info', text: `${nm} não comemora o gol: pede calma e volta para o meio de campo.` });
      end(true);
    } else if (k === 'skip') end(true);
  };
  const onKey = (ev) => {
    const map = { 1: 'festa', 2: 'pular', 3: 'nao' };
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); choose(box.querySelector('[data-celeb="skip"]') ? 'skip' : 'pular'); }
    else if (map[ev.key] && box.querySelector(`[data-celeb="${map[ev.key]}"]`)) { ev.preventDefault(); choose(map[ev.key]); }
  };
  box.innerHTML = `<div class="celeb__card" role="alertdialog" aria-modal="true" aria-labelledby="celebT" aria-describedby="celebS">
    <p class="celeb__kick">${esc(e.min)} · Gol do Cruzeiro${e.pk ? ' · de pênalti' : e.fk ? ' · de falta' : e.ck ? ' · de cabeça' : ''}</p>
    <div class="celeb__who">${p ? avatar(p, 'celeb__ava') : crest(CRU, 'lg')}<h3 class="celeb__title" id="celebT">Gol! <span>${esc(nm)}</span></h3></div>
    <p class="celeb__score" id="celebS">Cruzeiro <b>${c}</b> <i>×</i> <b>${o}</b> ${esc(opp)}</p>
    <p class="celeb__note">Como o time comemora?</p>
    <div class="celeb__acts">
      <button type="button" class="celeb__btn celeb__btn--gold" data-celeb="festa"><span>Comemorar</span><small>No campo, com o hino</small><kbd>1</kbd></button>
      <button type="button" class="celeb__btn" data-celeb="pular"><span>Pular comemoração</span><small>Hino curto e o jogo segue</small><kbd>2</kbd></button>
      <button type="button" class="celeb__btn" data-celeb="nao"><span>Não comemorar</span><small>Sem música</small><kbd>3</kbd></button>
    </div>
  </div>`;
  box.hidden = false;
  box.onclick = (ev) => { const b = ev.target.closest('[data-celeb]'); if (b) choose(b.dataset.celeb); };
  document.addEventListener('keydown', onKey, true);
  live.celeb = () => end(true);
  box.querySelector('[data-celeb="festa"]').focus();
}
function finishLive() {
  if (!live || live.done) return;
  clearTimeout(live.timer);
  if (live.celeb) { const f = live.celeb; live.celeb = null; f(); clearTimeout(live.timer); }
  const { sim } = live;
  if (typeof PK !== 'undefined' && PK.open()) PK.abort();
  if (live.tacOpen) { closeTactics(); live.tacOpen = false; }
  if (live.pend) { addFeed(live.pend); live.pend = null; }
  if (live.rest) { live.rest.forEach(addFeed); live.rest = null; }
  const n0 = sim.events.length;
  if (!sim.committed) commitMatch(sim);
  live.bulk = true; sim.events.filter((e, i) => e.t > live.tick || i >= n0).forEach(addFeed); live.bulk = false;
  SFX.whistle('end'); setTimeout(() => SFX.crowdStop(2.5), 2600);
  { const c = sim.gc, o = sim.go, opp = club(sim.oppId).nome; setTimeout(() => SFX.say(`Fim de jogo! ${c > o ? 'Vitória do Cruzeiro' : c < o ? `Vitória do ${opp}` : 'Empate'}: Cruzeiro ${c}, ${opp} ${o}.`, 2, { rate: 1.08, pitch: 1.05 }), 1300); }
  M2D.finish(); setTimeout(() => M2D.stop(), 1200);
  live.tick = sim.totalTicks; live.done = true;
  $('#mcClock').textContent = 'FIM'; $('#mcProgress').style.width = '100%';
  $('#mcControls').hidden = true;
  const s = sim.stats; const H = sim.home;
  const stat = (lbl, a, b, suf = '') => { const z = !Number(a) && !Number(b); return `<div class="mstat ${z ? 'is-zero' : ''}"><b>${a}${suf}</b><span>${lbl}</span><b>${b}${suf}</b><div class="mstat__bar"><i style="flex:${z ? 1 : Number(a) || 0.0001}"></i><i style="flex:${z ? 1 : Number(b) || 0.0001}"></i></div></div>`; };
  const pc = sim.posse, po = 100 - sim.posse;
  $('#mcStats').innerHTML = [
    stat('Posse de bola', H ? pc : po, H ? po : pc, '%'), stat('Finalizações', H ? s.shotsC : s.shotsO, H ? s.shotsO : s.shotsC),
    stat('No alvo', H ? s.onC : s.onO, H ? s.onO : s.onC), stat('Gols esperados (xG)', (H ? s.xgC : s.xgO).toFixed(2), (H ? s.xgO : s.xgC).toFixed(2)), stat('Amarelos', H ? s.yC : s.yO, H ? s.yO : s.yC), stat('Vermelhos', H ? s.rC : s.rO, H ? s.rO : s.rC),
  ].join('');
  const cq = typeof matchCraque === 'function' ? matchCraque(sim) : null;
  $('#mcCraque').innerHTML = cq && PLAYER[cq.pid] ? `${avatar(PLAYER[cq.pid], 'lg')}<div><span class="mc__ck">Craque do jogo</span><b>${esc(PLAYER[cq.pid].nome)}</b><small>${esc(club(cq.club).nome)} · nota ${cq.nota.toFixed(1)}</small></div>` : '';
  $('#mcCraque').hidden = !cq;
  const rO = (sim.ratingsO || []).slice().sort((a, b) => b.nota - a.nota);
  $('#mcRatingsO').innerHTML = rO.map((r) => `<li><span class="pos">${r.pos}</span>${avatar(PLAYER[r.pid], 'sm')}<span>${esc(PLAYER[r.pid].nome)}</span><b class="${r.nota >= 7.5 ? 'hi' : r.nota < 5.5 ? 'lo' : ''}">${r.nota.toFixed(1)}</b></li>`).join('');
  $('#mcOppWrap').hidden = !rO.length; $('#mcOppName').textContent = club(sim.oppId).nome;
  $('#mcRatings').innerHTML = sim.ratings.slice().sort((a, b) => b.nota - a.nota).map((r) => `<li><span class="pos">${r.pos}</span>${avatar(PLAYER[r.pid], 'sm')}<span>${esc(PLAYER[r.pid].nome)}${r.sub ? '<small>entrou</small>' : ''}</span><b class="${r.nota >= 7.5 ? 'hi' : r.nota < 5.5 ? 'lo' : ''}">${r.nota.toFixed(1)}</b></li>`).join('');
  $('#mcAfter').hidden = false; $('.mc__body').scrollTop = 0;
  const pb = $('#mcPress'); if (pb) pb.hidden = !(S.press && !S.press.done && S.press.qs.length);
  if ($('#mcCard')) $('#mcCard').hidden = false;
  $('[data-act="close-live"]').focus();
}
function closeLive() {
  if (live && !live.done) finishLive();
  if (live) clearTimeout(live.timer);
  { const box = $('#mcCeleb'); if (box) { box.hidden = true; box.innerHTML = ''; } }
  M2D.stop(); SFX.crowdStop(0.4); SFX.musicStop(0.4); SFX.hush();
  live = null; closeDlg('matchCenter'); renderAll();
}

/* ================= Ações ================= */
let lastMode = 'live';
function simulate(mode) {
  if (S.round >= 38) return;
  // coletiva pendente: antes de jogar de novo, o técnico vai à sala de imprensa ou falta
  if (typeof pressOpen === 'function' && pressOpen()) {
    if (mode === 'live' || mode === 'quick') { openPress(); toast('Antes do próximo jogo: responda à imprensa ou falte à coletiva.'); return; }
    S.press.done = true; // na simulação em lote, a assessoria fala pelo clube
  }
  lastMode = mode;
  if (mode === 'live') { const sim = playRound({ defer: true }); if (sim) openLive(sim); }
  else if (mode === 'quick') { const sim = playRound(); if (sim) { renderAll(); toast(`${sim.comp === 'br' ? '' : COMP_NAME[sim.comp] + ': '}${club(sim.h).nome} ${sim.hg} x ${sim.ag} ${club(sim.a).nome}${sim.pens ? ` (pênaltis ${sim.pens.c} x ${sim.pens.o})` : ''}`); } }
  else {
    const stop = mode === 'turno' ? (S.round < 19 ? 19 : 38) : mode === 'semana' ? S.round + 1 : 38;
    let n = 0, c = 0;
    while (S.round < stop) {
      autoFix(S); if (S.rotate) rotateTired();
      const cup = !!cupPending(); const sim = playRound(); if (!sim) break;
      if (S.press && !S.press.done) S.press.done = true;
      if (cup) c++; else n++;
      if (mode === 'semana' && !cup && !cupPending()) break;
    }
    renderAll(); toast(`${n} rodada${n !== 1 ? 's' : ''}${c ? ` e ${c} jogo${c > 1 ? 's' : ''} de copa` : ''} simulado${n + c !== 1 ? 's' : ''}. Cruzeiro em ${posOf(CRU)}º.`);
  }
}
function rotateTired() {
  const slots = FORMATIONS[S.formation]; const used = new Set(S.lineup);
  S.lineup.forEach((pid, i) => {
    if (!pid || S.ps[pid].energia >= 55) return;
    const pos = slots[i][0];
    let best = null, bv = effectiveRating(S, pid, pos) * 0.94;
    S.squad.forEach((id) => { if (used.has(id) || !isAvailable(S, id)) return; const v = effectiveRating(S, id, pos); if (v > bv) { bv = v; best = id; } });
    if (best) { used.delete(pid); used.add(best); S.lineup[i] = best; }
  });
}
function handleOffer(id, what) {
  const o = S.mk.offers.find((x) => x.id === id); if (!o || o.status !== 'aberta') return;
  const p = PLAYER[o.pid];
  if (what === 'aceitar') return confirmBox(`Vender ${p.nome} por ${money(o.valor)}?`, 'Ele deixa o elenco na hora e o valor entra no caixa.', 'Vender', () => { o.status = 'aceita'; sell(o.pid, o.valor, o.clube); });
  if (what === 'contra' && typeof openCounter === 'function') return openCounter(o.id);
  if (what === 'recusar') { o.status = 'recusada'; save(); renderMarket(); return toast(`Proposta por ${p.nome} recusada.`); }
  if (what === 'pedir') {
    o.pediu = true;
    if (rand() < 0.5) { o.valor = Math.round(o.valor * (1.08 + rand() * 0.1)); toast(`O ${o.clube.toLowerCase()} subiu a oferta para ${money(o.valor)}.`); }
    else { o.status = 'retirada'; toast(`O ${o.clube.toLowerCase()} desistiu de ${p.nome}.`); }
    save(); renderMarket();
  }
}

function bind() {
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, [data-act]'); if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.slot != null) return onSlotClick(+d.slot);
    if (d.pid) return onPlayerClick(d.pid);
    if (d.ficha) return showFicha(d.ficha);
    if (d.close) return closeDlg(d.close);
    if (d.escalar) { closeDlg('fichaDlg'); S.sel = null; S.selP = null; onPlayerClick(d.escalar); goTo('escalacao'); return; }
    if (d.liberar && typeof askRelease === 'function') return askRelease(d.liberar);
    if (d.renovar && typeof askRenew === 'function') return askRenew(d.renovar);
    if (d.liberar) { const p = PLAYER[d.liberar]; return confirmBox(`Liberar ${p.nome}?`, 'Rescisão amigável: ele sai do elenco agora, sem custo nem receita, e o salário deixa a folha. Não dá para desfazer.', 'Liberar', () => { closeDlg('fichaDlg'); removeFromSquad(d.liberar); pushNews({ tag: 'info', kicker: 'Elenco', title: `${p.nome} é liberado pelo Cruzeiro`, dek: 'A diretoria abre espaço no elenco e na folha salarial.' }); save(); renderAll(); }); }
    if (d.deal) { closeDlg('fichaDlg'); return openDeal(d.deal); }
    if (d.dealdo === 'enviar') return sendDeal();
    if (d.dealdo === 'aceitar-contra') { const v = deal.counter; closeDlg('dealDlg'); sign(deal.pid, v); deal = null; return; }
    if (d.dealdo === 'recusar-contra') { deal.counter = null; if ((S.mk.tries[deal.pid] || 0) >= 3) { S.mk.closed[deal.pid] = true; save(); renderMarket(); closeDlg('dealDlg'); return; } return renderDeal('Contraproposta recusada.'); }
    if (d.reint) { if (!canAdd()) return toast(`O elenco já tem ${SQUAD_MAX} atletas.`); return sign(d.reint, 0); }
    if (d.sellret) { const p = PLAYER[d.sellret]; return confirmBox(`Vender ${p.nome} ao ${p.venda.clube}?`, `O Cruzeiro recebe ${money(p.venda.valor)} de compensação.`, 'Vender', () => sell(d.sellret, p.venda.valor, p.venda.clube)); }
    if (d.renew) { S.mk.renewed[d.renew] = true; pushNews({ tag: 'win', kicker: 'Elenco', title: 'Cássio renova com o Cruzeiro até dezembro de 2027', dek: 'O goleiro de 39 anos segue como alternativa experiente a Otávio.' }); save(); renderAll(); return toast('Cássio renovado.'); }
    if (d.buy) { const p = PLAYER[d.buy]; if (entradaOf(p.compra) > S.fin.caixa) return toast('Caixa insuficiente para a entrada.'); return confirmBox(`Comprar ${p.nome} por ${money(p.compra)}?`, `Ele deixa de ser emprestado e fica no elenco depois de junho. Entrada de ${money(entradaOf(p.compra))}; o resto entra na dívida de transferências.`, 'Comprar', () => { payTransfer(p.compra); S.mk.bought[d.buy] = true; pushNews({ tag: 'win', kicker: 'Mercado', title: `Cruzeiro compra ${p.nome} em definitivo`, dek: `Investimento de ${money(p.compra)}.` }); save(); renderAll(); }); }
    if (d.offer) return handleOffer(d.offer, d.do);
    if (d.mktab) { mkTab = d.mktab; return renderMarket(); }
    if (d.radarf) { radarFilter = d.radarf; return renderMarket(); }
    if (d.aportetipo) { finAporte.tipo = d.aportetipo; return renderFinance(); }
    if (d.cancelaporte) { S.fin.pend = S.fin.pend.filter((a) => a.id !== d.cancelaporte); save(); renderFinance(); return toast('Aporte cancelado.'); }
    if (d.area) return setArea(d.area);
    if (d.view) return setLiveView(d.view);
    if (d.rule) { const [k, v] = d.rule.split(':'); return setRule(k, v); }
    if (d.heal) return heal(d.heal);
    if ('hurt' in d) return hurtPlayer();
    if (d.livefilter) { LiveNews.filter = d.livefilter; return renderLive(); }
    if (d.cam) { $$('[data-cam]').forEach((b) => b.setAttribute('aria-pressed', b === t)); return M2D.setCam(d.cam); }
    if (d.decide != null) return decide(+d.decide);
    if ('role' in d) return d.role ? setRole(d.role) : confirmBox('Deixar o cargo?', 'O modo manager é desligado e os termômetros voltam ao início.', 'Deixar o cargo', () => setRole(''));
    if (d.ticket) { S.mgr.ticket = d.ticket; save(); return renderMgr(); }
    if (d.coach) return hireCoach(d.coach);
    if (d.coachf) { coachFilter = d.coachf; coachN = 9; return renderCoaches(); }
    if (d.foco) { S.mgr.foco = d.foco; save(); renderMgr(); return renderNext(); }
    if (d.dept) { const [k, v] = d.dept.split(':'); S.mgr[k] = +v; save(); renderMgr(); return renderFinance(); }
    if (d.treino) { S.mgr.treino = d.treino; save(); renderMgr(); return renderLineupArea(); }
    if (d.f) { S.formation = d.f; const keep = S.lineup.slice(); S.lineup = Array(11).fill(null); refit(keep); S.sel = null; S.selP = null; save(); return renderLineupArea(); }
    if (d.estilo) { S.estilo = d.estilo; save(); return renderLineupArea(); }
    if (d.pressao) { S.pressao = d.pressao; save(); return renderLineupArea(); }
    if (d.filter) { filter = d.filter; return renderSquad(); }
    if (d.tacest || d.tacpre) { if (!live || !live.draft) return; if (d.tacest) live.draft.estilo = d.tacest; else live.draft.pressao = d.tacpre; return renderTactics(); }
    if (d.tacdo) return applyTactics(d.tacdo === 'cancel');
    if (d.speed) {
      $$('[data-speed]').forEach((b) => b.setAttribute('aria-pressed', b === t));
      if (d.speed === 'skip') return finishLive();
      if (live) live.fast = d.speed === 'fast';
      return;
    }
    if (t.id === 'confirmOk') { const fn = confirmFn; confirmFn = null; closeDlg('confirmDlg'); if (fn) fn(); return; }
    const act = d.act; if (!act) return;
    if (act === 'tactics') return openTactics();
    if (act === 'auto') { autoXI(S); S.sel = null; S.selP = null; save(); renderLineupArea(); toast('Melhor time disponível escalado, considerando energia e posição.'); }
    if (act === 'fix') { autoFix(S); S.sel = null; S.selP = null; save(); renderLineupArea(); }
    if (act === 'clear') { S.lineup = Array(11).fill(null); S.sel = null; S.selP = null; save(); renderLineupArea(); }
    if (act === 'clear-slot') { if (S.sel != null) S.lineup[S.sel] = null; S.sel = null; save(); renderLineupArea(); }
    if (act === 'cancel-sel') { S.sel = null; S.selP = null; renderLineupArea(); }
    if (['live', 'quick', 'turno', 'all', 'semana'].includes(act)) simulate(act);
    if (act === 'fix-lineup') { applyFix(); toast('Desfalques trocados pelos melhores disponíveis.'); }
    if (act === 'fix-open') goTo('escalacao');
    if (act === 'fix-play') { applyFix(); closeDlg('fixDlg'); simulate(lastMode); }
    if (act === 'fix-see') { applyFix(); closeDlg('fixDlg'); goTo('escalacao'); }
    if (act === 'close-live') closeLive();
    if (act === 'rules') openRules();
    if (act === 'mk-more') { mkQ.n += 24; renderMarket(); }
    if (act === 'coach-more') { coachN += 9; renderCoaches(); }
    if (act === 'pedir-verba') askBudget();
    if (act === 'mgr-open') openMgrEvent();
    if (act === 'vol') return toggleVolPanel();
    if (act === 'vol-reset') { const d = SFX.volDefaults(); Object.keys(d).forEach((k) => SFX.setVol(k, d[k])); return renderVolPanel(); }
    if (act === 'sound') { SFX.set(!SFX.enabled()); if (SFX.enabled() && live && !live.done) SFX.crowdStart(live.sim.home); renderSoundBtn(); }
    if (act === 'narr') { SFX.setNarr(!SFX.narrEnabled()); renderNarrBtn(); if (SFX.narrEnabled() && !SFX.clipCount()) toast('Nenhum áudio de gol encontrado. Ponha seus arquivos em sons/gol1.mp3, gol2.mp3... (até 8) e recarregue.'); }
    if (act === 'live-refresh') refreshLive(true);
    if (act === 'radar-refresh') refreshRadar(true);
    if (act === 'go-fin') { closeDlg('dealDlg'); goTo('financas'); }
    if (act === 'aporte') confirmBox(`Programar aporte de ${money(finAporte.valor)}?`, finAporte.tipo === 'emprestimo' ? 'Entra como empréstimo do acionista, com juros pelo CDI, depois da próxima rodada.' : 'Entra como aumento de capital, sem virar dívida, depois da próxima rodada.', 'Programar', () => scheduleAporte(finAporte.valor, finAporte.tipo));
    if (act === 'amortizar') { const v = Math.min(finAmort, Math.floor(S.fin.caixa)); if (v >= 1) confirmBox(`Pagar ${money(v)} da dívida agora?`, 'O valor sai do caixa e reduz os juros das próximas rodadas.', 'Pagar', () => amortize(v)); }
    if (act === 'lib-draw') { libDoDraw(false); save(); renderAll(); goTo('libertadores'); toast(`Sorteio feito: Grupo ${LIB_GROUPS[S.lib.gi]}.`); }
    if (act === 'reset' || act === 'reset-all') { if (typeof openNewGame === 'function') openNewGame(); else confirmBox('Reiniciar o jogo inteiro?', 'Apaga escalação, resultados, contratações, finanças, Libertadores e decisões da gestão, e volta tudo para 14 de dezembro de 2026. O jogo atual fica guardado em Saves, nas cópias automáticas.', 'Reiniciar tudo', resetAll); }
  });
  $('#rotate').addEventListener('change', (e) => { S.rotate = e.target.checked; save(); });
  $('#matchCenter').addEventListener('change', (e) => {
    const sel = e.target.closest('[data-tacsub]'); if (!sel || !live || !live.draft) return;
    live.draft.swaps[sel.dataset.tacsub] = sel.value || null; renderTactics();
    const again = document.querySelector('[data-tacsub="' + sel.dataset.tacsub + '"]'); if (again) again.focus({ preventScroll: true });
  });
  $('#rulesDlg').addEventListener('change', (e) => {
    if (e.target.id === 'ruleCobrar') { rules().cobrar = e.target.checked; save(); renderRulesLine(); }
    if (e.target.id === 'ruleCobrador') { rules().cobrador = e.target.value || null; save(); }
  });
  document.addEventListener('dragstart', (e) => {
    const p = e.target.closest && e.target.closest('[data-pid]'); const s = e.target.closest && e.target.closest('[data-slot]');
    if (p) e.dataTransfer.setData('text/plain', 'p:' + p.dataset.pid);
    else if (s) e.dataTransfer.setData('text/plain', 's:' + s.dataset.slot);
    e.dataTransfer.effectAllowed = 'move';
  });
  document.addEventListener('dragover', (e) => { const s = e.target.closest && e.target.closest('[data-slot]'); if (s) { e.preventDefault(); s.classList.add('is-drop'); } });
  document.addEventListener('dragleave', (e) => { const s = e.target.closest && e.target.closest('[data-slot]'); if (s) s.classList.remove('is-drop'); });
  document.addEventListener('drop', (e) => {
    const s = e.target.closest && e.target.closest('[data-slot]'); if (!s) return; e.preventDefault();
    s.classList.remove('is-drop');
    const dd = e.dataTransfer.getData('text/plain'); const slot = +s.dataset.slot;
    if (dd.startsWith('p:')) placePlayer(dd.slice(2), slot);
    else if (dd.startsWith('s:')) { const from = +dd.slice(2); if (from !== slot) swapSlots(from, slot); }
  });
  $('#matchCenter').addEventListener('cancel', (e) => { e.preventDefault(); if (live && live.tacOpen) return applyTactics(true); closeLive(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (S.sel != null || S.selP) && !$('dialog[open]')) { S.sel = null; S.selP = null; renderLineupArea(); } });
}

/* ================= Início ================= */
function init() {
  checkStorage();
  S = (storageOK && load()) || freshState();
  if (typeof seasonBoot === 'function') seasonBoot(); // ano, divisão e base da temporada em jogo
  if (typeof devSync === 'function') devSync(); // aplica a evolução guardada
  save(); // grava a migração (copas, sorteio da Copa do Brasil) para não mudar a cada recarga
  $('#today').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('#rotate').checked = !!S.rotate;
  bind(); renderAll(); startLive(); if (typeof startRadar === "function") startRadar();
  setArea(document.body.dataset.area || 'noticias', true);
  // links internos (#mercado, #financas...) trocam de área quando preciso
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
    const id = a.getAttribute('href').slice(1); if (!id || !document.getElementById(id)) return;
    e.preventDefault(); goTo(id); history.replaceState(null, '', '#' + id);
  });
}
// o jogo só abre depois de ler os saves do IndexedDB (leva alguns milissegundos)
const boot = () => PCDB.ready.then(() => { init(); window.__pcBooted = true; });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
