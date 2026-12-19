/* Prancheta Celeste — copas e calendário completo da temporada.
   Os jogos do Cruzeiro na Libertadores, na Copa do Brasil e na Sul-Americana são partidas de verdade:
   escalação, cansaço, lesões, transmissão em lista, 2D ou 3D. Elas acontecem no meio de semana,
   entre as rodadas do Brasileirão. Os outros jogos das copas são simulados pelo mesmo modelo.
   Formatos simplificados: Copa do Brasil a partir da terceira fase (32 clubes), em ida e volta até a
   final; Sul-Americana só se o Cruzeiro terminar em 3º no grupo da Libertadores, como na regra real. */

// Momento de cada jogo: depois de N rodadas do Brasileirão (no meio de semana seguinte)
const CDB_SLOTS = { 5: ['terceira', 0], 6: ['terceira', 1], 16: ['oitavas', 0], 17: ['oitavas', 1], 20: ['quartas', 0], 21: ['quartas', 1], 26: ['semi', 0], 27: ['semi', 1], 30: ['final', 0], 31: ['final', 1] };
const SULA_SLOTS = { 22: ['playoff', 0], 23: ['playoff', 1], 24: ['oitavas', 0], 25: ['oitavas', 1], 28: ['quartas', 0], 29: ['quartas', 1], 32: ['semi', 0], 33: ['semi', 1], 35: ['final', 0] };
const CUP_PHASE = { terceira: 'terceira fase', playoff: 'playoffs', oitavas: 'oitavas de final', quartas: 'quartas de final', semi: 'semifinal', final: 'final' };
const CUP_NEXT = { terceira: 'oitavas', playoff: 'oitavas', oitavas: 'quartas', quartas: 'semi', semi: 'final' };
// Premiação de referência (valores aproximados de 2025/2026): Copa do Brasil em R$ mi, Sul-Americana em US$ mi
const CDB_PRIZE = { terceira: 2.5, oitavas: 3.9, quartas: 5.0, semi: 10, vice: 33, campeao: 77 };
const SULA_PRIZE = { playoff: 0.5, oitavas: 0.6, quartas: 0.8, semi: 1.0, vice: 2.5, campeao: 6.5 };
const COMP_NAME = { br: 'Brasileirão', lib: 'Libertadores', cdb: 'Copa do Brasil', sula: 'Sul-Americana' };
// Adversários prováveis na Sul-Americana (valor de elenco aproximado, € mi). Os brasileiros vêm do
// 8º ao 13º lugar do Brasileirão 2026.
const SULA_T = {
  RAC: { n: 'Racing', c: 'ARG', v: 72, cores: ['#6CACE4', '#FFFFFF'] }, IND: { n: 'Independiente', c: 'ARG', v: 48, cores: ['#C8102E', '#FFFFFF'] },
  LAN: { n: 'Lanús', c: 'ARG', v: 45, cores: ['#7A1E3A', '#FFFFFF'] }, SLO: { n: 'San Lorenzo', c: 'ARG', v: 30, cores: ['#0A2A6B', '#C8102E'] },
  CEP: { n: 'Cerro Porteño', c: 'PAR', v: 32, cores: ['#0A2A6B', '#C8102E'] }, MIL: { n: 'Millonarios', c: 'COL', v: 18, cores: ['#0A3A8C', '#FFFFFF'] },
  BSC: { n: 'Barcelona de Guayaquil', c: 'ECU', v: 20, cores: ['#E8C300', '#161616'] }, SCR: { n: 'Sporting Cristal', c: 'PER', v: 14, cores: ['#6CACE4', '#FFFFFF'] },
  UCA: { n: 'Universidad Católica', c: 'CHI', v: 15, cores: ['#FFFFFF', '#0A3A8C'] }, DEF: { n: 'Defensor Sporting', c: 'URU', v: 14, cores: ['#5B2C83', '#FFFFFF'] },
  TST: { n: 'The Strongest', c: 'BOL', v: 8, alt: 2, cores: ['#E8C300', '#161616'] }, CCS: { n: 'Caracas', c: 'VEN', v: 5, cores: ['#C8102E', '#FFFFFF'] },
};
Object.entries(SULA_T).forEach(([id, d]) => addForeign(id, d));
const SULA_POOL = ['RBB', 'VAS', 'CAM', 'SAO', 'COR', 'CFC', ...Object.keys(SULA_T)];
const CDB_POOL = ['BOT', 'INT', 'CRB', 'SPT', 'CEA', 'GOI', 'CRI', 'ACG', 'SBE', 'BFS', 'AVA', 'REM', 'CHA', 'OPE', 'ATH', 'NAU', 'AME', 'LON', 'CUI', 'PON'];
const CUP_SOURCES = [
  { label: 'CBF: regulamento e premiação da Copa do Brasil', url: 'https://www.cbf.com.br/futebol-brasileiro/competicoes/copa-brasil-masculino' },
  { label: 'Conmebol: regulamento da Sul-Americana', url: 'https://www.conmebol.com/pt-br/conmebol-sudamericana/' },
];

