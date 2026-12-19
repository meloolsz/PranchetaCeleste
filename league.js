/* Prancheta Celeste — elencos reais dos adversários e números do campeonato.
   Elencos: base do Transfermarkt (db.js, consulta em 14/12/2026). Os 11 de cada clube saem dos
   mais fortes por posição no 4-4-2. Clube sem elenco na base segue com os textos genéricos e
   fica fora da artilharia. Os números contam só o Brasileirão (Série A ou B), da rodada em que
   o save passou a registrá-los. */

/* ---------- elencos ---------- */
const OPP_POS = FORMATIONS['4-4-2'].map((s) => s[0]);
const OPP_FILL = [0, 1, 4, 2, 3, 7, 8, 5, 6, 9, 10]; // goleiro, laterais, zaga, pontas, meio, ataque
let ROSTER_IDX = null; const XI_CACHE = {};
function rosterIdx() {
  if (!ROSTER_IDX) {
    ROSTER_IDX = {};
    ALL_PLAYERS.forEach((p) => { if (p.clubeId && /^tm/.test(p.id)) (ROSTER_IDX[p.clubeId] = ROSTER_IDX[p.clubeId] || []).push(p.id); });
  }
  return ROSTER_IDX;
}
// quem o Cruzeiro contratou ou dispensou sai do elenco do antigo clube
function rosterOf(state, id) {
  const gone = (state.mk && state.mk.gone) || {};
  return (rosterIdx()[id] || []).filter((pid) => PLAYER[pid] && !state.squad.includes(pid) && gone[pid] !== true);
}
function oppXI(state, id) {
  if (id === CRU) return null;
  const pool = rosterOf(state, id); if (pool.length < 11) return null;
  const key = `${id}|${pool.join(',')}`; if (XI_CACHE[key] !== undefined) return XI_CACHE[key];
  const fit = pool.filter((pid) => !PLAYER[pid].lesionado); const src = fit.length >= 11 ? fit : pool;
  const used = new Set(); const xi = OPP_POS.map(() => null);
  OPP_FILL.forEach((i) => {
    const pos = OPP_POS[i]; let best = null, bv = -1;
    src.forEach((pid) => { if (used.has(pid)) return; const v = ovrAt(PLAYER[pid], pos); if (v > bv) { bv = v; best = pid; } });
    if (best && bv > 30) { used.add(best); xi[i] = { pid: best, pos }; }
  });
  return (XI_CACHE[key] = xi.every(Boolean) ? xi : null);
}
// reservas do adversário: quem não está entre os 11 e não está lesionado, para as substituições
function oppBench(state, id, xi) {
  const used = new Set(xi.map((x) => x.pid));
  return rosterOf(state, id).filter((pid) => !used.has(pid) && !PLAYER[pid].lesionado);
}
const clubOfPid = (pid) => (S.squad.includes(pid) ? CRU : (S.lg && S.lg.c[pid]) || PLAYER[pid].clubeId || CRU);

