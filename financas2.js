/* Prancheta Celeste — bolso do dono e fair play financeiro.
   Bolso do dono: o acionista topa colocar até um teto por temporada, e o patrimônio que ele
   reserva para o futebol acaba. O teto do ano seguinte sobe com títulos e boa campanha e cai com
   fracasso, rebaixamento e dívida alta.
   Fair play financeiro (regra do jogo, no espírito do sistema de sustentabilidade da CBF): ao fim
   de cada turno, o custo do futebol (folha, parcelas de transferências e entradas de compras) não
   pode passar de 70% da receita própria. Aporte não conta como receita. Cada estouro pesa mais:
   multa; multa e proibição de registrar reforços; multa e perda de 3 pontos. Turno limpo apaga
   uma advertência. */

const DONO_PATR0 = 1200; // R$ mi que o acionista reserva para o futebol ao longo dos anos
const DONO_TETO0 = 150;  // teto da primeira temporada (em 2025 foram R$ 156,3 mi)
const FPF_LIMIT = 0.7;
const FPF_BAN_ROUNDS = 10;

function dono() {
  if (!S.dono) {
    const ja = r1((S.fin && S.fin.aportes) || 0); // saves antigos: o que já entrou conta nesta temporada
    S.dono = { yr: S.yr || 2027, teto: DONO_TETO0, usado: ja, patr: r1(Math.max(0, DONO_PATR0 - ja)), log: [] };
  }
  return S.dono;
}
const donoPend = () => (S.fin.pend || []).reduce((s, a) => s + a.valor, 0);
// quanto ainda dá para pedir nesta temporada
function donoLeft() { const D = dono(); return Math.max(0, Math.floor(Math.min(D.teto - D.usado - donoPend(), D.patr - donoPend()))); }
function donoOnAporte(a) { const D = dono(); D.usado = r1(D.usado + a.valor); if (a.tipo !== 'emprestimo') D.patr = r1(Math.max(0, D.patr - a.valor)); }
// virada de temporada: o teto novo depende do ano que passou
function donoNewSeason(h) {
  const D = dono(); let t = DONO_TETO0; const why = [];
  const add = (v, txt) => { t += v; why.push(`${v > 0 ? '+' : '−'}${money(Math.abs(v))} ${txt}`); };
  if (h) {
    if (h.pos === 1) add(80, h.div === 'B' ? 'pelo título da Série B' : 'pelo título brasileiro');
    else if (h.div === 'A' && h.pos <= 4) add(30, 'pelo G-4');
    else if (h.div === 'A' && h.pos >= 17) add(-60, 'pelo rebaixamento');
    else if (h.div === 'A' && h.pos >= 13) add(-30, 'pela campanha fraca');
    if (h.lib === 'campeão') add(80, 'pela Libertadores');
    if (h.cdb === 'campeão') add(40, 'pela Copa do Brasil');
    if (h.min === 'campeão') add(15, 'pelo Mineiro');
  }
  if (typeof debtTotal === 'function' && debtTotal(S.fin.divida) > 1500) add(-30, 'pela dívida acima de R$ 1,5 bi');
  D.teto = Math.max(40, Math.min(320, t)); D.usado = 0; D.yr = (S.yr || 2027) + 1;
  D.log.unshift({ yr: D.yr, teto: D.teto, why });
  S.fin.aportes = 0;
  pushNews({ tag: D.teto >= DONO_TETO0 ? 'win' : 'alert', kicker: 'Finanças', img: 'cru', title: `Pedro Lourenço define teto de ${money(D.teto)} em aportes para ${D.yr}`,
    dek: `${why.length ? `Na conta do acionista: ${why.join(', ')}. ` : ''}Do patrimônio reservado ao futebol, restam ${money(D.patr)}.` });
}

