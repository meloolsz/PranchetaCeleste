/* Prancheta Celeste — Campeonato Mineiro.
   Fórmula das últimas edições: 12 clubes em três grupos de quatro. Na primeira fase, cada clube
   enfrenta os oito dos outros grupos (8 rodadas, de janeiro ao começo de fevereiro). Os líderes dos
   grupos e o melhor segundo vão à semifinal; semifinal e final são em ida e volta, com o mando do
   segundo jogo para a melhor campanha. Na semi, agregado empatado classifica a melhor campanha;
   na final, vai para os pênaltis. Participantes de 2027 a confirmar pela FMF: a lista segue as
   edições recentes. */

const MIN_T = {
  TOM: { n: 'Tombense', v: 3.5, est: 'Almeidão', cid: 'Tombos', cores: ['#C8102E', '#FFFFFF'] },
  URT: { n: 'URT', v: 2, est: 'Zama Maciel', cid: 'Patos de Minas', cores: ['#7A1E3A', '#FFFFFF'] },
  POU: { n: 'Pouso Alegre', v: 2, est: 'Manduzão', cid: 'Pouso Alegre', cores: ['#C8102E', '#161616'] },
  DEM: { n: 'Democrata-GV', v: 1.5, est: 'Mamudão', cid: 'Governador Valadares', cores: ['#161616', '#FFFFFF'] },
  UBE: { n: 'Uberlândia', v: 1.5, est: 'Parque do Sabiá', cid: 'Uberlândia', cores: ['#2E7D32', '#FFFFFF'] },
  BET: { n: 'Betim', v: 1.2, cid: 'Betim', cores: ['#E8C300', '#161616'] },
  NOR: { n: 'North', v: 1, cid: 'Montes Claros', cores: ['#0A3A8C', '#FFFFFF'] },
  IPA: { n: 'Ipatinga', v: 1.5, est: 'Ipatingão', cid: 'Ipatinga', cores: ['#0A3A8C', '#E8C300'] },
};
Object.entries(MIN_T).forEach(([id, d]) => addForeign(id, { ...d, c: 'BRA' }));
const MIN_CLUBS = ['CRU', 'CAM', 'AME', 'ATH', ...Object.keys(MIN_T)];
COMP_NAME.min = 'Campeonato Mineiro';
CARD_COMP.min = 'Mineiro';
const MIN_PRIZE = { campeao: 4, vice: 1.5 }; // R$ milhões
// datas: primeira fase antes e entre as primeiras rodadas do Brasileirão; semi e final até março
const MIN_DAYS = [[0, 10], [0, 14], [0, 17], [0, 21], [0, 24], [0, 27], [1, 4], [1, 12], [1, 19], [1, 22], [2, 1], [2, 11]];
const minDate = (yr, i) => Date.UTC(yr, MIN_DAYS[i][0], MIN_DAYS[i][1]);

