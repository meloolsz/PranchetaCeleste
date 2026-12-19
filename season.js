/* Prancheta Celeste — virada de temporada (2028 em diante), como no Modo Carreira.
   No fim do ano: balanço, acesso e rebaixamento (4 sobem e 4 descem entre Série A e Série B),
   contratos que terminam (renovar ou deixar sair), aposentadorias, fim dos empréstimos e garotos da base.
   Depois, a temporada seguinte começa com tabela nova, copas novas e todo mundo um ano mais velho. */

// Fim de contrato do elenco (Transfermarkt, dezembro de 2026); ano em que o vínculo acaba
const CONTRACT = {
  otavio: 2031, leoaragao: 2027, cassio: 2027, lamounier: 2030, eraclito: 2027, william: 2027, kaua: 2030, rojas: 2029,
  jonathan: 2029, fabricio: 2030, villalba: 2028, joaomarcelo: 2028, romero: 2027, zelucas: 2031, mhenrique: 2029,
  lucassilva: 2027, walace: 2028, mpereira: 2028, gerson: 2030, fmorais: 2029, rhuan: 2029, arroyo: 2029, pec: 2031,
  marquinhos: 2028, kenji: 2028, sinisterra: 2028, wanderson: 2027, kaiojorge: 2030, neiser: 2030, rayan: 2030,
};
const LEAGUE_A0 = Object.keys(TEAMS); // Série A 2027, na ordem da tabela original
const LEAGUE_B0 = Object.keys(PRIOR_2027).filter((id) => !TEAMS[id]); // os outros 20 clubes do modelo: Série B
const leagueName = () => (SEASON.div === 'B' ? 'Série B' : 'Brasileirão');

function setLeague(ids) {
  const keep = ids.map((id) => [id, TEAMS[id] || CLUBS[id]]);
  Object.keys(TEAMS).forEach((k) => delete TEAMS[k]);
  keep.forEach(([k, v]) => { TEAMS[k] = v; });
}
// ao carregar o save: ano, divisão e clubes da temporada em jogo
function seasonBoot() {
  if (!S.yr) S.yr = 2027;
  if (!S.divs) S.divs = { A: LEAGUE_A0.slice(), B: LEAGUE_B0.slice() };
  SEASON.yr = S.yr; SEASON.div = S.divs.A.includes(CRU) ? 'A' : 'B';
  if (S.divs[SEASON.div].join() !== Object.keys(TEAMS).join()) { setLeague(S.divs[SEASON.div]); FIXTURES = buildFixtures(); }
  else if (S.yr !== 2027) FIXTURES = buildFixtures();
  Object.keys(TEAMS).forEach((id) => { if (!S.table[id]) S.table[id] = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0, forma: [] }; });
  if (typeof teamRatings === 'function') teamRatings();
  if (!S.dev) S.dev = {};
  if (typeof youthBoot === 'function') youthBoot();
}
// antes de reiniciar o jogo: volta para a Série A de 2027
function seasonReset() { SEASON.yr = 2027; SEASON.div = 'A'; setLeague(LEAGUE_A0); FIXTURES = buildFixtures(); }

const contractYear = (pid) => { const p = PLAYER[pid]; return (S.ct && S.ct[pid]) || CONTRACT[pid] || (typeof p.ate === 'number' ? p.ate : 0) || (p.yr0 ? p.yr0 + 3 : SEASON.yr + 1); };
const isLoanIn = (pid) => { const p = PLAYER[pid]; return !!p.emprestimo && !(S.mk.bought && S.mk.bought[pid]); };
const fmtM = (v) => (typeof money === 'function' ? money(v) : `R$ ${v} mi`);

