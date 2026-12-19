/* Prancheta Celeste — mercado aberto, finanças da SAF e Libertadores 2027.
   Valores de mercado: Transfermarkt (14/12/2026). Finanças: balanço da SAF de 2025 e
   levantamento da agência da CBF (out/2026). O que não tem fonte é estimativa do jogo. */

/* ================= Mercado aberto ================= */
const FX_EUR = 6.0; // R$ por euro, câmbio de referência do jogo
const EXT_CLUBS = { BOT: 'Botafogo', INT: 'Internacional', REM: 'Remo', CHA: 'Chapecoense', CUI: 'Cuiabá', RAN: 'Rangers', ZEN: 'Zenit' };
const clubName = (c) => (TEAMS[c] ? TEAMS[c].nome : EXT_CLUBS[c] || c);
const ROLE_BY_POS = {
  GOL: ['gk-classico', 'gk-libero'], ZAG: ['zag-combate', 'zag-construtor'], LD: ['lat-apoiador', 'lat-defensivo'], LE: ['lat-apoiador', 'lat-defensivo'],
  VOL: ['vol-contencao', 'vol-construtor', 'vol-box'], MEI: ['mei-armador', 'mei-atacante', 'mei-coringa'],
  PE: ['pon-driblador', 'pon-invertido', 'pon-velocista'], PD: ['pon-driblador', 'pon-invertido', 'pon-velocista'], ATA: ['ata-finalizador', 'ata-movel', 'ata-pivo'],
};
const ALT_BY_POS = { PE: ['PD'], PD: ['PE'], VOL: ['MEI'], MEI: ['VOL'] };

/* Nota a partir do valor de mercado e da idade. Ajuste feito com o elenco do Cruzeiro
   (erro médio de 2,8 pontos): valor alto puxa a nota, veterano barato ainda joga bem. */
function valueRating(v, age, seed) {
  const a = Math.min(34, Math.max(17, age));
  const noise = ((seed % 7) - 3) * 0.4;
  return Math.round(Math.max(56, Math.min(86, 70.5 + 3.06 * Math.log(Math.max(v, 0.08)) + 0.65 * (a - 25) + noise)));
}
// Salário estimado em R$ mil por mês
function salaryOf(v, age) { return Math.round(Math.max(60, Math.min(1800, 90 + 50 * v + Math.max(0, age - 28) * 40))); }
const CLUB_FACTOR = { FLA: 1.3, PAL: 1.3, CAM: 1.15, BOT: 0.85, INT: 0.85, REM: 0.85, CHA: 0.85, CUI: 0.9 };
const CLUB_INTEREST = { FLA: 0.45, PAL: 0.45, CAM: 0.3 };
// Preço pedido em R$ milhões: valor de mercado x câmbio x contrato x idade x clube
function askingPrice(v, ate, age, club) {
  const base = v * FX_EUR;
  if (ate <= 2026) return Math.max(0.5, Math.round(base * 0.24) / 2); // fim de contrato: só luvas
  const cf = ate === 2027 ? 0.75 : ate === 2028 ? 1 : 1.15;
  const yf = age <= 21 ? 1.15 : age >= 31 ? 0.85 : 1;
  return Math.max(0.5, Math.round(base * cf * yf * (CLUB_FACTOR[club] || 1) * 2) / 2);
}
const TM_IMG = 'https://img.a.transfermarkt.technology/portrait/header/';
// Série A, promovidos e (dbB.js) os clubes da Série B que faltavam
const TM_PLAYERS = TM_DB.concat(typeof TM_DB_B !== 'undefined' ? TM_DB_B : []).map(([tm, nome, pos, idade, nat, ate, v, foto, club, les]) => {
  const seed = +tm; const roles = ROLE_BY_POS[pos];
  const p = buildPlayer([`tm${tm}`, nome, 0, pos, ALT_BY_POS[pos] || [], roles[seed % roles.length], valueRating(v, idade, seed), foto ? TM_IMG + foto : '', '', {}]);
  return Object.assign(p, {
    tipo: 'livre', clubeId: club, clube: clubName(club), idade, nat, ate, valor: v, sal: salaryOf(v, idade),
    preco: askingPrice(v, ate, idade, club), interesse: CLUB_INTEREST[club] || (ate <= 2027 ? 0.8 : 0.68), lesionado: !!les,
  });
});
// Valor e salário do elenco celeste e dos alvos do noticiário
ALL_PLAYERS.forEach((p) => {
  if (p.valor == null) p.valor = TM_VAL[p.id] != null ? TM_VAL[p.id] : Math.max(0.2, (p.preco || 1) / FX_EUR);
  if (!p.sal) p.sal = salaryOf(p.valor, p.id === 'cassio' ? 39 : p.id === 'gabigol' ? 30 : 27);
  if (!p.foto && TM_FOTO[p.id]) p.foto = TM_IMG + TM_FOTO[p.id];
});
// o que o noticiário diz dos vinculados de fora do Brasil
const LINKED_NOTE = {
  tm975689: 'Ponta colombiano do Rangers, emprestado ao Huracán até dezembro. Está na lista de transferências do clube escocês; Cruzeiro, Botafogo e Vasco acompanham (Zeiro, 01/12/2026).',
  tm257668: 'Volante colombiano do Zenit, com contrato até junho de 2027. O Cruzeiro procurou o jogador para 2027 e disputa a contratação (Zeiro, 16 e 17/11/2026).',
};
TM_PLAYERS.forEach((p) => { if (LINKED_NOTE[p.id]) p.nota = LINKED_NOTE[p.id]; });
ALL_PLAYERS.push(...TM_PLAYERS);
const MARKET_SOURCES = [
  { label: 'Transfermarkt: valores de mercado dos elencos da Série A e dos promovidos (consulta em 14/12/2026)', url: 'https://www.transfermarkt.com.br/campeonato-brasileiro-serie-a/marktwerte/wettbewerb/BRA1' },
  { label: 'Transfermarkt: elencos da Série B 2026 (consulta em 16/12/2026)', url: 'https://www.transfermarkt.com.br/campeonato-brasileiro-serie-b/startseite/wettbewerb/BRA2' },
];

