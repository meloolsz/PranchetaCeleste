/* Prancheta Celeste — carreira do Transfermarkt na ficha do jogador.
   Dados em tmhist.js: transferências, evolução do valor de mercado e números por temporada e competição. */

const TM_CRU_IDS = { otavio: 997947, cassio: 50144, leoaragao: 1022342, lamounier: 1412424, eraclito: 1091605, william: 341710, kaua: 1388409, rojas: 471639, jonathan: 1083207, fabricio: 432773, villalba: 240913, joaomarcelo: 744024, romero: 242201, zelucas: 1365897, mhenrique: 552549, lucassilva: 218118, peralta: 661270, mpereira: 225984, gerson: 341705, fmorais: 1360820, rhuan: 1091607, arroyo: 1074584, pec: 703321, sinisterra: 512385, wesley: 1007378, wanderson: 236202, marquinhos: 668268, joaocosta: 936536, kenji: 1253814, kaiojorge: 620477, neiser: 1182665, lucho: 856143, rayan: 1297910, vitinho: 468249, lorenzo: 1268054, capixaba: 406676, bidu: 670021, palacios: 993645, igorjulio: 380350, montoro: 1228194, lucasbarbosa: 816144, brian: 465818, brunorodrigues: 406766, vina: 439072, pape: 1401276, gabigol: 244275, rodriguinho: 977463, walace: 323954, rhikman: 1083245, japa: 432157, mcunha: 876739, lautaro: 720294, chico: 559602, kaiki: 879217, tevis: 1220061, brunoalves: 1083247, guimeira: 1083238 };
const tmIdOf = (pid) => TM_CRU_IDS[pid] || (/^tm\d+$/.test(pid) ? pid.slice(2) : null);
const tmUrl = (pid) => { const id = tmIdOf(pid); return id ? `https://www.transfermarkt.com.br/-/profil/spieler/${id}` : null; };
// Propensão a lesão pelo histórico real (jogos perdidos por lesão nas duas últimas temporadas)
const histInjury = (pid) => (typeof TM_INJ !== 'undefined' && TM_INJ[pid] != null ? TM_INJ[pid] : null);

// nomes de seleções vêm em inglês do Transfermarkt
const TM_NAT = { Brazil: 'Seleção Brasileira', Argentina: 'Seleção Argentina', Uruguay: 'Seleção Uruguaia', Colombia: 'Seleção Colombiana', Paraguay: 'Seleção Paraguaia', Ecuador: 'Seleção Equatoriana', Chile: 'Seleção Chilena', Peru: 'Seleção Peruana', Venezuela: 'Seleção Venezuelana', Bolivia: 'Seleção Boliviana' };
const tmClub = (id) => { const n = TM_CLUBS[id] ? TM_CLUBS[id][0] : 'Clube'; const m = /^(\w+)( U\d+)?$/.exec(n); return m && TM_NAT[m[1]] ? TM_NAT[m[1]] + (m[2] ? ` Sub-${m[2].slice(2)}` : '') : n; };
function tmClubTag(id) {
  const c = TM_CLUBS[id]; if (!c) return '<span class="hclub">—</span>';
  return `<span class="hclub">${c[1] && club(c[1]) ? crest(c[1], 'sm') : '<i class="hclub__dot" aria-hidden="true"></i>'}${esc(c[0])}</span>`;
}
const tmComp = (id) => (id === '*' ? 'Todas' : TM_COMPS[id] || id);
const fmtMi = (v) => (v >= 1 ? `€ ${String(Math.round(v * 10) / 10).replace('.', ',')} mi` : `€ ${Math.round(v * 1000)} mil`);