const slotDate = (r) => new Date(roundDate(Math.max(0, r - 1)).getTime() + 4 * 864e5);
const strength = (id) => { const m = teamModel(id); return Math.log(m.att) - Math.log(m.def); };

function freshCups() {
  const pool = shuffle(CDB_POOL.filter((id) => !TEAMS[id])).slice(0, 12);
  const teams = Object.keys(TEAMS).concat(pool);
  return { slot: {}, cdb: { stage: 'terceira', ties: cupPairs(teams), done: [], prize: 0, champ: null }, sula: { stage: null, ties: [], done: [], prize: 0, used: [] } };
}
function cupPairs(teams) { const s = shuffle(teams); const t = []; for (let i = 0; i < s.length; i += 2) t.push({ a: s[i], b: s[i + 1], l1: null, l2: null, w: null, pen: false }); return t; }
const cruTie = (ties) => ties.find((t) => t.a === CRU || t.b === CRU);
// Pênaltis de jogo simulado: leve vantagem para o time mais forte
const penPick = (a, b) => (rand() < 0.5 + 0.08 * Math.tanh(strength(a) - strength(b)) ? a : b);
function shootout(oppId) {
  const gkC = S.lineup.map((pid) => pid && PLAYER[pid]).find((p) => p && p.pos === 'GOL');
  const conv = 0.76 - (gkC ? (ovrAt(gkC, 'GOL') - 77) / 300 : 0);
  let c = 0, o = 0, k = 0;
  for (; k < 5; k++) { if (rand() < 0.76) c++; if (rand() < conv) o++; if (c > o + (4 - k) || o > c + (4 - k)) break; }
  while (c === o) { if (rand() < 0.76) c++; if (rand() < conv) o++; }
  return { c, o, win: c > o };
}