/* ================= Finanças da SAF ================= */
/* Dívida de R$ 1,28 bi em 31/12/2025 (agência da CBF): ~R$ 350 mi no curto prazo e ~R$ 935 mi no longo.
   Cerca de R$ 500 mi são da recuperação judicial da associação. Transferências a pagar no curto
   prazo: R$ 121,3 mi (balanço 2025). O resto do curto prazo e do longo prazo está separado abaixo. */
const FIN0 = { caixa: 45, divida: { rj: 500, transf: 121.3, curto: 228.7, longo: 430, acionista: 0, banco: 0 } };
const DEBT_PARTS = [
  ['rj', 'Recuperação judicial', '#3B55C9'],
  ['transf', 'Transferências a pagar', '#8FB0FF'],
  ['curto', 'Outras dívidas de curto prazo', '#2E9E8A'],
  ['longo', 'Dívidas de longo prazo', '#E0A21A'],
  ['bancoAcionista', 'Empréstimos (bancos e acionista)', '#B5462E'],
];
/* Receitas anuais de 2025: patrocínio e publicidade 306,4; TV e premiações 176,5; bilheteria 69,4;
   sócio-torcedor 51; royalties 25,5. Para 2027 o jogo projeta patrocínio menor (fim da Betnacional
   com a proibição das bets; o Governo de Minas paga R$ 15 mi por ano) e TV acima de R$ 160 mi. */
const FIN_REC = { tv: 165, patrocinio: 230, socio: 51, royalties: 25.5 }; // R$ mi por ano
const TICKET = 1.9; // bilheteria bruta média por jogo no Mineirão (R$ 52,9 mi até setembro de 2026)
const FIXED_COST_MONTH = 14; // comissão técnica, base, futebol feminino e estrutura (estimativa)
const RATES = { cdi: 0.13, longo: 0.08, banco: 0.17 }; // ao ano, referências do jogo
const RJ_YEAR = 40; // parcela anual estimada da recuperação judicial
const UPFRONT = 0.4; // entrada paga à vista em compras; o resto vira dívida de transferência
const PRIZE_BR = [48, 45, 43, 41, 39, 37, 35, 33, 31, 30, 29, 28, 27, 26, 25, 24, 0, 0, 0, 0]; // estimativa
const FIN_SOURCES = [
  { label: 'Central da Toca: Cruzeiro apresenta resultados financeiros da SAF em 2025 (25/04/2026)', url: 'https://www.centraldatoca.com.br/financas/2026/04/25/cruzeiro-apresenta-resultados-financeiros-da-saf-em-2025-veja-detalhes/' },
  { label: 'Central da Toca: agência da CBF divulga a situação financeira dos clubes; dívida de R$ 1,28 bilhão (21/10/2026)', url: 'https://www.centraldatoca.com.br/?p=77234' },
  { label: 'Central da Toca: Governo de Minas patrocina Cruzeiro e rivais após a proibição das bets (29/09/2026)', url: 'https://www.centraldatoca.com.br/?p=74746' },
];
const debtTotal = (d) => d.rj + d.transf + d.curto + d.longo + d.acionista + d.banco;

