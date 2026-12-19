/* Prancheta Celeste — carreira: o que faz voltar todo dia.
   - Desafio do dia: uma tarefa nova por data, igual para qualquer save. Cumprir em dias seguidos
     forma uma sequência, guardada à parte do save (vale para o jogador, não para o jogo).
   - Metas da diretoria: três ou quatro metas por temporada, ajustadas ao tamanho do elenco e à
     divisão. Cobradas na virada do ano: mexem na confiança, na torcida e no teto de aportes.
   - Histórias da temporada: enredos que duram várias rodadas (jejum do artilheiro, crise,
     embalo, semana de clássico, joia da base), contados em capítulos nas notícias.
   - Sala de troféus e conquistas: os títulos de cada ano e medalhas por feitos. */

const ROT_KEY = 'prancheta-celeste-rotina';
const CDB_ORDER = ['terceira', 'oitavas', 'quartas', 'semi', 'final', 'campeao'];
const CDB_NOME = { terceira: 'terceira fase', oitavas: 'oitavas', quartas: 'quartas de final', semi: 'semifinal', final: 'final', campeao: 'título' };

/* ---------- utilidades ---------- */
const carYmd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const carYesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return carYmd(d); };
function carHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const carWin = (sim) => sim.gc > sim.go;
const carCria = (pid) => (PLAYER[pid] && PLAYER[pid].tipo === 'base') || !!(S.youth && S.youth.list.some((d) => d.id === pid));
const carOpp = (sim) => club(sim.oppId).nome;
function carFirstGoal(sim) { const g = (sim.events || []).filter((e) => e.type === 'golC' || e.type === 'golO').sort((a, b) => a.t - b.t)[0]; return g ? g.type : null; }

/* ================= Desafio do dia ================= */
const DESAFIOS = [
  { id: 'v2', nome: 'Vitória com folga', txt: 'Vença um jogo por dois gols ou mais.', ok: (s) => s.gc - s.go >= 2 },
  { id: 'zero', nome: 'Muralha celeste', txt: 'Termine um jogo sem sofrer gols.', ok: (s) => s.go === 0 },
  { id: 'fora', nome: 'Pontos na estrada', txt: 'Vença um jogo fora de casa.', ok: (s) => carWin(s) && !s.home && !s.neutral },
  { id: 'tres', nome: 'Noite de gols', txt: 'Marque três gols ou mais num jogo.', ok: (s) => s.gc >= 3 },
  { id: 'virada', nome: 'Virada', txt: 'Vença um jogo em que o adversário marcou primeiro.', ok: (s) => carWin(s) && carFirstGoal(s) === 'golO' },
  { id: 'dobra', nome: 'Dobradinha', txt: 'Tenha um jogador com dois gols ou mais na mesma partida.', ok: (s) => Object.values(s.perf || {}).some((p) => p.g >= 2) },
  { id: 'trinca', nome: 'Três seguidas', txt: 'Vença três jogos no dia.', n: 3, ok: (s) => carWin(s) },
  { id: 'nota', nome: 'Craque do jogo', txt: 'Tenha um jogador com nota 8 ou mais.', ok: (s) => (s.ratings || []).some((r) => r.nota >= 8) },
  { id: 'limpo', nome: 'Jogo limpo', txt: 'Vença sem levar cartão vermelho.', ok: (s) => carWin(s) && !Object.values(s.perf || {}).some((p) => p.r) },
];
let rotMem = null; // cópia em memória: vale mesmo se o navegador não deixar gravar
function rotina() {
  let R = rotMem;
  if (!R) { try { R = JSON.parse(localStorage.getItem(ROT_KEY) || 'null'); } catch (e) { R = null; } }
  R = R || { streak: 0, best: 0, last: null, total: 0, day: null };
  const today = carYmd();
  if (!R.day || R.day.date !== today) {
    const d = DESAFIOS[carHash('pc' + today) % DESAFIOS.length];
    R.day = { date: today, id: d.id, prog: 0, done: false };
  }
  if (R.last && R.last !== today && R.last !== carYesterday()) R.streak = 0; // um dia em branco zera a sequência
  rotMem = R; return R;
}
function rotinaSave(R) { try { localStorage.setItem(ROT_KEY, JSON.stringify(R)); } catch (e) { /* sem espaço: a sequência só não fica gravada */ } }
function desafioCheck(sim) {
  const R = rotina(); if (R.day.done) return;
  const d = DESAFIOS.find((x) => x.id === R.day.id); if (!d || !d.ok(sim)) { rotinaSave(R); return; }
  R.day.prog = (R.day.prog || 0) + 1;
  if (R.day.prog < (d.n || 1)) { rotinaSave(R); toast(`Desafio do dia: ${R.day.prog} de ${d.n}.`); return; }
  R.day.done = true; R.streak = R.last === carYesterday() ? R.streak + 1 : 1; R.last = R.day.date; R.best = Math.max(R.best, R.streak); R.total++;
  rotinaSave(R);
  applyFx({ torcida: 2, moral: 1 });
  pushNews({ tag: 'win', kicker: 'Desafio do dia', img: 'cru', title: `Desafio cumprido: ${d.nome}`, dek: `${d.txt} Sequência de ${R.streak} dia${R.streak > 1 ? 's' : ''} seguido${R.streak > 1 ? 's' : ''} (recorde: ${R.best}). A torcida gostou: +2 no humor e +1 no vestiário.` });
  toast(`Desafio do dia cumprido! Sequência de ${R.streak} dia${R.streak > 1 ? 's' : ''}.`);
  [3, 7, 30].forEach((n) => { if (R.streak >= n) conqUnlock(`seq${n}`); });
}