// tabela da primeira fase: as 48 partidas entre grupos em 8 rodadas, cada clube jogando uma por rodada
function minSchedule(groups) {
  const gOf = {}; groups.forEach((g, gi) => g.forEach((id) => (gOf[id] = gi)));
  const teams = groups.flat();
  const all = []; teams.forEach((a, i) => teams.slice(i + 1).forEach((b) => { if (gOf[a] !== gOf[b]) all.push([a, b]); }));
  for (let tries = 0; tries < 400; tries++) {
    const left = shuffle(all.slice()); const rounds = []; let ok = true;
    for (let r = 0; r < 8 && ok; r++) {
      const pick = []; const used = new Set();
      const dfs = (i) => {
        if (pick.length === 6) return true;
        for (let k = i; k < left.length; k++) {
          const [a, b] = left[k]; if (used.has(a) || used.has(b)) continue;
          used.add(a); used.add(b); pick.push(k);
          if (dfs(k + 1)) return true;
          used.delete(a); used.delete(b); pick.pop();
        }
        return false;
      };
      if (!dfs(0)) { ok = false; break; }
      rounds.push(pick.map((k) => left[k]));
      pick.sort((x, y) => y - x).forEach((k) => left.splice(k, 1));
    }
    if (!ok) continue;
    // mando: o Cruzeiro alterna casa e fora; os outros, por sorteio
    return rounds.map((rd, r) => rd.map(([a, b]) => {
      if (a === CRU || b === CRU) { const opp = a === CRU ? b : a; return r % 2 === 0 ? { h: CRU, a: opp } : { h: opp, a: CRU }; }
      return rand() < 0.5 ? { h: a, a: b } : { h: b, a: a };
    }));
  }
  return null;
}
function freshMin(yr) {
  yr = yr || (typeof SEASON !== 'undefined' ? SEASON.yr : 2027);
  // cabeças de chave: Cruzeiro, Atlético e América em grupos diferentes
  const pots = shuffle(['CRU', 'CAM', 'AME']); const rest = shuffle(MIN_CLUBS.filter((id) => !pots.includes(id)));
  const groups = pots.map((p, i) => [p, ...rest.slice(i * 3, i * 3 + 3)]);
  const table = {}; MIN_CLUBS.forEach((id) => (table[id] = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0 }));
  return { yr, groups, fx: minSchedule(groups), table, r: 0, stage: 'fase', leg: 0, ties: [], final: null, champ: null, vice: null, prize: 0 };
}
const minSort = (T) => (a, b) => T[b].pts - T[a].pts || T[b].v - T[a].v || (T[b].gp - T[b].gc) - (T[a].gp - T[a].gc) || T[b].gp - T[a].gp;
function minStandings() { const M = S.min; return MIN_CLUBS.slice().sort(minSort(M.table)); }
function minApplyScore(h, a, hg, ag) {
  const T = S.min.table; const H = T[h], A = T[a];
  H.j++; A.j++; H.gp += hg; H.gc += ag; A.gp += ag; A.gc += hg;
  if (hg > ag) { H.v++; H.pts += 3; A.d++; } else if (hg < ag) { A.v++; A.pts += 3; H.d++; } else { H.e++; A.e++; H.pts++; A.pts++; }
}
// classificados: os três líderes e o melhor segundo, ordenados pela campanha
function minQualified() {
  const M = S.min; const srt = minSort(M.table);
  const byG = M.groups.map((g) => g.slice().sort(srt));
  const leaders = byG.map((g) => g[0]); const best2 = byG.map((g) => g[1]).sort(srt)[0];
  return leaders.concat(best2).sort(srt);
}
// a = mando no primeiro jogo (pior campanha); b = mando no segundo (melhor campanha)
const minTie = (better, worse) => ({ a: worse, b: better, l1: null, l2: null, w: null, pen: false });
function minFixture() {
  const M = S.min; if (!M || !M.fx || M.yr !== SEASON.yr) return null;
  if (M.stage === 'fase' && M.r < 8) {
    const m = M.fx[M.r].find((x) => x.h === CRU || x.a === CRU); if (!m) return null;
    return { comp: 'min', key: 'min' + M.r, kind: 'fase', r: M.r, home: m.h === CRU, oppId: m.h === CRU ? m.a : m.h, date: new Date(minDate(M.yr, M.r)), label: `Campeonato Mineiro · ${M.r + 1}ª rodada` };
  }
  if (M.stage === 'semi' || M.stage === 'final') {
    const t = M.stage === 'semi' ? cruTie(M.ties) : M.final && (M.final.a === CRU || M.final.b === CRU) ? M.final : null; if (!t) return null;
    const i = (M.stage === 'semi' ? 8 : 10) + M.leg; const fin = M.stage === 'final';
    return { comp: 'min', key: `min${M.stage}${M.leg}`, kind: M.stage, phase: M.stage, leg: M.leg, tie: t, home: M.leg === 0 ? t.a === CRU : t.b === CRU, oppId: t.a === CRU ? t.b : t.a,
      decisive: fin && M.leg === 1, date: new Date(minDate(M.yr, i)), label: `Campeonato Mineiro · ${M.leg ? 'volta' : 'ida'} da ${fin ? 'final' : 'semifinal'}` };
  }
  return null;
}
// leva o campeonato adiante sem o Cruzeiro em campo (eliminado), até a data do próximo jogo dele
function minCatchUp(until) {
  const M = S.min; if (!M || !M.fx || M.yr !== SEASON.yr) return;
  for (let guard = 0; guard < 6; guard++) {
    if (!['semi', 'final'].includes(M.stage)) return;
    const i = (M.stage === 'semi' ? 8 : 10) + M.leg; if (minDate(M.yr, i) >= until) return;
    if (minFixture()) return; // o Cruzeiro joga esta: fica para o jogo dele
    minKoLeg(null, null);
  }
}
function minKoLeg(cruRes, penW) {
  const M = S.min; const ties = M.stage === 'semi' ? M.ties : [M.final];
  ties.forEach((t) => {
    const isCru = t.a === CRU || t.b === CRU;
    if (M.leg === 0) t.l1 = isCru && cruRes ? cruRes : (({ hg, ag }) => [hg, ag])(quickSim(t.a, t.b));
    else t.l2 = isCru && cruRes ? cruRes : (({ hg, ag }) => [hg, ag])(quickSim(t.b, t.a));
  });
  if (M.leg === 0) { M.leg = 1; return; }
  ties.forEach((t) => {
    const ga = t.l1[0] + t.l2[1], gb = t.l1[1] + t.l2[0];
    t.w = ga > gb ? t.a : gb > ga ? t.b : null;
    if (!t.w) { if (M.stage === 'semi') t.w = t.b; else { t.pen = true; t.w = (t.a === CRU || t.b === CRU) && penW ? penW : penPick(t.a, t.b); } }
  });
  if (M.stage === 'semi') {
    const q = minQualified(); const [w1, w2] = M.ties.map((t) => t.w); const better = q.indexOf(w1) < q.indexOf(w2) ? w1 : w2;
    M.final = minTie(better, better === w1 ? w2 : w1); M.stage = 'final'; M.leg = 0;
    const cruT = cruTie(M.ties);
    if (cruT && cruT.w !== CRU) pushNews({ tag: 'loss', kicker: 'Campeonato Mineiro', img: 'cru', title: `Cruzeiro cai na semifinal do Mineiro para o ${club(cruT.w).nome}`, dek: `A decisão do estadual fica entre ${club(M.final.b).nome} e ${club(M.final.a).nome}.` });
    return;
  }
  const t = M.final; M.champ = t.w; M.vice = t.w === t.a ? t.b : t.a; M.stage = 'fim';
  if (M.champ === CRU) {
    M.prize = r1(M.prize + MIN_PRIZE.campeao); finExtra('premios', MIN_PRIZE.campeao);
    pushNews({ tag: 'win', kicker: 'Campeonato Mineiro', img: 'cru', title: `O Cruzeiro é campeão mineiro de ${M.yr}!`, dek: `Título sobre o ${club(M.vice).nome}${t.pen ? ', nos pênaltis' : ''}. A taça rende ${money(MIN_PRIZE.campeao)} em premiação.` });
  } else if (M.vice === CRU) {
    M.prize = r1(M.prize + MIN_PRIZE.vice); finExtra('premios', MIN_PRIZE.vice);
    pushNews({ tag: 'loss', kicker: 'Campeonato Mineiro', img: 'cru', title: `Cruzeiro perde a final do Mineiro para o ${club(M.champ).nome}`, dek: `Vice-campeonato estadual${t.pen ? ' nos pênaltis' : ''}, com ${money(MIN_PRIZE.vice)} de premiação.` });
  } else pushNews({ tag: 'info', kicker: 'Campeonato Mineiro', img: 'cru', title: `${club(M.champ).nome} é o campeão mineiro de ${M.yr}`, dek: `Na final, venceu o ${club(M.vice).nome}${t.pen ? ' nos pênaltis' : ''}.` });
}
// resultado do jogo do Cruzeiro (chamado pela resolução de copas)
function minApply(c, cru, penW) {
  const M = S.min;
  if (c.kind === 'fase') {
    M.fx[c.r].forEach((m) => {
      const isCru = m.h === CRU || m.a === CRU;
      const [hg, ag] = isCru ? cru : (({ hg: x, ag: y }) => [x, y])(quickSim(m.h, m.a));
      m.hg = hg; m.ag = ag; minApplyScore(m.h, m.a, hg, ag);
    });
    M.r++;
    if (M.r === 8) {
      const q = minQualified(); M.ties = [minTie(q[0], q[3]), minTie(q[1], q[2])]; M.stage = 'semi'; M.leg = 0;
      if (!q.includes(CRU)) pushNews({ tag: 'loss', kicker: 'Campeonato Mineiro', img: 'cru', title: 'Cruzeiro fica fora da semifinal do Mineiro', dek: `Terminou a primeira fase em ${minStandings().indexOf(CRU) + 1}º na classificação geral.` });
      else pushNews({ tag: 'win', kicker: 'Campeonato Mineiro', img: 'cru', title: `Cruzeiro está na semifinal do Mineiro contra o ${club(cruTie(M.ties).a === CRU ? cruTie(M.ties).b : cruTie(M.ties).a).nome}`, dek: q.indexOf(CRU) < 2 ? 'Pela melhor campanha, decide em casa e avança com empate no agregado.' : 'O adversário tem a melhor campanha: decide em casa e avança com empate no agregado.' });
    }
    return;
  }
  minKoLeg(cru, penW);
}
const minStageTxt = () => { const M = S.min; if (!M || !M.fx || M.yr !== SEASON.yr) return 'não disputou'; return M.champ === CRU ? 'campeão' : M.vice === CRU ? 'vice' : M.stage === 'fim' || (M.stage !== 'fase' && !cruTie(M.ties || [])) ? 'eliminado' : M.stage === 'fase' ? 'primeira fase' : M.stage; };

