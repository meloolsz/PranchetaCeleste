/* Prancheta Celeste — resumo da campanha.
   Abre a área Jogo com o plantão (último resultado e próximo jogo, com atalho para escalar),
   a manchete da campanha em destaque, as últimas da campanha e a classificação resumida.
   A área Notícias fica só com o noticiário real. */

function lastCruGame() {
  const a = S.cru[S.cru.length - 1], b = (S.cupGames || [])[(S.cupGames || []).length - 1];
  if (!a) return b || null; if (!b) return a;
  const da = roundDate(a.round).getTime(); return b.date > da ? b : a;
}
const gameLine = (g) => `${esc(club(g.h).nome)} <b>${g.hg} x ${g.ag}</b> ${esc(club(g.a).nome)}${g.pens ? ' <small>(pênaltis)</small>' : ''}`;
function renderCapa() {
  const box = document.getElementById('capa'); if (!box) return;
  const nx = nextFixture(); const lg = lastCruGame();
  const res = lg ? (lg.gc > lg.go || (lg.pens && lg.pens.win) ? 'v' : lg.gc === lg.go && !lg.pens ? 'e' : 'd') : null;
  const strip = `<div class="capa__strip" role="region" aria-label="Plantão do Cruzeiro">
    <span class="capa__flag"><i aria-hidden="true"></i>Plantão</span>
    ${lg ? `<p class="capa__last capa__last--${res}"><span>Fim de jogo</span>${gameLine(lg)}</p>` : '<p class="capa__last"><span>Pré-temporada</span>O Cruzeiro se prepara para 2027</p>'}
    ${nx ? `<p class="capa__next"><span>Próximo jogo</span>${esc(fmtDate(nx.date))} · ${nx.home ? `Cruzeiro x ${esc(club(nx.oppId).nome)}` : `${esc(club(nx.oppId).nome)} x Cruzeiro`}<small>${esc(nx.label || '')}</small></p>
      <button type="button" class="btn btn--primary capa__go" data-capa="jogar">Escalar e jogar</button>` : '<p class="capa__next"><span>Temporada</span>encerrada</p>'}
  </div>`;
  const news = (S.news || []); const lead = news[0];
  const side = news.slice(1, 6);
  const table = typeof standings === 'function' ? standings() : [];
  const ci = table.findIndex((r) => r.id === CRU);
  const rows = table.slice(0, 4).map((r, i) => [r, i]); if (ci >= 4) rows.push([table[ci], ci]);
  const mini = S.round ? `<div class="capa__table"><h3>${esc(typeof leagueName === 'function' ? leagueName() : 'Brasileirão')} · ${S.round}ª rodada</h3>
    <ol>${rows.map(([r, i]) => `<li class="${r.id === CRU ? 'is-cru' : ''}${i === 4 && ci >= 5 ? ' is-gap' : ''}"><span class="capa__pos">${i + 1}</span>${crest(r.id, 'sm')}<span class="capa__club">${esc(TEAMS[r.id].nome)}</span><b>${r.pts}</b></li>`).join('')}</ol>
    <button type="button" class="linkbtn" data-capa="tabela">Ver a classificação</button></div>` : '';
  box.innerHTML = `${strip}
    <div class="capa__grid">
      <div class="capa__lead">${lead ? storyHtml(lead, 'story--lead') : ''}</div>
      <aside class="capa__side" aria-labelledby="capaUlt">
        <h3 id="capaUlt">Últimas da campanha</h3>
        <ul>${side.map((n) => `<li><a href="#materia" data-article="${registerArticle(n)}" class="story--${n.tag}"><small>${esc(n.kicker || '')}</small>${esc(n.title)}</a></li>`).join('')}</ul>
        ${mini}
      </aside>
    </div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-capa]'); if (!b) return;
  if (b.dataset.capa === 'jogar') goTo('jogo');
  if (b.dataset.capa === 'tabela') goTo('tabela');
});