/* ================= Metas da diretoria ================= */
function metasFresh() {
  const yr = S.yr || 2027; const div = (typeof SEASON !== 'undefined' && SEASON.div) || 'A';
  const str = (id) => { const t = TEAMS[id] || {}; return (t.atk || 0) + (t.def || 0) + (t.mid || 0); };
  const rank = Object.keys(TEAMS).sort((a, b) => str(b) - str(a)).indexOf(CRU) + 1 || 6;
  const L = [];
  if (div === 'B') L.push({ id: 'liga', alvo: 4, txt: 'Subir para a Série A (terminar entre os 4 primeiros)' });
  else { const a = Math.max(4, Math.min(12, rank + 3)); L.push({ id: 'liga', alvo: a, txt: a === 1 ? 'Ser campeão brasileiro' : `Terminar o Brasileirão entre os ${a} primeiros` }); }
  const cdbAlvo = rank <= 5 ? 'quartas' : 'oitavas';
  L.push({ id: 'cdb', alvo: cdbAlvo, txt: `Chegar ${cdbAlvo === 'semi' ? 'à semifinal' : cdbAlvo === 'quartas' ? 'às quartas de final' : 'às oitavas'} da Copa do Brasil` });
  if (S.min) L.push({ id: 'min', alvo: 'final', txt: 'Chegar à final do Campeonato Mineiro' });
  L.push({ id: 'fpf', txt: 'Fechar o ano sem estourar o fair play financeiro' });
  if (S.youth && S.youth.list.some((d) => PLAYER[d.id] && S.squad.includes(d.id))) L.push({ id: 'base', alvo: 8, txt: 'Dar 8 jogos ou mais a um jogador formado na base' });
  return { yr, list: L, cdbMax: 'terceira', closed: false };
}
function metas() { if (!S.metas || S.metas.yr !== (S.yr || 2027)) S.metas = metasFresh(); return S.metas; }
function metaStatus(m) {
  const M = metas(); const pos = posOf(CRU); const fim = S.round >= 38;
  if (m.id === 'liga') { const ok = S.round > 0 && pos <= m.alvo; return { ok, fim, txt: S.round ? `Hoje: ${pos}º lugar` : 'A temporada ainda não começou' }; }
  if (m.id === 'cdb') {
    const reached = CDB_ORDER.indexOf(M.cdbMax); const need = CDB_ORDER.indexOf(m.alvo); const out = S.cups.cdb.stage === 'eliminado';
    return { ok: reached >= need, fim: out || reached >= need, txt: `${out ? 'Eliminado na' : 'Hoje na'} ${CDB_NOME[M.cdbMax]}` };
  }
  if (m.id === 'min') { const t = typeof minStageTxt === 'function' ? minStageTxt() : '—'; const ok = t === 'campeão' || t === 'vice' || (S.min && S.min.stage === 'final'); return { ok, fim: ok || t === 'eliminado', txt: `Mineiro: ${t}` }; }
  if (m.id === 'fpf') { const bad = (S.fpf && S.fpf.log || []).some((l) => l.yr === (S.yr || 2027) && !l.ok); return { ok: !bad, fim: bad || fim, txt: bad ? 'Estourou o limite neste ano' : fim ? 'Ano fechado dentro do limite' : 'Dentro do limite até agora' }; }
  if (m.id === 'base') {
    const best = (S.youth.list || []).filter((d) => S.ps[d.id]).map((d) => ({ id: d.id, j: S.ps[d.id].jogos || 0 })).sort((a, b) => b.j - a.j)[0];
    return { ok: !!best && best.j >= m.alvo, fim, txt: best ? `${PLAYER[best.id].nome}: ${best.j} jogo${best.j === 1 ? '' : 's'}` : 'Nenhum garoto no elenco' };
  }
  return { ok: false, fim, txt: '' };
}
function metasTrack() { const M = metas(); const st = S.cups.cdb.stage; if (CDB_ORDER.includes(st) && CDB_ORDER.indexOf(st) > CDB_ORDER.indexOf(M.cdbMax)) M.cdbMax = st; }
// virada do ano: cobra as metas (chamado depois do teto do dono, para somar o bônus)
function metasClose() {
  const M = metas(); if (M.closed) return; M.closed = true;
  const res = M.list.map((m) => ({ m, ok: metaStatus(m).ok })); const hit = res.filter((x) => x.ok).length; const all = hit === res.length;
  const fx = { conf: hit * 5 - (res.length - hit) * 6, torcida: hit * 2 - (res.length - hit) };
  applyFx(fx);
  if (all && S.dono) { S.dono.teto = Math.min(320, S.dono.teto + 25); if (S.dono.log[0]) S.dono.log[0].why.push('+R$ 25 mi pelas metas cumpridas'); conqUnlock('metas'); }
  S.metasHist = (S.metasHist || []).concat([{ yr: M.yr, hit, n: res.length }]);
  pushNews({ tag: all ? 'win' : hit ? 'club' : 'alert', kicker: 'Diretoria', img: 'cru', title: `Diretoria avalia ${M.yr}: ${hit} de ${res.length} metas cumpridas`,
    dek: `${res.map((x) => `${x.ok ? 'Cumprida' : 'Não cumprida'}: ${x.m.txt.toLowerCase()}`).join('. ')}. Confiança ${fx.conf >= 0 ? '+' : ''}${fx.conf}, torcida ${fx.torcida >= 0 ? '+' : ''}${fx.torcida}.${all ? ' Com tudo cumprido, o acionista sobe o teto de aportes em R$ 25 mi.' : ''}` });
}