function minHtml() {
  const M = S.min; if (!M || !M.fx || M.yr !== SEASON.yr) return '';
  const st = minStandings(); const gOf = {}; M.groups.forEach((g, gi) => g.forEach((id) => (gOf[id] = 'ABC'[gi])));
  const q = M.stage === 'fase' ? [] : minQualified();
  const status = M.champ === CRU ? 'Campeão' : M.vice === CRU ? 'Vice' : M.stage === 'fim' ? `Campeão: ${club(M.champ).nome}` : M.stage === 'fase' ? `Primeira fase · ${M.r}/8` : cruTie(M.stage === 'semi' ? M.ties : [M.final].filter(Boolean)) ? (M.stage === 'semi' ? 'Semifinal' : 'Final') : 'Eliminado';
  const row = (id, i) => { const t = M.table[id]; return `<tr class="${id === CRU ? 'is-cru' : ''}${q.includes(id) ? ' is-q' : ''}"><td>${i + 1}</td><td class="min__club">${crest(id, 'sm')}<span>${esc(club(id).nome)}</span><small>${gOf[id]}</small></td><td>${t.j}</td><td>${t.v}</td><td>${t.gp - t.gc}</td><td><b>${t.pts}</b></td></tr>`; };
  const ko = [M.stage !== 'fase' && M.ties.length ? `<li class="ties__ph">Semifinal</li>${M.ties.map((t) => cupTieRow(t)).join('')}` : '', M.final ? `<li class="ties__ph">Final</li>${cupTieRow(M.final)}` : ''].join('');
  return `<article class="cup cup--min">
    <header class="cup__head"><h3>Campeonato Mineiro</h3><span class="badge ${M.champ === CRU ? 'badge--win' : status === 'Eliminado' || M.vice === CRU ? 'badge--loss' : ''}">${esc(status)}</span></header>
    <p class="cup__dek">Doze clubes em três grupos; cada um enfrenta os oito dos outros grupos. Líderes e o melhor segundo vão à semifinal, em ida e volta, como a final. Taça: ${money(MIN_PRIZE.campeao)}.</p>
    ${ko ? `<ol class="ties">${ko}</ol>` : ''}
    <div class="min__wrap"><table class="min__t"><thead><tr><th>#</th><th>Clube <small>grupo</small></th><th>J</th><th>V</th><th>SG</th><th>Pts</th></tr></thead><tbody>${st.map(row).join('')}</tbody></table></div>
  </article>`;
}

