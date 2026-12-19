/* Prancheta Celeste — notícias reais ao vivo e fotos nas notícias do jogo.
   As manchetes vêm das APIs públicas do WordPress do Central da Toca e do Zeiro, que liberam leitura
   pelo navegador. A busca roda ao abrir a página e a cada 5 minutos; sem internet, vale a última
   busca salva e, por fim, o retrato de 14/12/2026. Cada card leva à matéria no site de origem. */

const NEWS_SRC = {
  ct: { nome: 'Central da Toca', site: 'https://www.centraldatoca.com.br', api: 'https://www.centraldatoca.com.br/wp-json/wp/v2/posts' },
  zr: { nome: 'Zeiro', site: 'https://zeiro.com.br', api: 'https://zeiro.com.br/wp-json/wp/v2/posts' },
};
const LIVE_KEY = 'prancheta-celeste-live-news';
const LIVE_EVERY = 5 * 60 * 1000;
const LiveNews = { items: [], at: null, mode: 'idle', filter: 'todas', timer: null, errors: [] };

const decodeHtml = (s) => { const t = document.createElement('textarea'); t.innerHTML = String(s || '').replace(/<[^>]+>/g, ' '); return t.value.replace(/\s+/g, ' ').trim(); };
function pickImage(post) {
  const m = ((post._embedded || {})['wp:featuredmedia'] || [])[0] || {};
  const sz = (m.media_details || {}).sizes || {};
  for (const k of ['td_696x0', 'medium_large', 'fbr-lead', 'large', 'td_485x360', 'medium']) if (sz[k] && sz[k].source_url) return sz[k].source_url;
  return m.source_url || '';
}
async function fetchSource(k) {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(`${NEWS_SRC[k].api}?per_page=12&_embed=wp:featuredmedia&_fields=id,date,link,title,excerpt,_links,_embedded`, { signal: ctl.signal, credentials: 'omit' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    return data.map((p) => ({ s: k, t: decodeHtml(p.title && p.title.rendered), d: p.date, u: p.link, i: pickImage(p), e: decodeHtml(p.excerpt && p.excerpt.rendered).slice(0, 220) }));
  } finally { clearTimeout(to); }
}
async function refreshLive(manual) {
  if (LiveNews.mode === 'loading') return;
  LiveNews.mode = 'loading'; renderLive();
  const res = await Promise.allSettled(Object.keys(NEWS_SRC).map(fetchSource));
  const got = res.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value);
  LiveNews.errors = res.map((r, i) => (r.status === 'rejected' ? NEWS_SRC[Object.keys(NEWS_SRC)[i]].nome : null)).filter(Boolean);
  if (got.length) {
    LiveNews.items = dedupe(got); LiveNews.at = Date.now(); LiveNews.mode = 'live';
    try { localStorage.setItem(LIVE_KEY, JSON.stringify({ at: LiveNews.at, items: LiveNews.items })); } catch (e) { /* sem armazenamento */ }
  } else {
    let cached = null; try { cached = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch (e) { cached = null; }
    if (cached && cached.items && cached.items.length) { LiveNews.items = cached.items; LiveNews.at = cached.at; LiveNews.mode = 'cache'; }
    else { LiveNews.items = NEWS_SNAPSHOT.slice(); LiveNews.at = null; LiveNews.mode = 'snapshot'; }
  }
  renderLive();
  if (manual) toast(LiveNews.mode === 'live' ? `${LiveNews.items.length} manchetes atualizadas.` : 'Sem conexão com os sites agora. Mostrando a última busca salva.');
}
function dedupe(list) {
  const seen = new Set();
  return list.sort((a, b) => (a.d < b.d ? 1 : -1)).filter((n) => { const k = n.t.toLowerCase().slice(0, 48); if (seen.has(k)) return false; seen.add(k); return true; });
}
function startLive() {
  let cached = null; try { cached = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch (e) { cached = null; }
  if (cached && cached.items) { LiveNews.items = cached.items; LiveNews.at = cached.at; LiveNews.mode = 'cache'; } else { LiveNews.items = NEWS_SNAPSHOT.slice(); LiveNews.mode = 'snapshot'; }
  renderLive();
  refreshLive(false);
  clearInterval(LiveNews.timer);
  LiveNews.timer = setInterval(() => { if (document.visibilityState === 'visible') refreshLive(false); }, LIVE_EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && LiveNews.at && Date.now() - LiveNews.at > LIVE_EVERY) refreshLive(false); });
  setInterval(renderLiveStatus, 30000);
}
function ago(iso) {
  const t = new Date(iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}-03:00`).getTime();
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  if (m < 24 * 60) return `há ${Math.round(m / 60)} h`;
  return new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');
}
const liveImg = (n, cls) => (n.i ? `<img class="${cls}" src="${esc(n.i)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('.lv').classList.add('no-img');this.remove()">` : '');
function lvCard(n, kind) {
  const src = NEWS_SRC[n.s];
  return `<a class="lv lv--${kind}${n.i ? '' : ' no-img'}" href="${esc(n.u)}" target="_blank" rel="noopener">
    ${kind === 'lead' || kind === 'card' || kind === 'side' ? `<span class="lv__media">${liveImg(n, 'lv__img')}<span class="lv__ph" aria-hidden="true">${crest(CRU, 'lg')}</span></span>` : ''}
    <span class="lv__body"><span class="lv__meta"><b class="lv__src lv__src--${n.s}">${esc(src.nome)}</b><time datetime="${esc(n.d)}">${ago(n.d)}</time></span>
    <span class="lv__title">${esc(n.t)}</span>${kind === 'lead' && n.e ? `<span class="lv__dek">${esc(n.e)}</span>` : ''}</span></a>`;
}
function renderLiveStatus() {
  const el = $('#liveStatus'); if (!el) return;
  const at = LiveNews.at ? new Date(LiveNews.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null;
  const txt = { loading: 'Buscando as últimas manchetes…', live: `Ao vivo · atualizado às ${at}, de novo a cada 5 minutos`, cache: `Última busca às ${at}${LiveNews.errors.length ? ' · sem conexão agora' : ''}`, snapshot: 'Sem conexão: manchetes de 14 de dezembro', idle: '' }[LiveNews.mode];
  el.innerHTML = `<i class="dot dot--${LiveNews.mode}" aria-hidden="true"></i>${esc(txt)}${LiveNews.mode === 'live' && LiveNews.errors.length ? ` <small>(${esc(LiveNews.errors.join(', '))} fora do ar)</small>` : ''}`;
  $$('#liveGrid time').forEach((t) => { t.textContent = ago(t.getAttribute('datetime')); });
}
function renderLive() {
  const box = $('#liveGrid'); if (!box) return;
  renderLiveStatus();
  $$('[data-livefilter]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.livefilter === LiveNews.filter));
  const list = LiveNews.items.filter((n) => LiveNews.filter === 'todas' || n.s === LiveNews.filter);
  if (!list.length) { box.innerHTML = '<p class="mk__empty">Nenhuma manchete desta fonte agora.</p>'; return; }
  const [lead, ...rest] = list;
  box.innerHTML = `${lvCard(lead, 'lead')}<div class="lv__side">${rest.slice(0, 4).map((n) => lvCard(n, 'side')).join('')}</div>
    <div class="lv__row">${rest.slice(4, 12).map((n) => lvCard(n, 'card')).join('')}</div>`;
}

/* ---------- Fotos e artes das notícias do jogo ---------- */
function newsMedia(n, big) {
  if (n.match) {
    const m = n.match; const p = n.pid && PLAYER[n.pid];
    return `<div class="nm nm--match${big ? ' nm--big' : ''}">
      ${p && p.foto ? `<img class="nm__photo ${photoClass(p)}" src="${p.foto}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      <div class="nm__score">${crest(m.h, 'lg')}<b>${m.hg}</b><i>x</i><b>${m.ag}</b>${crest(m.a, 'lg')}</div>
      ${p ? `<span class="nm__cap">Destaque: ${esc(p.nome)}</span>` : ''}</div>`;
  }
  const p = n.pid && PLAYER[n.pid];
  if (p) {
    return `<div class="nm nm--player${big ? ' nm--big' : ''}">${p.foto ? `<img class="nm__photo ${photoClass(p)}" src="${p.foto}" alt="" loading="lazy" onerror="this.parentElement.classList.add('nm--nophoto');this.remove()">` : ''}
      <span class="nm__mark">${crest(CRU, 'lg')}</span><span class="nm__cap">${esc(p.nome)}</span></div>`;
  }
  const k = (n.kicker || '').toLowerCase();
  if (k.includes('libertadores')) return `<div class="nm nm--lib${big ? ' nm--big' : ''}"><span class="nm__word"><small>Conmebol</small>Libertadores</span>${crest(CRU, 'lg')}</div>`;
  if (k.includes('finanças') || k.includes('sócio')) return `<div class="nm nm--fin${big ? ' nm--big' : ''}"><span class="nm__word"><small>SAF Cruzeiro</small>R$</span>${crest(CRU, 'lg')}</div>`;
  return `<div class="nm nm--cru${big ? ' nm--big' : ''}">${crest(CRU, 'lg')}<span class="nm__word"><small>Prancheta</small>Celeste</span></div>`;
}
