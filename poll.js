/* Prancheta Celeste — enquete da semana.
   Entre um jogo e outro, o portal faz duas perguntas à torcida: o palpite para o próximo jogo
   (conferido depois do apito) e uma pergunta de opinião sobre o momento do time.
   O resultado parcial é simulado a partir do contexto (forma, tabela, notas do último jogo); o seu
   voto entra na conta. Seus palpites certos ficam no save. */

function pollKey() { return `${S.yr}-${cruMatches()}`; }
function pollRng(key) { let h = 2166136261; for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); } let x = h >>> 0 || 7; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

// opinião: perguntas que dependem do momento; w() devolve o peso de cada opção na torcida simulada
function lastMatchNews() { return (S.news || []).find((n) => n.match && n.ratings); }
const POLL_Q = [
  { id: 'craque', when: () => { const n = lastMatchNews(); return n && n.ratings.length >= 3; },
    q: () => 'Quem foi o melhor do Cruzeiro no último jogo?',
    opts: () => lastMatchNews().ratings.filter((r) => !r.sub).slice().sort((a, b) => b.nota - a.nota).slice(0, 3).map((r) => ({ t: PLAYER[r.pid].nome, w: Math.pow(r.nota - 4, 2.2) })) },
  { id: 'objetivo', when: () => S.round >= 4 && S.round <= 34,
    q: () => `Qual é o objetivo realista do Cruzeiro no ${typeof leagueName === 'function' ? leagueName() : 'Brasileirão'}?`,
    opts: () => { const p = posOf(CRU); return [
      { t: 'Brigar pelo título', w: p <= 2 ? 5 : p <= 5 ? 2 : 0.5 },
      { t: 'Vaga direta na Libertadores', w: p <= 6 ? 4 : 2 },
      { t: 'Vaga na Sul-Americana', w: p >= 6 && p <= 12 ? 4 : 1 },
      { t: 'Fugir do rebaixamento', w: p >= 14 ? 5 : 0.4 },
    ]; } },
  { id: 'tecnico', when: () => S.round >= 3,
    q: () => `Você aprova o trabalho de ${typeof coachNow === 'function' && !(S.mgr && S.mgr.role === 'tecnico') ? coachNow().nome : 'o técnico'}?`,
    opts: () => { const t = S.mgr && S.mgr.torcida != null ? S.mgr.torcida : 60; const f = recentForm(); return [
      { t: 'Aprovo', w: 1 + t / 30 + f * 2 }, { t: 'Aprovo com ressalvas', w: 2.5 }, { t: 'Desaprovo', w: 1 + (100 - t) / 30 + (1 - f) * 2 },
    ]; } },
  { id: 'setor', when: () => S.round >= 2,
    q: () => 'Qual setor mais precisa de reforço?',
    opts: () => [{ t: 'Defesa', w: 1 + gcAvg() * 1.6 }, { t: 'Meio-campo', w: 1.6 }, { t: 'Ataque', w: 1 + Math.max(0, 1.6 - gpAvg()) * 1.8 }, { t: 'Goleiro', w: 0.5 }] },
  { id: 'base', when: () => true,
    q: () => 'O Cruzeiro deveria dar mais chances aos garotos da Toca II?',
    opts: () => [{ t: 'Sim, mais minutos para a base', w: 3 }, { t: 'Só em jogos de copa', w: 2 }, { t: 'Não, a hora é de resultado', w: 1.6 }] },
];
function recentForm() { const g = S.cru.slice(-5); if (!g.length) return 0.5; return g.reduce((s, x) => s + (x.gc > x.go ? 1 : x.gc === x.go ? 0.4 : 0), 0) / g.length; }
function gcAvg() { const g = S.cru.slice(-6); return g.length ? g.reduce((s, x) => s + x.go, 0) / g.length : 1; }
function gpAvg() { const g = S.cru.slice(-6); return g.length ? g.reduce((s, x) => s + x.gc, 0) / g.length : 1.3; }