// a outra divisão joga a temporada inteira no modelo (turno e returno)
function simDivision(ids) {
  const t = Object.fromEntries(ids.map((id) => [id, { id, pts: 0, v: 0, gp: 0, gc: 0 }]));
  ids.forEach((h) => ids.forEach((a) => {
    if (h === a) return; const { hg, ag } = quickSim(h, a);
    t[h].gp += hg; t[h].gc += ag; t[a].gp += ag; t[a].gc += hg;
    if (hg > ag) { t[h].pts += 3; t[h].v++; } else if (hg < ag) { t[a].pts += 3; t[a].v++; } else { t[h].pts++; t[a].pts++; }
  }));
  return Object.values(t).sort((a, b) => b.pts - a.pts || b.v - a.v || (b.gp - b.gc) - (a.gp - a.gc) || b.gp - a.gp);
}
function retireChance(age, o) {
  const base = age >= 40 ? 0.95 : age >= 38 ? 0.7 : age >= 36 ? 0.4 : age >= 35 ? 0.22 : age >= 34 ? 0.1 : 0;
  return base ? Math.min(0.97, base + (o < 70 ? 0.15 : o > 80 ? -0.08 : 0)) : 0;
}
function renewCost(pid) {
  const p = PLAYER[pid]; const age = ageOf(p);
  const luvas = Math.round(Math.max(0.3, (p.valor || 0.5) * FX_EUR * (age >= 31 ? 0.06 : 0.12)) * 10) / 10;
  return { luvas, sal: Math.round((p.sal || 150) * (age >= 32 ? 0.95 : 1.12)), anos: age >= 32 ? 1 : age <= 24 ? 4 : 2 };
}
// Fecha o ano: sorteia uma vez as aposentadorias e a outra divisão, e guarda no save
function seasonSummary() {
  if (S.ss && S.ss.yr === S.yr) return S.ss;
  const other = simDivision(S.divs[SEASON.div === 'A' ? 'B' : 'A']).map((r) => ({ id: r.id, pts: r.pts }));
  const ret = S.squad.filter((id) => { const p = PLAYER[id]; return Math.random() < retireChance(ageOf(p) + 1, ovr(p)); });
  const exp = S.squad.filter((id) => !ret.includes(id) && !isLoanIn(id) && contractYear(id) <= S.yr);
  const loans = S.squad.filter((id) => isLoanIn(id));
  // sugestão inicial: renova quem é titular ou jovem; o resto sai (você muda na tela)
  const dec = Object.fromEntries(exp.map((id) => [id, ovr(PLAYER[id]) >= 74 || ageOf(PLAYER[id]) <= 23 ? 'renova' : 'sai']));
  S.ss = { yr: S.yr, other, ret, exp, loans, dec };
  save();
  return S.ss;
}
function seasonQual(pos) {
  const lib = (SEASON.div === 'A' && pos <= 6) || (S.cups && S.cups.cdb && S.cups.cdb.champ === CRU) || (S.lib && S.lib.stage === 'campeao');
  const sula = !lib && SEASON.div === 'A' && pos <= 12;
  return { lib, sula };
}

