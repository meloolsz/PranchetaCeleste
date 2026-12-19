/* Prancheta Celeste — motor de simulação */

const rand = Math.random;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PLAYER = Object.fromEntries(ALL_PLAYERS.map((p) => [p.id, p]));

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function poisson(l) {
  const L = Math.exp(-l); let k = 0, p = 1;
  do { k++; p *= rand(); } while (p > L);
  return k - 1;
}

function weightedPick(items, weightFn) {
  const ws = items.map(weightFn); const total = ws.reduce((a, b) => a + b, 0);
  if (total <= 0) return items[0];
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

/* ---------- Tabela de jogos (turno e returno, método do círculo) ---------- */
// Temporada em jogo (2027, 2028...) e divisão do Cruzeiro; season.js atualiza ao carregar o save
const SEASON = { yr: 2027, div: 'A' };
function buildFixtures() {
  const ids = Object.keys(TEAMS);
  const r = mulberry32(SEASON.yr);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const n = ids.length; const turno = []; let arr = ids.slice();
  for (let rd = 0; rd < n - 1; rd++) {
    const games = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      const swap = i === 0 ? rd % 2 === 1 : i % 2 === 1;
      games.push(swap ? { h: b, a } : { h: a, a: b });
    }
    turno.push(games);
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  const returno = turno.map((g) => g.map((m) => ({ h: m.a, a: m.h })));
  return turno.concat(returno);
}
let FIXTURES = buildFixtures();

function roundDate(i) {
  const start = Date.UTC(SEASON.yr, 0, 31), end = Date.UTC(SEASON.yr, 11, 5);
  const d = new Date(start + Math.round((i * (end - start)) / 37 / 864e5) * 864e5);
  return d;
}
const fmtDate = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' }).replace(/\./g, '').replace(' de ', ' ');
const fmtDateLong = (d) => d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

function cruzeiroGame(round) {
  return FIXTURES[round].find((m) => m.h === CRU || m.a === CRU);
}

/* ---------- Força do time escalado ---------- */
// Nota do jogador numa posição: mesma regra de pesos para todos (POS_W)
const isGK = (pos) => pos === 'GOL';
function ovrAt(p, pos) {
  if (isGK(pos) !== isGK(p.pos)) return 30;
  const raw = POS_W[pos].reduce((s, w, i) => s + w * p.attrs[i], 0);
  const fam = p.pos === pos ? 1 : p.alt.includes(pos) ? 0.97 : 0.9;
  return raw * fam;
}
const ovr = (p) => Math.round(ovrAt(p, p.pos));
function fitFor(p, pos) { return ovrAt(p, pos) / Math.max(1, ovrAt(p, p.pos)); }
const energyFactor = (e) => 0.88 + 0.12 * (e / 100);

const WEIGHTS = {
  def: { GOL: 1.7, ZAG: 1.3, LD: 1, LE: 1, VOL: 0.7 },
  mid: { VOL: 1, MEI: 1.3, PE: 0.5, PD: 0.5, LD: 0.3, LE: 0.3 },
  atk: { ATA: 1.4, PE: 1, PD: 1, MEI: 0.8 },
};

function effectiveRating(state, pid, slotPos) {
  if (!pid) return 40;
  const p = PLAYER[pid]; const ps = state.ps[pid];
  return ovrAt(p, slotPos) * energyFactor(ps ? ps.energia : 100);
}

// Encaixe tático: funções que combinam com o estilo e a pressão escolhidos
function chemistry(state) {
  const slots = FORMATIONS[state.formation];
  let score = 0; const plus = [], minus = [];
  state.lineup.forEach((pid, i) => {
    if (!pid) return;
    const p = PLAYER[pid]; const r = ROLES[p.funcao]; const pos = slots[i][0];
    if (r.af === state.estilo || r.af === state.pressao) { score += 1; plus.push(p.nome); }
    else if (OPPOSITE[state.estilo] === r.af || OPPOSITE[state.pressao] === r.af) { score -= 1; minus.push(p.nome); }
    if (p.funcao === 'ala') score += state.formation === '3-5-2' && (pos === 'LD' || pos === 'LE') ? 1 : 0;
  });
  const volIdx = slots.map((s, i) => (s[0] === 'VOL' ? i : -1)).filter((i) => i >= 0);
  const protector = volIdx.some((i) => state.lineup[i] && ['vol-contencao', 'vol-box'].includes(PLAYER[state.lineup[i]].funcao));
  const warn = [];
  if (state.estilo === 'ofensivo' && !protector) { score -= 2; warn.push('Sem volante de contenção ou box-to-box, o estilo ofensivo deixa a zaga exposta.'); }
  const q = Math.round(clamp(60 + score * 4, 20, 100));
  return { q, plus, minus, warn };
}

function lineupStrength(state) {
  const slots = FORMATIONS[state.formation];
  const out = {};
  for (const k of ['def', 'mid', 'atk']) {
    let s = 0, w = 0;
    slots.forEach(([pos], i) => {
      const wt = WEIGHTS[k][pos]; if (!wt) return;
      const pid = state.lineup[i];
      const mod = pid ? (ROLES[PLAYER[pid].funcao].mod[k] || 0) : 0;
      s += (effectiveRating(state, pid, pos) + mod) * wt; w += wt;
    });
    out[k] = s / w;
  }
  const ch = chemistry(state);
  const f = 1 + (ch.q - 60) / 1000;
  out.def *= f; out.mid *= f; out.atk *= f;
  out.ovr = out.def * 0.36 + out.mid * 0.28 + out.atk * 0.36;
  out.filled = state.lineup.filter(Boolean).length;
  out.chem = ch;
  return out;
}

// Cartões e suspensões: taxas do SofaScore 2026 e regras de cada competição
function cardRate(pid) { const c = typeof CARD_P !== 'undefined' && CARD_P[pid]; return c ? c[0] : (CARD_FIT.pos90[PLAYER[pid].pos] || 0.2); }
function cardRed(pid) { const c = typeof CARD_P !== 'undefined' && CARD_P[pid]; return c ? c[1] : (CARD_FIT.red90[PLAYER[pid].pos] || 0.011); }
function gauss() { let u = 0, v = 0; while (!u) u = rand(); while (!v) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const CARD_COMP = { br: 'Brasileirão', lib: 'Libertadores', cdb: 'Copa do Brasil', sula: 'Sul-Americana' };
function yellowsIn(ps, comp) { return comp === 'br' || !comp ? ps.amarelos || 0 : (ps.cAm && ps.cAm[comp]) || 0; }
function cardNote(state, pid, comp) {
  const ps = state.ps && state.ps[pid]; if (!ps) return '';
  const n = yellowsIn(ps, comp || 'br') + 1;
  return n >= 3 ? ` É o terceiro: está fora do próximo jogo ${comp === 'br' || !comp ? 'do Brasileirão' : comp === 'min' ? 'do Campeonato Mineiro' : `da ${CARD_COMP[comp]}`}.` : n === 2 ? ' Fica pendurado.' : '';
}
function curComp(state) { return state.nextComp || 'br'; }
function suspendedFor(ps, comp) { return !!ps.suspenso && (ps.suspC || 'br') === comp; }
function isAvailable(state, pid) {
  const ps = state.ps[pid];
  return ps && !suspendedFor(ps, curComp(state)) && !ps.lesao;
}

/* ---------- Modelo de gols (dados reais de 2026, ver model2026.js) ----------
   Cada clube tem ataque e defesa multiplicativos (1 = média da Série A). A expectativa de gols é
   λ = μ · mando · ataque · defesa do adversário. Durante 2027 o modelo aprende com os jogos
   (atualização bayesiana gama-Poisson): a força de 2026 vale como K "gols de exposição" e cada
   jogo novo pesa o que pesar. */
const LEAGUE = { mu: FIT.ligas.A.mu, home: FIT.ligas.A.casa, away: 1 / FIT.ligas.A.casa, rho: FIT.ligas.A.rho };
const PARITY = 1;
const MODEL = {};
Object.entries(PRIOR_2027).forEach(([id, [att, def]]) => { MODEL[id] = { att, def }; });
// Clubes estrangeiros (Libertadores e Sul-Americana): a mesma regressão de valor de elenco usada para
// os brasileiros, com o valor corrigido pela inflação do mercado brasileiro (um elenco argentino de
// € 40 mi rende como um brasileiro de € 72 mi, por exemplo).
const LEAGUE_VALUE = { BRA: 1, ARG: 1.8, URU: 1.6, PAR: 1.6, COL: 1.6, ECU: 1.6, CHI: 1.4, PER: 1.4, BOL: 1.3, VEN: 1.3 };
function valueModel(v, country) {
  const lv = Math.log(Math.max(2, v * (LEAGUE_VALUE[country] || 1.3)));
  const att = Math.exp(FIT.reg.ia + FIT.reg.ba * lv), def = Math.exp(FIT.reg.id + FIT.reg.bd * lv);
  return { att: Math.exp(0.8 * Math.log(att)), def: Math.exp(0.8 * Math.log(def)) }; // 20% de encolhimento extra: há menos dados
}
const UPD_K = 14; // peso do modelo de 2026, em gols de exposição (perto de 11 jogos)
function teamModel(id) {
  const m = MODEL[id]; if (!m) return { att: 1, def: 1 };
  let u = null; try { u = S && S.upd && S.upd[id]; } catch (e) { u = null; } // S ainda não existe durante a carga dos scripts
  if (!u || id === CRU) return m;
  return { att: (UPD_K * m.att + u.gf) / (UPD_K + u.ef), def: (UPD_K * m.def + u.ga) / (UPD_K + u.ea) };
}
// Registra um jogo para o aprendizado: gols e "exposição" (gols esperados com ataque e defesa iguais a 1)
function learnGame(st, h, a, hg, ag, neutral) {
  if (!st.upd) st.upd = {};
  const H = teamModel(h), A = teamModel(a);
  const vh = neutral ? 1 : LEAGUE.home, va = neutral ? 1 : LEAGUE.away;
  const add = (id, gf, ef, ga, ea) => { const u = st.upd[id] || (st.upd[id] = { gf: 0, ef: 0, ga: 0, ea: 0, n: 0 }); u.gf += gf; u.ef += ef; u.ga += ga; u.ea += ea; u.n++; };
  add(h, hg, LEAGUE.mu * vh * A.def, ag, LEAGUE.mu * va * A.att);
  add(a, ag, LEAGUE.mu * va * H.def, hg, LEAGUE.mu * vh * H.att);
}
// Distribuição de placares (Poisson bivariado com a correção de Dixon-Coles para 0x0, 1x0, 0x1 e 1x1)
function scoreMatrix(lh, la, rho = LEAGUE.rho) {
  const N = 11; const ph = [Math.exp(-lh)], pa = [Math.exp(-la)];
  for (let k = 1; k < N; k++) { ph[k] = ph[k - 1] * lh / k; pa[k] = pa[k - 1] * la / k; }
  const M = []; let tot = 0;
  for (let i = 0; i < N; i++) {
    M[i] = [];
    for (let j = 0; j < N; j++) {
      let t = 1;
      if (i === 0 && j === 0) t = 1 - lh * la * rho; else if (i === 0 && j === 1) t = 1 + lh * rho; else if (i === 1 && j === 0) t = 1 + la * rho; else if (i === 1 && j === 1) t = 1 - rho;
      M[i][j] = Math.max(0, ph[i] * pa[j] * t); tot += M[i][j];
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) M[i][j] /= tot;
  return M;
}
function matchProbs(lh, la, rho) {
  const M = scoreMatrix(lh, la, rho); let w = 0, d = 0, l = 0; const sc = [];
  M.forEach((row, i) => row.forEach((p, j) => { if (i > j) w += p; else if (i === j) d += p; else l += p; sc.push([i, j, p]); }));
  sc.sort((x, y) => y[2] - x[2]);
  return { w, d, l, top: sc.slice(0, 4) };
}
function sampleScore(lh, la, rho) {
  const M = scoreMatrix(lh, la, rho); let x = rand();
  for (let i = 0; i < M.length; i++) for (let j = 0; j < M.length; j++) { x -= M[i][j]; if (x <= 0) return [i, j]; }
  return [0, 0];
}

/* ---------- Clubes: Série A 2027, Série B 2026 (Copa do Brasil) e estrangeiros ---------- */
const CUP_COLORS = { BOT: ['#161616', '#FFFFFF'], INT: ['#C8102E', '#FFFFFF'], REM: ['#0A2A6B', '#FFFFFF'], CHA: ['#0B7A3E', '#FFFFFF'], AME: ['#0B7A3E', '#161616'], ATH: ['#161616', '#C8A400'],
  ACG: ['#C8102E', '#161616'], AVA: ['#0A55B5', '#FFFFFF'], BFS: ['#C8102E', '#161616'], CRB: ['#C8102E', '#FFFFFF'], CEA: ['#161616', '#FFFFFF'], CRI: ['#E8C300', '#161616'],
  CUI: ['#0B7A3E', '#E8C300'], GOI: ['#0B7A3E', '#FFFFFF'], LON: ['#1D6FD1', '#FFFFFF'], NAU: ['#C8102E', '#FFFFFF'], OPE: ['#161616', '#FFFFFF'], PON: ['#161616', '#FFFFFF'],
  SPT: ['#C8102E', '#161616'], SBE: ['#E8C300', '#161616'] };
const CUP_CITY = { BOT: ['Nilton Santos', 'Rio de Janeiro'], INT: ['Beira-Rio', 'Porto Alegre'], REM: ['Baenão', 'Belém'], CHA: ['Arena Condá', 'Chapecó'], AME: ['Independência', 'Belo Horizonte'],
  ATH: ['Joaquim Portugal', 'São João del-Rei'], ACG: ['Antônio Accioly', 'Goiânia'], AVA: ['Ressacada', 'Florianópolis'], BFS: ['Santa Cruz', 'Ribeirão Preto'], CRB: ['Rei Pelé', 'Maceió'],
  CEA: ['Castelão', 'Fortaleza'], CRI: ['Heriberto Hülse', 'Criciúma'], CUI: ['Arena Pantanal', 'Cuiabá'], GOI: ['Serrinha', 'Goiânia'], LON: ['Estádio do Café', 'Londrina'],
  NAU: ['Aflitos', 'Recife'], OPE: ['Germano Krüger', 'Ponta Grossa'], PON: ['Moisés Lucarelli', 'Campinas'], SPT: ['Ilha do Retiro', 'Recife'], SBE: ['Primeiro de Maio', 'São Bernardo do Campo'] };
const CLUBS = {};
Object.keys(TEAMS).forEach((id) => { CLUBS[id] = TEAMS[id]; });
Object.keys(PRIOR_2027).forEach((id) => {
  if (CLUBS[id]) return;
  const [estadio, cidade] = CUP_CITY[id] || ['', ''];
  CLUBS[id] = { nome: CUP_NAMES[id] || id, estadio, cidade, cores: CUP_COLORS[id] || ['#5E6A8A', '#FFFFFF'], cup: true };
});
function addForeign(id, def) {
  if (CLUBS[id] && !CLUBS[id].cup && TEAMS[id]) return;
  if (!MODEL[id]) MODEL[id] = valueModel(def.v, def.c);
  if (!CLUBS[id]) CLUBS[id] = { nome: def.n, estadio: def.est || 'estádio do adversário', cidade: def.cid || '', cores: def.cores || ['#5E6A8A', '#FFFFFF'], cup: true, pais: def.c, alt: def.alt || 0 };
}
Object.entries(LIB_T).forEach(([id, d]) => addForeign(id, d));
const club = (id) => CLUBS[id] || { nome: id, estadio: '', cidade: '', cores: ['#5E6A8A', '#FFFFFF'] };

// Escala de notas: o XI-base do Cruzeiro, na condição média de uma temporada (energia 80%
// e algum rodízio), corresponde ao MODEL.CRU. Time descansado rende acima; desfalcado, abaixo.
const RATING_K = 30;
let REF = null;
function refStrength() {
  if (REF) return REF;
  const st = { formation: '4-2-3-1', estilo: 'equilibrado', pressao: 'media', lineup: Array(11).fill(null), ps: {}, squad: SQUAD0_IDS.slice() };
  SQUAD0.forEach((p) => { st.ps[p.id] = { energia: 88, suspenso: 0, lesao: p.lesao || 0 }; });
  const pri = { GOL: 0, ATA: 1, ZAG: 2, MEI: 3, VOL: 4, LD: 5, LE: 6, PE: 7, PD: 8 };
  const slots = FORMATIONS[st.formation]; const used = new Set();
  slots.map((s, i) => i).sort((x, y) => pri[slots[x][0]] - pri[slots[y][0]]).forEach((i) => {
    let best = null, bv = -1;
    st.squad.forEach((id) => { if (used.has(id) || !isAvailable(st, id)) return; const v = effectiveRating(st, id, slots[i][0]); if (v > bv) { bv = v; best = id; } });
    if (best) { st.lineup[i] = best; used.add(best); }
  });
  REF = lineupStrength(st);
  ['atk', 'def', 'mid'].forEach((k) => { REF[k] -= 1; });
  return REF;
}
// Notas de exibição dos adversários na mesma escala do XI celeste
function teamRatings() {
  const R = refStrength();
  Object.keys(CLUBS).forEach((id) => {
    if (id === CRU || !MODEL[id]) return;
    const m = teamModel(id); const t = CLUBS[id];
    t.atk = Math.round(R.atk + RATING_K * Math.log(m.att / MODEL.CRU.att));
    t.def = Math.round(R.def - RATING_K * Math.log(m.def / MODEL.CRU.def));
    t.mid = Math.round((t.atk + t.def) / 2);
  });
}

// Gols esperados do Cruzeiro (lc) e do adversário (lo) para o XI e a tática atuais
// Modo manager: o clima do vestiário mexe pouco, mas mexe (de -7% a +7% no ataque e o inverso na defesa)
/* ---------- Risco de lesão ----------
   Referência: estudo de lesões da UEFA (Ekstrand), cerca de 25 lesões por 1.000 horas de jogo, ou
   0,4 por partida por time; só uns 45% tiram o atleta de pelo menos um jogo. Aqui: perto de 0,12
   ocorrências por jogo (35% são pancadas que só tiram o jogador daquele jogo), com risco individual:
   cansaço, histórico recente de lesões e goleiro (que quase não se machuca). */
const INJ_BASE = 0.01; // por jogador, por 90 minutos: ~0,11 ocorrência por jogo do time, ~4 a 5 desfalques reais em 50+ jogos por temporada
const INJ_PRONE = { mpereira: 0.55 }; // ajustes individuais conhecidos (Matheus Pereira quase não se lesiona)
function injuryProne(p) {
  if (INJ_PRONE[p.id] != null) return INJ_PRONE[p.id];
  // histórico real: jogos perdidos por lesão nas duas últimas temporadas (Transfermarkt), quando há dados
  const h = typeof histInjury === 'function' ? histInjury(p.id) : null;
  let f = h == null ? 1 : h;
  if (p.lesao >= 6) f = Math.max(f, 1.3); // voltando de lesão longa (joelho, fratura, cirurgia)
  else if (p.lesao) f = Math.max(f, 1.15);
  return f;
}
const fatigueRisk = (e) => Math.min(1.8, 0.75 + Math.max(0, 85 - e) ** 1.5 / 200); // 100%: 0,75 · 70%: 1,04 · 55%: 1,57 · 45% ou menos: 1,8
function injuryRisk(state, pid, pos) {
  const p = PLAYER[pid]; const ps = state.ps[pid] || {};
  const gk = (pos || p.pos) === 'GOL' ? 0.35 : 1;
  const med = typeof mgrMedFactor === 'function' ? mgrMedFactor() : 1;
  return INJ_BASE * gk * injuryProne(p) * fatigueRisk(ps.energia == null ? 85 : ps.energia) * med;
}
function injuryRiskLabel(state, pid) {
  const r = injuryRisk(state, pid) / INJ_BASE;
  return r < 0.8 ? 'baixo' : r < 1.3 ? 'normal' : r < 2 ? 'alto' : 'muito alto';
}
// Gravidade: 35% pancada (sai do jogo, não perde rodada); depois 1, 2, 3–4 e 5–8 rodadas
function injurySeverity() {
  const x = rand();
  if (x < 0.35) return 0;
  if (x < 0.65) return 1;
  if (x < 0.8) return 2;
  if (x < 0.92) return 3 + Math.floor(rand() * 2);
  return 5 + Math.floor(rand() * 4);
}
// moral do elenco: no modo manager vem de tudo; fora dele, só a coletiva mexe nele
const moraleFactor = (st) => (st && st.mgr ? (1 + ((st.mgr.moral == null ? 60 : st.mgr.moral) - 60) / 600) * (st.mgr.role && typeof mgrFormFactor === 'function' ? mgrFormFactor() : 1) : 1);
// Fator do técnico (contratações em coaches.js) e do departamento médico ficam fora quando os módulos não existem
const coachFx = () => (typeof coachFactor === 'function' ? coachFactor() : { att: 1, def: 1 });
function expectedGoals(state, oppId, home, neutral) {
  const R = refStrength(); const s = lineupStrength(state); const o = teamModel(oppId);
  const est = TACTICS.estilo[state.estilo], pre = TACTICS.pressao[state.pressao];
  const cf = coachFx();
  const attC = MODEL.CRU.att * cf.att * Math.exp((s.atk - R.atk) / RATING_K + (s.mid - R.mid) / (2 * RATING_K));
  const defC = MODEL.CRU.def * cf.def * Math.exp(-(s.def - R.def) / RATING_K - (s.mid - R.mid) / (2 * RATING_K));
  const alt = !home && !neutral && club(oppId).alt ? (club(oppId).alt === 2 ? 1.22 : 1.1) : 1; // altitude: o mandante rende mais
  const vC = neutral ? 1 : home ? LEAGUE.home : LEAGUE.away, vO = neutral ? 1 : home ? LEAGUE.away : LEAGUE.home;
  let lc = LEAGUE.mu * vC * (attC * o.def) ** PARITY * est.own * pre.own / Math.sqrt(alt);
  let lo = LEAGUE.mu * vO * (o.att * defC) ** PARITY * est.opp * pre.opp * alt;
  if (club(oppId).classico) { lc *= 0.92; lo *= 0.92; }
  const mf = moraleFactor(state); lc *= mf; lo /= mf;
  return { lc, lo, s };
}

/* ---------- Simulação rápida (jogos sem o Cruzeiro) ---------- */
const formNoise = () => Math.exp((rand() + rand() + rand() - 1.5) * 0.2);
function quickLambdas(h, a, neutral) {
  const H = teamModel(h), A = teamModel(a);
  const vh = neutral ? 1 : LEAGUE.home, va = neutral ? 1 : LEAGUE.away;
  const alt = !neutral && club(h).alt ? (club(h).alt === 2 ? 1.22 : 1.1) : 1;
  return [LEAGUE.mu * vh * H.att * A.def * alt, LEAGUE.mu * va * A.att * H.def / alt];
}
function quickSim(h, a, neutral) {
  const [lh, la] = quickLambdas(h, a, neutral);
  const [hg, ag] = sampleScore(lh * formNoise(), la * formNoise());
  return { hg, ag };
}

/* ---------- Simulação lance a lance (jogo do Cruzeiro) ---------- */
const SHOOT_W = { ATA: 5, PE: 3, PD: 3, MEI: 2.4, VOL: 0.9, LD: 0.6, LE: 0.6, ZAG: 0.8, GOL: 0 };
const ASSIST_W = { MEI: 4, PE: 3, PD: 3, ATA: 1.8, LD: 1.6, LE: 1.6, VOL: 1.4, ZAG: 0.4, GOL: 0.05 };
// adversários no 4-4-2: os dois atacantes ficam com uns 40% dos gols, como nos times da Série A
const OPP_SHOOT_W = { ATA: 3.4, PE: 2.6, PD: 2.6, MEI: 2.2, VOL: 1, LD: 0.6, LE: 0.6, ZAG: 0.9, GOL: 0 };
const ev0List = (R) => (R && R.ev ? R.ev : []);
// Nota de 0 a 10 de um atleta no jogo: resultado, gols, passes, cartões, gols sofridos (defesa) e defesas do goleiro
function matchNota(pos, res, pf, conceded, p) {
  let n = 6.2 + res * 0.45 + pf.g * 1.0 + pf.a * 0.6 - (pf.y || 0) * 0.2 - (pf.r || 0) * 1.6 + (rand() - 0.5) * 1.1;
  if (['GOL', 'ZAG', 'LD', 'LE'].includes(pos)) n += conceded === 0 ? 0.6 : -0.25 * conceded;
  if (pos === 'GOL') n += (pf.sv || 0) * 0.22;
  n += (ovr(p) - 76) * 0.03;
  return Math.round(clamp(n, 3, 10) * 10) / 10;
}
const TACTICS = {
  estilo: {
    defensivo: { own: 0.84, opp: 0.8, posse: -6 },
    equilibrado: { own: 1, opp: 1, posse: 0 },
    ofensivo: { own: 1.15, opp: 1.14, posse: 4 },
  },
  pressao: {
    baixa: { own: 0.96, opp: 0.97, drain: -4, posse: -3 },
    media: { own: 1, opp: 1, drain: 0, posse: 0 },
    alta: { own: 1.07, opp: 0.96, drain: 5, posse: 3 },
  },
};

const T = {
  golCru: [
    (p, a) => a ? `GOL DO CRUZEIRO! ${a} acha ${p} livre na área e ele bate firme, no canto.` : `GOL DO CRUZEIRO! ${p} ganha a dividida, invade a área e finaliza com categoria.`,
    (p, a) => a ? `É DA RAPOSA! ${a} cruza na medida e ${p} sobe mais que todo mundo para cabecear.` : `É DA RAPOSA! ${p} arrisca de fora da área e a bola morre no ângulo.`,
    (p, a) => a ? `GOOOL! Tabela rápida com ${a}, e ${p} só empurra para as redes.` : `GOOOL! ${p} aproveita o rebote do goleiro e não perdoa.`,
    (p, a) => a ? `GOL! ${a} rouba no campo de ataque, toca para ${p}, que tira do goleiro.` : `GOL! Cobrança de falta perfeita de ${p}, sem chance para o goleiro.`,
  ],
  // p e a: quem fez e quem deu o passe (elenco real do adversário); sem elenco na base, o texto fica genérico
  golOpp: [
    (t, gk, d, p, a) => !p ? `Gol do ${t}. Bola aérea na segunda trave e a defesa celeste não acompanha.` : a ? `Gol do ${t}. ${a} levanta na segunda trave e ${p} cabeceia sem marcação.` : `Gol do ${t}. ${p} ganha da zaga pelo alto na segunda trave e cabeceia para as redes.`,
    (t, gk, d, p, a) => !p ? `Gol do ${t}. Contra-ataque rápido e finalização cruzada, sem chance para ${gk}.` : a ? `Gol do ${t}. Contra-ataque rápido, ${a} serve ${p}, que bate cruzado, sem chance para ${gk}.` : `Gol do ${t}. ${p} puxa o contra-ataque e finaliza cruzado, sem chance para ${gk}.`,
    (t, gk, d, p) => !p ? `Gol do ${t}. O chute desvia em ${d} e engana ${gk}.` : `Gol do ${t}. ${p} arrisca, a bola desvia em ${d} e engana ${gk}.`,
    (t, gk, d, p, a) => !p ? `Gol do ${t}. Jogada pela ponta, cruzamento rasteiro e conclusão na pequena área.` : a ? `Gol do ${t}. ${a} vai ao fundo, cruza rasteiro e ${p} completa na pequena área.` : `Gol do ${t}. Jogada pela ponta e ${p} aparece na pequena área para completar.`,
  ],
  saveCru: [
    (p, t) => `Que defesa do goleiro do ${t}! Chute forte de ${p} parado no reflexo.`,
    (p, t) => `${p} bate colocado, mas o goleiro do ${t} se estica e espalma.`,
    (p, t) => `${p} cabeceia firme e o goleiro do ${t} segura no meio do gol.`,
    (p, t) => `${p} arrisca de fora e obriga o goleiro do ${t} a trabalhar.`,
  ],
  offCru: [
    (p, t) => `${p} finaliza com perigo e a bola passa raspando a trave.`,
    (p, t) => `${p} acerta o travessão! A torcida celeste já levantava.`,
    (p, t) => `${p} tenta de cabeça, mas manda por cima do gol.`,
    (p, t) => `${p} recebe na entrada da área, gira e bate. Para fora.`,
    (p, t) => `${p} chuta, mas a zaga do ${t} trava a tempo.`,
  ],
  saveOpp: [
    (t, gk, d, p) => `${gk} salva o Cruzeiro em finalização à queima-roupa ${p ? `de ${p}` : `do ${t}`}!`,
    (t, gk, d, p) => `Chute de longe ${p ? `de ${p}` : `do ${t}`}, ${gk} encaixa sem dar rebote.`,
    (t, gk, d, p) => `Cabeçada ${p ? `de ${p}` : `do ${t}`} no canto, e ${gk} faz grande defesa.`,
  ],
  offOpp: [
    (t, gk, d, p) => `${p || `O ${t}`} assusta, mas ${d} trava o chute na hora certa.`,
    (t, gk, d, p) => `Bola na trave! ${p ? `${p}, do ${t},` : `O ${t}`} esteve muito perto do gol.`,
    (t, gk, d, p) => `${p || `O ${t}`} finaliza de primeira e manda por cima.`,
  ],
};

function minuteLabel(half, m) {
  if (half === 1 && m > 45) return `45+${m - 45}'`;
  if (half === 2 && m > 90) return `90+${m - 90}'`;
  return `${m}'`;
}

// Qualidade de cada chute (gols esperados), com média XG_MEAN e cauda longa
const XG_MEAN = 0.115;
function shotXG() {
  const r = rand();
  if (r < 0.08) return 0.3 + rand() * 0.45; // chance clara
  if (r < 0.35) return 0.08 + rand() * 0.14; // área
  return 0.02 + rand() * 0.06; // de fora, bloqueado ou ângulo ruim
}

function simulateCruzeiroMatch(state, round) {
  const game = cruzeiroGame(round);
  return simulateMatch(state, { round, comp: 'br', home: game.h === CRU, oppId: game.h === CRU ? game.a : game.h });
}
/* Regras da partida (como as "configurações de jogo" dos games de futebol): valem até o jogador mudar.
   nivel muda a força do adversário; lesoes, cartoes e penaltis multiplicam as taxas reais. */
const RULES0 = { nivel: 'normal', lesoes: 'normal', cartoes: 'normal', penaltis: 'normal', cobrar: true, cobrador: null };
const PK_RATE = 0.16, PK_CONV = 0.78, PK_XG = 0.76;
function matchRules(state) {
  const r = { ...RULES0, ...(state.rules || {}) };
  const lv = { facil: [1.22, 0.8], normal: [1, 1], dificil: [0.88, 1.2], lenda: [0.8, 1.38] }[r.nivel] || [1, 1];
  const pk = { off: 0, normal: 1, mais: 3 }[r.penaltis] ?? 1;
  return {
    atk: lv[0], def: lv[1], pk,
    // tira dos chutes comuns o que pênaltis e faltas diretas passam a fazer, para o total de gols não mudar
    open: 1 - (PK_RATE * PK_CONV * Math.min(pk, 1) + FK_RATE * FK_CONV + CK_RATE * CK_CONV) / 1.3,
    inj: { off: 0, normal: 1, alta: 3 }[r.lesoes] ?? 1,
    card: { off: 0, normal: 1, rigoroso: 1.7 }[r.cartoes] ?? 1,
  };
}
/* Falta perigosa: chute direto de 19 a 27 m. Na Série A, perto de 3% dos gols saem assim:
   umas 0,5 cobrança direta por time por jogo e 7% a 8% de conversão. */
const FK_RATE = 0.5, FK_CONV = 0.075;
function fkText(side, res, name, oppName, dist, op) {
  const d = `de ${Math.round(dist)} metros`;
  if (side === 'C') return res === 'goal' ? `GOL DE FALTA! ${name} cobra ${d} e coloca no ângulo. Golaço do Cruzeiro!`
    : res === 'save' ? `Falta perigosa para o Cruzeiro. ${name} bate ${d} e o goleiro do ${oppName} espalma!`
    : res === 'wall' ? `Falta para o Cruzeiro ${d}. ${name} bate na barreira.`
    : res === 'post' ? `${name} cobra a falta ${d} e a bola explode no travessão!`
    : `Falta para o Cruzeiro ${d}. ${name} manda por cima do gol.`;
  return res === 'goal' ? (op ? `Gol de falta do ${oppName}: ${op} cobra ${d} no canto. Sem chance para ${name}.` : `Gol de falta do ${oppName}, cobrança ${d} no canto. Sem chance para ${name}.`)
    : res === 'save' ? `Falta perigosa para o ${oppName} ${d}${op ? `. ${op} bate` : ''}… e ${name} faz grande defesa!`
    : res === 'wall' ? `O ${oppName} cobra falta ${d} e a barreira celeste bloqueia.`
    : `O ${oppName} cobra falta ${d} e manda por cima.`;
}
/* Escanteio perigoso: o cruzamento que chega a um atacante na área. Uns 5 escanteios por time por jogo,
   perto de 1 vira cabeçada de verdade, e 1 em cada 10 dessas cabeçadas entra (cerca de 7% dos gols). */
const CK_RATE = 0.9, CK_CONV = 0.1;
function ckText(side, res, name, taker, oppName, op) {
  if (side === 'C') return res === 'goal' ? `GOL DE CABEÇA! ${taker} cobra o escanteio e ${name} sobe mais que a zaga do ${oppName}!`
    : res === 'save' ? `Escanteio de ${taker}, ${name} cabeceia firme e o goleiro do ${oppName} faz a defesa!`
    : res === 'post' ? `Escanteio de ${taker} e a cabeçada de ${name} explode na trave!`
    : res === 'clear' ? `Escanteio de ${taker} para a área, mas a zaga do ${oppName} afasta antes de ${name}.`
    : `Escanteio de ${taker}, ${name} cabeceia e a bola passa por cima.`;
  return res === 'goal' ? (op ? `Gol do ${oppName} em cobrança de escanteio: ${op} cabeceia e ${name} não alcança.` : `Gol do ${oppName} em cobrança de escanteio, de cabeça. ${name} não alcança.`)
    : res === 'save' ? `Escanteio do ${oppName}, cabeçada ${op ? `de ${op} ` : ''}no canto e ${name} defende!`
    : res === 'clear' ? `Escanteio do ${oppName} e a defesa celeste afasta.`
    : `Escanteio do ${oppName}, cabeçada para fora.`;
}
const headOf = (pid) => { const a = PLAYER[pid].attrs; return a[5] * 0.5 + a[1] * 0.3 + a[4] * 0.2; };
function rulesChanged(state) { const r = state.rules || {}; return ['nivel', 'lesoes', 'cartoes', 'penaltis'].filter((k) => r[k] && r[k] !== RULES0[k]); }
function pkText(side, res, name, oppName, op) {
  if (side === 'C') return res === 'goal' ? `PÊNALTI para o Cruzeiro! ${name} bate e marca. GOL!`
    : res === 'save' ? `PÊNALTI para o Cruzeiro! ${name} bate e o goleiro do ${oppName} defende!`
    : `PÊNALTI para o Cruzeiro! ${name} bate e manda para fora.`;
  return res === 'goal' ? (op ? `Pênalti para o ${oppName}. ${op} bate e marca, sem chance para ${name}.` : `Pênalti para o ${oppName}. A cobrança entra, sem chance para ${name}.`)
    : res === 'save' ? `Pênalti para o ${oppName}${op ? `. ${op} bate` : ''}… e ${name} DEFENDE!`
    : `Pênalti para o ${oppName}, e ${op ? `${op} manda para fora` : 'a cobrança vai para fora'}!`;
}
// fx: { oppId, home, neutral, comp ('br' | 'lib' | 'cdb' | 'sula'), label, round }
// R (opcional): retoma o jogo a partir do lance R.tick, com o placar, os cartões, as notas e o árbitro de antes.
// Serve para as mudanças feitas no meio da partida (substituições, estilo e pressão).
function simulateMatch(state, fx, R) {
  const { round, home, oppId, neutral } = fx;
  const game = home ? { h: CRU, a: oppId } : { h: oppId, a: CRU };
  const opp = club(oppId);
  const classico = !!opp.classico;
  const xg = expectedGoals(state, oppId, home, neutral);
  const noise = R ? R.noise : formNoise();
  const RU = matchRules(state);
  const talk = (R && R.talk) || null; // conversa no vestiário: [ataque, gols sofridos] no que falta do jogo
  const oppMod = (R && R.oppMod) || fx.oppMod || null; // amistoso online: escolhas de quem joga com o rival
  const lamC = xg.lc * noise * RU.atk * (talk ? talk[0] : 1) * (oppMod ? oppMod[0] : 1), lamO = xg.lo / noise * RU.def * (talk ? talk[1] : 1) * (oppMod ? oppMod[1] : 1);
  const str = xg.s;

  const slots = FORMATIONS[state.formation];
  const xi = state.lineup.map((pid, i) => ({ pid, pos: slots[i][0], subIn: !!(R && R.subIn && R.subIn.includes(pid)) })).filter((x) => x.pid);
  const nameOf = (pid) => PLAYER[pid].nome;
  const gk = (xi.find((x) => x.pos === 'GOL') || xi[0]);
  let gkName = gk ? nameOf(gk.pid) : 'o goleiro';
  let gkId = gk ? gk.pid : null;
  const posMap = Object.fromEntries(xi.map((x) => [x.pid, x.pos]));
  const on = (x) => (perf[x.pid] && perf[x.pid].r ? 0 : 1);
  const defenders = xi.filter((x) => ['ZAG', 'LD', 'LE', 'VOL'].includes(x.pos));

  const shootW = SHOOT_W, assistW = ASSIST_W;
  // adversário com elenco real: os 11 do 4-4-2, quem foi expulso sai das jogadas
  const oXI = typeof oppXI === 'function' ? oppXI(state, oppId) : null;
  const oOut = new Set(ev0List(R).filter((e) => e.type === 'redO' && e.op).map((e) => e.op));
  const oYel = new Set(ev0List(R).filter((e) => e.type === 'yellowO' && e.op).map((e) => e.op));
  const oOn = oXI ? oXI.filter((x) => x.pos !== 'GOL') : [];
  const oNm = (pid) => (pid ? PLAYER[pid].nome : null);
  const oLive = () => oOn.filter((x) => !oOut.has(x.pid));
  const oShooter = () => (oXI ? weightedPick(oLive(), (x) => (OPP_SHOOT_W[x.pos] || 0.3) * (PLAYER[x.pid].attrs[1] + 10)).pid : null);
  const oAssist = (sid) => (oXI && rand() < 0.72 ? weightedPick(oLive().filter((x) => x.pid !== sid), (x) => (ASSIST_W[x.pos] || 0.5) * PLAYER[x.pid].attrs[2]).pid : null);
  const oBest = (f) => (oXI ? oLive().slice().sort((a, b) => f(PLAYER[b.pid]) - f(PLAYER[a.pid]))[0].pid : null);
  const oGk = oXI ? oXI[0].pid : null;
  // substituições do adversário: até 3, no intervalo ou no segundo tempo, sempre na mesma posição.
  // Quando o jogo é retomado (mudança tática), as trocas já feitas são refeitas a partir do lance a lance.
  const oBench = oXI && typeof oppBench === 'function' ? oppBench(state, oppId, oXI) : [];
  const oSubT = R && R.oSubT ? R.oSubT : oXI && oBench.length ? Array.from({ length: rand() < 0.2 ? 2 : 3 }, () => (rand() < 0.22 ? 46 : 55 + Math.floor(rand() * 32))).sort((a, b) => a - b) : [];
  const oSubIn = []; // quem entrou (para as notas)
  ev0List(R).filter((e) => e.type === 'subO').forEach((e) => { const i = oOn.findIndex((x) => x.pid === e.op); if (i >= 0) { oOn[i] = { pid: e.inId, pos: oOn[i].pos }; oSubIn.push(oOn[i]); } });
  function oSub(ml, tickNow, losing) {
    const out = weightedPick(oLive(), (x) => (oYel.has(x.pid) ? 2.6 : 1) * (losing && ['VOL', 'ZAG', 'LD', 'LE'].includes(x.pos) ? 0.6 : 1) * (oSubIn.includes(x) ? 0.05 : 1));
    if (!out) return;
    const usedIn = new Set(oOn.map((x) => x.pid).concat(oSubIn.map((x) => x.pid)));
    let best = null, bv = 30; oBench.forEach((pid) => { if (usedIn.has(pid)) return; const v = ovrAt(PLAYER[pid], out.pos) + rand() * 4; if (v > bv) { bv = v; best = pid; } });
    if (!best) return;
    const i = oOn.indexOf(out); const inn = { pid: best, pos: out.pos }; oOn[i] = inn; oSubIn.push(inn); oYel.delete(out.pid);
    ev.push({ t: tickNow, min: ml, type: 'subO', op: out.pid, inId: best, text: `Substituição no ${opp.nome}: sai ${oNm(out.pid)}, entra ${oNm(best)}.` });
  }
  const rgol = (pid) => ROLES[PLAYER[pid].funcao].gol || 1;
  const rast = (pid) => ROLES[PLAYER[pid].funcao].ast || 1;
  const fin = (pid) => (isGK(PLAYER[pid].pos) ? 20 : PLAYER[pid].attrs[1]);
  // goleiro celeste: reflexo e posicionamento mudam a chance de o chute virar gol
  const gkFactor = () => (gkId && isGK(PLAYER[gkId].pos) ? clamp(1 - (ovrAt(PLAYER[gkId], 'GOL') - 77) / 120, 0.8, 1.15) : 1.6);

  const ev = R ? R.ev.slice() : []; let gc = R ? R.gc : 0, go = R ? R.go : 0;
  const st = R ? { ...R.st } : { shotsC: 0, shotsO: 0, onC: 0, onO: 0, xgC: 0, xgO: 0, yC: 0, yO: 0, rC: 0, rO: 0 };
  const perf = R ? JSON.parse(JSON.stringify(R.perf)) : Object.fromEntries(xi.map((x) => [x.pid, { g: 0, a: 0, y: 0, r: 0, inj: 0, sv: 0 }]));
  xi.forEach((x) => { if (!perf[x.pid]) perf[x.pid] = { g: 0, a: 0, y: 0, r: 0, inj: 0, sv: 0, sub: !!R && !R.fresh }; });
  let redC = R ? R.redC : 1, redO = R ? R.redO : 1;
  const snaps = [];
  // árbitro do dia: espalha o número de cartões como no campeonato real; clássico e pressão alta pesam mais
  const cardCtx = R ? R.cardCtx : Math.exp(0.22 * gauss() - 0.024) * (classico ? 1.12 : 1) * (state.pressao === 'alta' ? 1.1 : state.pressao === 'baixa' ? 0.93 : 1) * RU.card;
  const oppCard = (typeof CARD_TEAM !== 'undefined' && CARD_TEAM[oppId]) || [CARD_FIT.lgY, CARD_FIT.lgR];
  const stop1 = R ? R.stop1 : 1 + Math.floor(rand() * 3), stop2 = R ? R.stop2 : 3 + Math.floor(rand() * 5);
  const venue = fx.venue || (home ? TEAMS[CRU].estadio : opp.estadio || 'casa do adversário');
  const total = 90 + stop1 + stop2;
  const placar = () => (home ? `Cruzeiro ${gc} x ${go} ${opp.nome}` : `${opp.nome} ${go} x ${gc} Cruzeiro`);

  if (!R) ev.push({ t: 0, min: "0'", type: 'info', text: `Bola rolando ${home && !fx.venue ? 'no Mineirão' : `em ${venue}`}! ${placar()}.` });

  const phases = [[1, 1, 45 + stop1], [2, 46, 90 + stop2]];
  let tick = 0;
  for (const [half, from, to] of phases) {
    for (let m = from; m <= to; m++) {
      tick++;
      const ml = minuteLabel(half, m);
      if (R && tick <= R.tick) { // trecho já jogado: só avança o relógio
        if (half === 1 && m === to) { tick++; if (tick > R.tick) ev.push({ t: tick, min: 'INT', type: 'info', text: `Fim do primeiro tempo: ${placar()}.` }); }
        continue;
      }
      if (half === 2 && oSubT.length) { const done = ev.filter((e) => e.type === 'subO').length; if (done < oSubT.length && m >= oSubT[done]) oSub(ml, tick, gc > go); }
      // ritmo: mais chances no fim; quem perde se lança, quem ganha recua
      const late = m > 75 ? 1.15 : m < 10 ? 0.85 : 1;
      const diff = gc - go;
      const stateC = diff < 0 ? 1.18 : diff > 0 ? 0.9 : 1;
      const stateO = diff > 0 ? 1.18 : diff < 0 ? 0.9 : 1;
      const pC = (lamC / XG_MEAN / total) * redC * late * stateC * RU.open;
      const pO = (lamO / XG_MEAN / total) * redO * late * stateO * RU.open;

      // Pênalti: 0,16 por time por jogo e 78% de conversão, como na Série A; batedor e goleiro mudam a chance
      if (rand() < (PK_RATE * RU.pk / total) * Math.sqrt(redC / redO) * (lamC / 1.3)) {
        const cand = xi.filter((x) => on(x) && x.pos !== 'GOL');
        const taker = (state.rules && state.rules.cobrador && cand.find((x) => x.pid === state.rules.cobrador)) || cand.slice().sort((a, c) => fin(c.pid) - fin(a.pid))[0];
        if (taker) {
          const conv = clamp(PK_CONV + (fin(taker.pid) - 78) / 260 - ((opp.gk || 76) - 76) / 320, 0.66, 0.9);
          const u = rand(); const res = u < conv ? 'goal' : u < conv + (1 - conv) * 0.62 ? 'save' : 'off';
          st.shotsC++; st.xgC += PK_XG; if (res !== 'off') st.onC++;
          const ev0 = { t: tick, min: ml, pk: true, pid: taker.pid, conv };
          if (res === 'goal') { gc++; perf[taker.pid].g++; ev.push({ ...ev0, type: 'golC', res, text: pkText('C', res, nameOf(taker.pid), opp.nome) }); }
          else ev.push({ ...ev0, type: 'chanceC', res, text: pkText('C', res, nameOf(taker.pid), opp.nome) });
        }
      }
      if (rand() < (PK_RATE * RU.pk / total) * Math.sqrt(redO / redC) * (lamO / 1.3)) {
        const conv = clamp(PK_CONV + (77 - (gkId && isGK(PLAYER[gkId].pos) ? ovrAt(PLAYER[gkId], 'GOL') : 66)) / 300, 0.66, 0.92);
        const u = rand(); const res = u < conv ? 'goal' : u < conv + (1 - conv) * 0.62 ? 'save' : 'off';
        st.shotsO++; st.xgO += PK_XG; if (res !== 'off') st.onO++;
        const op = oBest((p) => p.attrs[1]);
        const ev0 = { t: tick, min: ml, pk: true, gk: gkId, conv, op };
        if (res === 'goal') { go++; ev.push({ ...ev0, type: 'golO', res, text: pkText('O', res, gkName, opp.nome, oNm(op)) }); }
        else { if (res === 'save' && gkId && perf[gkId]) perf[gkId].sv++; ev.push({ ...ev0, type: 'chanceO', res, text: pkText('O', res, gkName, opp.nome, oNm(op)) }); }
      }

      // Falta perigosa a favor: batedor oficial ou quem junta finalização e passe; distância e ângulo mudam a chance
      if (rand() < (FK_RATE / total) * Math.sqrt(redC / redO) * (lamC / 1.3)) {
        const cand = xi.filter((x) => on(x) && x.pos !== 'GOL');
        const sk = (pid) => PLAYER[pid].attrs[1] * 0.55 + PLAYER[pid].attrs[2] * 0.45;
        const taker = (state.rules && state.rules.cobradorFalta && cand.find((x) => x.pid === state.rules.cobradorFalta)) || cand.slice().sort((a, c) => sk(c.pid) - sk(a.pid))[0];
        if (taker) {
          const dist = 19 + rand() * 8, side = (rand() - 0.5) * 16;
          const conv = clamp(FK_CONV + (sk(taker.pid) - 76) / 420 - (dist - 22) / 160 - Math.abs(side) / 180 - ((opp.gk || 76) - 76) / 400, 0.03, 0.15);
          const u = rand(); const res = u < conv ? 'goal' : u < conv + (1 - conv) * 0.3 ? 'save' : u < conv + (1 - conv) * 0.62 ? 'wall' : 'off';
          st.shotsC++; st.xgC += conv; if (res === 'goal' || res === 'save') st.onC++;
          const ev0 = { t: tick, min: ml, fk: true, pid: taker.pid, conv, dist, side, res };
          if (res === 'goal') { gc++; perf[taker.pid].g++; ev.push({ ...ev0, type: 'golC', text: fkText('C', res, nameOf(taker.pid), opp.nome, dist) }); }
          else ev.push({ ...ev0, type: 'chanceC', text: fkText('C', res, nameOf(taker.pid), opp.nome, dist) });
        }
      }
      if (rand() < (FK_RATE / total) * Math.sqrt(redO / redC) * (lamO / 1.3)) {
        const dist = 19 + rand() * 8, side = (rand() - 0.5) * 16;
        const gr = gkId && isGK(PLAYER[gkId].pos) ? ovrAt(PLAYER[gkId], 'GOL') : 66;
        const conv = clamp(FK_CONV - (dist - 22) / 160 + (77 - gr) / 300, 0.03, 0.15);
        const u = rand(); const res = u < conv ? 'goal' : u < conv + (1 - conv) * 0.3 ? 'save' : u < conv + (1 - conv) * 0.62 ? 'wall' : 'off';
        st.shotsO++; st.xgO += conv; if (res === 'goal' || res === 'save') st.onO++;
        const op = oBest((p) => p.attrs[1] * 0.55 + p.attrs[2] * 0.45);
        const ev0 = { t: tick, min: ml, fk: true, gk: gkId, conv, dist, side, res, op };
        if (res === 'goal') { go++; ev.push({ ...ev0, type: 'golO', text: fkText('O', res, gkName, opp.nome, dist, oNm(op)) }); }
        else { if (res === 'save' && gkId && perf[gkId]) perf[gkId].sv++; ev.push({ ...ev0, type: 'chanceO', text: fkText('O', res, gkName, opp.nome, dist, oNm(op)) }); }
      }

      // Escanteio perigoso a favor: batedor de escanteio e alvo do cabeceio escolhidos na Bola parada
      if (rand() < (CK_RATE / total) * Math.sqrt(redC / redO) * (lamC / 1.3)) {
        const cand = xi.filter((x) => on(x) && x.pos !== 'GOL'); const R0 = state.rules || {};
        const taker = (R0.cobradorEscanteio && cand.find((x) => x.pid === R0.cobradorEscanteio)) || cand.slice().sort((a, c) => PLAYER[c.pid].attrs[2] - PLAYER[a.pid].attrs[2])[0];
        const tg = cand.filter((x) => x !== taker).sort((a, c) => headOf(c.pid) - headOf(a.pid));
        const fav = R0.alvoEscanteio && tg.find((x) => x.pid === R0.alvoEscanteio);
        const target = fav && rand() < 0.6 ? fav : tg[Math.min(tg.length - 1, Math.floor(Math.pow(rand(), 1.8) * Math.min(5, tg.length)))];
        if (taker && target) {
          const conv = clamp(CK_CONV + (headOf(target.pid) - 76) / 400 + (PLAYER[taker.pid].attrs[2] - 76) / 600 - ((opp.def || 76) - 76) / 500, 0.04, 0.16);
          const u = rand(); const res = u < conv ? 'goal' : u < conv + (1 - conv) * 0.25 ? 'save' : u < conv + (1 - conv) * 0.55 ? 'off' : 'clear';
          st.shotsC++; st.xgC += conv; if (res === 'goal' || res === 'save') st.onC++;
          const ev0 = { t: tick, min: ml, ck: true, pid: target.pid, taker: taker.pid, conv, side: rand() < 0.5 ? -1 : 1, res };
          const txt = ckText('C', res, nameOf(target.pid), nameOf(taker.pid), opp.nome);
          if (res === 'goal') { gc++; perf[target.pid].g++; perf[taker.pid].a++; ev.push({ ...ev0, type: 'golC', text: txt }); }
          else ev.push({ ...ev0, type: 'chanceC', text: txt });
        }
      }
      if (rand() < (CK_RATE / total) * Math.sqrt(redO / redC) * (lamO / 1.3)) {
        const gr = gkId && isGK(PLAYER[gkId].pos) ? ovrAt(PLAYER[gkId], 'GOL') : 66;
        const dh = xi.filter((x) => on(x) && x.pos !== 'GOL').reduce((m, x) => Math.max(m, headOf(x.pid)), 60);
        const conv = clamp(CK_CONV - (dh - 74) / 350 + (77 - gr) / 400, 0.04, 0.18);
        const u = rand(); const res = u < conv ? 'goal' : u < conv + (1 - conv) * 0.25 ? 'save' : u < conv + (1 - conv) * 0.55 ? 'off' : 'clear';
        st.shotsO++; st.xgO += conv; if (res === 'goal' || res === 'save') st.onO++;
        const oTk = oBest((p) => p.attrs[2]);
        const oHd = oXI ? (() => { const tg = oLive().filter((x) => x.pid !== oTk).sort((a, b) => headOf(b.pid) - headOf(a.pid)); return tg[Math.min(tg.length - 1, Math.floor(Math.pow(rand(), 1.8) * Math.min(5, tg.length)))].pid; })() : null;
        const ev0 = { t: tick, min: ml, ck: true, gk: gkId, conv, res, op: oHd, oa: res === 'goal' ? oTk : null };
        const txt = ckText('O', res, gkName, '', opp.nome, oNm(oHd));
        if (res === 'goal') { go++; ev.push({ ...ev0, type: 'golO', text: txt }); }
        else { if (res === 'save' && gkId && perf[gkId]) perf[gkId].sv++; ev.push({ ...ev0, type: 'chanceO', text: txt }); }
      }

      // Chute do Cruzeiro
      if (rand() < pC) {
        const shooter = weightedPick(xi, (x) => on(x) * (shootW[x.pos] || 0.3) * rgol(x.pid) * (fin(x.pid) + 10));
        const q = shotXG() * clamp(1 + (fin(shooter.pid) - 78) / 150, 0.75, 1.15);
        st.shotsC++; st.xgC += q;
        if (rand() < q) {
          let assist = null;
          if (rand() < 0.72) {
            const others = xi.filter((x) => x.pid !== shooter.pid && on(x));
            assist = weightedPick(others, (x) => (assistW[x.pos] || 0.5) * rast(x.pid) * PLAYER[x.pid].attrs[2]);
          }
          gc++; st.onC++;
          perf[shooter.pid].g++; if (assist) perf[assist.pid].a++;
          ev.push({ t: tick, min: ml, type: 'golC', pid: shooter.pid, aid: assist && assist.pid, text: pick(T.golCru)(nameOf(shooter.pid), assist && nameOf(assist.pid)) });
        } else if (rand() < 0.2 + q * 0.8) {
          st.onC++;
          ev.push({ t: tick, min: ml, type: 'chanceC', res: 'save', pid: shooter.pid, text: pick(T.saveCru)(nameOf(shooter.pid), opp.nome) });
        } else if (q > 0.08 || rand() < 0.3) {
          ev.push({ t: tick, min: ml, type: 'chanceC', res: 'off', pid: shooter.pid, text: pick(T.offCru)(nameOf(shooter.pid), opp.nome) });
        }
      }
      // Chute do adversário
      if (rand() < pO) {
        const q = shotXG();
        st.shotsO++; st.xgO += q;
        const d = defenders.length ? nameOf(pick(defenders).pid) : 'a zaga';
        const op = oShooter();
        if (rand() < q * gkFactor()) {
          go++; st.onO++;
          const k = Math.floor(rand() * T.golOpp.length); const oa = k === 2 ? null : oAssist(op);
          ev.push({ t: tick, min: ml, type: 'golO', op, oa, text: T.golOpp[k](opp.nome, gkName, d, oNm(op), oNm(oa)) });
        } else if (rand() < 0.2 + q * 0.8) {
          st.onO++; if (gkId && perf[gkId]) perf[gkId].sv++;
          ev.push({ t: tick, min: ml, type: 'chanceO', res: 'save', op, text: pick(T.saveOpp)(opp.nome, gkName, d, oNm(op)) });
        } else if (q > 0.08 || rand() < 0.25) {
          ev.push({ t: tick, min: ml, type: 'chanceO', res: 'off', op, text: pick(T.offOpp)(opp.nome, gkName, d, oNm(op)) });
        }
      }
      // Cartões: taxa real de cada jogador no SofaScore 2026 (cards.js), contexto do jogo e o árbitro do dia
      for (const x of xi) {
        const pf = perf[x.pid]; if (!pf || pf.r) continue;
        const cy = cardRate(x.pid) * cardCtx / total * (pf.y ? CARD_FIT.caution : 1);
        if (rand() < cy) {
          if (pf.y) {
            pf.y = 2; pf.r = 1; st.rC++; redC *= 0.76; redO *= 1.15;
            ev.push({ t: tick, min: ml, type: 'red', pid: x.pid, text: `EXPULSO! ${nameOf(x.pid)} leva o segundo amarelo e o Cruzeiro fica com um a menos.` });
          } else {
            pf.y = 1; st.yC++;
            ev.push({ t: tick, min: ml, type: 'yellow', pid: x.pid, text: `Cartão amarelo para ${nameOf(x.pid)}.${cardNote(state, x.pid, fx.comp)}` });
          }
        } else if (rand() < cardRed(x.pid) * RU.card / total) {
          pf.r = 1; st.rC++; redC *= 0.76; redO *= 1.15;
          ev.push({ t: tick, min: ml, type: 'red', pid: x.pid, text: `VERMELHO DIRETO para ${nameOf(x.pid)}! Entrada dura e o Cruzeiro fica com dez.` });
        }
      }
      const cardW = { ZAG: 3, VOL: 3.2, LD: 2.2, LE: 2.2, MEI: 1.6, PE: 1.3, PD: 1.3, ATA: 1.2 };
      if (rand() < oppCard[0] * cardCtx / total) {
        const op = oXI ? weightedPick(oLive().filter((x) => !oYel.has(x.pid)), (x) => cardW[x.pos] || 1).pid : null;
        if (op) oYel.add(op);
        st.yO++; ev.push({ t: tick, min: ml, type: 'yellowO', op, text: op ? `Cartão amarelo para ${oNm(op)}, do ${opp.nome}.` : `Amarelo para jogador do ${opp.nome}.` });
      }
      if (st.rO < 2 && rand() < oppCard[1] * RU.card / total) {
        st.rO++; redO *= 0.76; redC *= 1.15;
        const second = rand() < 0.2; const yl = oLive().filter((x) => oYel.has(x.pid));
        const op = oXI ? (second && yl.length ? pick(yl) : weightedPick(oLive(), (x) => cardW[x.pos] || 1)).pid : null;
        if (op) oOut.add(op);
        ev.push({ t: tick, min: ml, type: 'redO', op, text: op ? (second ? `Segundo amarelo e vermelho para ${oNm(op)}! O ${opp.nome} fica com um a menos.` : `Vermelho direto para ${oNm(op)}! O ${opp.nome} fica com um a menos.`)
          : second ? `Segundo amarelo e vermelho para jogador do ${opp.nome}, que fica com um a menos!` : `Vermelho direto para jogador do ${opp.nome}, que fica com um a menos!` });
      }
      // Lesão: cada titular tem o seu risco (cansaço, histórico, posição); mais no fim do jogo
      const cand = xi.filter((x) => !perf[x.pid].r && !perf[x.pid].inj && !perf[x.pid].knock && !x.subIn);
      const risks = cand.map((x) => injuryRisk(state, x.pid, x.pos));
      const hz = (risks.reduce((a, b) => a + b, 0) / 90) * (m > 70 ? 1.25 : 1) * RU.inj;
      if (cand.length && rand() < hz) {
        let u = rand() * risks.reduce((a, b) => a + b, 0); let k = 0;
        while (k < cand.length - 1 && (u -= risks[k]) > 0) k++;
        const c = cand[k];
        if (c) {
          const sev = injurySeverity();
          if (sev) perf[c.pid].inj = sev; else perf[c.pid].knock = 1;
          // substituição: melhor reserva disponível para a posição
          const inXI = new Set(xi.map((x) => x.pid).concat(Object.keys(perf)));
          let sub = null, bv = -1;
          state.squad.forEach((id) => {
            const p = PLAYER[id];
            if (inXI.has(p.id) || !isAvailable(state, p.id)) return;
            const v = effectiveRating(state, p.id, c.pos); if (v > bv) { bv = v; sub = p.id; }
          });
          const out = c.pid;
          if (sub) {
            perf[sub] = { g: 0, a: 0, y: 0, r: 0, inj: 0, sv: 0, sub: true };
            const idx = xi.indexOf(c); xi[idx] = { pid: sub, pos: c.pos, subIn: true }; posMap[sub] = c.pos;
            if (c.pos === 'GOL') gkName = nameOf(sub);
            const di = defenders.indexOf(c); if (di >= 0) defenders[di] = xi[idx];
            ev.push({ t: tick, min: ml, type: 'inj', pid: out, inId: sub, text: sev ? `${nameOf(out)} sente dores e deixa o campo. Entra ${nameOf(sub)}.` : `${nameOf(out)} leva uma pancada e sai por precaução. Entra ${nameOf(sub)}.` });
            if (c.pid === gkId) gkId = sub;
          } else {
            const idx = xi.indexOf(c); xi.splice(idx, 1); redC *= 0.85;
            ev.push({ t: tick, min: ml, type: 'inj', pid: out, text: `${nameOf(out)} ${sev ? 'sente dores' : 'leva uma pancada'} e deixa o campo. Sem opções no banco, o Cruzeiro segue com dez.` });
          }
        }
      }
      snaps[tick] = { gc, go, st: { ...st }, perf: JSON.stringify(perf), redC, redO, gkId };
      if (half === 1 && m === to) {
        tick++;
        ev.push({ t: tick, min: 'INT', type: 'info', text: `Fim do primeiro tempo: ${placar()}.` });
        snaps[tick] = snaps[tick - 1];
      }
    }
  }
  tick++;
  ev.push({ t: tick, min: 'FIM', type: 'end', text: `Apita o árbitro! Final: ${placar()}.` });

  // Notas
  const res = gc > go ? 1 : gc === go ? 0 : -1;
  const ratings = Object.keys(perf).map((pid) => {
    const x = { pid, pos: posMap[pid] }; const pf = perf[pid];
    let n = matchNota(x.pos, res, pf, go, PLAYER[x.pid]);
    if (pf.sub) n = Math.round(clamp(6.0 + res * 0.3 + pf.g * 1.0 + pf.a * 0.6 + (rand() - 0.5) * 0.8, 3, 10) * 10) / 10;
    return { pid: x.pid, pos: x.pos, sub: !!pf.sub, nota: n };
  });

  // Notas do adversário (mesma régua): servem para o craque do jogo e a seleção da rodada
  let ratingsO = [];
  if (oXI) {
    const pO = Object.fromEntries(oXI.concat(oSubIn).map((x) => [x.pid, { g: 0, a: 0, y: 0, r: 0, sv: 0 }]));
    ev.forEach((e) => {
      if (e.type === 'golO') { if (e.op && pO[e.op]) pO[e.op].g++; if (e.oa && pO[e.oa]) pO[e.oa].a++; }
      if (e.type === 'yellowO' && e.op && pO[e.op]) pO[e.op].y = 1;
      if (e.type === 'redO' && e.op && pO[e.op]) pO[e.op].r = 1;
      if (e.type === 'chanceC' && e.res === 'save' && pO[oGk]) pO[oGk].sv++;
    });
    ratingsO = oXI.map((x) => ({ pid: x.pid, pos: x.pos, nota: matchNota(x.pos, -res, pO[x.pid], gc, PLAYER[x.pid]) }))
      .concat(oSubIn.map((x) => ({ pid: x.pid, pos: x.pos, sub: true, nota: Math.round(clamp(6.0 - res * 0.3 + pO[x.pid].g * 1.0 + pO[x.pid].a * 0.6 - pO[x.pid].r * 1.6 + (rand() - 0.5) * 0.8, 3, 10) * 10) / 10 })));
    const gkTag = `goleiro do ${opp.nome}`, gkNew = `goleiro ${oNm(oGk)}`;
    ev.forEach((e) => { if (e.text && (e.type === 'chanceC' || e.type === 'golC') && e.text.includes(gkTag)) e.text = e.text.split(gkTag).join(gkNew); });
  }

  // Posse
  const est = TACTICS.estilo[state.estilo], pre = TACTICS.pressao[state.pressao];
  const posse = Math.round(clamp(50 + (str.mid - (opp.mid || 74)) * 0.9 + (home ? 3 : -3) + est.posse + pre.posse + (rand() - 0.5) * 8, 30, 70));

  const out = {
    round, home, oppId, gc, go, events: ev, perf, ratings, ratingsO, oxi: oXI ? oXI.map((x) => x.pid) : null, posse, comp: fx.comp || 'br', label: fx.label || '', neutral: !!neutral, fx,
    stats: st, totalTicks: tick, venue, classico, formation: state.formation, lineup: state.lineup.slice(),
    hg: home ? gc : go, ag: home ? go : gc, h: game.h, a: game.a,
    _r: { noise, cardCtx, stop1, stop2, oSubT, talk, oppMod },
  };
  // fotos do jogo a cada minuto, para retomar de qualquer ponto; não vão para o save
  Object.defineProperty(out, 'snaps', { value: R && R.snaps ? R.snaps.slice(0, R.tick + 1).concat(snaps.slice(R.tick + 1)) : snaps, enumerable: false });
  return out;
}

teamRatings();
