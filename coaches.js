/* Prancheta Celeste — comissão técnica e departamentos do clube.
   Técnicos: COACH_DB (coachdb.js), com dados reais do Transfermarkt. O efeito de cada um no jogo é o quanto os
   times dele renderam acima ou abaixo do que o valor do elenco previa, em gols feitos e sofridos.
   O Cruzeiro de 2026 já carrega o efeito de Artur Jorge, então tudo é medido em relação a ele. */

const COACH_CRU0 = COACH_DB.find((c) => c.club === 'CRU') || { id: '0', nome: 'Artur Jorge', att: 1, df: 1, sal: 1.2, n: 0, ppj: 0, clubs: [], idade: 54, nat: 136 };
const coachById = (id) => COACH_DB.find((c) => c.id === id);
const isUserCoach = () => !!(S.mgr && S.mgr.role === 'tecnico');
function coachNow() { return (S.coach && coachById(S.coach.id)) || COACH_CRU0; }
const coachName = () => coachNow().nome;
const cruMatches = () => S.cru.length + (S.cupGames ? S.cupGames.length : 0);
// Treino (só para quem é o técnico): foco do trabalho da semana
const MGR_FOCO = {
  equilibrado: { nome: 'Equilibrado', att: 1, def: 1, desc: 'Sem ajuste.' },
  ofensivo: { nome: 'Ofensivo', att: 1.05, def: 1.04, desc: '+5% de gols esperados a favor, +4% contra.' },
  defensivo: { nome: 'Defensivo', att: 0.96, def: 0.94, desc: '−4% a favor, −6% contra.' },
  bolaparada: { nome: 'Bola parada', att: 1.025, def: 0.99, desc: '+2,5% a favor, −1% contra. Custa um pouco de energia.' },
};
// Departamentos (só para o dono): custo por rodada do Brasileirão, em R$ mi
const MGR_DEPT = {
  med: { nome: 'Departamento médico', niveis: ['Básico', 'Ampliado', 'Referência'], custo: [0, 0.25, 0.6], desc: ['Como está hoje.', '15% menos lesões; 20% de chance de antecipar cada retorno em uma partida.', '28% menos lesões; 35% de chance de antecipar cada retorno.'] },
  scout: { nome: 'Análise de mercado', niveis: ['Básica', 'Ampliada', 'Rede internacional'], custo: [0, 0.2, 0.45], desc: ['Como está hoje.', 'Pede 5% menos para fechar negócio.', 'Pede 10% menos para fechar negócio.'] },
};
const deptLevel = (k) => (S.mgr && S.mgr[k]) || 0;
const mgrMedFactor = () => [1, 0.85, 0.72][deptLevel('med')];
const mgrMedHeal = () => [0, 0.2, 0.35][deptLevel('med')];
const scoutDisc = () => [0, 0.05, 0.1][deptLevel('scout')];
const deptCost = () => Object.keys(MGR_DEPT).reduce((s, k) => s + MGR_DEPT[k].custo[deptLevel(k)], 0);

// Fator do técnico no motor de jogo, relativo ao técnico de 2026. Um técnico novo leva 4 jogos para implantar a ideia.
function coachFactor() {
  let att = 1, def = 1;
  if (!isUserCoach() && S.coach) {
    const c = coachNow(); const k = clamp((cruMatches() - S.coach.g0 + 1) / 4, 0.4, 1);
    att = (c.att / COACH_CRU0.att) ** k; def = (c.df / COACH_CRU0.df) ** k;
  }
  if (isUserCoach()) { const f = MGR_FOCO[S.mgr.foco || 'equilibrado']; att *= f.att; def *= f.def; }
  return { att, def };
}
const coachWageDelta = () => (isUserCoach() ? 0 : coachNow().sal - COACH_CRU0.sal);
const coachEmployed = (c) => !!c.club && c.club !== 'CRU';
// Multa: cerca de seis salários para tirar um técnico empregado; rescisão do atual: quatro salários
const coachFee = (c) => (coachEmployed(c) ? r1(c.sal * 6) : 0);
const coachSeverance = () => (isUserCoach() ? 0 : r1(coachNow().sal * 4));
const coachRating = (c) => Math.round((Math.log(c.att) - Math.log(c.df)) * 1000) / 10; // pontos percentuais de saldo
function coachAccept(c) {
  const vC = (TEAMS[c.club] && TEAMS[c.club].valorElenco) || null;
  const big = { FLA: 0.35, PAL: 0.35, BOT: 0.15, CAM: 0.1, COR: 0.05, SAO: 0.05, FLU: 0.05, INT: 0.05 }[c.club] || 0;
  return clamp(0.92 - big - (coachEmployed(c) ? 0.2 : 0) - (S.round >= 30 ? 0.1 : 0) + (S.lib && S.lib.groups ? 0.04 : 0), 0.15, 0.95);
}
const COACH_SWAPS_MAX = 1; // regulamento do Brasileirão: uma demissão de técnico por temporada
const coachSwapsLeft = () => COACH_SWAPS_MAX - ((S.coachLog || []).filter((x) => x.fired).length);
const natName = (id) => COACH_NAT[id] || '';