/* ================= Libertadores 2027 =================
   Potes conforme O Tempo (14/12/2026). Força = valor de mercado do elenco no Transfermarkt.
   alt: fator de altitude para o mandante. rk: posição no ranking Conmebol 2026. */
const LIB_T = {
  PAL: { n: 'Palmeiras', c: 'BRA', v: 215.8, rk: 1, how: 'Campeão da Libertadores 2026 e 2º no Brasileirão' },
  FLA: { n: 'Flamengo', c: 'BRA', v: 209.8, rk: 2, how: 'Campeão brasileiro de 2026' },
  FLU: { n: 'Fluminense', c: 'BRA', v: 124.9, rk: 11, how: '4º no Brasileirão 2026' },
  RIV: { n: 'River Plate', c: 'ARG', v: 126.9, rk: 3, how: 'Campeão do Clausura argentino' },
  BOC: { n: 'Boca Juniors', c: 'ARG', v: 149.2, rk: 4, how: 'Classificado pela Argentina' },
  PEN: { n: 'Peñarol', c: 'URU', v: 28.95, rk: 5, how: 'Classificado pelo Uruguai' },
  OLI: { n: 'Olimpia', c: 'PAR', v: 32.1, rk: 15, how: 'Classificado pelo Paraguai' },
  IDV: { n: 'Independiente del Valle', c: 'ECU', v: 36.53, rk: 16, alt: 1, how: 'Classificado pelo Equador' },
  CRU: { n: 'Cruzeiro', c: 'BRA', v: 201.8, rk: 29, how: '3º no Brasileirão 2026' },
  GRE: { n: 'Grêmio', c: 'BRA', v: 73.0, rk: 14, how: 'Classificado pelo Brasil' },
  BOL: { n: 'Bolívar', c: 'BOL', v: 10.07, rk: 23, alt: 2, how: 'Classificado pela Bolívia (La Paz, 3.640 m)' },
  CCO: { n: 'Colo-Colo', c: 'CHI', v: 17.0, rk: 25, how: 'Classificado pelo Chile' },
  UCH: { n: 'Universidad de Chile', c: 'CHI', v: 14.78, how: 'Classificado pelo Chile' },
  ROS: { n: 'Rosario Central', c: 'ARG', v: 74.25, how: 'Classificado pela Argentina' },
  JUN: { n: 'Junior Barranquilla', c: 'COL', v: 14.7, how: 'Classificado pela Colômbia' },
  UNI: { n: 'Universitario', c: 'PER', v: 13.33, how: 'Classificado pelo Peru' },
  BAH: { n: 'Bahia', c: 'BRA', v: 126.9, how: '5º no Brasileirão 2026' },
  ARJ: { n: 'Argentinos Juniors', c: 'ARG', v: 37.42, how: 'Classificado pela Argentina' },
  PLA: { n: 'Platense', c: 'ARG', v: 35.25, how: 'Classificado pela Argentina' },
  ARE: { n: 'Always Ready', c: 'BOL', v: 6.98, alt: 2, how: 'Classificado pela Bolívia (El Alto, 4.000 m)' },
  ALI: { n: 'Alianza Lima', c: 'PER', v: 13.1, how: 'Classificado pelo Peru' },
  LIV: { n: 'Liverpool-URU', c: 'URU', v: 8.57, how: 'Classificado pelo Uruguai' },
  CAR: { n: 'Carabobo', c: 'VEN', v: 8.65, how: 'Classificado pela Venezuela' },
  BUC: { n: 'Bucaramanga', c: 'COL', v: 10.4, how: 'Decide o Finalización com o Santa Fe' },
  SFE: { n: 'Santa Fe', c: 'COL', v: 12.6, how: 'Decide o Finalización com o Bucaramanga' },
  BEL: { n: 'Belgrano', c: 'ARG', v: 26.53, how: 'Classificado pela Argentina' },
  MAC: { n: 'Macará', c: 'ECU', v: 10.38, alt: 1, how: 'Classificado pelo Equador' },
  MET: { n: 'Metropolitanos', c: 'VEN', v: 7.25, how: 'Classificado pela Venezuela' },
  NAP: { n: 'Nacional-PAR', c: 'PAR', v: 13.65, how: 'Classificado pelo Paraguai' },
  // fase preliminar (19 clubes, 4 vagas)
  CAP: { n: 'Athletico-PR', c: 'BRA', v: 125.9, rk: 12, pre: 2, how: '6º no Brasileirão 2026' },
  SAN: { n: 'Santos', c: 'BRA', v: 118.3, rk: 27, pre: 2, how: '7º no Brasileirão 2026' },
  ANA: { n: 'Atlético Nacional', c: 'COL', v: 24.38, rk: 30, pre: 2, how: 'Pré-Libertadores' },
  LDU: { n: 'LDU', c: 'ECU', v: 21.03, rk: 10, alt: 1, pre: 2, how: 'Pré-Libertadores (Quito, 2.850 m)' },
  LIB: { n: 'Libertad', c: 'PAR', v: 20.88, rk: 17, pre: 2, how: 'Pré-Libertadores' },
  NAC: { n: 'Nacional-URU', c: 'URU', v: 17.23, rk: 8, pre: 2, how: 'Pré-Libertadores' },
  COQ: { n: 'Coquimbo Unido', c: 'CHI', v: 13.0, pre: 2, how: 'Pré-Libertadores' },
  MEL: { n: 'Melgar', c: 'PER', v: 10.49, alt: 1, pre: 2, how: 'Pré-Libertadores (Arequipa)' },
  AR5: { n: 'Argentina 5 (a definir)', c: 'ARG', v: 30, pre: 2, how: 'Vaga argentina da fase prévia ainda não identificada' },
  CH4: { n: 'U. Católica ou Everton', c: 'CHI', v: 12, pre: 2, how: 'Decidem a vaga em jogo único' },
  CO4: { n: 'Colômbia 4 (a definir)', c: 'COL', v: 12, pre: 2, how: 'América de Cali se o Santa Fe for campeão' },
  BO3: { n: 'Bolívia 3 (a definir)', c: 'BOL', v: 6, alt: 2, pre: 2, how: 'Vaga boliviana da fase prévia' },
  VE3: { n: 'Venezuela 3 (a definir)', c: 'VEN', v: 6, pre: 2, how: 'Vaga venezuelana da fase prévia' },
  AUC: { n: 'Aucas', c: 'ECU', v: 10.9, alt: 1, pre: 1, how: 'Fase 1 da pré' },
  REC: { n: 'Recoleta', c: 'PAR', v: 5.43, pre: 1, how: 'Fase 1 da pré' },
  HUA: { n: 'Sport Huancayo', c: 'PER', v: 6.13, alt: 2, pre: 1, how: 'Fase 1 da pré (3.250 m)' },
  MCT: { n: 'Montevideo City Torque', c: 'URU', v: 11.1, pre: 1, how: 'Fase 1 da pré' },
  LGU: { n: 'Deportivo La Guaira', c: 'VEN', v: 7.45, pre: 1, how: 'Fase 1 da pré' },
  BO4: { n: 'Bolívia 4 (a definir)', c: 'BOL', v: 4, alt: 2, pre: 1, how: 'Fase 1 da pré' },
};
const LIB_POTS = [
  ['PAL', 'FLA', 'FLU', 'RIV', 'BOC', 'PEN', 'OLI', 'IDV'],
  ['CRU', 'GRE', 'BOL', 'CCO', 'UCH', 'ROS', 'JUN', 'UNI'],
  ['BAH', 'ARJ', 'PLA', 'ARE', 'ALI', 'LIV', 'CAR', 'COLSLOT'],
  ['BEL', 'MAC', 'MET', 'NAP'],
];
const LIB_PRE1 = Object.keys(LIB_T).filter((k) => LIB_T[k].pre === 1);
const LIB_PRE2 = Object.keys(LIB_T).filter((k) => LIB_T[k].pre === 2);
const LIB_GROUPS = 'ABCDEFGH'.split('');
// Premiação de referência (edição 2025), em US$ milhões
const LIB_PRIZE = { casa: 1.0, vitoria: 0.33, oitavas: 1.25, quartas: 1.7, semi: 2.3, vice: 7, campeao: 24 };
const FX_USD = 5.5;
// Calendário: rodada do Brasileirão depois da qual cada jogo acontece
const LIB_SORTEIO = 6; // 17 de março
const LIB_MD = { 8: 0, 9: 1, 10: 2, 12: 3, 13: 4, 14: 5 };
const LIB_KO = { 24: ['oitavas', 0], 25: ['oitavas', 1], 28: ['quartas', 0], 29: ['quartas', 1], 32: ['semi', 0], 33: ['semi', 1], 36: ['final', 0] };
const LIB_PHASE_NAME = { oitavas: 'oitavas de final', quartas: 'quartas de final', semi: 'semifinal', final: 'final' };
const LIB_SOURCES = [
  { label: 'O Tempo: Cruzeiro conhece todos os cabeças de chave da Libertadores de 2027 (14/12/2026)', url: 'https://www.otempo.com.br/sports/cruzeiro/2026/12/14/cruzeiro-conhece-todos-os-cabecas-de-chave-da-libertadores-de-2027-saiba-classificados' },
  { label: 'Correio: Libertadores 2027 tem 45 classificados e potes quase definidos (14/12/2026)', url: 'https://www.correio24horas.com.br/esportes/com-bahia-garantido-libertadores-2027-tem-45-classificados-e-potes-quase-definidos-1226' },
  { label: 'Jornal Opção: Ranking Conmebol 2026, top 30', url: 'https://www.jornalopcao.com.br/ultimas-noticias/palmeiras-lidera-ranking-conmebol-2026-e-supera-flamengo-veja-top-30-776645/' },
  { label: 'Transfermarkt: valor de mercado dos elencos', url: 'https://www.transfermarkt.com.br/copa-libertadores/teilnehmer/pokalwettbewerb/CLI/saison_id/2025' },
];