/* ---------- O próximo compromisso do Cruzeiro numa copa ---------- */
function cupPending() {
  const r = S.round; if (r >= 38 || !S.cups) return null;
  const C = S.cups; const L = S.lib;
  if (L.groups && L.stage === 'grupos' && LIB_MD[r] != null && !C.slot['lib' + r]) {
    const md = LIB_MD[r]; const m = L.fx[L.gi].find((x) => x.md === md && (x.h === CRU || x.a === CRU));
    if (m) return { comp: 'lib', key: 'lib' + r, kind: 'grupo', md, home: m.h === CRU, oppId: m.h === CRU ? m.a : m.h, label: `Libertadores · ${md + 1}ª rodada do Grupo ${LIB_GROUPS[L.gi]}` };
  }
  const ko = LIB_KO[r];
  if (ko && L.stage === ko[0] && !C.slot['lib' + r]) {
    const t = cruTie(L.ties || []);
    if (t) {
      const [phase, leg] = ko; const fin = phase === 'final';
      const home = fin ? t.a === CRU : leg === 0 ? t.a === CRU : t.b === CRU;
      return { comp: 'lib', key: 'lib' + r, kind: 'ko', phase, leg, tie: t, home, neutral: fin, venue: fin ? 'Estádio Centenário, Montevidéu (campo neutro)' : null, oppId: t.a === CRU ? t.b : t.a, decisive: fin || leg === 1, label: `Libertadores · ${fin ? 'final' : `${leg ? 'volta' : 'ida'} das ${LIB_PHASE_NAME[phase]}`}` };
    }
  }
  const cd = CDB_SLOTS[r];
  if (cd && C.cdb.stage === cd[0] && !C.slot['cdb' + r]) {
    const t = cruTie(C.cdb.ties);
    if (t) { const [phase, leg] = cd; return { comp: 'cdb', key: 'cdb' + r, phase, leg, tie: t, home: leg === 0 ? t.a === CRU : t.b === CRU, oppId: t.a === CRU ? t.b : t.a, decisive: leg === 1, label: `Copa do Brasil · ${leg ? 'volta' : 'ida'} da ${CUP_PHASE[phase]}`.replace('da oitavas', 'das oitavas').replace('da quartas', 'das quartas') }; }
  }
  const su = SULA_SLOTS[r];
  if (su && C.sula.stage === su[0] && !C.slot['sula' + r]) {
    const t = cruTie(C.sula.ties);
    if (t) {
      const [phase, leg] = su; const fin = phase === 'final';
      return { comp: 'sula', key: 'sula' + r, phase, leg, tie: t, home: fin ? t.a === CRU : leg === 0 ? t.a === CRU : t.b === CRU, neutral: fin, venue: fin ? 'Estádio La Nueva Olla, Assunção (campo neutro)' : null, oppId: t.a === CRU ? t.b : t.a, decisive: fin || leg === 1, label: `Sul-Americana · ${fin ? 'final' : `${leg ? 'volta' : 'ida'} ${phase === 'playoff' ? 'dos playoffs' : `das ${CUP_PHASE[phase]}`}`}` };
    }
  }
  return null;
}
// Placar agregado antes do jogo decisivo, do ponto de vista do Cruzeiro
function cupAggregate(c) {
  const t = c.tie; if (!t || !c.decisive || c.neutral || !t.l1) return null;
  const cruIsA = t.a === CRU;
  return { c: cruIsA ? t.l1[0] : t.l1[1], o: cruIsA ? t.l1[1] : t.l1[0] };
}

/* ---------- Resultado do jogo do Cruzeiro ---------- */
function cupResolve(c, sim) {
  const cru = [sim.hg, sim.ag]; // mandante x visitante, como no confronto
  let penW = null;
  if (c.decisive) {
    const agg = cupAggregate(c);
    const gc = sim.gc + (agg ? agg.c : 0), go = sim.go + (agg ? agg.o : 0);
    if (gc === go) {
      const p = sim.pensForced || shootout(c.oppId); penW = p.win ? CRU : c.oppId; sim.pens = { c: p.c, o: p.o, win: p.win };
      sim.events.push({ t: sim.totalTicks, min: 'PÊN', type: p.win ? 'golC' : 'golO', pen: true, text: `${agg ? `Agregado empatado em ${gc} a ${go}. ` : ''}Pênaltis: Cruzeiro ${p.c} x ${p.o} ${club(c.oppId).nome}. ${p.win ? 'A RAPOSA AVANÇA!' : 'Eliminação nas cobranças.'}` });
    } else if (agg) sim.events.push({ t: sim.totalTicks, min: 'AGR', type: 'info', text: `Agregado: Cruzeiro ${gc} x ${go} ${club(c.oppId).nome}. ${gc > go ? 'Classificado!' : 'Eliminado.'}` });
  }
  if (c.comp === 'lib') libApplyCru(c, cru, penW);
  else if (c.comp === 'cdb') cdbApply(c, cru, penW);
  else if (c.comp === 'min') minApply(c, cru, penW);
  else sulaApply(c, cru, penW);
  S.cups.slot[c.key] = true;
  if (c.home && !c.neutral) finExtra(c.comp === 'lib' ? 'libBilheteria' : 'copaBilheteria', r1(TICKET * (c.comp === 'lib' ? 1.3 : c.comp === 'cdb' ? 1.15 : c.comp === 'min' ? 0.6 : 1.0) * (c.decisive ? 1.15 : 1)));
}
function cupLeg(t, leg, cru) {
  const isCru = t.a === CRU || t.b === CRU;
  if (leg === 0) { t.l1 = isCru && cru ? cru : (({ hg, ag }) => [hg, ag])(quickSim(t.a, t.b)); return; }
  t.l2 = isCru && cru ? cru : (({ hg, ag }) => [hg, ag])(quickSim(t.b, t.a));
}
function cupWinner(t, penW) {
  const ga = t.l1[0] + t.l2[1], gb = t.l1[1] + t.l2[0];
  t.w = ga > gb ? t.a : gb > ga ? t.b : null;
  if (!t.w) { t.pen = true; t.w = (t.a === CRU || t.b === CRU) && penW ? penW : penPick(t.a, t.b); }
  return t.w;
}