/* ================= Histórias da temporada ================= */
function storyState() { if (!S.story || S.story.yr !== (S.yr || 2027)) S.story = { yr: S.yr || 2027, on: [], done: [], seq: { w: 0, l: 0, nw: 0 }, cool: {} }; return S.story; }
function storyChapter(st, title, dek, tag = 'club') {
  st.ch.push({ r: S.round, title });
  pushNews({ tag, kicker: `Série · ${st.nome} · capítulo ${st.ch.length}`, img: 'cru', pid: st.pid || undefined, title, dek });
}
function storyStart(kind, nome, extra = {}) { const T = storyState(); const st = { kind, nome, ch: [], r0: S.round, ...extra }; T.on.push(st); return st; }
function storyEnd(st) { const T = storyState(); T.on = T.on.filter((x) => x !== st); T.done.unshift({ kind: st.kind, nome: st.nome, ch: st.ch }); T.cool[st.kind] = S.round; }
const storyHas = (kind) => storyState().on.find((x) => x.kind === kind);
const storyCool = (kind, n = 6) => { const c = storyState().cool[kind]; return c != null && S.round - c < n; };
function storyTick(sim) {
  const T = storyState(); const w = carWin(sim), l = sim.gc < sim.go; const q = T.seq; const opp = carOpp(sim); const nw0 = q.nw;
  q.w = w ? q.w + 1 : 0; q.l = l ? q.l + 1 : 0; q.nw = w ? 0 : q.nw + 1;
  // crise
  let c = storyHas('crise');
  if (!c && q.l >= 3 && !storyCool('crise')) { c = storyStart('crise', 'Crise na Toca'); storyChapter(c, 'Três derrotas seguidas acendem o alerta no Cruzeiro', `A derrota para o ${opp} foi a terceira em sequência. Torcida cobra nas redes e a diretoria marca reunião com a comissão técnica.`, 'alert'); }
  else if (c) {
    if (w) { storyChapter(c, 'Vitória sobre o ' + opp + ' alivia a pressão na Toca', `Depois de ${nw0} jogos sem vencer, o Cruzeiro respira. O vestiário fala em "virada de chave".`, 'win'); applyFx({ moral: 4 }); storyEnd(c); }
    else if (q.nw === 5 && c.ch.length < 3) { storyChapter(c, 'Cinco jogos sem vitória: diretoria faz reunião de emergência', 'A cobrança sobe de tom. Mais um tropeço e mudanças no elenco e na comissão entram em pauta.', 'alert'); applyFx({ conf: -4 }); }
    else if (q.nw >= 8) { storyChapter(c, 'Jejum de vitórias vira o pior momento do ano', 'A sequência ruim entra para a história da temporada. A torcida promete protesto no próximo jogo em casa.', 'alert'); applyFx({ torcida: -4 }); storyEnd(c); }
  }
  // embalo
  let e = storyHas('embalo');
  if (!e && q.w >= 4 && !storyCool('embalo')) { e = storyStart('embalo', 'Cruzeiro embalado', { best: q.w }); storyChapter(e, `Quatro vitórias seguidas: o Cruzeiro engrena`, `O ${opp} foi a vítima mais recente. A comissão técnica pede pés no chão, mas a torcida já faz contas.`, 'win'); }
  else if (e) {
    if (!w) { storyChapter(e, `Série de ${e.best} vitórias termina contra o ${opp}`, `O tropeço encerra a sequência. Fica o recado de que o time sabe vencer em série.`, 'club'); storyEnd(e); }
    else { e.best = q.w; if (q.w === 7) { storyChapter(e, 'Sete vitórias seguidas: maior série do Cruzeiro no ano', 'A sequência já está entre as melhores do futebol brasileiro na temporada. Mineirão deve lotar no próximo jogo em casa.', 'win'); applyFx({ torcida: 3 }); } }
  }
  // jejum do artilheiro: o maior goleador do elenco passa jogos sem marcar
  let j = storyHas('jejum');
  if (j) {
    const p = sim.perf && sim.perf[j.pid];
    if (p && p.g) { storyChapter(j, `${PLAYER[j.pid].nome} desencanta e acaba com o jejum`, `Depois de ${j.n} jogos sem marcar, o atacante volta a balançar a rede, agora contra o ${opp}. "Trabalhei calado", disse.`, 'win'); applyFx({ moral: 2 }); storyEnd(j); }
    else if (p) { j.n++; if (j.n === 7) storyChapter(j, `Sete jogos sem gol: ${PLAYER[j.pid].nome} vira assunto na Toca`, 'Parte da torcida pede o banco; o treinador mantém a confiança em público.'); }
    else if (!inSquad(j.pid)) storyEnd(j);
  } else if (!storyCool('jejum', 8)) {
    const art = topScorer(); const ps = art && S.ps[art];
    if (art && ps.gols >= 3 && inSquad(art)) {
      T.dry = T.dry || {}; const p = sim.perf && sim.perf[art];
      if (p) T.dry[art] = p.g ? 0 : (T.dry[art] || 0) + 1;
      if (T.dry[art] >= 4) { j = storyStart('jejum', 'O jejum do artilheiro', { pid: art, n: T.dry[art] }); T.dry[art] = 0; storyChapter(j, `${PLAYER[art].nome}, artilheiro do time, chega a ${j.n} jogos sem marcar`, `Com ${ps.gols} gols na temporada, ele vive a pior fase do ano. A comissão técnica revê vídeos e muda os treinos de finalização.`); }
    }
  }
  // joia da base: um garoto formado no clube com boas notas
  let b = storyHas('joia');
  const kid = (sim.ratings || []).filter((r) => carCria(r.pid)).sort((x, y) => y.nota - x.nota)[0];
  if (b) {
    const r = (sim.ratings || []).find((x) => x.pid === b.pid);
    if (r && r.nota >= 7) { b.good++; if (b.good === 3) { storyChapter(b, `${PLAYER[b.pid].nome} ganha a vaga e vira titular`, 'Do teste à confiança: o garoto se firma entre os titulares e já atrai olhares de clubes da Europa.', 'win'); storyEnd(b); } }
    else if (S.round - b.r0 > 8) storyEnd(b);
  } else if (kid && kid.nota >= 7.3 && !storyCool('joia', 10) && !(storyState().done.some((d) => d.kind === 'joia' && d.pid === kid.pid))) {
    b = storyStart('joia', 'A joia da Toca', { pid: kid.pid, good: 1 });
    storyChapter(b, `${PLAYER[kid.pid].nome}, cria da base, brilha contra o ${opp}`, `Nota ${kid.nota.toFixed(1)} na partida. A torcida pede mais minutos para o garoto formado na Toca da Raposa.`, 'win');
  }
  // semana de clássico: o próximo jogo é contra o Atlético
  const nx = typeof nextFixture === 'function' ? nextFixture() : null;
  const k = storyHas('classico');
  if (k && sim.oppId === 'CAM') {
    storyChapter(k, w ? 'Clássico é celeste: Cruzeiro vence o Atlético' : l ? 'Atlético leva a melhor no clássico' : 'Clássico termina empatado', `${sim.home ? 'Cruzeiro' : 'Atlético'} ${sim.hg} x ${sim.ag} ${sim.home ? 'Atlético' : 'Cruzeiro'}. ${w ? 'Festa azul em Belo Horizonte e cornetas silenciadas do outro lado.' : l ? 'Semana difícil para o elenco, que ouve a cobrança da torcida.' : 'Ninguém sai satisfeito, e a rivalidade segue acesa para o próximo encontro.'}`, w ? 'win' : l ? 'loss' : 'club');
    applyFx(w ? { torcida: 4, moral: 3 } : l ? { torcida: -4, moral: -2 } : {});
    if (w) conqUnlock('classico');
    storyEnd(k);
  } else if (!k && nx && nx.oppId === 'CAM') {
    const c2 = storyStart('classico', 'Semana de clássico');
    const h2h = S.cru.concat(S.cupGames || []).filter((g) => g.oppId === 'CAM');
    storyChapter(c2, `Semana de clássico: Cruzeiro se prepara para o Atlético`, `${nx.label || 'Próximo jogo'}${nx.home ? ', no Mineirão' : ', na Arena MRV'}. ${h2h.length ? `No ano, ${h2h.filter((g) => g.gc > g.go).length} vitória(s), ${h2h.filter((g) => g.gc === g.go).length} empate(s) e ${h2h.filter((g) => g.gc < g.go).length} derrota(s) contra o rival.` : 'É o primeiro encontro dos rivais na temporada.'} O treinador fecha os treinos.`);
  }
}