/* ---------- tela de fim de temporada ---------- */
function seasonDlg() {
  let d = document.getElementById('seasonDlg');
  if (!d) {
    d = document.createElement('dialog'); d.className = 'dlg dlg--season'; d.id = 'seasonDlg'; d.setAttribute('aria-labelledby', 'seasonTitle');
    d.innerHTML = '<div class="dlg__in"><button class="dlg__x" data-close="seasonDlg" aria-label="Fechar">×</button><div id="seasonBody"></div></div>';
    document.body.appendChild(d);
  }
  return d;
}
function stageTxt(comp) {
  if (comp === 'cdb') { const c = S.cups.cdb; return c.champ === CRU ? 'campeão' : c.stage === 'eliminado' ? 'eliminado' : c.stage; }
  if (comp === 'lib') { const st = S.lib.stage; return st === 'fora' ? 'não disputou' : st === 'campeao' ? 'campeão' : st === 'eliminado' ? 'eliminado' : st || '—'; }
  const st = S.cups.sula.stage; return !st ? 'não disputou' : st === 'campeao' ? 'campeã' : st === 'eliminado' ? 'eliminado' : st;
}
function renderSeason() {
  const ss = seasonSummary(); const pos = posOf(CRU); const t = S.table[CRU]; const q = seasonQual(pos);
  const nextYr = S.yr + 1; const own = standings().map((r) => r.id);
  const A = SEASON.div === 'A';
  const down = A ? own.slice(-4) : ss.other.slice(-4).map((r) => r.id);
  const up = A ? ss.other.slice(0, 4).map((r) => r.id) : own.slice(0, 4);
  const cruUp = !A && up.includes(CRU), cruDown = A && down.includes(CRU);
  const art = topScorer();
  const name = (id) => esc(club(id).nome);
  const row = (pid, right) => { const p = PLAYER[pid]; return `<li class="ss__p">${avatar(p, 'sm')}<span><b>${esc(p.nome)}</b><small>${p.pos} · ${ageOf(p)} anos · nota ${ovr(p)}</small></span>${right || ''}</li>`; };
  const expRows = ss.exp.map((pid) => {
    const c = renewCost(pid); const dec = ss.dec[pid];
    return row(pid, `<span class="ss__dec"><small>${c.anos} ano${c.anos > 1 ? 's' : ''} · luvas ${fmtM(c.luvas)} · ${salTxt(c.sal)}</small>
      <span class="seg" role="group" aria-label="Contrato de ${esc(PLAYER[pid].nome)}"><button type="button" data-ssdec="${pid}:renova" aria-pressed="${dec === 'renova'}">Renovar</button><button type="button" data-ssdec="${pid}:sai" aria-pressed="${dec !== 'renova'}">Deixar sair</button></span></span>`);
  }).join('');
  const cost = ss.exp.filter((pid) => ss.dec[pid] === 'renova').reduce((s, pid) => s + renewCost(pid).luvas, 0);
  const qualTxt = cruUp ? `Acesso! O Cruzeiro volta à Série A em ${nextYr}.` : cruDown ? `Rebaixado: o Cruzeiro joga a Série B em ${nextYr}.`
    : q.lib ? `Vaga na Libertadores de ${nextYr}.` : q.sula ? `Vaga na Sul-Americana de ${nextYr}, a partir dos playoffs.` : `Sem copa continental em ${nextYr}. Sobram ${A ? 'o Brasileirão' : 'a Série B'} e a Copa do Brasil.`;
  $('#seasonBody').innerHTML = `
    <p class="eyebrow">Fim da temporada ${S.yr}</p><h2 id="seasonTitle">${pos === 1 ? (A ? `Campeão brasileiro de ${S.yr}!` : `Campeão da Série B de ${S.yr}!`) : `${pos}º lugar ${A ? 'no Brasileirão' : 'na Série B'}`}</h2>
    <p class="ss__dek">${t.pts} pontos · ${t.v}V ${t.e}E ${t.d}D · saldo ${t.gp - t.gc}${art ? ` · artilheiro ${esc(PLAYER[art].nome)} (${S.ps[art].gols})` : ''}. Copa do Brasil: ${stageTxt('cdb')} · Libertadores: ${stageTxt('lib')} · Sul-Americana: ${stageTxt('sula')}.</p>
    <p class="ss__qual"><b>${esc(qualTxt)}</b></p>
    <div class="ss__grid">
      <section><h3>Sobem para a Série A</h3><ol class="ss__clubs">${up.map((id) => `<li class="${id === CRU ? 'is-cru' : ''}">${crest(id, 'sm')}${name(id)}</li>`).join('')}</ol></section>
      <section><h3>Caem para a Série B</h3><ol class="ss__clubs">${down.map((id) => `<li class="${id === CRU ? 'is-cru' : ''}">${crest(id, 'sm')}${name(id)}</li>`).join('')}</ol></section>
    </div>
    ${ss.exp.length ? `<h3>Contratos que terminam em dezembro</h3><p class="ss__help">Quem não renovar sai de graça. Luvas saem do caixa na hora; o salário novo vale a partir de ${nextYr}.</p><ul class="ss__list">${expRows}</ul>` : ''}
    ${ss.ret.length ? `<h3>Penduram as chuteiras</h3><ul class="ss__list">${ss.ret.map((pid) => row(pid, '<span class="badge badge--ink">Aposentadoria</span>')).join('')}</ul>` : ''}
    ${ss.loans.length ? `<h3>Voltam aos clubes de origem</h3><ul class="ss__list">${ss.loans.map((pid) => row(pid, '<span class="badge badge--ink">Fim do empréstimo</span>')).join('')}</ul>` : ''}
    <p class="ss__help">Em ${nextYr}: todos ficam um ano mais velhos, a tabela e as copas recomeçam, e ${typeof YOUTH_PER_YEAR !== 'undefined' ? `${YOUTH_PER_YEAR} garotos sobem da base (veja em Mercado › Base)` : 'a base revela novos garotos'}.</p>
    <div class="dlg__acts"><button class="btn btn--primary" type="button" data-season="start">Começar ${nextYr}${cost ? ` · pagar ${fmtM(Math.round(cost * 10) / 10)} em luvas` : ''}</button><button class="btn btn--ghost" type="button" data-close="seasonDlg">Ainda não</button></div>`;
}
function openSeason() { seasonDlg(); renderSeason(); openDlg('seasonDlg'); }