/* ---------- Copa do Brasil ---------- */
function cdbPrize(v, what) { const C = S.cups.cdb; C.prize = r1(C.prize + v); finExtra('premios', v); return `${money(v)} por ${what}`; }
function cdbApply(c, cru, penW) {
  const C = S.cups.cdb; const { phase, leg } = c;
  if (phase === 'terceira' && leg === 0) cdbPrize(CDB_PRIZE.terceira, 'disputar a terceira fase');
  C.ties.forEach((t) => cupLeg(t, leg, cru));
  if (leg === 0) return;
  C.ties.forEach((t) => cupWinner(t, penW));
  C.done.push({ phase, ties: C.ties.map((t) => ({ ...t })) });
  const t = cruTie(C.ties); const opp = club(t.a === CRU ? t.b : t.a).nome;
  const ga = t.a === CRU ? t.l1[0] + t.l2[1] : t.l1[1] + t.l2[0], gb = t.a === CRU ? t.l1[1] + t.l2[0] : t.l1[0] + t.l2[1];
  if (t.w !== CRU) {
    C.stage = phase === 'final' ? 'vice' : 'eliminado';
    if (phase === 'final') pushNews({ tag: 'loss', kicker: 'Copa do Brasil', title: `Cruzeiro perde a final da Copa do Brasil para o ${opp}`, dek: `${t.pen ? 'O título foi decidido nos pênaltis. ' : `No agregado, ${ga} a ${gb}. `}Premiação: ${cdbPrize(CDB_PRIZE.vice, 'o vice-campeonato')}.`, img: 'cru' });
    else { pushNews({ tag: 'loss', kicker: 'Copa do Brasil', title: `Cruzeiro é eliminado pelo ${opp} na ${CUP_PHASE[phase]}`.replace('na oitavas', 'nas oitavas').replace('na quartas', 'nas quartas'), dek: t.pen ? 'A vaga foi decidida nos pênaltis.' : `No agregado, ${ga} a ${gb}.`, img: 'cru' }); cdbFinishRest(); }
    return;
  }
  if (phase === 'final') {
    C.stage = 'campeao'; C.champ = CRU;
    pushNews({ tag: 'win', kicker: 'Copa do Brasil', title: 'CRUZEIRO É CAMPEÃO DA COPA DO BRASIL', dek: `${t.pen ? 'Nos pênaltis, depois do empate no agregado. ' : `Agregado de ${ga} a ${gb} contra o ${opp}. `}Premiação: ${cdbPrize(CDB_PRIZE.campeao, 'o título')}. É a sétima Copa do Brasil celeste.`, img: 'cru' });
    return;
  }
  const next = CUP_NEXT[phase]; C.stage = next; C.ties = cupPairs(C.ties.map((x) => x.w));
  const nt = cruTie(C.ties); const no = club(nt.a === CRU ? nt.b : nt.a).nome;
  pushNews({ tag: 'win', kicker: 'Copa do Brasil', title: `Cruzeiro passa pelo ${opp} e pega o ${no} ${next === 'final' ? 'na final' : `nas ${CUP_PHASE[next]}`}`.replace('nas semifinal', 'na semifinal'), dek: `${t.pen ? 'Classificação nos pênaltis. ' : `Agregado de ${ga} a ${gb}. `}${CDB_PRIZE[next] ? `Premiação: ${cdbPrize(CDB_PRIZE[next], `chegar ${next === 'semi' ? 'à semifinal' : `às ${CUP_PHASE[next]}`}`)}. ` : 'A taça vale R$ 77 mi. '}${nt.a === CRU ? 'O primeiro jogo é no Mineirão.' : 'A decisão da vaga é no Mineirão.'}`, img: 'cru' });
}
// Depois da eliminação, o resto da chave é simulado de uma vez (o campeão é revelado na data da final)
function cdbFinishRest() {
  const C = S.cups.cdb; let ties = C.ties.map((t) => t.w); let phase = C.done[C.done.length - 1].phase;
  while (CUP_NEXT[phase]) {
    phase = CUP_NEXT[phase]; const tt = cupPairs(ties);
    tt.forEach((t) => { cupLeg(t, 0); cupLeg(t, 1); cupWinner(t); });
    C.done.push({ phase, ties: tt, hidden: true }); ties = tt.map((t) => t.w);
  }
  C.champ = ties[0];
}