// Escudo de qualquer clube da carreira, servido pelo Transfermarkt (o mesmo do site)
const tmCrestUrl = (id) => (id && /^\d+$/.test(String(id)) ? `https://tmssl.akamaized.net/images/wappen/head/${id}.png` : '');
const tmCrestImg = (id, cls = '') => { const u = tmCrestUrl(id); return u ? `<img class="tmcrest ${cls}" src="${u}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">` : '<i class="tmcrest tmcrest--none" aria-hidden="true"></i>'; };
const mesAno = (d) => { const [y, m] = d.split('-'); return `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][(+m || 1) - 1]}/${y.slice(2)}`; };
const eurAxis = (v) => (v >= 1 ? `€ ${String(Math.round(v * 10) / 10).replace('.', ',')} mi` : v > 0 ? `€ ${Math.round(v * 1000)} mil` : '€ 0');
// clube em cada data: o destino da última transferência até ali
function clubAt(h, ym) {
  let c = h.t.length ? h.t[0][1] : null;
  h.t.forEach((t) => { if (t[0].slice(0, 7) <= ym) c = t[2]; });
  return c;
}
function niceStep(max) { const raw = max / 4; const p = 10 ** Math.floor(Math.log10(raw)); const f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }

// Gráfico do valor de mercado, no estilo do Transfermarkt: linha com área, escudo a cada troca de clube e dica ao passar o dedo
function mvChart(pid, h) {
  const v = h.v; if (!v || v.length < 2) return '';
  const p = PLAYER[pid];
  const W = 600, H = 250, P = { l: 52, r: 26, t: 30, b: 30 };
  const t = (s) => { const [y, m] = s.split('-').map(Number); return y + ((m || 1) - 1) / 12; };
  const xs = v.map((d) => t(d[0])), ys = v.map((d) => d[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const step = niceStep(Math.max(...ys) * 1.08 || 1); const yM = Math.ceil((Math.max(...ys) * 1.08) / step) * step || 1;
  // 16 px de respiro nas pontas para o escudo não cobrir o eixo
  const X = (x) => P.l + 22 + ((x - x0) / Math.max(0.5, x1 - x0)) * (W - P.l - P.r - 40), Y = (y) => H - P.b - (y / yM) * (H - P.t - P.b);
  const now = 2026 + 11.5 / 12;
  const pts = v.map((d, i) => { const cid = clubAt(h, d[0]); return { x: +X(xs[i]).toFixed(1), y: +Y(d[1]).toFixed(1), d: d[0], v: d[1], c: cid, cn: cid ? tmClub(cid) : '', cu: tmCrestUrl(cid), a: p && p.idade ? Math.floor(p.idade - (now - xs[i])) : 0 }; });
  const line = pts.map((q, i) => `${i ? 'L' : 'M'}${q.x},${q.y}`).join('');
  const area = `${line}L${pts[pts.length - 1].x},${H - P.b}L${pts[0].x},${H - P.b}Z`;
  const ticks = []; for (let y = 0; y <= yM + 1e-9; y += step) ticks.push(y);
  const yrs = []; const span = x1 - x0, ys1 = span > 10 ? 3 : span > 5 ? 2 : 1; for (let y = Math.ceil(x0); y <= Math.floor(x1); y += ys1) yrs.push(y);
  // escudo quando o clube muda e no valor atual
  const marks = pts.map((q, i) => (i === pts.length - 1 || i === 0 || q.c !== pts[i - 1].c ? i : -1)).filter((i) => i >= 0);
  const pk = ys.indexOf(Math.max(...ys)), last = pts.length - 1;
  const gid = `mvg-${String(pid).replace(/\W/g, '')}`;
  return `<figure class="mv" data-pts='${JSON.stringify(pts).replace(/'/g, '&#39;')}'>
    <svg class="mv__svg" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Valor de mercado: ${fmtMi(ys[0])} em ${mesAno(v[0][0])}, pico de ${fmtMi(ys[pk])} em ${mesAno(v[pk][0])} e ${fmtMi(ys[last])} hoje. Use as setas para percorrer as avaliações.">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--raposa-2)" stop-opacity=".28"/><stop offset="1" stop-color="var(--raposa-2)" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map((y) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(y).toFixed(1)}" y2="${Y(y).toFixed(1)}" class="mv__grid"/><text x="${P.l - 8}" y="${(Y(y) + 3.5).toFixed(1)}" class="mv__ay">${eurAxis(y)}</text>`).join('')}
      ${yrs.map((y) => `<text x="${X(y).toFixed(1)}" y="${H - 8}" class="mv__ax">${y}</text>`).join('')}
      <path d="${area}" fill="url(#${gid})"/>
      <path d="${line}" class="mv__line" pathLength="1"/>
      ${pts.map((q, i) => (marks.includes(i) ? '' : `<circle cx="${q.x}" cy="${q.y}" r="3" class="mv__dot"/>`)).join('')}
      ${marks.map((i) => { const q = pts[i]; const R = i === last ? 19 : 17, I = i === last ? 26 : 24; return `<g class="mv__mark ${i === last ? 'is-now' : ''}"><title>${esc(q.cn)} · ${mesAno(q.d)}</title><circle cx="${q.x}" cy="${q.y}" r="${R}"/>${q.cu ? `<image href="${q.cu}" x="${q.x - I / 2}" y="${q.y - I / 2}" width="${I}" height="${I}" preserveAspectRatio="xMidYMid meet"/>` : ''}</g>`; }).join('')}
      <line class="mv__guide" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}"/>
      <circle class="mv__focus" r="5" cx="-20" cy="-20"/>
    </svg>
    <div class="mv__tip" aria-live="polite"></div>
    <figcaption>Transfermarkt · ${v.length} avaliações de ${mesAno(v[0][0])} a ${mesAno(v[last][0])}</figcaption>
  </figure>`;
}
// Interação do gráfico: o ponto mais próximo do dedo ou do mouse (ou das setas) mostra data, valor, clube e idade
function mvShow(fig, i) {
  const pts = fig._pts || (fig._pts = JSON.parse(fig.dataset.pts)); i = Math.max(0, Math.min(pts.length - 1, i)); fig._i = i;
  const q = pts[i], svg = fig.querySelector('svg'), vb = svg.viewBox.baseVal;
  const g = svg.querySelector('.mv__guide'); g.setAttribute('x1', q.x); g.setAttribute('x2', q.x);
  const f = svg.querySelector('.mv__focus'); f.setAttribute('cx', q.x); f.setAttribute('cy', q.y);
  const prev = i ? pts[i - 1].v : null; const dv = prev ? q.v - prev : 0;
  const tip = fig.querySelector('.mv__tip');
  tip.innerHTML = `<span class="mv__tclub">${q.cu ? `<img src="${q.cu}" alt="" referrerpolicy="no-referrer">` : ''}${esc(q.cn || '')}</span><b>${fmtMi(q.v)}</b><span class="mv__tmeta">${mesAno(q.d)}${q.a ? ` · ${q.a} anos` : ''}${prev != null && dv ? ` · <em class="${dv > 0 ? 'up' : 'down'}">${dv > 0 ? '▲' : '▼'} ${fmtMi(Math.abs(dv))}</em>` : ''}</span>`;
  // SVG não tem offsetLeft/Top: posição medida em relação à moldura do gráfico
  const r = svg.getBoundingClientRect(), fr = fig.getBoundingClientRect(), fw = fig.clientWidth, half = Math.min(110, tip.offsetWidth / 2 + 4);
  tip.style.left = `${Math.min(fw - half, Math.max(half, r.left - fr.left + (q.x / vb.width) * r.width))}px`;
  tip.style.top = `${r.top - fr.top + (q.y / vb.height) * r.height}px`; tip.classList.toggle('is-low', q.y / vb.height < 0.42);
}
document.addEventListener('pointermove', (e) => {
  const svg = e.target.closest && e.target.closest('.mv__svg'); if (!svg) return;
  const fig = svg.closest('.mv'); const pts = fig._pts || (fig._pts = JSON.parse(fig.dataset.pts));
  const r = svg.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
  let best = 0; pts.forEach((q, i) => { if (Math.abs(q.x - x) < Math.abs(pts[best].x - x)) best = i; });
  if (best !== fig._i) mvShow(fig, best);
});
document.addEventListener('keydown', (e) => {
  const svg = e.target.closest && e.target.closest('.mv__svg'); if (!svg || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault(); const fig = svg.closest('.mv'); const n = JSON.parse(fig.dataset.pts).length;
  mvShow(fig, e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (fig._i ?? n - 1) + (e.key === 'ArrowLeft' ? -1 : 1));
});
// Abas da carreira
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-htab]'); if (b) {
    const root = b.closest('.hist'); root.querySelectorAll('[data-htab]').forEach((x) => x.setAttribute('aria-selected', x === b));
    root.querySelectorAll('.hpanel').forEach((x) => { x.hidden = x.dataset.panel !== b.dataset.htab; });
    return;
  }
  const m = e.target.closest && e.target.closest('[data-hmore]'); if (m) { m.closest('.hpanel').classList.add('is-all'); m.remove(); }
});
document.addEventListener('keydown', (e) => {
  const b = e.target.closest && e.target.closest('[data-htab]'); if (!b || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const all = [...b.parentElement.querySelectorAll('[data-htab]')]; const n = all[(all.indexOf(b) + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
  n.click(); n.focus();
});
// abre a ficha já com o valor atual destacado
function histInit(root) { (root || document).querySelectorAll('.mv').forEach((fig) => { fig._pts = null; mvShow(fig, JSON.parse(fig.dataset.pts).length - 1); }); }

// SofaScore 2026: nota média, minutos, gols e xG no Brasileirão (Série A ou B)
const sfNum = (x, d = 1) => Number(x).toFixed(d).replace('.', ',');
function sfStat(pid) { return typeof SF_2026 === 'undefined' ? null : SF_2026[pid] || null; }
function sfChip(pid) {
  const s = sfStat(pid); if (!s || s[2] < 3) return '';
  return `<span class="sfchip ${s[1] >= 7.1 ? 'is-hi' : s[1] < 6.6 ? 'is-lo' : ''}" title="Nota média no SofaScore, Brasileirão Série ${s[0]} 2026, ${s[2]} jogos">SofaScore ${sfNum(s[1], 2)}</span>`;
}
function cardLine(pid) {
  const c = typeof CARD_P !== 'undefined' && CARD_P[pid]; if (!c || c[3] < 450) return '';
  const pos = PLAYER[pid] ? CARD_FIT.pos90[PLAYER[pid].pos] : null; const r = c[2] / (c[3] / 90);
  return ` ${c[2]} amarelo${c[2] === 1 ? '' : 's'} (${sfNum(r, 2)} por jogo${pos ? `; média da posição ${sfNum(pos, 2)}` : ''}).`;
}
function sfBlock(pid) {
  const s = sfStat(pid); if (!s) return '';
  const [lg, rt, j, min, g, a, xg] = s;
  const diff = g - xg;
  const fin = j && (g || xg >= 1) ? ` Fez ${g} gol${g === 1 ? '' : 's'} para um xG de ${sfNum(xg)}, ${Math.abs(diff) < 0.6 ? 'dentro do esperado' : diff > 0 ? `${sfNum(diff)} acima do esperado` : `${sfNum(-diff)} abaixo do esperado`}.` : '';
  return `<div class="sfrow">
    <span class="sfrate ${rt >= 7.1 ? 'is-hi' : rt < 6.6 ? 'is-lo' : ''}" title="Nota média SofaScore">${sfNum(rt, 2)}</span>
    <p><b>SofaScore, Série ${lg} 2026:</b> ${j} jogo${j === 1 ? '' : 's'}, ${min.toLocaleString('pt-BR')} minutos, ${g} gol${g === 1 ? '' : 's'} e ${a} assistência${a === 1 ? '' : 's'}.${fin}${cardLine(pid)}</p>
    <a href="${SF_SOURCE.url}" target="_blank" rel="noopener" class="hist__src">SofaScore ↗</a>
  </div>`;
}
// Valores do Transfermarkt em texto ("€7.00mi", "€500mil") para número em milhões
function tmMoney(s) { const m = /€\s*([\d.,]+)\s*(mi|mil|k|m)?/i.exec(s || ''); if (!m) return null; const v = parseFloat(m[1].replace(',', '.')); return /mil|k/i.test(m[2] || '') ? v / 1000 : v; }
function feeChip(f) {
  const s = (f || '').toLowerCase().trim();
  if (!s || s === '-' || s === '?') return '<span class="fee fee--na">—</span>';
  if (s.includes('fim de emp')) return '<span class="fee fee--back">Volta de empréstimo</span>';
  if (s.includes('emp')) { const v = tmMoney(f); return `<span class="fee fee--loan">Empréstimo${v ? ` · ${fmtMi(v)}` : ''}</span>`; }
  if (s.includes('livre') || s.includes('free') || s.includes('sem custo')) return '<span class="fee fee--free">Livre</span>';
  const v = tmMoney(f); return v ? `<span class="fee fee--buy">${fmtMi(v)}</span>` : `<span class="fee fee--na">${esc(f)}</span>`;
}
function histBlock(pid) {
  const sf = sfBlock(pid);
  const h = typeof TM_HIST !== 'undefined' ? TM_HIST[pid] : null;
  if (!h) return sf ? `<section class="hist" aria-label="Temporada 2026 no SofaScore"><header class="hist__head"><h3>Temporada 2026</h3></header>${sf}</section>` : '';
  const url = tmUrl(pid);
  const s26 = sfStat(pid);
  // números-chave
  const v = h.v || []; const lastV = v.length ? v[v.length - 1][1] : null;
  const pkI = v.reduce((b, d, i) => (d[1] > v[b][1] ? i : b), 0);
  const yearAgo = v.length ? [...v].reverse().find((d) => d[0] <= `${+v[v.length - 1][0].slice(0, 4) - 1}${v[v.length - 1][0].slice(4)}`) : null;
  const chg = yearAgo && yearAgo[1] ? (lastV - yearAgo[1]) / yearAgo[1] : null;
  const tot = h.s.reduce((a, r) => { a.j += r[3] || 0; a.g += r[5] || 0; a.a += r[6] || 0; return a; }, { j: 0, g: 0, a: 0 });
  const injF = histInjury(pid);
  const kpis = [
    lastV != null ? `<div class="hk"><span>Valor atual</span><b>${fmtMi(lastV)}</b>${chg != null && Math.abs(chg) >= 0.01 ? `<em class="${chg > 0 ? 'up' : 'down'}">${chg > 0 ? '▲' : '▼'} ${Math.round(Math.abs(chg) * 100)}% em 12 meses</em>` : '<em>estável em 12 meses</em>'}</div>` : '',
    v.length ? `<div class="hk"><span>Pico</span><b>${fmtMi(v[pkI][1])}</b><em>${mesAno(v[pkI][0])}</em></div>` : '',
    `<div class="hk"><span>Na carreira</span><b>${tot.j} jogos</b><em>${tot.g} gols · ${tot.a} assist.</em></div>`,
    s26 ? `<div class="hk"><span>SofaScore 2026</span><b class="${s26[1] >= 7.1 ? 'is-hi' : s26[1] < 6.6 ? 'is-lo' : ''}">${sfNum(s26[1], 2)}</b><em>${s26[2]} jogos na Série ${s26[0]}</em></div>`
      : injF != null ? `<div class="hk"><span>Físico</span><b>${injF >= 1.25 ? 'Atenção' : injF <= 0.85 ? 'Ótimo' : 'Normal'}</b><em>histórico de lesões</em></div>` : '',
  ].join('');
  // temporadas: uma linha por temporada e clube; toque para ver as competições
  const bySeason = []; const idx = {};
  h.s.forEach((r) => { const k = `${r[0]}|${r[1]}`; if (!(k in idx)) { idx[k] = bySeason.length; bySeason.push({ s: r[0], c: r[1], rows: [] }); } bySeason[idx[k]].rows.push(r); });
  const sum = (rows, i) => rows.reduce((a, r) => a + (r[i] || 0), 0);
  const maxGA = Math.max(1, ...bySeason.map((b) => sum(b.rows, 5) + sum(b.rows, 6)));
  const seasons = bySeason.map((b, k) => {
    const j = sum(b.rows, 3), g = sum(b.rows, 5), a = sum(b.rows, 6), min = sum(b.rows, 7), fora = sum(b.rows, 9);
    const comps = b.rows.filter((r) => r[3] || r[9]);
    return `<details class="hs ${k >= 6 ? 'is-extra' : ''}"><summary>
        <span class="hs__s">${esc(b.s)}</span><span class="hs__c">${tmCrestImg(b.c)}<span>${esc(tmClub(b.c))}</span></span>
        <span class="hs__n"><b>${j}</b><small>J</small></span><span class="hs__n"><b>${g}</b><small>G</small></span><span class="hs__n"><b>${a}</b><small>A</small></span>
        <span class="hs__bar" aria-hidden="true"><i style="width:${Math.round(((g + a) / maxGA) * 100)}%"></i></span>
      </summary>
      <div class="hs__det">
        <p>${min ? `${min.toLocaleString('pt-BR')} minutos` : 'Sem minutos registrados'}${fora ? ` · <span class="is-warn">${fora} jogo${fora > 1 ? 's' : ''} fora por lesão</span>` : ''}</p>
        ${comps.length ? `<ul>${comps.map((r) => `<li><span>${esc(tmComp(r[2]))}</span><span>${r[3]} j · ${r[5]} g · ${r[6]} a${r[8] ? ` · <i class="ycard" aria-label="amarelos"></i>${r[8]}` : ''}</span></li>`).join('')}</ul>` : ''}
      </div></details>`;
  }).join('');
  // transferências, da mais recente para a mais antiga
  const trs = h.t.slice().reverse().map((t) => `<li class="ht">
      <span class="ht__d">${mesAno(t[0])}</span>
      <span class="ht__m"><span class="ht__club">${tmCrestImg(t[1])}<span>${esc(tmClub(t[1]))}</span></span><span class="ht__arrow" aria-label="para">→</span><span class="ht__club is-to">${tmCrestImg(t[2])}<span>${esc(tmClub(t[2]))}</span></span></span>
      <span class="ht__f">${feeChip(t[3])}${tmMoney(t[4]) ? `<small>valia ${fmtMi(tmMoney(t[4]))}</small>` : ''}</span>
    </li>`).join('');
  const injTxt = injF == null ? '' : `<p class="hinj ${injF >= 1.25 ? 'is-warn' : injF <= 0.85 ? 'is-ok' : ''}">${injF >= 1.25 ? 'Perdeu muitos jogos por lesão nas duas últimas temporadas: o risco no jogo sobe' : injF <= 0.85 ? 'Quase não se lesionou nas duas últimas temporadas: o risco no jogo cai' : 'Jogos perdidos por lesão dentro da média'} (fator ${String(injF).replace('.', ',')}).</p>`;
  const tabs = [['valor', 'Valor'], s26 ? ['ano', '2026'] : null, ['temp', 'Temporadas'], ['transf', 'Transferências']].filter(Boolean);
  const hid = `h-${String(pid).replace(/\W/g, '')}`;
  return `<section class="hist" aria-label="Carreira">
    <header class="hist__head"><h3>Carreira</h3><span class="hist__links">${url ? `<a href="${url}" target="_blank" rel="noopener" class="hist__src">Transfermarkt ↗</a>` : ''}${s26 ? `<a href="${SF_SOURCE.url}" target="_blank" rel="noopener" class="hist__src">SofaScore ↗</a>` : ''}</span></header>
    <div class="hkpis">${kpis}</div>
    <div class="htabs" role="tablist" aria-label="Carreira">${tabs.map(([k, l], i) => `<button type="button" role="tab" id="${hid}-${k}" aria-controls="${hid}-p-${k}" aria-selected="${i === 0}" data-htab="${k}">${l}</button>`).join('')}</div>
    <div class="hpanel" role="tabpanel" id="${hid}-p-valor" aria-labelledby="${hid}-valor" data-panel="valor">${mvChart(pid, h) || '<p class="fin__note">Sem histórico de valor.</p>'}${injTxt}</div>
    ${s26 ? `<div class="hpanel" role="tabpanel" id="${hid}-p-ano" aria-labelledby="${hid}-ano" data-panel="ano" hidden>${sf}</div>` : ''}
    <div class="hpanel" role="tabpanel" id="${hid}-p-temp" aria-labelledby="${hid}-temp" data-panel="temp" hidden>
      <div class="hs__head" aria-hidden="true"><span>Ano</span><span>Clube</span><span>J</span><span>G</span><span>A</span><span>G+A</span></div>
      ${seasons}${bySeason.length > 6 ? `<button type="button" class="btn btn--ghost hmore" data-hmore>Ver todas as ${bySeason.length} temporadas</button>` : ''}
    </div>
    <div class="hpanel" role="tabpanel" id="${hid}-p-transf" aria-labelledby="${hid}-transf" data-panel="transf" hidden>${trs ? `<ol class="htl2">${trs}</ol>` : '<p class="fin__note">Sem transferências registradas.</p>'}</div>
  </section>`;
}