// ligações com o resto do jogo
(() => {
  const baseRender = renderCups;
  renderCups = function () { baseRender(); const box = document.getElementById('cupsBody'); if (box && S.min) box.insertAdjacentHTML('afterbegin', minHtml()); };
  const baseCal = seasonCalendar;
  seasonCalendar = function () {
    const out = baseCal(); const M = S.min;
    if (M && M.fx && M.yr === SEASON.yr && M.stage === 'fase') {
      const nx = minFixture();
      for (let r = M.r; r < 8; r++) {
        const m = M.fx[r].find((x) => x.h === CRU || x.a === CRU);
        out.push({ comp: 'min', date: new Date(minDate(M.yr, r)), home: m.h === CRU, oppId: m.h === CRU ? m.a : m.h, label: `Mineiro · ${r + 1}ª rodada`, next: !!(nx && nx.r === r && nextFixture() && nextFixture().comp === 'min') });
      }
      [['semifinal', 8], ['semifinal', 9], ['final', 10], ['final', 11]].forEach(([ph, i]) => out.push({ comp: 'min', date: new Date(minDate(M.yr, i)), label: `Mineiro · ${ph} (${i % 2 ? 'volta' : 'ida'})`, tbd: true, cond: true }));
    } else if (M && M.fx && M.yr === SEASON.yr && ['semi', 'final'].includes(M.stage)) {
      const nx = minFixture(); if (nx) out.push({ comp: 'min', date: nx.date, home: nx.home, oppId: nx.oppId, label: nx.label.replace('Campeonato Mineiro', 'Mineiro'), next: !!(nextFixture() && nextFixture().key === nx.key) });
    }
    return out.sort((a, b) => a.date - b.date);
  };
})();