/* Força de cada time: log do valor do elenco. O Cruzeiro usa o valor do elenco atual
   (muda com contratações e vendas) e a força do onze escalado. */
function libR(id, ctx) { return id === 'CRU' ? ctx.cruR : Math.log(LIB_T[id].v); }
function libLambda(h, a, ctx, neutral) {
  const d = libR(h, ctx) - libR(a, ctx);
  let lh = (neutral ? 1.15 : 1.32) * Math.exp(0.27 * d), la = (neutral ? 1.15 : 1.0) * Math.exp(-0.27 * d);
  const alt = !neutral && LIB_T[h].alt;
  if (alt === 2) { lh *= 1.3; la *= 0.8; } else if (alt === 1) { lh *= 1.1; la *= 0.92; }
  return [lh, la];
}
function libGame(h, a, ctx, neutral) { const [lh, la] = libLambda(h, a, ctx, neutral); return [poisson(lh * formNoise()), poisson(la * formNoise())]; }
// Mata-mata em ida e volta; b decide em casa. Pênaltis: 50/50 com leve vantagem ao mais forte.
function libTie(a, b, ctx) {
  const [a1, b1] = libGame(a, b, ctx); const [b2, a2] = libGame(b, a, ctx);
  const ga = a1 + a2, gb = b1 + b2;
  let w = ga > gb ? a : gb > ga ? b : null; let pen = false;
  if (!w) { pen = true; w = rand() < 0.5 + 0.05 * Math.sign(libR(a, ctx) - libR(b, ctx)) ? a : b; }
  return { a, b, legs: [[a1, b1], [b2, a2]], w, pen };
}
const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function libPrelim(ctx) {
  const tieW = (list) => { const s = shuffle(list); const out = []; for (let i = 0; i < s.length; i += 2) out.push(libTie(s[i], s[i + 1], ctx).w); return out; };
  return tieW(tieW(LIB_PRE2.concat(tieW(LIB_PRE1))));
}
// Sorteio: Palmeiras no A1; cada pote é sorteado e o time vai para o primeiro grupo livre
// (de A a H) sem clube do mesmo país. Os vindos da pré podem cair com compatriotas.
function libDraw(quals, colSlot) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const G = LIB_GROUPS.map(() => []);
    G[0][0] = 'PAL';
    shuffle(LIB_POTS[0].slice(1)).forEach((t, i) => { G[i + 1][0] = t; });
    let ok = true;
    for (let k = 1; k < 4 && ok; k++) {
      const pot = (k === 3 ? LIB_POTS[3].concat(quals) : LIB_POTS[k]).map((t) => (t === 'COLSLOT' ? colSlot : t));
      const free = new Set(quals);
      for (const t of shuffle(pot)) {
        const g = G.findIndex((grp) => !grp[k] && (free.has(t) || !grp.some((x) => x && LIB_T[x].c === LIB_T[t].c)));
        if (g < 0) { ok = false; break; }
        G[g][k] = t;
      }
    }
    if (ok) return G;
  }
  return null;
}
function libGroupTable(group, results) {
  const t = Object.fromEntries(group.map((id) => [id, { id, j: 0, pts: 0, gp: 0, gc: 0, v: 0 }]));
  results.forEach(({ h, a, hg, ag }) => {
    if (hg == null) return;
    const H = t[h], A = t[a]; H.j++; A.j++; H.gp += hg; H.gc += ag; A.gp += ag; A.gc += hg;
    if (hg > ag) { H.pts += 3; H.v++; } else if (ag > hg) { A.pts += 3; A.v++; } else { H.pts++; A.pts++; }
  });
  return Object.values(t).sort((x, y) => y.pts - x.pts || (y.gp - y.gc) - (x.gp - x.gc) || y.gp - x.gp || x.id.localeCompare(y.id));
}
// Ordem dos jogos de um grupo de quatro (6 rodadas, ida e volta)
const LIB_ROUND_ROBIN = [[[0, 3], [1, 2]], [[2, 0], [3, 1]], [[0, 1], [2, 3]], [[3, 0], [2, 1]], [[0, 2], [1, 3]], [[1, 0], [3, 2]]];
function libGroupFixtures(group) { return LIB_ROUND_ROBIN.map((md, i) => md.map(([x, y]) => ({ md: i, h: group[x], a: group[y], hg: null, ag: null }))).flat(); }
// Oitavas: primeiros contra segundos de outro grupo; o primeiro decide em casa
function libR16(firsts, seconds) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const s = shuffle(seconds.map((x, gi) => [x, gi])); const ties = [];
    let ok = true;
    shuffle(firsts.map((x, gi) => [x, gi])).forEach(([f, gi]) => {
      const k = s.findIndex(([, gj]) => gj !== gi);
      if (k < 0) { ok = false; return; }
      ties.push([s[k][0], f]); s.splice(k, 1);
    });
    if (ok) return ties;
  }
  return firsts.map((f, i) => [seconds[(i + 1) % 8], f]);
}
// Semeia o time de melhor campanha para decidir em casa
function libSeedPair(x, y, seedOf) { return seedOf(x) <= seedOf(y) ? [y, x] : [x, y]; }