/* ---------- Sul-Americana ---------- */
function sulaPrize(usd, what) { const v = r1(usd * FX_USD); S.cups.sula.prize = r1(S.cups.sula.prize + v); finExtra('premios', v); return `${money(v)} (US$ ${String(usd).replace('.', ',')} mi) por ${what}`; }
function sulaDrawOpp(phase) {
  const used = S.cups.sula.used; const pool = SULA_POOL.filter((id) => !used.includes(id));
  // quanto mais longe a fase, mais provável cruzar com um time forte
  const k = { playoff: 0.4, oitavas: 0.8, quartas: 1.2, semi: 1.6, final: 2 }[phase] || 1;
  const id = weightedPick(pool, (x) => Math.exp(k * strength(x)));
  used.push(id); return id;
}
function sulaStart() {
  const X = S.cups.sula; X.stage = 'playoff';
  const opp = sulaDrawOpp('playoff'); X.ties = [{ a: opp, b: CRU, l1: null, l2: null, w: null, pen: false }];
  pushNews({ tag: 'info', kicker: 'Sul-Americana', title: `Cruzeiro vai aos playoffs da Sul-Americana contra o ${club(opp).nome}`, dek: 'Como 3º colocado do grupo da Libertadores, a Raposa decide a vaga em casa, no jogo de volta, depois da 23ª rodada do Brasileirão.', img: 'cru', sources: CUP_SOURCES });
}
function sulaApply(c, cru, penW) {
  const X = S.cups.sula; const { phase, leg } = c; const t = X.ties[0];
  if (phase === 'final') {
    t.l1 = cru; t.pen = cru[0] === cru[1]; t.w = cru[0] > cru[1] ? t.a : cru[1] > cru[0] ? t.b : penW;
    X.done.push({ phase, ties: [{ ...t }] });
    if (t.w === CRU) { X.stage = 'campeao'; pushNews({ tag: 'win', kicker: 'Sul-Americana', title: 'CRUZEIRO É CAMPEÃO DA SUL-AMERICANA', dek: `${t.pen ? 'Nos pênaltis. ' : ''}Premiação: ${sulaPrize(SULA_PRIZE.campeao, 'o título')}. O título dá vaga na Libertadores de 2028 e na Recopa.`, img: 'cru' }); }
    else { X.stage = 'vice'; pushNews({ tag: 'loss', kicker: 'Sul-Americana', title: `Cruzeiro perde a final da Sul-Americana para o ${club(t.w).nome}`, dek: `${t.pen ? 'Nos pênaltis. ' : ''}Premiação: ${sulaPrize(SULA_PRIZE.vice, 'o vice')}.`, img: 'cru' }); }
    return;
  }
  cupLeg(t, leg, cru); if (leg === 0) return;
  cupWinner(t, penW); X.done.push({ phase, ties: [{ ...t }] });
  const opp = club(t.a === CRU ? t.b : t.a).nome;
  if (t.w !== CRU) { X.stage = 'eliminado'; pushNews({ tag: 'loss', kicker: 'Sul-Americana', title: `Cruzeiro cai para o ${opp} ${phase === 'playoff' ? 'nos playoffs' : `nas ${CUP_PHASE[phase]}`}`.replace('nas semifinal', 'na semifinal'), dek: t.pen ? 'A vaga foi decidida nos pênaltis.' : 'Fim da caminhada continental em 2027.', img: 'cru' }); return; }
  const next = CUP_NEXT[phase]; X.stage = next;
  const no = sulaDrawOpp(next); const cruHome2 = rand() < 0.5;
  X.ties = [next === 'final' ? { a: CRU, b: no, l1: null, l2: null, w: null, pen: false } : cruHome2 ? { a: no, b: CRU, l1: null, l2: null, w: null, pen: false } : { a: CRU, b: no, l1: null, l2: null, w: null, pen: false }];
  pushNews({ tag: 'win', kicker: 'Sul-Americana', title: `Cruzeiro elimina o ${opp} e enfrenta o ${club(no).nome} ${next === 'final' ? 'na final' : `nas ${CUP_PHASE[next]}`}`.replace('nas semifinal', 'na semifinal'), dek: `${t.pen ? 'Classificação nos pênaltis. ' : ''}Premiação: ${sulaPrize(SULA_PRIZE[next] || SULA_PRIZE.playoff, `chegar ${next === 'final' ? 'à final' : next === 'semi' ? 'à semifinal' : `às ${CUP_PHASE[next]}`}`)}.${next === 'final' ? ' A final é em jogo único, em campo neutro.' : ''}`, img: 'cru' });
}