/* ---------- começa a temporada seguinte ---------- */
function newSeason() {
  const ss = seasonSummary(); const yr = S.yr; const div = SEASON.div; const pos = posOf(CRU); const q = seasonQual(pos);
  const own = standings().map((r) => r.id); const other = ss.other.map((r) => r.id); const t = S.table[CRU]; const art = topScorer();
  // arquivo da temporada
  S.hist = S.hist || [];
  S.hist.push({ yr, div, pos, pts: t.pts, v: t.v, e: t.e, d: t.d, gp: t.gp, gc: t.gc, art, artG: art ? S.ps[art].gols : 0, cdb: stageTxt('cdb'), lib: stageTxt('lib'), sula: stageTxt('sula'), min: typeof minStageTxt === 'function' ? minStageTxt() : null });
  if (typeof donoNewSeason === 'function') donoNewSeason(S.hist[S.hist.length - 1]); // teto de aportes do ano novo
  if (typeof metasClose === 'function') metasClose(); // diretoria cobra as metas do ano
  if (typeof leagueArchive === 'function') leagueArchive(); // artilheiro do campeonato no arquivo; números zerados para o ano novo
  // carreira dos jogadores (gols e jogos somados)
  S.career = S.career || {};
  S.squad.forEach((id) => { const ps = S.ps[id]; const c = S.career[id] || (S.career[id] = { j: 0, g: 0, a: 0 }); c.j += ps.jogos || 0; c.g += ps.gols || 0; c.a += ps.assist || 0; });
  // acesso e rebaixamento
  let A, B;
  if (div === 'A') { const down = own.slice(-4), up = other.slice(0, 4); A = own.filter((id) => !down.includes(id)).concat(up); B = other.filter((id) => !up.includes(id)).concat(down); }
  else { const up = own.slice(0, 4), down = other.slice(-4); A = other.filter((id) => !down.includes(id)).concat(up); B = own.filter((id) => !up.includes(id)).concat(down); }
  S.divs = { A, B };
  // contratos, aposentadorias e empréstimos
  S.ct = S.ct || {}; const news = [];
  let paid = 0;
  ss.exp.forEach((pid) => {
    const p = PLAYER[pid];
    if (ss.dec[pid] === 'renova') { const c = renewCost(pid); S.ct[pid] = yr + c.anos; p.sal = c.sal; paid += c.luvas; }
    else { removeFromSquad(pid); news.push(`${p.nome} (fim de contrato)`); }
  });
  if (paid) finExtra('luvas', -Math.round(paid * 10) / 10);
  ss.ret.forEach((pid) => { removeFromSquad(pid); news.push(`${PLAYER[pid].nome} (aposentadoria)`); });
  ss.loans.forEach((pid) => { removeFromSquad(pid); news.push(`${PLAYER[pid].nome} (fim do empréstimo)`); });
  // elenco curto demais: sobem os melhores garotos da base
  const up = [];
  if (S.youth) {
    const kids = S.youth.list.filter((d) => d.st === 'base' && PLAYER[d.id]).sort((a, b) => ovr(PLAYER[b.id]) - ovr(PLAYER[a.id]));
    while (S.squad.length < 22 && kids.length) { const d = kids.shift(); addToSquad(d.id); d.st = 'pro'; up.push(PLAYER[d.id].nome); }
  }
  // ano novo, divisão nova
  S.yr = yr + 1; SEASON.yr = S.yr; SEASON.div = A.includes(CRU) ? 'A' : 'B';
  setLeague(S.divs[SEASON.div]); FIXTURES = buildFixtures();
  S.table = {}; Object.keys(TEAMS).forEach((id) => (S.table[id] = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0, forma: [] }));
  if (typeof fpfNewSeason === 'function') { fpfNewSeason(); fpfApplyCarry(); }
  Object.assign(S, { round: 0, cru: [], lastRound: null, nextComp: 'br', lastDate: null, pre: [], libCardReset: false, cupGames: [] });
  S.squad.forEach((id) => { const ps = S.ps[id] || {}; S.ps[id] = { ...freshPs(), lesao: Math.max(0, (ps.lesao || 0) - 3) }; });
  // o modelo dos clubes guarda metade do que aprendeu no ano anterior
  Object.values(S.upd || {}).forEach((u) => { ['gf', 'ef', 'ga', 'ea'].forEach((k) => { u[k] *= 0.5; }); u.n = Math.round(u.n / 2); });
  // copas
  S.cups = freshCups(); S.lib = freshLib(); if (typeof freshMin === 'function') S.min = freshMin(S.yr);
  if (!q.lib) S.lib.stage = 'fora';
  if (q.sula && !q.lib) {
    const X = S.cups.sula; X.stage = 'playoff'; const opp = sulaDrawOpp('playoff');
    X.ties = [{ a: opp, b: CRU, l1: null, l2: null, w: null, pen: false }];
  }
  S.mk.offers = []; S.mk.offersWindow = -1; S.mk.tries = {};
  if (S.mgr) { S.mgr.ev = null; S.mgr.fired = false; }
  // evolução: a referência "na temporada" passa a ser o começo deste ano
  S.devStart = Object.fromEntries(S.squad.map((id) => [id, ovr(PLAYER[id])]));
  if (typeof youthIntake === 'function') youthIntake(S.yr);
  S.ss = null;
  autoXI(S);
  if (typeof teamRatings === 'function') teamRatings();
  projCache = null; libMC = { key: '', data: null, busy: false, draw: null };
  const divTxt = SEASON.div === 'A' ? 'Série A' : 'Série B';
  pushNews({ tag: 'club', kicker: `Temporada ${S.yr}`, title: `Começa ${S.yr}: o Cruzeiro estreia na ${divTxt}${q.lib ? ' e na Libertadores' : q.sula ? ' e na Sul-Americana' : ''}`,
    dek: `${news.length ? `Deixam o clube: ${news.join(', ')}. ` : ''}${up.length ? `Para completar o elenco, sobem da base: ${listJoin(up)}. ` : ''}${paid ? `As renovações custaram ${fmtM(Math.round(paid * 10) / 10)} em luvas. ` : ''}Sobem para a Série A: ${listJoin(S.divs.A.filter((id) => !(div === 'A' ? own : other).includes(id) || (div === 'B' && own.slice(0, 4).includes(id))).map((id) => club(id).nome))}. A primeira janela de transferências está aberta.`, img: 'cru' });
  save(); renderAll(); if (document.getElementById('seasonDlg')) closeDlg('seasonDlg'); setArea('noticias');
  toast(`Bem-vindo a ${S.yr}! Tabela nova, elenco um ano mais velho.`);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-season],[data-ssdec]'); if (!b) return;
  if (b.dataset.season === 'open') return openSeason();
  if (b.dataset.season === 'start') return newSeason();
  if (b.dataset.ssdec) { const [pid, v] = b.dataset.ssdec.split(':'); S.ss.dec[pid] = v; save(); renderSeason(); const again = document.querySelector(`[data-ssdec="${pid}:${v}"]`); if (again) again.focus(); }
});
