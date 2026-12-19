/* Prancheta Celeste — arquivo de notícias.
   O portal guarda até 200 matérias da temporada (as antigas ficam sem a tabela de notas, para o save
   não crescer demais). O arquivo tem busca por palavra e filtros por assunto, e cada item abre a
   página da matéria. */

const NEWS_MAX = 200, NEWS_FULL = 40;
function compactNews(list) {
  return list.slice(0, NEWS_MAX).map((n, i) => (i >= NEWS_FULL && n.ratings ? { ...n, ratings: undefined } : n));
}
const ARQ_FILTERS = [
  ['todas', 'Todas', () => true],
  ['jogos', 'Jogos', (n) => !!n.match || /rodada|libertadores|copa|sul-americana|clássico|final/i.test(n.kicker || '')],
  ['mercado', 'Mercado', (n) => /mercado|reforço|venda|contrat|empréstimo/i.test(`${n.kicker} ${n.title}`)],
  ['elenco', 'Elenco', (n) => /elenco|médico|lesão|suspens|base|toca/i.test(`${n.kicker} ${n.title}`)],
  ['gestao', 'Gestão e coletivas', (n) => /gestão|coletiva|finanças|saf|técnico|diretoria|sócio/i.test(`${n.kicker} ${n.title}`)],
];
let arqF = 'todas', arqQ = '';
const arqNorm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function newsText(n) { return arqNorm([n.kicker, n.title, n.dek, ...(n.body || [])].join(' ')); }
function hl(s, q) { // destaca o termo buscado sem quebrar acentos
  const t = esc(s); if (!q) return t; const nq = arqNorm(q); const ns = arqNorm(s); const i = ns.indexOf(nq); if (i < 0) return t;
  return `${esc(s.slice(0, i))}<mark>${esc(s.slice(i, i + q.length))}</mark>${esc(s.slice(i + q.length))}`;
}
function arqDlg() {
  let d = document.getElementById('arqDlg');
  if (!d) {
    d = document.createElement('dialog'); d.className = 'dlg dlg--arq'; d.id = 'arqDlg'; d.setAttribute('aria-labelledby', 'arqTitle');
    d.innerHTML = `<div class="dlg__in arq">
      <button class="dlg__x" data-close="arqDlg" aria-label="Fechar arquivo">×</button>
      <h2 id="arqTitle">Arquivo de notícias</h2>
      <div class="arq__search"><label class="sr-only" for="arqQ">Buscar nas notícias</label>
        <input type="search" id="arqQ" placeholder="Buscar: um jogador, um adversário, um assunto" autocomplete="off" enterkeyhint="search"></div>
      <div class="arq__chips" role="group" aria-label="Filtrar por assunto">${ARQ_FILTERS.map(([k, l]) => `<button type="button" data-arqf="${k}" aria-pressed="${k === arqF}">${l}</button>`).join('')}</div>
      <p class="arq__count" id="arqCount" aria-live="polite"></p>
      <div id="arqList"></div>
    </div>`;
    document.body.appendChild(d);
    d.querySelector('#arqQ').addEventListener('input', (e) => { arqQ = e.target.value.trim(); renderArq(); });
  }
  return d;
}
function renderArq() {
  const box = document.getElementById('arqList'); if (!box) return;
  const f = (ARQ_FILTERS.find((x) => x[0] === arqF) || ARQ_FILTERS[0])[2]; const q = arqNorm(arqQ);
  const list = (S.news || []).filter((n) => f(n) && (!q || newsText(n).includes(q)));
  document.getElementById('arqCount').textContent = `${list.length} ${list.length === 1 ? 'matéria' : 'matérias'}${q ? ` com “${arqQ}”` : ''}`;
  $$('[data-arqf]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.arqf === arqF));
  if (!list.length) { box.innerHTML = `<p class="arq__empty">Nada encontrado. Tente outro nome ou limpe o filtro.</p>`; return; }
  // agrupa por rodada: o portal conta a temporada em rodadas
  const groups = []; list.forEach((n) => {
    const r = n.match ? n.round + 1 : n.round || 0; const g = groups[groups.length - 1];
    if (!g || g.r !== r) groups.push({ r, items: [n] }); else g.items.push(n);
  });
  box.innerHTML = groups.map((g) => `<section class="arq__grp"><h3>${g.r ? `${g.r}ª rodada` : 'Pré-temporada'}</h3><ul>${g.items.map((n) => {
    const id = registerArticle(n);
    const hit = q && !arqNorm(`${n.title} ${n.kicker}`).includes(q) ? (n.body || []).concat(n.dek || '').find((p) => arqNorm(p).includes(q)) : null;
    return `<li><button type="button" class="arq__item story--${n.tag}" data-article="${id}"><small>${esc(n.kicker || '')}</small><b>${hl(n.title, arqQ)}</b>${hit ? `<span>${hl(hit.length > 160 ? hit.slice(Math.max(0, arqNorm(hit).indexOf(q) - 60), arqNorm(hit).indexOf(q) + 100) + '…' : hit, arqQ)}</span>` : ''}</button></li>`;
  }).join('')}</ul></section>`).join('');
}
function openArq() { arqDlg(); renderArq(); openDlg('arqDlg'); const i = document.getElementById('arqQ'); i.value = arqQ; i.focus(); }
function renderArqLink() {
  const sec = document.getElementById('noticias'); if (!sec) return;
  let p = document.getElementById('arqLink');
  if (!p) { p = document.createElement('p'); p.id = 'arqLink'; p.className = 'arq__link'; sec.appendChild(p); }
  const n = (S.news || []).length;
  p.innerHTML = n > 13 ? `<button type="button" class="btn btn--ghost" data-arq="open">Ver todas as notícias da temporada <span>${n}</span></button>` : n ? `<button type="button" class="linkbtn" data-arq="open">Buscar nas notícias</button>` : '';
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-arq="open"]')) return openArq();
  const f = e.target.closest('[data-arqf]'); if (f) { arqF = f.dataset.arqf; renderArq(); }
});
// "/" abre a busca do arquivo, como nos portais de notícia
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  const t = e.target; if (t && (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName))) return;
  if (document.body.dataset.area !== 'jogo') return;
  e.preventDefault(); openArq();
});
// quem abriu uma matéria pelo arquivo volta para o arquivo ao fechá-la
let arqReturn = false;
document.addEventListener('click', (e) => { const a = e.target.closest('#arqDlg [data-article]'); if (a) arqReturn = true; }, true);
document.addEventListener('close', (e) => { if (e.target.id === 'articleDlg' && arqReturn) { arqReturn = false; openArq(); } }, true);