/* ---------- Notícia de cada jogo de copa ---------- */
function cupNews(sim, c) {
  const opp = club(sim.oppId).nome; const res = sim.gc > sim.go ? 'win' : sim.gc === sim.go ? 'draw' : 'loss';
  const verb = res === 'win' ? 'vence o' : res === 'draw' ? 'empata com o' : 'perde para o';
  const sc = Object.entries(sim.perf).filter(([, pf]) => pf.g).map(([pid, pf]) => `${PLAYER[pid].nome}${pf.g > 1 ? ` (${pf.g})` : ''}`);
  const where = c.neutral ? 'na final' : sim.home ? 'no Mineirão' : 'fora de casa';
  return {
    id: `c${S.round}${c.key}${Date.now()}`, round: S.round, tag: res, kicker: c.label, pid: sc.length ? Object.keys(sim.perf).find((p) => sim.perf[p].g) : undefined,
    title: `Cruzeiro ${verb} ${opp} ${res === 'draw' ? `em ${sim.gc} a ${sim.go}` : `por ${Math.max(sim.gc, sim.go)} a ${Math.min(sim.gc, sim.go)}`} ${where}`,
    dek: `${sim.home ? 'Cruzeiro' : opp} ${sim.hg} x ${sim.ag} ${sim.home ? opp : 'Cruzeiro'}.${sc.length ? ` Gols celestes: ${listJoin(sc)}.` : ''}${sim.pens ? ` Nos pênaltis, ${sim.pens.c} a ${sim.pens.o}${sim.pens.win ? ' para o Cruzeiro' : ` para o ${opp}`}.` : ''}`,
    body: [], ratings: sim.ratings,
  };
}