/* Uma Libertadores inteira (usada no Monte Carlo). fixed: grupos já sorteados. */
function libRun(ctx, fixed) {
  const colSlot = rand() < 0.5 ? 'BUC' : 'SFE';
  const G = fixed || libDraw(libPrelim(ctx), colSlot);
  const firsts = [], seconds = [], seed = {};
  G.forEach((grp) => {
    const res = libGroupFixtures(grp).map((m) => { const [hg, ag] = libGame(m.h, m.a, ctx); return { ...m, hg, ag }; });
    const tb = libGroupTable(grp, res);
    firsts.push(tb[0].id); seconds.push(tb[1].id);
    seed[tb[0].id] = 100 - tb[0].pts; seed[tb[1].id] = 200 - tb[1].pts;
  });
  const out = { G, stage: 'grupos' };
  if (firsts.includes('CRU') || seconds.includes('CRU')) out.stage = 'oitavas+';
  let alive = libR16(firsts, seconds).map(([a, b]) => libTie(a, b, ctx).w);
  const stages = ['quartas', 'semi', 'final'];
  for (const st of stages) {
    if (alive.length === 2) {
      const [hg, ag] = libGame(alive[0], alive[1], ctx, true);
      const w = hg > ag ? alive[0] : ag > hg ? alive[1] : (rand() < 0.5 ? alive[0] : alive[1]);
      if (alive.includes('CRU')) out.stage = w === 'CRU' ? 'campeao' : 'final';
      return out;
    }
    if (alive.includes('CRU')) out.stage = st;
    const next = [];
    for (let i = 0; i < alive.length; i += 2) { const [x, y] = libSeedPair(alive[i], alive[i + 1], (t) => seed[t]); next.push(libTie(x, y, ctx).w); }
    alive = next;
  }
  return out;
}
function libMonteCarlo(ctx, n, fixed) {
  const opp = {}; const reach = { oitavas: 0, quartas: 0, semi: 0, final: 0, campeao: 0 }; let draws = 0;
  const order = ['grupos', 'oitavas+', 'quartas', 'semi', 'final', 'campeao'];
  for (let i = 0; i < n; i++) {
    const r = libRun(ctx, fixed);
    if (!r.G) continue; draws++;
    const g = r.G.find((grp) => grp.includes('CRU'));
    g.forEach((t) => { if (t !== 'CRU') opp[t] = (opp[t] || 0) + 1; });
    const k = order.indexOf(r.stage);
    if (k >= 1) reach.oitavas++; if (k >= 2) reach.quartas++; if (k >= 3) reach.semi++; if (k >= 4) reach.final++; if (k >= 5) reach.campeao++;
  }
  Object.keys(opp).forEach((t) => { opp[t] /= draws; });
  Object.keys(reach).forEach((t) => { reach[t] /= draws; });
  return { opp, reach, n: draws };
}