/* ---------- números do campeonato ---------- */
// p[pid] = [gols, assistências, jogos, soma das notas x10, vezes na seleção da rodada]
function lgState() {
  if (!S.lg || S.lg.yr !== S.yr || S.lg.div !== SEASON.div) S.lg = { yr: S.yr, div: SEASON.div, from: S.round, p: {}, c: {}, sel: null, top: null };
  return S.lg;
}
// gols e notas de um jogo que não é do Cruzeiro, sorteados com o elenco real
function sideDetail(id, gf, ga) {
  const xi = oppXI(S, id); if (!xi) return [];
  const pf = Object.fromEntries(xi.map((x) => [x.pid, { g: 0, a: 0, sv: 0 }]));
  const field = xi.filter((x) => x.pos !== 'GOL');
  for (let i = 0; i < gf; i++) {
    if (rand() < 0.2) continue; // gol de quem entrou no segundo tempo ou gol contra: fora das listas
    const sc = weightedPick(field, (x) => (OPP_SHOOT_W[x.pos] || 0.3) * (PLAYER[x.pid].attrs[1] + 10)); pf[sc.pid].g++;
    if (rand() < 0.7) { const as = weightedPick(xi.filter((x) => x.pid !== sc.pid), (x) => (ASSIST_W[x.pos] || 0.5) * PLAYER[x.pid].attrs[2]); pf[as.pid].a++; }
  }
  pf[xi[0].pid].sv = Math.floor(rand() * 4);
  const res = gf > ga ? 1 : gf === ga ? 0 : -1;
  return xi.map((x) => ({ pid: x.pid, pos: x.pos, club: id, g: pf[x.pid].g, a: pf[x.pid].a, nota: matchNota(x.pos, res, pf[x.pid], ga, PLAYER[x.pid]) }));
}
// chamado em commitMatch, só no Brasileirão
function leagueRecord(sim, results, round) {
  const L = lgState(); const all = [];
  sim.ratings.forEach((r) => { const pf = sim.perf[r.pid] || {}; all.push({ pid: r.pid, pos: r.pos, club: CRU, g: pf.g || 0, a: pf.a || 0, nota: r.nota, sub: r.sub }); });
  if (sim.ratingsO && sim.ratingsO.length) {
    const g = {}, a = {}; sim.events.forEach((e) => { if (e.type === 'golO') { if (e.op) g[e.op] = (g[e.op] || 0) + 1; if (e.oa) a[e.oa] = (a[e.oa] || 0) + 1; } });
    sim.ratingsO.forEach((r) => all.push({ pid: r.pid, pos: r.pos, club: sim.oppId, g: g[r.pid] || 0, a: a[r.pid] || 0, nota: r.nota }));
  }
  results.forEach((m) => { if (m.h === CRU || m.a === CRU) return; all.push(...sideDetail(m.h, m.hg, m.ag), ...sideDetail(m.a, m.ag, m.hg)); });
  all.forEach((r) => {
    const v = L.p[r.pid] || (L.p[r.pid] = [0, 0, 0, 0, 0]);
    v[0] += r.g; v[1] += r.a; v[2]++; v[3] += Math.round(r.nota * 10); L.c[r.pid] = r.club;
  });
  // seleção da rodada no 4-3-3, com quem começou jogando
  const pool = all.filter((r) => !r.sub).sort((x, y) => y.nota - x.nota || y.g - x.g);
  const used = new Set(); const take = (test, n) => pool.filter((r) => test(r.pos) && !used.has(r.pid)).slice(0, n).map((r) => (used.add(r.pid), r));
  const xi = [...take((p) => p === 'GOL', 1), ...take((p) => p === 'LD', 1), ...take((p) => p === 'ZAG', 2), ...take((p) => p === 'LE', 1),
    ...take((p) => p === 'VOL' || p === 'MEI', 3), ...take((p) => ['PE', 'PD', 'ATA'].includes(p), 3)];
  xi.forEach((r) => { L.p[r.pid][4]++; });
  const craque = pool[0];
  L.sel = { round, xi: xi.map(({ pid, pos, club, nota, g, a }) => ({ pid, pos, club, nota, g, a })), craque: craque ? craque.pid : null };
  // craque do jogo do Cruzeiro, dos dois lados
  const game = all.filter((r) => r.club === CRU || r.club === sim.oppId).sort((x, y) => y.nota - x.nota)[0];
  sim.craque = game ? { pid: game.pid, club: game.club, nota: game.nota } : null;
}
function matchCraque(sim) {
  if (sim.craque) return sim.craque;
  const all = sim.ratings.map((r) => ({ ...r, club: CRU })).concat((sim.ratingsO || []).map((r) => ({ ...r, club: sim.oppId })));
  const b = all.sort((x, y) => y.nota - x.nota)[0];
  return b ? { pid: b.pid, club: b.club, nota: b.nota } : null;
}
function leagueRank(kind, n = 10) {
  const L = S.lg; if (!L) return [];
  const min = Math.max(3, Math.floor((S.round - (L.from || 0)) * 0.4));
  return Object.entries(L.p).map(([pid, v]) => ({ pid, g: v[0], a: v[1], j: v[2], m: v[2] ? v[3] / v[2] / 10 : 0, sel: v[4] }))
    .filter((r) => PLAYER[r.pid] && (kind === 'm' ? r.j >= min : kind === 'sel' ? r.sel > 0 : r[kind] > 0))
    .sort((x, y) => y[kind] - x[kind] || (kind === 'g' ? y.a - x.a : kind === 'a' ? y.g - x.g : y.j - x.j) || x.j - y.j)
    .slice(0, n);
}
// fim de temporada: o artilheiro do campeonato vai para o arquivo
function leagueArchive() {
  const top = leagueRank('g', 1)[0]; const h = S.hist && S.hist[S.hist.length - 1];
  if (h && top) { h.artLiga = top.pid; h.artLigaG = top.g; h.artLigaC = clubOfPid(top.pid); }
  if (h) { // também o garçom e a melhor média do campeonato
    const as = leagueRank('a', 1)[0], md = leagueRank('m', 1)[0];
    if (as) h.astLiga = [as.pid, as.a, clubOfPid(as.pid)];
    if (md) h.medLiga = [md.pid, Math.round(md.m * 100) / 100, clubOfPid(md.pid)];
  }
  S.lg = null;
}
function leagueLine(pid) {
  const v = S.lg && S.lg.p[pid]; if (!v) return '';
  return `No ${SEASON.div === 'B' ? 'Série B' : 'Brasileirão'} ${S.yr}: ${v[2]} jogo${v[2] > 1 ? 's' : ''}, ${v[0]} gol${v[0] === 1 ? '' : 's'}, ${v[1]} assistência${v[1] === 1 ? '' : 's'}, média ${(v[3] / v[2] / 10).toFixed(1)}`;
}