// distribui N votos simulados pelos pesos; o arredondamento não muda o total
function spread(ws, n, r) {
  const jit = ws.map((w) => Math.max(0.05, w) * (0.8 + r() * 0.4)); const s = jit.reduce((a, b) => a + b, 0);
  const v = jit.map((w) => Math.floor((w / s) * n)); v[0] += n - v.reduce((a, b) => a + b, 0); return v;
}
function pollBuild() {
  const key = pollKey(); const r = pollRng(key); const nx = nextFixture();
  const P = { key, a: S.cru.length, c: (S.cupGames || []).length, pred: null, op: null };
  if (nx && nx.oppId) {
    const opp = club(nx.oppId); const ours = (nx.home ? 0.15 : -0.1) + (recentForm() - 0.5); // casa e fase recente puxam o otimismo
    const base = [1.6 + ours * 2, 1, 1.2 - ours * 1.6];
    P.pred = { oppId: nx.oppId, home: nx.home, comp: nx.comp, label: nx.label, opts: ['Vitória do Cruzeiro', 'Empate', `Vitória do ${opp.nome}`], v: spread(base, 2000 + Math.floor(r() * 9000), r), my: null };
  }
  const fit = POLL_Q.filter((q) => { try { return q.when(); } catch (e) { return false; } });
  const prevId = S.poll && S.poll.op && S.poll.op.id; const pool = fit.filter((q) => q.id !== prevId);
  const q = (pool.length ? pool : fit)[Math.floor(r() * (pool.length || fit.length))];
  if (q) { const o = q.opts(); P.op = { id: q.id, q: q.q(), opts: o.map((x) => x.t), v: spread(o.map((x) => x.w), 1500 + Math.floor(r() * 7000), r), my: null }; }
  return P;
}
// confere o palpite do jogo que acabou de ser disputado
function pollResolve(old) {
  if (!old || !old.pred || old.pred.my == null) return null;
  const g = S.cru.length > old.a ? S.cru[old.a] : (S.cupGames || [])[old.c]; if (!g || g.oppId !== old.pred.oppId) return null;
  const real = g.gc > g.go || (g.pens && g.pens.win) ? 0 : g.gc === g.go && !g.pens ? 1 : 2;
  const hit = real === old.pred.my;
  S.pollHist = S.pollHist || { hits: 0, n: 0 }; S.pollHist.n++; if (hit) S.pollHist.hits++;
  return { hit, txt: `${g.home ? 'Cruzeiro' : club(g.oppId).nome} ${g.hg} x ${g.ag} ${g.home ? club(g.oppId).nome : 'Cruzeiro'}`, my: old.pred.opts[old.pred.my] };
}
function pollEnsure() {
  if (S.poll && S.poll.key === pollKey()) return S.poll;
  const res = pollResolve(S.poll);
  S.poll = pollBuild(); S.poll.last = res;
  return S.poll;
}

/* ---------- tela ---------- */
function pollBlock(kind, Q, title) {
  const tot = Q.v.reduce((a, b) => a + b, 0) + (Q.my != null ? 1 : 0);
  const voted = Q.my != null;
  return `<div class="poll__q" data-kind="${kind}">
    <p class="poll__k">${title}</p>
    <h3 class="poll__t">${esc(Q.q || '')}</h3>
    <div class="poll__opts" role="group" aria-label="${esc(Q.q || title)}">${Q.opts.map((t, i) => {
      const v = Q.v[i] + (Q.my === i ? 1 : 0); const pc = Math.round((v / tot) * 100);
      return voted
        ? `<div class="poll__res${Q.my === i ? ' is-mine' : ''}"><span class="poll__bar" style="--w:${pc}%"></span><span class="poll__lbl">${esc(t)}${Q.my === i ? ' <small>seu voto</small>' : ''}</span><b>${pc}%</b></div>`
        : `<button type="button" class="poll__opt" data-poll="${kind}" data-i="${i}">${esc(t)}</button>`;
    }).join('')}</div>
    <p class="poll__n">${voted ? `${tot.toLocaleString('pt-BR')} votos` : 'Vote para ver o resultado parcial'}</p>
  </div>`;
}
function renderPoll() {
  const box = document.getElementById('poll'); if (!box) return;
  if (S.round >= 38 && !nextFixture()) { box.innerHTML = ''; return; }
  const P = pollEnsure(); const H = S.pollHist;
  const last = P.last ? `<p class="poll__last ${P.last.hit ? 'is-hit' : 'is-miss'}">${P.last.hit ? 'Você acertou o palpite' : 'Você errou o palpite'}: ${esc(P.last.txt)} (seu palpite: ${esc(P.last.my)}).</p>` : '';
  const blocks = [];
  if (P.pred) blocks.push(pollBlock('pred', { ...P.pred, q: `${P.pred.home ? 'Cruzeiro x ' + club(P.pred.oppId).nome : club(P.pred.oppId).nome + ' x Cruzeiro'}: qual é o seu palpite?` }, `Palpite · ${esc(P.pred.label || '')}`));
  if (P.op) blocks.push(pollBlock('op', P.op, 'Enquete da semana'));
  box.innerHTML = `<section class="poll" aria-labelledby="pollTitle">
    <header class="poll__head"><h2 id="pollTitle">A torcida responde</h2>${H && H.n ? `<span class="poll__score">Palpites certos: <b>${H.hits} de ${H.n}</b></span>` : ''}</header>
    ${last}<div class="poll__grid">${blocks.join('')}</div>
    <p class="fine poll__fine">Os votos dos outros torcedores são simulados pelo jogo.</p>
  </section>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-poll]'); if (!b || !S.poll) return;
  const Q = b.dataset.poll === 'pred' ? S.poll.pred : S.poll.op; if (!Q || Q.my != null) return;
  Q.my = +b.dataset.i; save(); renderPoll();
  const g = document.querySelector(`.poll__q[data-kind="${b.dataset.poll}"] .poll__opts`); if (g) { g.tabIndex = -1; g.focus({ preventScroll: true }); } // o foco não se perde quando os botões viram barras
});