/* Só o sorteio, repetido muitas vezes (bem mais barato que a Libertadores inteira):
   probabilidade de cada adversário, grupos completos mais prováveis e perfis do grupo. */
function libDrawStats(ctx, n) {
  const opp = {}, combos = {}, quals = {};
  const props = { arg: 0, bocaRiver: 0, alt: 0, bra: 0, colombia: 0, longe: 0 };
  let ok = 0;
  for (let i = 0; i < n; i++) {
    const q = libPrelim(ctx); const G = libDraw(q, rand() < 0.5 ? 'BUC' : 'SFE'); if (!G) continue; ok++;
    q.forEach((t) => { quals[t] = (quals[t] || 0) + 1; });
    const g = G.find((grp) => grp.includes('CRU')).filter((t) => t !== 'CRU');
    g.forEach((t) => { opp[t] = (opp[t] || 0) + 1; });
    const key = g.join('|'); combos[key] = (combos[key] || 0) + 1;
    if (g.some((t) => LIB_T[t].c === 'ARG')) props.arg++;
    if (g.includes('BOC') || g.includes('RIV')) props.bocaRiver++;
    if (g.some((t) => LIB_T[t].alt)) props.alt++;
    if (g.some((t) => LIB_T[t].c === 'BRA')) props.bra++;
    if (g.some((t) => LIB_T[t].c === 'COL')) props.colombia++;
    if (g.some((t) => ['VEN', 'COL', 'ECU', 'PER'].includes(LIB_T[t].c))) props.longe++;
  }
  Object.keys(opp).forEach((t) => { opp[t] /= ok; });
  Object.keys(quals).forEach((t) => { quals[t] /= ok; });
  Object.keys(props).forEach((t) => { props[t] /= ok; });
  const top = Object.entries(combos).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, c]) => ({ ids: k.split('|'), p: c / ok }));
  return { opp, quals, props, top, n: ok, distinct: Object.keys(combos).length };
}
// Chance de o Cruzeiro passar de um grupo específico (só a fase de grupos)
function libGroupPass(group, ctx, n) {
  let pass = 0, first = 0, pts = 0;
  for (let i = 0; i < n; i++) {
    const res = libGroupFixtures(group).map((m) => { const [hg, ag] = libGame(m.h, m.a, ctx); return { ...m, hg, ag }; });
    const tb = libGroupTable(group, res); const k = tb.findIndex((t) => t.id === 'CRU');
    if (k <= 1) pass++; if (k === 0) first++; pts += tb[k].pts;
  }
  return { pass: pass / n, first: first / n, pts: pts / n };
}