/* ================= Sala de troféus e conquistas ================= */
const CONQ = [
  { id: 'v1', nome: 'Primeira vitória', txt: 'Vencer o primeiro jogo.' },
  { id: 'goleada', nome: 'Goleada', txt: 'Vencer por quatro gols de diferença.' },
  { id: 'cinco', nome: 'Em série', txt: 'Vencer cinco jogos seguidos.' },
  { id: 'invicto10', nome: 'Invicto', txt: 'Ficar dez jogos sem perder.' },
  { id: 'muralha', nome: 'Muralha', txt: 'Três jogos seguidos sem sofrer gols.' },
  { id: 'classico', nome: 'Dono de BH', txt: 'Vencer o Atlético num clássico.' },
  { id: 'virada', nome: 'Virada histórica', txt: 'Vencer depois de estar dois gols atrás.' },
  { id: 'art20', nome: 'Matador', txt: 'Ter um jogador com 20 gols na temporada.' },
  { id: 'g4', nome: 'Libertadores à vista', txt: 'Terminar o Brasileirão no G-4.' },
  { id: 'br', nome: 'Campeão brasileiro', txt: 'Ganhar a Série A.' },
  { id: 'lib', nome: 'Glória Eterna', txt: 'Ganhar a Libertadores.' },
  { id: 'cdb', nome: 'Rei de copas', txt: 'Ganhar a Copa do Brasil.' },
  { id: 'min', nome: 'Campeão mineiro', txt: 'Ganhar o Campeonato Mineiro.' },
  { id: 'metas', nome: 'Gestão nota 10', txt: 'Cumprir todas as metas da diretoria num ano.' },
  { id: 'seq3', nome: 'Rotina', txt: 'Cumprir o desafio do dia três dias seguidos.' },
  { id: 'seq7', nome: 'Semana perfeita', txt: 'Cumprir o desafio do dia sete dias seguidos.' },
  { id: 'seq30', nome: 'Torcedor de carteirinha', txt: 'Cumprir o desafio do dia trinta dias seguidos.' },
];
function conqUnlock(id) {
  S.conq = S.conq || {}; if (S.conq[id]) return;
  const c = CONQ.find((x) => x.id === id); if (!c) return;
  S.conq[id] = { yr: S.yr || 2027, r: S.round };
  pushNews({ tag: 'win', kicker: 'Conquista', img: 'cru', title: `Conquista desbloqueada: ${c.nome}`, dek: `${c.txt} Ela fica guardada na sala de troféus, na seção Carreira.` });
  toast(`Conquista desbloqueada: ${c.nome}`);
}
function conqTick(sim) {
  const T = storyState(); const q = T.seq; const w = carWin(sim);
  T.unb = sim.gc >= sim.go ? (T.unb || 0) + 1 : 0; T.cs = sim.go === 0 ? (T.cs || 0) + 1 : 0;
  if (w) conqUnlock('v1');
  if (sim.gc - sim.go >= 4) conqUnlock('goleada');
  if (q.w >= 5) conqUnlock('cinco');
  if (T.unb >= 10) conqUnlock('invicto10');
  if (T.cs >= 3) conqUnlock('muralha');
  if (w) { let d = 0, worst = 0; (sim.events || []).filter((e) => e.type === 'golC' || e.type === 'golO').sort((a, b) => a.t - b.t).forEach((e) => { d += e.type === 'golC' ? 1 : -1; worst = Math.min(worst, d); }); if (worst <= -2) conqUnlock('virada'); }
  if (Object.values(S.ps).some((p) => p.gols >= 20)) conqUnlock('art20');
  if (S.round >= 38 && SEASON.div === 'A') { if (posOf(CRU) <= 4) conqUnlock('g4'); if (posOf(CRU) === 1) conqUnlock('br'); }
  if (S.lib && S.lib.stage === 'campeao') conqUnlock('lib');
  if (S.cups.cdb.champ === CRU) conqUnlock('cdb');
  if (S.min && S.min.champ === CRU) conqUnlock('min');
}
// taças por ano: arquivo das temporadas fechadas e a temporada em andamento
function trophies() {
  const out = [];
  const add = (yr, comp, nome) => out.push({ yr, comp, nome });
  const scan = (h, yr) => {
    if (h.pos === 1 && h.fim !== false) add(yr, h.div === 'B' ? 'serieb' : 'br', h.div === 'B' ? 'Série B' : 'Brasileirão');
    if (h.lib === 'campeão') add(yr, 'lib', 'Libertadores');
    if (h.cdb === 'campeão') add(yr, 'cdb', 'Copa do Brasil');
    if (h.sula === 'campeã' || h.sula === 'campeão') add(yr, 'sula', 'Sul-Americana');
    if (h.min === 'campeão') add(yr, 'min', 'Campeonato Mineiro');
  };
  (S.hist || []).forEach((h) => scan(h, h.yr));
  scan({ pos: S.round >= 38 ? posOf(CRU) : 0, div: SEASON.div, lib: stageTxt('lib'), cdb: stageTxt('cdb'), sula: stageTxt('sula'), min: typeof minStageTxt === 'function' ? minStageTxt() : null }, S.yr || 2027);
  return out;
}

