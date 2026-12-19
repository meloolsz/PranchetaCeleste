/* Prancheta Celeste — página da matéria.
   Qualquer notícia abre em leitura cheia: título, linha fina, texto, notas, fontes, comentários da
   torcida e "Leia também". Os comentários são simulados (e a página diz isso): nascem do id da
   matéria, então são sempre os mesmos para a mesma notícia. Os seus comentários e curtidas ficam no save. */

const ARTICLES = {}; // id -> notícia, preenchido a cada vez que um card é desenhado
function articleId(n) {
  if (n.id) return n.id;
  let h = 0; const s = `${n.kicker}|${n.title}`; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (n.id = `x${(h >>> 0).toString(36)}`);
}
function registerArticle(n) { const id = articleId(n); ARTICLES[id] = n; return id; }

/* ---------- comentários simulados ---------- */
const FANS = [
  ['Rafael', 'BH'], ['Fernanda', 'Contagem'], ['Seu Geraldo', 'Divinópolis'], ['Thiago', 'Betim'], ['Júlia', 'Juiz de Fora'],
  ['Marcão', 'Venda Nova'], ['Bruna', 'Uberlândia'], ['Dona Cida', 'Sete Lagoas'], ['Pedro H.', 'Montes Claros'], ['Larissa', 'Ipatinga'],
  ['Caio', 'Barreiro'], ['Renata', 'Nova Lima'], ['Zé Carlos', 'Governador Valadares'], ['Vinícius', 'Santa Luzia'], ['Amanda', 'Pouso Alegre'],
  ['Léo', 'Ribeirão das Neves'], ['Gustavo', 'São Paulo'], ['Patrícia', 'Teófilo Otoni'], ['Igor', 'Lagoinha'], ['Camila', 'Itabira'],
];
const CMT = {
  win: [
    'Que jogo! {p} voando, o Mineirão tremeu.', 'Isso é Cruzeiro. Agora é manter o pé no chão e somar fora de casa.',
    'Vitória importante, mas o segundo tempo me deixou nervoso.', '{p} é o melhor do elenco e não tem discussão.',
    'Ganhamos, mas o meio ainda erra muito passe. Precisa ajustar.', 'Ninguém segura essa Raposa. Rumo ao G4!',
    'Fui no estádio e valeu cada centavo do ingresso.', 'O {o} veio pra empatar e saiu com nada. Bem feito.',
    'Resultado bom, atuação média. Mas três pontos são três pontos.', 'Esse time tem alma. Dá orgulho de ver.',
  ],
  draw: [
    'Empate com gosto de derrota. Tinha que ganhar esse.', 'Ponto fora de casa não é ruim, mas cadê a criação?',
    'O {o} se fechou e a gente não teve paciência.', 'Faltou um camisa 10 de verdade hoje.',
    '{p} lutou sozinho. Precisa de ajuda lá na frente.', 'Pelo menos não perdeu. Mas assim não briga por título.',
    'Mexeu tarde demais. A substituição tinha que vir aos 60.', 'Jogo truncado, árbitro picotou tudo.',
  ],
  loss: [
    'Inaceitável. O {o} jogou melhor do início ao fim.', 'Sem criatividade nenhuma. Quero ver mudança no próximo.',
    'Calma, gente. Um jogo ruim não apaga a campanha.', 'A defesa tomou gol bobo de novo. Isso precisa parar.',
    'Paguei ingresso pra ver isso? Tem que ter vergonha na cara.', 'Tem jogador que não merece vestir essa camisa.',
    'O {p} foi o único que se salvou.', 'Tá na hora de dar chance pra molecada da Toca.',
  ],
  alert: [
    'Péssima notícia. Esse não podia faltar agora.', 'O departamento médico precisa ser revisto, é lesão toda semana.',
    'Que fase... tomara que volte logo.', 'Vai ter que mexer no time. Quem entra?',
    'Problema atrás de problema. A diretoria tem que agir.', 'Força, {p}. A torcida tá contigo.',
  ],
  mercado: [
    'Se vier mesmo, é reforço de peso.', 'Esse aí eu quero ver jogar antes de comemorar.',
    'Gastar com isso e não resolver a lateral? Não entendi.', 'Diretoria acertando no mercado. Gostei.',
    'Vender agora é loucura, ele tá no auge.', 'Pelo valor, é negócio bom pros dois lados.',
    'Só acredito quando vestir a camisa e tirar foto na Toca.', 'Mais um pra folha salarial... cuidado com as contas.',
  ],
  info: [
    'Boa matéria, bem explicada.', 'Acompanho a Prancheta todo dia, conteúdo top.',
    'Isso muda muita coisa no planejamento.', 'Concordo em partes. Vamos ver no campo.',
    'Interessante. Quero ver como fica nos próximos jogos.', 'Cruzeiro sempre! O resto é detalhe.',
    'Alguém sabe se isso vale já pro próximo jogo?', 'Paciência, o trabalho tá sendo bem feito.',
  ],
};
function seeded(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function cmtKind(n) {
  if (n.match) return n.tag === 'win' ? 'win' : n.tag === 'loss' ? 'loss' : 'draw';
  const k = (n.kicker || '').toLowerCase();
  if (k.includes('mercado') || k.includes('reforço') || k.includes('venda') || k.includes('contrat')) return 'mercado';
  if (n.tag === 'alert' || n.tag === 'loss' || k.includes('médico')) return 'alert';
  if (n.tag === 'win') return 'win';
  return 'info';
}
function fakeComments(n) {
  const id = articleId(n); const r = seeded(hashStr(id)); const kind = cmtKind(n);
  const pool = CMT[kind].slice(); const count = 3 + Math.floor(r() * 4);
  const p = n.pid && PLAYER[n.pid] ? PLAYER[n.pid].nome : 'o camisa 9';
  const oppId = n.match ? (n.match.h === CRU ? n.match.a : n.match.h) : null; const o = oppId ? club(oppId).nome : 'adversário';
  const used = new Set(); const out = [];
  for (let i = 0; i < count && pool.length; i++) {
    const k = Math.floor(r() * pool.length); const t = pool.splice(k, 1)[0];
    let f; do { f = FANS[Math.floor(r() * FANS.length)]; } while (used.has(f[0]) && used.size < FANS.length); used.add(f[0]);
    out.push({ who: f[0], where: f[1], text: t.replace('{p}', p).replace('{o}', o), likes: Math.floor(Math.pow(r(), 2.2) * 240), ago: 3 + Math.floor(r() * 300), k: `f${i}` });
  }
  return out.sort((a, b) => b.likes - a.likes);
}

/* ---------- estado salvo: seus comentários e curtidas ---------- */
const CM_EMPTY = Object.freeze({ mine: Object.freeze([]), liked: Object.freeze([]) });
// leitura não cria nada no save; só escrever (comentar ou curtir) cria a entrada
function cmState(id, write) {
  if (!write) return (S.cm && S.cm[id]) || CM_EMPTY;
  S.cm = S.cm || {}; return (S.cm[id] = S.cm[id] || { mine: [], liked: [] });
}
function pruneComments() { // tira entradas vazias e matérias que já saíram do portal
  if (!S.cm) return; const keep = new Set((S.news || []).map((n) => n.id));
  Object.keys(S.cm).forEach((k) => { const v = S.cm[k]; if ((!v.mine.length && !v.liked.length) || (!keep.has(k) && !k.startsWith('x') && !k.startsWith('pre-'))) delete S.cm[k]; });
}

/* ---------- tela ---------- */
const agoTxt = (m) => (m < 60 ? `há ${m} min` : `há ${Math.round(m / 60)} h`);
const initials = (s) => s.replace(/^(Seu|Dona)\s+/, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const AVA_C = ['#2F55E4', '#0E7C66', '#A8541A', '#6B3FC4', '#B3263A', '#1D6FA5', '#7A6A00'];
function articleDlg() {
  let d = document.getElementById('articleDlg');
  if (!d) {
    d = document.createElement('dialog'); d.className = 'dlg dlg--article'; d.id = 'articleDlg'; d.setAttribute('aria-labelledby', 'artTitle');
    d.innerHTML = '<div class="dlg__in art"><button class="dlg__x" data-close="articleDlg" aria-label="Fechar matéria">×</button><div id="artBody"></div></div>';
    document.body.appendChild(d);
  }
  return d;
}
function articleDate(n) {
  // crônica: round é o índice do jogo; demais notícias: quantas rodadas já tinham sido jogadas
  try { if (n.round != null && typeof roundDate === 'function') return fmtDate(roundDate(Math.max(0, Math.min(37, n.match ? n.round : n.round - 1)))); } catch (e) { /* sem data */ }
  return '';
}
function commentLi(c, id, mine) {
  const st = cmState(id); const liked = st.liked.includes(c.k); const likes = c.likes + (liked ? 1 : 0);
  const col = AVA_C[hashStr(c.who) % AVA_C.length];
  return `<li class="cmt${mine ? ' cmt--mine' : ''}"><span class="cmt__ava" style="background:${col}" aria-hidden="true">${esc(initials(c.who))}</span>
    <div class="cmt__body"><p class="cmt__who"><b>${esc(c.who)}</b>${c.where ? `<span>${esc(c.where)}</span>` : ''}<time>${mine ? 'agora há pouco' : agoTxt(c.ago)}</time></p>
    <p class="cmt__text">${esc(c.text)}</p>
    <div class="cmt__acts"><button type="button" class="cmt__like" data-like="${c.k}" aria-pressed="${liked}">♥ <span>${likes}</span></button>${mine ? `<button type="button" class="linkbtn" data-uncmt="${c.k}">Apagar</button>` : ''}</div></div></li>`;
}
function renderArticle(id) {
  const n = ARTICLES[id]; const box = document.getElementById('artBody'); if (!n || !box) return;
  const st = cmState(id); const fake = fakeComments(n);
  const mine = st.mine.map((m) => ({ who: 'Você', where: '', text: m.t, likes: 0, ago: 0, k: m.k }));
  const total = fake.length + mine.length;
  const related = Object.values(ARTICLES).filter((x) => x !== n && articleId(x) !== id && (x.kicker === n.kicker || (n.pid && x.pid === n.pid) || (n.match && x.match))).slice(0, 3);
  const more = related.length < 3 ? (S.news || []).filter((x) => x !== n && !related.includes(x)).slice(0, 3 - related.length) : [];
  const read = related.concat(more);
  read.forEach(registerArticle);
  const date = articleDate(n);
  box.innerHTML = `
    <header class="art__head">
      <p class="art__kicker">${esc(n.kicker || 'Notícia')}</p>
      <h2 class="art__title" id="artTitle">${esc(n.title)}</h2>
      ${n.dek ? `<p class="art__dek">${esc(n.dek)}</p>` : ''}
      <p class="art__meta">Prancheta Celeste${date ? ` · ${esc(date)}` : ''}${n.match && n.round != null ? ` · ${n.round + 1}ª rodada` : n.round === 0 ? ' · pré-temporada' : ''}</p>
    </header>
    <figure class="art__media">${newsMedia(n, true)}</figure>
    <div class="art__text">
      ${(n.body || []).map((p) => `<p>${esc(p)}</p>`).join('')}
      ${n.ratings ? `<div class="ratings"><p class="eyebrow">Notas da Prancheta</p><ol>${n.ratings.slice().sort((a, b) => b.nota - a.nota).map((r) => `<li><span>${esc(PLAYER[r.pid].nome)}</span><b class="${r.nota >= 7.5 ? 'hi' : r.nota < 5.5 ? 'lo' : ''}">${r.nota.toFixed(1)}</b></li>`).join('')}</ol></div>` : ''}
      ${n.sources ? `<p class="sources">Fontes: ${n.sources.map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')}</p>` : ''}
    </div>
    ${n.card ? `<section class="art__card" aria-labelledby="artCardT"><h3 id="artCardT">Card do resultado</h3>
      <img id="artCardImg" alt="Card do resultado: ${esc(club(n.card.h).nome)} ${n.card.hg} x ${n.card.ag} ${esc(club(n.card.a).nome)}" width="540" height="675">
      <button type="button" class="btn btn--primary" data-card="${id}">Baixar imagem</button></section>` : ''}
    <section class="art__cmts" aria-labelledby="artCmtT">
      <h3 id="artCmtT">Comentários <span>${total}</span></h3>
      <p class="art__fine">Os comentários de outros torcedores são simulados pelo jogo.</p>
      <form class="cmt__form" id="cmtForm" autocomplete="off">
        <label class="sr-only" for="cmtText">Seu comentário</label>
        <textarea id="cmtText" maxlength="280" rows="2" placeholder="Escreva o que você achou"></textarea>
        <div class="cmt__formrow"><span class="cmt__count" id="cmtCount">0/280</span><button type="submit" class="btn btn--primary" disabled>Comentar</button></div>
      </form>
      <ol class="cmt__list">${mine.slice().reverse().map((c) => commentLi(c, id, true)).join('')}${fake.map((c) => commentLi(c, id, false)).join('')}</ol>
    </section>
    ${read.length ? `<aside class="art__more" aria-labelledby="artMoreT"><h3 id="artMoreT">Leia também</h3><ul>${read.map((x) => `<li><button type="button" data-article="${articleId(x)}"><small>${esc(x.kicker || '')}</small><b>${esc(x.title)}</b></button></li>`).join('')}</ul></aside>` : ''}`;
  box.dataset.id = id;
  const ci = document.getElementById('artCardImg'); if (ci && typeof cardPreview === 'function') cardPreview(n.card, ci);
}
function openArticle(id) {
  if (!ARTICLES[id]) return;
  articleDlg(); renderArticle(id);
  const d = document.getElementById('articleDlg');
  if (!d.open) openDlg('articleDlg');
  d.querySelector('.dlg__in').scrollTop = 0;
  const t = document.getElementById('artTitle'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-article]'); if (a) { e.preventDefault(); return openArticle(a.dataset.article); }
  const box = document.getElementById('artBody'); if (!box || !box.contains(e.target)) return;
  const id = box.dataset.id; const st = cmState(id, true);
  const l = e.target.closest('[data-like]');
  if (l) { const k = l.dataset.like; const i = st.liked.indexOf(k); if (i >= 0) st.liked.splice(i, 1); else st.liked.push(k); pruneComments(); save(); const on = i < 0; l.setAttribute('aria-pressed', on); const sp = l.querySelector('span'); sp.textContent = +sp.textContent + (on ? 1 : -1); return; }
  const u = e.target.closest('[data-uncmt]');
  if (u) { st.mine = st.mine.filter((m) => m.k !== u.dataset.uncmt); pruneComments(); save(); renderArticle(id); renderNews(); return; }
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'cmtText') return;
  const v = e.target.value; document.getElementById('cmtCount').textContent = `${v.length}/280`;
  e.target.closest('form').querySelector('[type="submit"]').disabled = !v.trim();
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'cmtForm') return; e.preventDefault();
  const box = document.getElementById('artBody'); const id = box.dataset.id; const v = document.getElementById('cmtText').value.trim(); if (!v) return;
  cmState(id, true).mine.push({ k: `m${Date.now().toString(36)}`, t: v.slice(0, 280) }); pruneComments(); save(); renderArticle(id); renderNews();
  const list = box.querySelector('.cmt__list'); if (list) list.firstElementChild.scrollIntoView({ block: 'nearest' });
});
document.addEventListener('keydown', (e) => { // Ctrl/Cmd + Enter publica
  if (e.target.id === 'cmtText' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.target.form.requestSubmit(); }
});
