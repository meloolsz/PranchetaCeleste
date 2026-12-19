/* Prancheta Celeste — mercado vivo.
   Com a janela aberta, outros clubes fazem propostas espontâneas pelos jogadores do Cruzeiro
   (valem 3 rodadas). Na venda, você faz a contraproposta com o valor que quiser e vê a chance
   de o clube topar. Contratos que terminam no ano podem ser renovados durante a temporada.
   Liberar um jogador custa a multa rescisória: metade dos salários até o fim do contrato
   (cláusula compensatória da Lei Pelé, aqui simplificada). */

const FOREIGN_BUYERS = ['Clube de Portugal', 'Clube da Arábia Saudita', 'Clube da MLS', 'Clube da Europa', 'Clube do México'];
const OFFER_LIFE = 3, OFFER_MAX = 3;

/* ---------- multa rescisória ---------- */
function monthsLeft(pid) {
  const cy = typeof contractYear === 'function' ? contractYear(pid) : S.yr; const d = roundDate(Math.min(S.round, 37));
  const y = d.getFullYear(), m = d.getMonth(); // 0 = janeiro
  return Math.max(0, (cy - y) * 12 + (11 - m) + 1);
}
const isLoanPid = (pid) => (typeof isLoanIn === 'function' ? isLoanIn(pid) : !!PLAYER[pid].emprestimo);
function releaseCost(pid) {
  if (isLoanPid(pid)) return 0;
  const sal = PLAYER[pid].sal || 150; // mil reais por mês
  return Math.round(0.5 * (sal / 1000) * monthsLeft(pid) * 10) / 10;
}
function releasePlayer(pid) {
  const p = PLAYER[pid]; const cost = releaseCost(pid);
  if (cost) finExtra('rescisao', -cost);
  closeDlg('fichaDlg'); removeFromSquad(pid);
  pushNews({ tag: 'info', kicker: 'Elenco', pid, title: `${p.nome} é liberado pelo Cruzeiro`, dek: cost ? `A rescisão custa ${money(cost)}, metade dos salários até o fim do contrato. A folha fica mais leve a partir de agora.` : 'Fim do empréstimo antecipado, sem custo. A vaga no elenco fica livre.' });
  save(); renderAll();
}
function askRelease(pid) {
  const p = PLAYER[pid]; const cost = releaseCost(pid); const ml = monthsLeft(pid);
  const txt = cost
    ? `Multa rescisória de ${money(cost)} (metade de ${ml} ${ml === 1 ? 'mês' : 'meses'} de salário até o fim do contrato). ${cost > S.fin.caixa ? 'O caixa fica negativo e o clube toma empréstimo. ' : ''}Não dá para desfazer.`
    : 'Ele é emprestado: o empréstimo termina agora, sem custo. Não dá para desfazer.';
  confirmBox(`Liberar ${p.nome}?`, txt, cost ? `Liberar por ${money(cost)}` : 'Liberar', () => releasePlayer(pid));
}

/* ---------- renovação durante a temporada ---------- */
const canRenewNow = (pid) => inSquad(pid) && !isLoanPid(pid) && typeof contractYear === 'function' && contractYear(pid) <= S.yr && !(S.mk.renewTry && S.mk.renewTry[pid] != null && S.round - S.mk.renewTry[pid] < 5);
function renewChance(pid) {
  const p = PLAYER[pid]; const ps = S.ps[pid] || {}; const age = typeof ageOf === 'function' ? ageOf(p) : p.idade || 27;
  let c = 0.82;
  if (S.round >= 6 && (ps.jogos || 0) < S.round / 4) c -= 0.3; // joga pouco: quer sair
  if (age >= 32) c += 0.12;
  if (S.mgr && S.mgr.role) c += ((S.mgr.moral || 60) - 60) / 200;
  if (typeof posOf === 'function' && S.round >= 8 && posOf(CRU) >= 15) c -= 0.12;
  return Math.max(0.15, Math.min(0.97, c));
}
function askRenew(pid) {
  const p = PLAYER[pid]; const rc = renewCost(pid); const ch = renewChance(pid);
  confirmBox(`Renovar com ${p.nome}?`, `Proposta: contrato até ${S.yr + rc.anos}, salário de ${salTxt(rc.sal)} (hoje ${salTxt(p.sal || 150)}) e luvas de ${money(rc.luvas)}. Chance de ele aceitar: ${Math.round(ch * 100)}%.`, 'Enviar proposta', () => {
    S.mk.renewTry = S.mk.renewTry || {}; S.mk.renewTry[pid] = S.round;
    if (rand() < ch) {
      S.ct = S.ct || {}; S.ct[pid] = S.yr + rc.anos; p.sal = rc.sal; finExtra('luvas', -rc.luvas);
      if (S.ss && S.ss.exp) S.ss.exp = S.ss.exp.filter((x) => x !== pid);
      pushNews({ tag: 'win', kicker: 'Elenco', pid, title: `${p.nome} renova com o Cruzeiro até ${S.yr + rc.anos}`, dek: `Novo salário de ${salTxt(rc.sal)} e luvas de ${money(rc.luvas)}.` });
      toast(`${p.nome} renovou até ${S.yr + rc.anos}.`);
    } else {
      pushNews({ tag: 'alert', kicker: 'Elenco', pid, title: `${p.nome} recusa a renovação por enquanto`, dek: 'O estafe do jogador quer esperar. A diretoria pode voltar a conversar daqui a cinco rodadas.' });
      toast(`${p.nome} recusou. Dá para tentar de novo em 5 rodadas.`);
    }
    closeDlg('fichaDlg'); save(); renderAll();
  });
}