/* ================= Gancho depois de cada jogo do Cruzeiro ================= */
function carreiraAfterMatch(sim) {
  try { metasTrack(); storyTick(sim); conqTick(sim); desafioCheck(sim); } catch (e) { if (typeof console !== 'undefined') console.error('carreira', e); }
}

/* ================= Tela ================= */
const TROF_ICON = { br: '★', serieb: '▲', lib: '◆', cdb: '●', sula: '◇', min: '▣' };
function renderCarreira() {
  const box = document.getElementById('carBody'); if (!box) return;
  const R = rotina(); const d = DESAFIOS.find((x) => x.id === R.day.id); const M = metas();
  const tro = trophies(); const byComp = {}; tro.forEach((t) => { (byComp[t.comp] = byComp[t.comp] || { nome: t.nome, yrs: [] }).yrs.push(t.yr); });
  const conq = S.conq || {}; const got = CONQ.filter((c) => conq[c.id]).length;
  const T = storyState();
  const dias = Array.from({ length: 7 }, (_, i) => i < Math.min(7, R.streak) ? 'is-on' : '');
  box.innerHTML = `
  <div class="car__grid">
    <article class="car__card car__day ${R.day.done ? 'is-done' : ''}">
      <p class="eyebrow">Desafio do dia · ${new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</p>
      <h3>${esc(d.nome)}</h3>
      <p class="car__task">${esc(d.txt)}${d.n && !R.day.done ? ` <b>${R.day.prog || 0} de ${d.n}</b>` : ''}</p>
      <p class="car__state">${R.day.done ? 'Cumprido hoje. Volte amanhã para um desafio novo.' : 'Vale em qualquer jogo do Cruzeiro jogado hoje, ao vivo ou simulado.'}</p>
      <div class="car__streak" aria-label="Sequência de ${R.streak} dias">
        <span class="car__fire">${R.streak}</span><span>dia${R.streak === 1 ? '' : 's'} seguido${R.streak === 1 ? '' : 's'}<small>recorde ${R.best} · ${R.total} cumpridos</small></span>
        <ol class="car__dots">${dias.map((c) => `<li class="${c}"></li>`).join('')}</ol>
      </div>
    </article>
    <article class="car__card">
      <p class="eyebrow">Metas da diretoria · ${M.yr}</p>
      <ul class="car__metas">${M.list.map((m) => { const s = metaStatus(m); const cls = s.ok ? (s.fim ? 'is-ok' : 'is-on') : s.fim ? 'is-bad' : ''; return `<li class="${cls}"><span class="car__mk" aria-hidden="true">${s.ok ? '✓' : s.fim ? '✕' : '…'}</span><div><b>${esc(m.txt)}</b><small>${esc(s.txt)}${s.ok && !s.fim ? ' · no caminho' : ''}</small></div></li>`; }).join('')}</ul>
      <p class="fin__note">Cobradas na virada do ano. Cada meta cumprida dá +5 de confiança e +2 de torcida; cada uma perdida tira 6 e 1. Tudo cumprido sobe em R$ 25 mi o teto de aportes do acionista.</p>
    </article>
  </div>
  <article class="car__card car__stories">
    <p class="eyebrow">Histórias da temporada</p>
    ${T.on.length || T.done.length ? `<ul class="car__st">${T.on.map((s) => `<li class="is-live"><b>${esc(s.nome)}</b><span>Em andamento · ${s.ch.length} capítulo${s.ch.length > 1 ? 's' : ''}</span><em>${esc(s.ch[s.ch.length - 1].title)}</em></li>`).join('')}${T.done.slice(0, 4).map((s) => `<li><b>${esc(s.nome)}</b><span>Encerrada · ${s.ch.length} capítulo${s.ch.length > 1 ? 's' : ''}</span><em>${esc(s.ch[s.ch.length - 1].title)}</em></li>`).join('')}</ul>` : '<p class="fin__note">Nenhuma história ainda. Elas nascem dos jogos: uma sequência de derrotas, um artilheiro em jejum, um garoto da base que brilha, a semana de um clássico. Cada capítulo sai nas notícias.</p>'}
  </article>
  <article class="car__card car__sala">
    <div class="car__salahead"><p class="eyebrow">Sala de troféus</p><span>${tro.length} título${tro.length === 1 ? '' : 's'}</span></div>
    ${tro.length ? `<ul class="car__tacas">${Object.entries(byComp).map(([k, v]) => `<li class="car__taca car__taca--${k}"><i aria-hidden="true">${TROF_ICON[k] || '★'}</i><b>${v.yrs.length}×</b><span>${esc(v.nome)}</span><small>${v.yrs.join(', ')}</small></li>`).join('')}</ul>` : '<p class="fin__note">A estante ainda está vazia. O Campeonato Mineiro é o primeiro título em jogo no ano.</p>'}
    <div class="car__salahead"><p class="eyebrow">Conquistas</p><span>${got} de ${CONQ.length}</span></div>
    <ul class="car__conq">${CONQ.map((c) => { const g = conq[c.id]; return `<li class="${g ? 'is-got' : ''}" title="${esc(c.txt)}"><b>${esc(c.nome)}</b><small>${g ? `${g.yr}${g.r ? `, ${g.r}ª rodada` : ''}` : esc(c.txt)}</small></li>`; }).join('')}</ul>
  </article>`;
}

// a tela de carreira acompanha o resto do jogo
const _carRenderAll = renderAll;
renderAll = function () { _carRenderAll(); renderCarreira(); };