/* ---------- fair play financeiro ---------- */
function fpf() { if (!S.fpf) S.fpf = { strikes: 0, ban: -1, log: [], from: 0, carry: 0 }; return S.fpf; }
function fpfWindow(from, to) {
  const H = (S.fin.hist || []).filter((h) => h.r >= from && h.r <= to);
  let rec = 0, cost = 0;
  H.forEach((h) => {
    rec += Object.values(h.ent).reduce((a, b) => a + b, 0) + Object.entries(h.extra || {}).filter(([k, v]) => v > 0 && k !== 'compras').reduce((a, [, v]) => a + v, 0);
    cost += h.sai.folha + h.sai.transf + Math.max(0, -((h.extra || {}).compras || 0));
  });
  return { rec: r1(rec), cost: r1(cost), ratio: rec > 0 ? cost / rec : 0, n: H.length };
}
const fpfBanned = () => S.fpf && S.fpf.ban >= S.round;
// reforço novo fica travado durante a punição (renovar e subir da base continuam liberados)
function fpfBlocks(p) {
  if (!fpfBanned() || !p || ['renovar', 'base', 'retorno', 'cedido'].includes(p.tipo)) return false;
  toast(`Punição do fair play financeiro: o Cruzeiro não pode registrar reforços até a ${S.fpf.ban + 1}ª rodada.`);
  return true;
}
function fpfCheck(r) {
  if (r !== 18 && r !== 37) return;
  const F = fpf(); const w = fpfWindow(F.from, r); F.from = r + 1;
  const turno = r === 18 ? '1º turno' : '2º turno';
  if (w.ratio <= FPF_LIMIT) {
    const had = F.strikes; F.strikes = Math.max(0, F.strikes - 1);
    F.log.unshift({ yr: S.yr || 2027, turno, ratio: w.ratio, ok: true });
    if (had) pushNews({ tag: 'win', kicker: 'Fair play financeiro', img: 'cru', title: `Cruzeiro fecha o ${turno} dentro do fair play financeiro`, dek: `O custo do futebol ficou em ${Math.round(w.ratio * 100)}% da receita. Uma advertência sai da ficha do clube.` });
    return;
  }
  F.strikes++; const excess = r1(w.cost - w.rec * FPF_LIMIT); const multa = r1(Math.max(5, excess * 0.3));
  finExtra('fpf', -multa);
  const pena = [`multa de ${money(multa)}`];
  if (F.strikes >= 2) {
    if (r === 37) { F.banNext = FPF_BAN_ROUNDS; pena.push(`proibição de registrar reforços nas ${FPF_BAN_ROUNDS} primeiras rodadas da próxima temporada`); }
    else { F.ban = S.round + FPF_BAN_ROUNDS - 1; pena.push(`proibição de registrar reforços por ${FPF_BAN_ROUNDS} rodadas`); }
  }
  if (F.strikes >= 3) {
    if (r === 37) { F.carry -= 3; pena.push('perda de 3 pontos no início da próxima temporada'); }
    else { const t = S.table[CRU]; t.pts -= 3; t.adj = (t.adj || 0) - 3; pena.push('perda de 3 pontos no Brasileirão'); }
  }
  F.log.unshift({ yr: S.yr || 2027, turno, ratio: w.ratio, ok: false, pena });
  pushNews({ tag: 'alert', kicker: 'Fair play financeiro', img: 'cru', title: `Cruzeiro estoura o fair play financeiro e é punido com ${pena[pena.length - 1]}`,
    dek: `No ${turno}, o custo do futebol foi de ${money(w.cost)}, ${Math.round(w.ratio * 100)}% da receita de ${money(w.rec)} (o limite é ${Math.round(FPF_LIMIT * 100)}%). Aporte do acionista não conta como receita. Punição: ${pena.join('; ')}. ${F.strikes >= 3 ? '' : 'A próxima infração pesa mais.'}` });
}
function fpfNewSeason() { const F = fpf(); F.from = 0; F.ban = F.banNext ? F.banNext - 1 : -1; F.banNext = 0; }
function fpfApplyCarry() { const F = fpf(); if (!F.carry) return; const t = S.table[CRU]; t.pts += F.carry; t.adj = (t.adj || 0) + F.carry; F.carry = 0; }

function finPanelsHtml() {
  const D = dono(); const F = fpf(); const left = donoLeft();
  const r = S.round; const from = F.from; const w = fpfWindow(from, r - 1); const pct = Math.round(w.ratio * 100);
  const nextCheck = r <= 18 ? 19 : 38;
  const gauge = Math.min(100, Math.round((w.ratio / 1) * 100));
  const lvl = w.ratio > FPF_LIMIT ? 'is-bad' : w.ratio > FPF_LIMIT - 0.08 ? 'is-warn' : 'is-ok';
  const dLog = D.log[0];
  return `<div class="fin2" id="fin2">
    <article class="fin2__card">
      <h3>Bolso do dono</h3>
      <p class="fin2__big">${money(left)} <small>disponíveis para aporte em ${D.yr}</small></p>
      <div class="fin2__bar" role="img" aria-label="Usado ${money(D.usado)} de ${money(D.teto)}"><span style="width:${Math.min(100, (100 * (D.usado + donoPend())) / Math.max(1, D.teto))}%"></span></div>
      <p class="fin__note">Teto da temporada: <b>${money(D.teto)}</b> · já pedido: ${money(r1(D.usado + donoPend()))}. Patrimônio que o acionista reserva ao futebol: <b>${money(D.patr)}</b> (aporte de capital sai dele de vez; empréstimo volta com juros).${dLog && dLog.why.length ? ` O teto de ${dLog.yr} levou em conta: ${esc(dLog.why.join(', '))}.` : ' O teto do ano seguinte sobe com títulos e boa campanha e cai com fracasso, rebaixamento e dívida alta.'}</p>
    </article>
    <article class="fin2__card">
      <h3>Fair play financeiro</h3>
      <p class="fin2__big ${lvl}">${w.n ? `${pct}%` : '—'} <small>custo do futebol sobre a receita própria${w.n ? `, desde a ${from + 1}ª rodada` : ''}</small></p>
      <div class="fin2__bar fin2__bar--fpf ${lvl}" role="img" aria-label="${pct}% de um limite de ${Math.round(FPF_LIMIT * 100)}%"><span style="width:${gauge}%"></span><i style="left:${FPF_LIMIT * 100}%" title="Limite"></i></div>
      <p class="fin__note">Limite de ${Math.round(FPF_LIMIT * 100)}%, conferido ao fim de cada turno (próxima: ${nextCheck}ª rodada). Conta folha, parcelas e entradas de compras; aporte não conta como receita. ${F.strikes ? `<b>${F.strikes} advertência${F.strikes > 1 ? 's' : ''}</b> na ficha: a próxima infração traz ${F.strikes >= 2 ? 'perda de pontos' : 'proibição de registrar reforços'}.` : 'Ficha limpa.'}${fpfBanned() ? ` <b class="fin2__ban">Reforços proibidos até a ${F.ban + 1}ª rodada.</b>` : ''}</p>
    </article>
  </div>`;
}