/* ---------- tela ---------- */
// nome curto para o campinho: inteiro se couber; senão o sobrenome, a não ser que seja comum demais
const COMMON_LAST = ['Silva', 'Santos', 'Souza', 'Sousa', 'Júnior', 'Junior', 'Filho', 'Neto', 'Oliveira', 'Pereira', 'Costa', 'Paulo', 'Lima'];
function shortName(n) {
  if (n.length <= 12) return n;
  const w = n.split(' '); const last = w[w.length - 1];
  return COMMON_LAST.includes(last) ? w[0] : last;
}
let lgTab = 'g';
const LG_TABS = [['g', 'Artilharia', 'Gols'], ['a', 'Assistências', 'Assist.'], ['m', 'Melhores médias', 'Média'], ['sel', 'Seleção da rodada', 'Vezes']];
function lgClub(id) { return `${crest(id, 'sm')}<span class="lg__club">${esc(club(id).nome)}</span>`; }
function renderLeagueStats() {
  const box = document.getElementById('lgBody'); if (!box) return;
  const L = S.lg; const comp = SEASON.div === 'B' ? 'Série B' : 'Brasileirão';
  document.getElementById('lgTitle').textContent = `Números do ${comp} ${S.yr}`;
  const note = [];
  if (L && L.from > 0) note.push(`Contados a partir da ${L.from + 1}ª rodada, quando o save começou a registrar.`);
  if (Object.keys(TEAMS).some((id) => id !== CRU && !oppXI(S, id))) note.push('Clubes sem elenco na base ficam fora das listas.');
  if (!L || !Object.keys(L.p).length) {
    box.innerHTML = `<p class="lg__empty">A artilharia, as assistências e a seleção da rodada aparecem depois da próxima rodada do ${comp}.</p>${archiveHtml()}`;
    return;
  }
  const tab = LG_TABS.find((t) => t[0] === lgTab) || LG_TABS[0];
  const rows = leagueRank(tab[0], 10);
  const val = (r) => (tab[0] === 'm' ? r.m.toFixed(2) : r[tab[0]]);
  const list = rows.length ? rows.map((r, i) => {
    const p = PLAYER[r.pid]; const c = clubOfPid(r.pid);
    return `<li class="${c === CRU ? 'is-cru' : ''}"><span class="lg__n">${i + 1}</span>${avatar(p, 'sm')}<button type="button" class="lg__who" data-ficha="${r.pid}"><b>${esc(p.nome)}</b><small>${lgClub(c)} · ${r.j} jogo${r.j > 1 ? 's' : ''}</small></button><span class="lg__v">${val(r)}</span></li>`;
  }).join('') : `<li class="lg__none">Ainda não há jogadores com jogos suficientes.</li>`;
  const sel = L.sel; const S1 = sel ? sel.xi : [];
  const line = (test) => S1.filter((r) => test(r.pos));
  const row = (arr) => `<div class="lg__row">${arr.map((r) => { const p = PLAYER[r.pid]; return `<button type="button" class="lg__dot${r.pid === sel.craque ? ' is-star' : ''}${r.club === CRU ? ' is-cru' : ''}" data-ficha="${r.pid}" aria-label="${esc(p.nome)}, ${esc(club(r.club).nome)}, nota ${r.nota.toFixed(1)}"><span class="lg__ava">${avatar(p, 'sm')}${crest(r.club, 'sm')}</span><b>${esc(shortName(p.nome))}</b><small>${r.nota.toFixed(1)}</small></button>`; }).join('')}</div>`;
  const craque = sel && sel.craque && PLAYER[sel.craque] ? S1.find((r) => r.pid === sel.craque) || null : null;
  const cq = sel && sel.craque && PLAYER[sel.craque] ? (() => { const r = craque || { pid: sel.craque, club: clubOfPid(sel.craque), nota: 0 }; return `<p class="lg__craque"><span class="lg__ck">Craque da rodada</span><b>${esc(PLAYER[r.pid].nome)}</b>${lgClub(r.club)}${r.nota ? `<span class="lg__nt">nota ${r.nota.toFixed(1)}</span>` : ''}</p>`; })() : '';
  box.innerHTML = `
    <div class="lg__rank">
      <div class="lg__tabs" role="tablist" aria-label="Rankings">${LG_TABS.map((t) => `<button type="button" role="tab" aria-selected="${t[0] === tab[0]}" data-lgtab="${t[0]}">${t[1]}</button>`).join('')}</div>
      <div class="lg__head"><span>Jogador</span><span>${tab[2]}</span></div>
      <ol class="lg__list">${list}</ol>
    </div>
    <div class="lg__sel">
      <h3>Seleção da ${sel ? sel.round + 1 : ''}ª rodada</h3>
      ${sel ? `<div class="lg__pitch" aria-label="Seleção da rodada no 4-3-3">${row(line((p) => ['PE', 'PD', 'ATA'].includes(p)))}${row(line((p) => p === 'VOL' || p === 'MEI'))}${row(['LE', 'ZAG', 'LD'].flatMap((ps) => line((p) => p === ps)))}${row(line((p) => p === 'GOL'))}</div>${cq}` : ''}
    </div>
    ${note.length ? `<p class="fine lg__note">${note.join(' ')}</p>` : ''}${archiveHtml()}`;
}
// arquivo: uma linha por temporada encerrada, da mais recente para a mais antiga
const ordinal = (n) => `${n}º`;
function archiveHtml() {
  const H = (S.hist || []).slice().reverse(); if (!H.length) return '';
  const who = (pid, n, c, unit) => (pid && PLAYER[pid] ? `<button type="button" class="lg__who lg__who--arq" data-ficha="${pid}"><b>${esc(PLAYER[pid].nome)}</b><small>${c ? `${esc(club(c).nome)} · ` : ''}${n} ${unit}</small></button>` : '<span class="lg__dash">—</span>');
  const played = (v) => v && !/não disputou/i.test(v);
  const cup = (h) => [played(h.min) && `Mineiro: ${h.min}`, played(h.cdb) && `Copa do Brasil: ${h.cdb}`, played(h.lib) && `Libertadores: ${h.lib}`, played(h.sula) && `Sul-Americana: ${h.sula}`].filter(Boolean).join('<br>');
  return `<section class="lg__arq" aria-labelledby="lgArqT">
    <h3 id="lgArqT">Arquivo das temporadas</h3>
    <div class="lg__arqwrap"><table class="lg__arqt">
      <thead><tr><th scope="col">Ano</th><th scope="col">Cruzeiro</th><th scope="col">Artilheiro do Cruzeiro</th><th scope="col">Artilheiro do campeonato</th><th scope="col">Garçom</th><th scope="col">Melhor média</th></tr></thead>
      <tbody>${H.map((h) => `<tr>
        <th scope="row">${h.yr}<small>${h.div === 'B' ? 'Série B' : 'Série A'}</small></th>
        <td><b class="lg__pos${h.pos === 1 ? ' is-champ' : h.pos >= 17 ? ' is-down' : ''}">${ordinal(h.pos)}</b> · ${h.pts} pts<small>${h.v}V ${h.e}E ${h.d}D · ${h.gp} gols pró${cup(h) ? `<br>${cup(h)}` : ''}</small></td>
        <td>${who(h.art, h.artG, null, h.artG === 1 ? 'gol' : 'gols')}</td>
        <td>${who(h.artLiga, h.artLigaG, h.artLigaC, h.artLigaG === 1 ? 'gol' : 'gols')}</td>
        <td>${h.astLiga ? who(h.astLiga[0], h.astLiga[1], h.astLiga[2], h.astLiga[1] === 1 ? 'assistência' : 'assistências') : '<span class="lg__dash">—</span>'}</td>
        <td>${h.medLiga ? who(h.medLiga[0], h.medLiga[1].toFixed(2).replace('.', ','), h.medLiga[2], 'de média') : '<span class="lg__dash">—</span>'}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  </section>`;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-lgtab]'); if (t) { lgTab = t.dataset.lgtab; renderLeagueStats(); const b = document.querySelector(`[data-lgtab="${lgTab}"]`); if (b) b.focus(); return; }
  const f = e.target.closest('#lgBody [data-ficha]'); if (f) showFicha(f.dataset.ficha);
});
