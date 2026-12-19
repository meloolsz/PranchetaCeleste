/* Prancheta Celeste — categorias de base, como no Modo Carreira.
   Todo ano sobem garotos do sub-17 da Toca da Raposa I. O potencial de cada um é escondido: o jogo mostra
   uma faixa larga, e a faixa fecha à medida que o olheiro acompanha o garoto (sozinho, aos poucos,
   ou na hora, quando você manda observá-lo de perto). Garotos são gerados pelo jogo: não são atletas reais. */

const YOUTH_PER_YEAR = 4;
const SCOUT_COST = 0.15; // R$ milhões por observação de perto
const YOUTH_FIRST = ['Gabriel', 'Davi', 'Arthur', 'Heitor', 'Miguel', 'Enzo', 'Pedro', 'Lorenzo', 'Bernardo', 'Théo', 'Ravi', 'Samuel', 'Matheus', 'Kauê', 'Ryan', 'Yago', 'Ruan', 'Luan', 'Caio', 'Vitor', 'Igor', 'Wallace', 'Diogo', 'Thiago', 'Juan', 'Breno', 'Otávio', 'Murilo', 'Henrique', 'Felipe'];
const YOUTH_LAST = ['Silva', 'Souza', 'Oliveira', 'Santos', 'Lima', 'Ferreira', 'Rocha', 'Almeida', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Gomes', 'Barbosa', 'Pereira', 'Mendes', 'Araújo', 'Moreira', 'Teixeira', 'Batista', 'Vieira', 'Freitas', 'Nunes', 'Cardoso'];
const YOUTH_POS = [['GOL', 'gk-classico', []], ['ZAG', 'zag-combate', []], ['ZAG', 'zag-construtor', []], ['LD', 'lat-apoiador', []], ['LE', 'lat-apoiador', []],
  ['VOL', 'vol-construtor', ['MEI']], ['VOL', 'vol-contencao', []], ['MEI', 'mei-armador', ['VOL']], ['MEI', 'mei-atacante', ['PD']], ['PD', 'pon-driblador', ['PE']],
  ['PE', 'pon-velocista', ['PD']], ['ATA', 'ata-finalizador', []], ['ATA', 'ata-movel', ['PE']]];

function youthRow(d) {
  return [d.id, d.nome, d.num, d.pos, d.alt, d.funcao, d.alvo, '', '', {
    age0: d.age0, yr0: d.yr0, potH: d.potH, valor: d.valor, sal: d.sal || 12, nat: 'Brasil', base: true, tipo: 'academia',
    clube: 'Cruzeiro', clubeId: 'CRU', ate: d.yr0 + 3,
  }];
}
// põe os garotos do save no cadastro de jogadores (antes de o save filtrar o elenco)
function youthRegister(st) {
  ((st.youth && st.youth.list) || []).forEach((d) => { if (!PLAYER[d.id]) PLAYER[d.id] = buildPlayer(youthRow(d)); });
}
function youthBoot() {
  if (!S.youth) S.youth = { list: [], yrs: {} };
  youthRegister(S);
  if (!S.youth.yrs[S.yr]) youthIntake(S.yr);
}
// uma nova geração: idade, posição, nota de hoje e o potencial escondido
function youthIntake(yr) {
  if (!S.youth) S.youth = { list: [], yrs: {} };
  if (S.youth.yrs[yr]) return [];
  S.youth.yrs[yr] = true;
  // quem segue na base treinou o ano inteiro
  S.youth.list.filter((d) => d.st === 'base' && d.yr0 < yr).forEach((d) => {
    const dd = S.dev[d.id] || (S.dev[d.id] = { g: 0, h: [] }); const room = d.potH - (d.alvo + dd.g);
    if (room > 0) { dd.g = Math.round((dd.g + Math.min(room, 2 + Math.random() * 2.5)) * 100) / 100; devApply(d.id); }
    d.know = Math.min(1, d.know + 0.25);
  });
  const r = mulberry32(yr * 97 + 13); const pick = (a) => a[Math.floor(r() * a.length)];
  const gauss = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(6.2832 * r());
  const used = new Set(S.youth.list.map((d) => d.nome));
  const out = [];
  for (let i = 0; i < YOUTH_PER_YEAR; i++) {
    let nome; do { nome = `${pick(YOUTH_FIRST)} ${pick(YOUTH_LAST)}`; } while (used.has(nome)); used.add(nome);
    const [pos, funcao, alt] = i === 0 && yr % 2 === 0 ? YOUTH_POS[0] : YOUTH_POS[1 + Math.floor(r() * (YOUTH_POS.length - 1))];
    const age0 = r() < 0.55 ? 17 : 16;
    const alvo = Math.round((age0 === 17 ? 55 : 51) + r() * 8);
    const gem = r() < 0.12 ? 7 : 0;
    const potH = Math.round(Math.min(92, alvo + 11 + Math.abs(gauss()) * 8 + r() * 5 + gem));
    const d = { id: `base${yr}${i}`, nome, num: 0, pos, alt, funcao, alvo, age0, yr0: yr, potH, valor: Math.round((0.05 + Math.pow(Math.max(0, potH - 65) / 20, 2) * 0.9) * 100) / 100,
      sal: 12, know: 0.1 + r() * 0.1, st: 'base', scoutAt: -9 };
    S.youth.list.push(d);
    PLAYER[d.id] = buildPlayer(youthRow(d));
    out.push(d);
  }
  pushNews({ tag: 'club', kicker: 'Categorias de base', title: `${out.length} garotos do sub-17 sobem para observação em ${yr}`, img: 'cru',
    dek: `${listJoin(out.map((d) => `${d.nome} (${POS_LABEL[d.pos] || d.pos}, ${d.age0} anos)`))}. O potencial de cada um ainda é uma aposta: mande o olheiro de perto em Mercado › Categorias de base.` });
  return out;
}
const youthDef = (pid) => S.youth && S.youth.list.find((d) => d.id === pid);
// faixa de potencial que o clube enxerga: larga no começo, exata quando o olheiro conhece bem o garoto
function youthRange(p) {
  const d = youthDef(p.id); const know = d ? d.know : 1; const now = ovr(p);
  const w = Math.round(14 * (1 - know));
  const center = p.potH + (devHash(p.id + 'c') - 0.5) * 8 * (1 - know);
  const lo = Math.max(now, Math.round(center - w / 2)); const hi = Math.max(lo, Math.min(95, Math.round(center + w / 2)));
  return [lo, hi];
}
function scoutWord(p) {
  const d = youthDef(p.id); const [lo, hi] = youthRange(p); const mid = (lo + hi) / 2;
  const sure = d.know > 0.85 ? 'O olheiro tem certeza' : d.know > 0.55 ? 'O olheiro está confiante' : 'Primeira impressão do olheiro';
  const call = mid >= 85 ? 'pode virar craque de Seleção' : mid >= 80 ? 'tem cara de titular de time grande' : mid >= 75 ? 'deve virar titular na Série A' : mid >= 70 ? 'pode ser útil no elenco' : 'dificilmente passa de reserva';
  return `${sure}: ${call}.`;
}
// a cada jogo: quem está na base treina, e o olheiro vai conhecendo todo mundo
function youthTick(played) {
  if (!S.youth) return;
  S.youth.list.forEach((d) => {
    if (d.st === 'out') return;
    const p = PLAYER[d.id]; if (!p) return;
    d.know = Math.min(1, d.know + (played && played[d.id] ? 0.03 : 0.012));
    if (d.st !== 'base') return;
    const dd = S.dev[d.id] || (S.dev[d.id] = { g: 0, h: [] });
    const room = d.potH - (d.alvo + dd.g); if (room <= 0) return;
    dd.g = Math.round((dd.g + devRate(ageOf(p)) * 0.3 * clamp(room / 4, 0.15, 1)) * 1000) / 1000;
    devApply(d.id);
  });
}
function youthHtml() {
  const list = (S.youth ? S.youth.list : []).filter((d) => d.st === 'base' && PLAYER[d.id]);
  const pro = (S.youth ? S.youth.list : []).filter((d) => d.st === 'pro' && inSquad(d.id));
  const head = `<div class="yth__head"><p class="eyebrow">Toca da Raposa I · sub-17</p><h3>Categorias de base</h3>
    <p>Todo ano sobem ${YOUTH_PER_YEAR} garotos. O potencial é escondido: a faixa fecha conforme o olheiro acompanha cada um. Observar de perto custa R$ 150 mil e revela bem mais de uma vez. Promover não depende da janela.</p></div>`;
  const card = (d) => {
    const p = PLAYER[d.id]; const [lo, hi] = youthRange(p); const cool = S.round - d.scoutAt < 2;
    const act = `<button class="btn btn--primary" type="button" data-yth="pro:${d.id}">Promover ao profissional</button>
      <button class="btn btn--ghost" type="button" data-yth="scout:${d.id}" ${d.know >= 0.97 || cool ? 'disabled' : ''}>${d.know >= 0.97 ? 'Potencial conhecido' : cool ? 'Olheiro já foi nesta rodada' : `Observar de perto · R$ 150 mil`}</button>
      <button class="btn btn--ghost" type="button" data-yth="out:${d.id}">Dispensar</button>`;
    const extra = `<p class="yth__pot"><span>Potencial</span><b>${lo === hi ? lo : `${lo}–${hi}`}</b><i style="--k:${Math.round(d.know * 100)}%" aria-label="olheiro conhece ${Math.round(d.know * 100)}%"></i></p><p class="yth__word">${esc(scoutWord(p))}</p>`;
    return marketCard({ ...p, nota: `${ageOf(p)} anos · na base desde ${d.yr0} · contrato de formação até ${d.yr0 + 3}` }, act, extra);
  };
  const proLine = pro.length ? `<p class="yth__pro">Já no profissional: ${pro.map((d) => esc(PLAYER[d.id].nome)).join(', ')}.</p>` : '';
  return head + (list.length ? list.map(card).join('') : `<p class="mk__empty">Nenhum garoto em observação agora. A próxima geração sobe no começo de ${S.yr + 1}.</p>`) + proLine;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-yth]'); if (!b) return;
  const [act, pid] = b.dataset.yth.split(':'); const d = youthDef(pid); const p = PLAYER[pid]; if (!d || !p) return;
  if (act === 'scout') {
    if (S.fin.caixa < SCOUT_COST) return toast('Sem caixa para mandar o olheiro.');
    finExtra('olheiro', -SCOUT_COST); d.know = Math.min(1, d.know + 0.35); d.scoutAt = S.round;
    const [lo, hi] = youthRange(p); toast(`Olheiro: potencial de ${p.nome} entre ${lo} e ${hi}.`);
  } else if (act === 'pro') {
    if (S.squad.length >= SQUAD_MAX) return toast(`O elenco já tem ${SQUAD_MAX} jogadores. Libere uma vaga antes.`);
    addToSquad(pid); d.st = 'pro';
    pushNews({ tag: 'club', kicker: 'Categorias de base', title: `${p.nome} é promovido ao time profissional`, dek: `O garoto de ${ageOf(p)} anos, ${POS_LABEL[p.pos] || p.pos}, ganha número e passa a treinar com o elenco principal. Potencial estimado: ${potentialLabel(p)}.`, pid, img: 'cru' });
    toast(`${p.nome} subiu para o profissional com a camisa ${S.nums[pid]}.`);
  } else if (act === 'out') {
    d.st = 'out'; toast(`${p.nome} foi dispensado da base.`);
  }
  save(); renderMarket(); if (typeof renderAll === 'function' && act === 'pro') renderAll();
});