// Retrato do técnico (Transfermarkt), recortado do rosto aos ombros; sem foto, as iniciais
function coachPhoto(c, size = '') {
  const f = typeof COACH_FOTO !== 'undefined' && COACH_FOTO[c.id];
  const ini = esc((c.nome || '?').split(' ').filter((w) => w.length > 2 || /^[A-Z]/.test(w)).map((w) => w[0]).slice(0, 2).join(''));
  return `<span class="coach__ph ${size}" data-ini="${ini}">${f ? `<img src="https://img.a.transfermarkt.technology/portrait/big/${f}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
function coachCard(c, cur) {
  const r = coachRating(c); const att = Math.round((c.att - 1) * 1000) / 10, def = Math.round((1 - c.df) * 1000) / 10;
  const sgn = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${String(Math.abs(x)).replace('.', ',')}%`;
  const clubs = c.clubs.slice(0, 3).map(([id, n]) => `${esc(club(id) ? club(id).nome : id)} (${n})`).join(', ');
  const tried = S.coachTries && S.coachTries[c.id] != null && S.round - S.coachTries[c.id] < 5;
  const fee = coachFee(c), sev = coachSeverance();
  const act = cur ? '<span class="badge badge--win">No comando</span>'
    : isUserCoach() ? ''
    : tried ? `<span class="mcard__note">Recusou há pouco. Nova conversa a partir da ${S.coachTries[c.id] + 6}ª rodada.</span>`
    : coachSwapsLeft() <= 0 ? '<span class="mcard__note">Limite de trocas da temporada atingido.</span>'
    : `<button class="btn btn--primary" data-coach="${c.id}">Contratar</button>`;
  return `<article class="coach ${cur ? 'is-cur' : ''}">
    <header class="coach__head">${coachPhoto(c)}<div><h4>${esc(c.nome)}</h4><p>${[c.idade ? `${c.idade} anos` : '', natName(c.nat)].filter(Boolean).join(' · ')}</p></div></header>
    <p class="coach__club">${c.club ? `${crest(c.club, 'sm')} ${esc(club(c.club).nome)}` : `<span class="badge">Livre</span> último clube: ${esc(club(c.last) ? club(c.last).nome : '—')}`}</p>
    <dl class="coach__nums">
      <div><dt>Saldo vs. elenco</dt><dd class="${r > 0 ? 'up' : r < 0 ? 'down' : ''}">${sgn(r)}</dd></div>
      <div><dt>Ataque</dt><dd>${sgn(att)}</dd></div><div><dt>Defesa</dt><dd>${sgn(def)}</dd></div>
      <div><dt>Pontos/jogo</dt><dd>${String(c.ppj).replace('.', ',')}</dd></div>
    </dl>
    <p class="coach__meta">${c.n} jogos de liga em 2025 e 2026: ${clubs}. Salário estimado ${money(c.sal)}/mês${cur ? '' : `${fee ? ` · multa ${money(fee)}` : ''} · aceita: ${chanceLabel(coachAccept(c))}`}.</p>
    <div class="coach__act">${act}</div>
  </article>`;
}
let coachFilter = 'todos', coachN = 9;
function renderCoaches() {
  const box = $('#coachBody'); if (!box) return;
  const cur = coachNow();
  const list = COACH_DB.filter((c) => c.id !== cur.id && (coachFilter === 'todos' || (coachFilter === 'livres' ? !c.club : coachEmployed(c))))
    .sort((a, b) => coachRating(b) - coachRating(a));
  const note = isUserCoach() ? 'Você é o técnico. Para trocar de comando, assuma como dono da SAF na Gestão.'
    : `Trocas restantes nesta temporada: ${Math.max(0, coachSwapsLeft())}. Trocar custa a rescisão de ${esc(cur.nome)} (${money(coachSeverance())}) mais a multa do novo técnico, se ele estiver empregado.`;
  box.innerHTML = `<div class="coach__now">${isUserCoach() ? `<article class="coach is-cur"><header class="coach__head"><span class="coach__ph is-you" data-ini="EU" aria-hidden="true"></span><div><h4>Você</h4><p>Técnico do Cruzeiro</p></div></header><p class="coach__meta">Escolha o foco do treino na Gestão. O efeito do técnico da base de 2026 fica de fora: o resultado é seu.</p></article>` : coachCard(cur, true)}</div>
    <p class="mk__dek">${note}</p>
    <div class="seg" role="radiogroup" aria-label="Filtrar técnicos">${[['todos', 'Todos'], ['livres', 'Livres'], ['empregados', 'Empregados']].map(([k, l]) => `<button role="radio" data-coachf="${k}" aria-pressed="${coachFilter === k}" aria-checked="${coachFilter === k}">${l}</button>`).join('')}</div>
    <div class="coach__grid">${list.slice(0, coachN).map((c) => coachCard(c, false)).join('')}</div>
    ${list.length > coachN ? `<button class="btn btn--ghost" data-act="coach-more">Ver mais ${Math.min(9, list.length - coachN)} técnicos</button>` : ''}
    <p class="fine">Como a nota é feita: gols feitos e sofridos de cada técnico na Série A e na Série B de 2025 e 2026 (Transfermarkt), comparados com o que o valor dos dois elencos e o mando previam (regressão do modelo, R² ${String(FIT.reg.r2a).replace('.', ',')} no ataque). Quem dirigiu poucos jogos fica perto da média. Teto de 8% para cada lado.</p>`;
}
function hireCoach(id) {
  const c = coachById(id); if (!c || isUserCoach()) return;
  const fee = coachFee(c), sev = coachSeverance(), tot = r1(fee + sev), p = coachAccept(c);
  confirmBox(`Contratar ${c.nome}?`, `Custo agora: ${money(tot)} (${fee ? `multa de ${money(fee)} ao ${club(c.club).nome} + ` : ''}rescisão de ${money(sev)} com ${coachName()}). Salário de ${money(c.sal)} por mês, ${c.sal >= coachNow().sal ? `${money(r1(c.sal - coachNow().sal))} a mais` : `${money(r1(coachNow().sal - c.sal))} a menos`} que o atual. Chance de ele aceitar: ${chanceLabel(p)}.`, 'Fazer a proposta', () => {
    S.coachTries = S.coachTries || {};
    if (rand() > p) {
      S.coachTries[id] = S.round;
      pushNews({ tag: 'info', kicker: 'Técnico', title: `${c.nome} recusa a proposta do Cruzeiro`, dek: c.club ? `O ${club(c.club).nome} não liberou, e ele preferiu cumprir o contrato.` : 'Ele preferiu esperar outra oportunidade.', img: 'cru' });
      save(); renderAll(); return toast(`${c.nome} recusou.`);
    }
    const old = coachNow();
    finExtra('tecnico', -tot);
    S.coachLog = S.coachLog || []; S.coachLog.push({ r: S.round, out: old.id, in: c.id, fired: true, custo: tot });
    S.coach = { id: c.id, g0: cruMatches(), r: S.round };
    if (S.mgr && S.mgr.role) { const better = coachRating(c) - coachRating(old); S.mgr.torcida = clamp100(S.mgr.torcida + (better > 2 ? 6 : better < -2 ? -4 : 2)); S.mgr.moral = clamp100(S.mgr.moral - 2); }
    pushNews({ tag: 'win', kicker: 'Técnico', title: `${c.nome} é o novo técnico do Cruzeiro`, dek: `${old.nome} deixa o clube. ${c.club ? `O Cruzeiro pagou a multa ao ${club(c.club).nome}. ` : ''}Custo da troca: ${money(tot)}. Nos jogos de liga de 2025 e 2026, os times dele renderam ${coachRating(c) >= 0 ? 'acima' : 'abaixo'} do que o valor do elenco previa (${String(coachRating(c)).replace('.', ',')} pontos no saldo). A ideia de jogo leva uns quatro jogos para entrar.`, img: 'cru' });
    save(); renderAll(); toast(`${c.nome} assinou com o Cruzeiro.`);
  });
}
