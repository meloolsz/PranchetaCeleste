/* Prancheta Celeste — teste automático de temporadas.
   Só roda com ?teste na URL (ex.: ?teste=3&semente=7). Começa um jogo novo, simula temporadas
   inteiras com escalação automática e confere regras a cada rodada: tabela fechando, pontos e saldo
   batendo com os jogos, elenco válido, dinheiro sem NaN, notícias bem formadas. O save do jogador
   nunca é tocado: neste modo nada é gravado no navegador.
   Pelo terminal: node testes/rodar.js (abre o Chrome sem janela e imprime o relatório). */
const TESTE = /[?&]teste\b/.test(location.search);
if (TESTE) {
  const q = new URLSearchParams(location.search);
  // nada de gravar: o save do jogador continua como está
  const blockW = Storage.prototype.setItem, blockR = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { if (this === localStorage && /^prancheta/.test(k)) return; return blockW.call(this, k, v); };
  Storage.prototype.removeItem = function (k) { if (this === localStorage && /^prancheta/.test(k)) return; return blockR.call(this, k); };
  // sorteio com semente, para repetir um resultado que falhou
  let seed = (Number(q.get('semente')) || 1) >>> 0 || 1;
  Math.random = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  window.__teste = { status: 'rodando', seasons: Math.max(1, Number(q.get('teste')) || 2), semente: Number(q.get('semente')) || 1 };
}
async function runTeste() {
  await PCDB.ready; for (let i = 0; i < 100 && !window.__pcBooted; i++) await new Promise((r) => setTimeout(r, 50)); // espera o jogo abrir
  const R = window.__teste; const fails = []; const t0 = performance.now(); const errs = [];
  window.addEventListener('error', (e) => errs.push(e.message));
  const fail = (msg) => { if (fails.length < 60) fails.push(`${S.yr} r${S.round}: ${msg}`); };
  window.save = () => {}; window.toast = () => {}; window.goTo = () => {}; window.openFixDlg = () => {};
  ['openMgrEvent', 'openPress', 'openLive'].forEach((f) => { if (typeof window[f] === 'function') window[f] = () => {}; });
  if (typeof seasonReset === 'function') seasonReset();
  S = freshState(); libMC = { key: '', data: null, busy: false, draw: null };
  if (typeof seasonBoot === 'function') seasonBoot();
  if (typeof devSync === 'function') devSync();
  const seasons = []; let games = 0, guard = 0;
  const check = () => {
    const T = Object.entries(S.table).filter(([id]) => standings().some((r) => r.id === id));
    let gp = 0, gc = 0;
    T.forEach(([id, t]) => {
      if (t.j !== t.v + t.e + t.d) fail(`${id}: jogos ${t.j} ≠ V+E+D`);
      if (t.pts !== 3 * t.v + t.e + (t.adj || 0)) fail(`${id}: pontos ${t.pts} ≠ 3V+E`);
      if ([t.gp, t.gc, t.pts].some((x) => !Number.isFinite(x) || x < 0)) fail(`${id}: número inválido na tabela`);
      gp += t.gp; gc += t.gc;
    });
    if (gp !== gc) fail(`gols marcados (${gp}) ≠ sofridos (${gc}) no campeonato`);
    const js = T.map(([, t]) => t.j); if (Math.max(...js) - Math.min(...js) > 1) fail(`times com jogos desiguais: ${Math.min(...js)} a ${Math.max(...js)}`);
    const pos = posOf(CRU); if (!(pos >= 1 && pos <= T.length)) fail(`posição do Cruzeiro inválida: ${pos}`);
    if (!Number.isFinite(S.fin.caixa)) fail('caixa virou NaN');
    if (Object.values(S.fin.divida || {}).some((x) => !Number.isFinite(x))) fail('dívida virou NaN');
    if (new Set(S.squad).size !== S.squad.length) fail('jogador repetido no elenco');
    S.squad.forEach((id) => { if (!PLAYER[id]) fail(`jogador sem cadastro: ${id}`); else if (!S.ps[id]) fail(`jogador sem estatística: ${id}`); });
    const xi = S.lineup.filter(Boolean); if (new Set(xi).size !== xi.length) fail('jogador escalado duas vezes');
    xi.forEach((id) => { if (!S.squad.includes(id)) fail(`escalado fora do elenco: ${id}`); });
    S.squad.forEach((id) => { const p = S.ps[id]; if (p && (p.energia < 0 || p.energia > 100 || !Number.isFinite(p.energia))) fail(`energia fora de 0–100: ${id} ${p.energia}`); });
    (S.news || []).slice(0, 6).forEach((n) => { if (!n.title || /undefined|NaN|null/.test(`${n.title} ${n.dek || ''} ${n.kicker || ''}`)) fail(`notícia malformada: ${String(n.title).slice(0, 70)}`); });
    if (S.news.length > (typeof NEWS_MAX === 'number' ? NEWS_MAX : 200)) fail(`notícias acima do limite: ${S.news.length}`);
  };
  for (let s = 0; s < R.seasons; s++) {
    const yr = S.yr || 2027;
    while (nextFixture() && guard++ < 400) {
      syncComp(nextFixture()); autoFix(S); S.mgr.ev = null; // como o jogo faz ao montar a tela: competição certa antes de escalar if (S.mgr.fired) S.mgr.fired = false; if (S.press) S.press.done = true;
      const before = S.round + (S.cupGames || []).length;
      try { playRound(); } catch (e) { fail(`erro ao jogar: ${e.message}`); break; }
      if (S.round + (S.cupGames || []).length === before) { fail('rodada não andou (jogo travado)'); break; }
      games++; check();
      if (games % 10 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    const t = S.table[CRU]; const ss = typeof seasonSummary === 'function' ? seasonSummary() : null;
    const top = typeof leagueRank === 'function' ? leagueRank('g', 1)[0] : null;
    seasons.push({ ano: yr, div: SEASON.div, pos: posOf(CRU), pts: t.pts, v: t.v, e: t.e, d: t.d, gp: t.gp, gc: t.gc, caixa: Math.round(S.fin.caixa * 10) / 10, artilheiro: top ? `${PLAYER[top.pid] ? PLAYER[top.pid].nome : top.pid} ${top.g}` : '—', copas: (S.cupGames || []).length });
    if (!ss) fail('resumo da temporada vazio');
    if (S.round !== 38) fail(`temporada parou na rodada ${S.round}`);
    if (s < R.seasons - 1) { try { newSeason(); } catch (e) { fail(`erro na virada de temporada: ${e.message}`); break; } if (S.round !== 0) fail('nova temporada não começou na rodada 0'); }
  }
  errs.forEach((m) => fail(`erro de página: ${m}`));
  Object.assign(R, { status: fails.length ? 'falhou' : 'ok', jogos: games, segundos: +((performance.now() - t0) / 1000).toFixed(1), temporadas: seasons, falhas: fails });
  const pre = document.createElement('pre'); pre.id = 'testeReport'; pre.textContent = JSON.stringify(R, null, 2);
  pre.style.cssText = `position:fixed;inset:12px;z-index:99999;overflow:auto;margin:0;padding:20px;border-radius:12px;font:13px/1.5 ui-monospace,monospace;background:${fails.length ? '#3B0D10' : '#0B2A17'};color:#fff;white-space:pre-wrap`;
  document.body.appendChild(pre); document.title = `teste ${R.status}`;
}
if (TESTE) window.addEventListener('load', () => setTimeout(runTeste, 300));