/* ---------- Calendário completo ---------- */
function seasonCalendar() {
  const out = [];
  FIXTURES.forEach((rd, i) => { const g = rd.find((m) => m.h === CRU || m.a === CRU); out.push({ comp: 'br', i, date: roundDate(i), home: g.h === CRU, oppId: g.h === CRU ? g.a : g.h, label: `Rodada ${i + 1}`, played: i < S.round, res: S.cru.find((x) => x.round === i && (!x.comp || x.comp === 'br')) }); });
  (S.cupGames || []).forEach((g) => out.push({ comp: g.comp, date: new Date(g.date), home: g.home, oppId: g.oppId, label: g.label, played: true, res: g }));
  const nx = cupPending(); if (nx) out.push({ comp: nx.comp, date: slotDate(S.round), home: nx.home, oppId: nx.oppId, label: nx.label, next: true });
  // próximos jogos de copa já definidos (datas previstas)
  const add = (slots, comp, alive) => { if (!alive) return; Object.entries(slots).forEach(([r, [ph, leg]]) => { r = +r; if (r < S.round || (nx && nx.key === comp + r)) return; if ((S.cups.slot || {})[comp + r]) return; const C2 = comp === 'cdb' ? S.cups.cdb : S.cups.sula; const t = C2.stage === ph ? cruTie(C2.ties) : null;
      const lab = `${COMP_NAME[comp]} · ${CUP_PHASE[ph] || ph}${ph === 'final' && comp !== 'cdb' ? '' : leg ? ' (volta)' : ' (ida)'}`;
      if (t) out.push({ comp, date: slotDate(r), label: lab, oppId: t.a === CRU ? t.b : t.a, home: ph === 'final' && comp === 'sula' ? t.a === CRU : leg ? t.b === CRU : t.a === CRU });
      else out.push({ comp, date: slotDate(r), label: lab, tbd: true, phase: ph }); }); };
  const C = S.cups; const curIdx = (st) => ['terceira', 'playoff', 'oitavas', 'quartas', 'semi', 'final'].indexOf(st);
  if (C) {
    add(Object.fromEntries(Object.entries(CDB_SLOTS).filter(([, [ph]]) => curIdx(ph) >= curIdx(C.cdb.stage))), 'cdb', curIdx(C.cdb.stage) >= 0);
    if (C.sula.stage) add(Object.fromEntries(Object.entries(SULA_SLOTS).filter(([, [ph]]) => curIdx(ph) >= curIdx(C.sula.stage))), 'sula', curIdx(C.sula.stage) >= 0);
    const L = S.lib;
    if (L.groups && L.stage === 'grupos') Object.entries(LIB_MD).forEach(([r, md]) => { r = +r; if (r < S.round || C.slot['lib' + r] || (nx && nx.key === 'lib' + r)) return; const m = L.fx[L.gi].find((x) => x.md === md && (x.h === CRU || x.a === CRU)); out.push({ comp: 'lib', date: slotDate(r), home: m.h === CRU, oppId: m.h === CRU ? m.a : m.h, label: `Libertadores · ${md + 1}ª rodada do grupo` }); });
    else if (!L.groups) Object.entries(LIB_MD).forEach(([r, md]) => out.push({ comp: 'lib', date: slotDate(+r), label: `Libertadores · ${md + 1}ª rodada do grupo`, tbd: true }));
    const ko = ['oitavas', 'quartas', 'semi', 'final'];
    if (ko.includes(L.stage) || L.stage === 'grupos' || !L.groups) Object.entries(LIB_KO).forEach(([r, [ph, leg]]) => { r = +r; if (r < S.round || C.slot['lib' + r] || (nx && nx.key === 'lib' + r)) return; if (ko.includes(L.stage) && ko.indexOf(ph) < ko.indexOf(L.stage)) return; out.push({ comp: 'lib', date: slotDate(r), label: `Libertadores · ${LIB_PHASE_NAME[ph]}${ph === 'final' ? '' : leg ? ' (volta)' : ' (ida)'}`, tbd: true, cond: true }); });
  }
  return out.sort((a, b) => a.date - b.date);
}