/* ---------- propostas espontâneas ---------- */
function formOf(pid) { const v = S.lg && S.lg.p[pid]; return v && v[2] ? v[3] / v[2] / 10 : 6.5; }
function marketTick() {
  const mk = S.mk;
  mk.offers.forEach((o) => { if (o.status === 'aberta' && o.exp != null && o.exp < S.round) o.status = 'expirada'; });
  if (!windowOpen()) return;
  ensureOffers(); // as propostas fixas da janela chegam antes das espontâneas
  const open = mk.offers.filter((o) => o.status === 'aberta' && inSquad(o.pid));
  if (open.filter((o) => o.exp != null).length >= OFFER_MAX || rand() > 0.38) return; // o limite vale para as espontâneas
  const taken = new Set(open.map((o) => o.pid));
  const cand = S.squad.filter((id) => !taken.has(id) && !isLoanPid(id) && (PLAYER[id].valor || 0) >= 0.8);
  if (!cand.length) return;
  const pid = weightedPick(cand, (id) => Math.pow(PLAYER[id].valor || 1, 0.8) * Math.max(0.3, formOf(id) - 5.5));
  const p = PLAYER[pid]; const big = (p.valor || 0) >= 8;
  const rivals = Object.keys(TEAMS).filter((id) => id !== CRU);
  const clube = big && rand() < 0.65 ? pick(FOREIGN_BUYERS) : club(weightedPick(rivals, (id) => Math.pow(((TEAMS[id].atk || 75) + (TEAMS[id].def || 75)) / 2 - 65, 2))).nome;
  const valor = Math.max(1, Math.round((p.valor || 1) * FX_EUR * (0.72 + rand() * 0.45) * (formOf(pid) >= 7.2 ? 1.12 : 1)));
  mk.offers.push({ id: `${pid}-d${S.yr}-${S.round}`, pid, clube, valor, status: 'aberta', pediu: false, exp: S.round + OFFER_LIFE });
  pushNews({ tag: 'info', kicker: 'Mercado', pid, title: `${clube.startsWith('Clube') ? `Um ${clube.toLowerCase()}` : `O ${clube}`} faz proposta por ${p.nome}`, dek: `A oferta é de ${money(valor)} e vale até a ${S.round + OFFER_LIFE}ª rodada. A decisão está no Mercado, na aba Propostas.` });
}

/* ---------- contraproposta na venda ---------- */
let counterOf = null;
function counterChance(o, v) { const r = v / o.valor; return Math.max(0.04, Math.min(0.95, 1.02 - (r - 1) * 2.1)); }
function counterDlg() {
  let d = document.getElementById('counterDlg');
  if (!d) {
    d = document.createElement('dialog'); d.className = 'dlg dlg--counter'; d.id = 'counterDlg'; d.setAttribute('aria-labelledby', 'counterTitle');
    d.innerHTML = '<div class="dlg__in"><button class="dlg__x" data-close="counterDlg" aria-label="Fechar">×</button><div id="counterBody"></div></div>';
    document.body.appendChild(d);
    d.addEventListener('input', (e) => { if (e.target.id === 'counterRange') renderCounterVal(); });
  }
  return d;
}
function openCounter(id) {
  const o = S.mk.offers.find((x) => x.id === id); if (!o || o.status !== 'aberta') return;
  counterOf = o; counterDlg(); const p = PLAYER[o.pid];
  $('#counterBody').innerHTML = `
    <p class="eyebrow">Contraproposta</p>
    <h2 id="counterTitle">${esc(p.nome)}</h2>
    <p class="counter__lede">${esc(o.clube)} oferece <b>${money(o.valor)}</b>. Quanto você pede? Quanto mais alto, menor a chance de topar, e o clube pode desistir.</p>
    <label class="counter__lbl" for="counterRange">Seu pedido</label>
    <input type="range" id="counterRange" min="105" max="170" step="5" value="120" aria-describedby="counterOut">
    <div class="counter__out" id="counterOut" aria-live="polite"></div>
    <div class="dlg__acts"><button class="btn btn--primary" data-counter="send" data-autofocus>Enviar contraproposta</button><button class="btn btn--ghost" data-close="counterDlg">Voltar</button></div>`;
  renderCounterVal(); openDlg('counterDlg');
}
function counterValue() { const r = +$('#counterRange').value; return Math.round(counterOf.valor * r / 100 * 10) / 10; }
function renderCounterVal() {
  const v = counterValue(); const ch = counterChance(counterOf, v);
  $('#counterOut').innerHTML = `<b>${money(v)}</b><span>chance de aceitar <i class="${ch >= 0.6 ? 'is-good' : ch >= 0.3 ? 'is-mid' : 'is-bad'}">${Math.round(ch * 100)}%</i></span>`;
}
function sendCounter() {
  const o = counterOf; if (!o) return; const v = counterValue(); const p = PLAYER[o.pid];
  o.pediu = true; closeDlg('counterDlg');
  if (rand() < counterChance(o, v)) { o.valor = v; o.status = 'aceita'; sell(o.pid, v, o.clube); toast(`${o.clube} aceitou: ${p.nome} vendido por ${money(v)}.`); return; }
  if (rand() < 0.5) { o.status = 'retirada'; toast(`${o.clube} achou caro e desistiu de ${p.nome}.`); }
  else toast(`${o.clube} recusou a contraproposta e mantém a oferta de ${money(o.valor)}.`);
  save(); renderMarket();
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-counter="send"]'); if (b) sendCounter(); });