/* ---------- Seção Copas ---------- */
function cupTieRow(t, showAll) {
  const g = (x) => (x == null ? '–' : x);
  const agg = t.l1 && t.l2 ? [t.l1[0] + t.l2[1], t.l1[1] + t.l2[0]] : t.l1 && !t.l2 && showAll === 'single' ? t.l1 : null;
  return `<li class="${t.a === CRU || t.b === CRU ? 'is-cru' : ''}"><span class="tie__t ${t.w === t.a ? 'w' : ''}">${crest(t.a, 'sm')}${esc(club(t.a).nome)}</span><span class="tie__s">${t.l1 ? `${g(t.l1[0])}–${g(t.l1[1])}` : 'ida'}${t.l2 ? ` · ${g(t.l2[1])}–${g(t.l2[0])}` : ''}${agg ? `<b>${agg[0]}–${agg[1]}${t.pen ? ' (pên.)' : ''}</b>` : ''}</span><span class="tie__t tie__t--b ${t.w === t.b ? 'w' : ''}">${esc(club(t.b).nome)}${crest(t.b, 'sm')}</span></li>`;
}
function cupStatus(stage, done, champ) {
  const map = { terceira: 'Na terceira fase', playoff: 'Nos playoffs', oitavas: 'Nas oitavas', quartas: 'Nas quartas', semi: 'Na semifinal', final: 'Na final', campeao: 'Campeão', vice: 'Vice-campeão', eliminado: 'Eliminado' };
  return map[stage] || 'Sem vaga ainda';
}
function renderCups() {
  const box = $('#cupsBody'); if (!box || !S.cups) return;
  const C = S.cups.cdb, X = S.cups.sula;
  const cdbNow = ['terceira', 'oitavas', 'quartas', 'semi', 'final'].includes(C.stage);
  const cdbTies = cdbNow ? C.ties : [];
  const cdbPath = C.done.filter((d) => !d.hidden).map((d) => ({ phase: d.phase, t: cruTie(d.ties) })).filter((x) => x.t);
  const champLine = C.champ && C.champ !== CRU && S.round >= 31 ? `<p class="cup__note">Campeão da Copa do Brasil ${SEASON.yr}: <b>${esc(club(C.champ).nome)}</b>.</p>` : '';
  const sulaPath = X.done.map((d) => ({ phase: d.phase, t: d.ties[0] }));
  box.innerHTML = `
    <article class="cup">
      <header class="cup__head"><h3>Copa do Brasil</h3><span class="badge ${['campeao'].includes(C.stage) ? 'badge--win' : C.stage === 'eliminado' || C.stage === 'vice' ? 'badge--loss' : ''}">${cupStatus(C.stage)}</span></header>
      <p class="cup__dek">Mata-mata em ida e volta, de março a outubro. Agregado empatado vai para os pênaltis, sem gol fora. Premiação acumulada: <b>${money(C.prize)}</b>.</p>
      ${cdbPath.length ? `<h4>Caminho do Cruzeiro</h4><ol class="ties">${cdbPath.map((x) => `<li class="ties__ph">${esc(CUP_PHASE[x.phase])}</li>${cupTieRow(x.t)}`).join('')}</ol>` : ''}
      ${cdbTies.length ? `<h4>${esc(CUP_PHASE[C.stage][0].toUpperCase() + CUP_PHASE[C.stage].slice(1))} · confrontos</h4><ol class="ties">${cdbTies.slice().sort((a, b) => (b.a === CRU || b.b === CRU) - (a.a === CRU || a.b === CRU)).map((t) => cupTieRow(t)).join('')}</ol>` : ''}
      ${champLine}
    </article>
    <article class="cup">
      <header class="cup__head"><h3>Sul-Americana</h3><span class="badge ${X.stage === 'campeao' ? 'badge--win' : X.stage === 'eliminado' || X.stage === 'vice' ? 'badge--loss' : ''}">${X.stage ? cupStatus(X.stage) : 'Depende da Libertadores'}</span></header>
      <p class="cup__dek">${X.stage ? `Premiação acumulada: <b>${money(X.prize)}</b>. A final é em jogo único, em campo neutro.` : 'Como na regra da Conmebol, o 3º colocado de cada grupo da Libertadores cai para os playoffs da Sul-Americana, em julho. Os adversários prováveis são clubes argentinos, uruguaios, paraguaios, colombianos e brasileiros que ficaram do 8º ao 13º lugar em 2026.'}</p>
      ${sulaPath.length ? `<ol class="ties">${sulaPath.map((x) => `<li class="ties__ph">${esc(CUP_PHASE[x.phase])}</li>${cupTieRow(x.t, x.phase === 'final' ? 'single' : '')}`).join('')}</ol>` : ''}
      ${X.stage && X.ties[0] && !X.ties[0].w ? `<h4>Próximo confronto</h4><ol class="ties">${cupTieRow(X.ties[0])}</ol>` : ''}
    </article>`;
}
