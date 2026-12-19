/* Prancheta Celeste — evolução dos jogadores, como no Modo Carreira.
   Cada jogador do elenco tem um potencial, calculado pela idade e pelo valor de mercado em relação à nota
   (quem vale muito para a nota que tem é aposta do mercado). Jovens crescem jogando e, mais devagar, treinando;
   a partir dos 30 a nota cai aos poucos. Nota alta no jogo acelera; nota baixa freia.
   Ritmo calibrado para uma temporada (perto de 55 jogos): um titular de 18 anos sobe uns 5 pontos,
   um de 22 sobe 3, um de 26 quase não muda e um de 33 perde 2. */

// Idade em dezembro de 2026 (Transfermarkt, página do elenco do Cruzeiro e perfis dos jogadores)
const AGE = {
  otavio: 20, leoaragao: 24, cassio: 39, lamounier: 19, eraclito: 20, william: 31, kaua: 20, rojas: 29, vina: 29,
  jonathan: 22, fabricio: 30, villalba: 32, joaomarcelo: 26, romero: 32, zelucas: 18, mhenrique: 28, lucassilva: 33,
  walace: 31, mpereira: 30, gerson: 29, fmorais: 18, rhuan: 20, arroyo: 20, pec: 25, sinisterra: 27, wesley: 21,
  wanderson: 32, marquinhos: 23, joaocosta: 21, kenji: 20, kaiojorge: 24, neiser: 21, lucho: 23, rayan: 19,
  brunorodrigues: 29, gabigol: 30,
};
// idade na temporada em jogo: a de dezembro de 2026 (ou a da chegada, para quem sobe da base) mais os anos passados
const ageBase = (p) => (p && (p.age0 != null ? p.age0 : p.idade || AGE[p.id])) || 26;
const ageOf = (p) => ageBase(p) + Math.max(0, ((typeof S !== 'undefined' && S && S.yr) || 2027) - ((p && p.yr0) || 2027));

const DEV_BASE = {}; // atributos e valor originais de cada jogador, antes da evolução
const devHash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h >>> 0) % 1000) / 1000; };
function devBaseOf(p) {
  if (!DEV_BASE[p.id]) DEV_BASE[p.id] = { attrs: p.attrs.slice(), valor: p.valor };
  return DEV_BASE[p.id];
}
const baseOvr = (p) => { const b = devBaseOf(p); return POS_W[p.pos].reduce((s, w, i) => s + w * b.attrs[i], 0); };

// Potencial: espaço de crescimento pela idade x talento (valor de mercado acima do esperado para a nota)
const ROOM = { 16: 15, 17: 14, 18: 13, 19: 11, 20: 9, 21: 7, 22: 5.5, 23: 4, 24: 3, 25: 2, 26: 1.2, 27: 0.6 };
function talentOf(p) {
  const b = devBaseOf(p); const o = baseOvr(p);
  const expected = 1.2 * Math.exp((o - 72) / 4.2);
  return clamp(0.8 + 0.18 * Math.log(((b.valor || 0.3) + 0.2) / expected), 0.5, 1.35);
}
function potentialOf(p) {
  if (p.potH) return p.potH; // garoto da base: potencial escondido, revelado aos poucos pelo olheiro
  const o = baseOvr(p); const a = ageBase(p);
  const room = a <= 16 ? 15 : ROOM[a] || 0;
  return Math.round(clamp(o + room * talentOf(p) + (devHash(p.id) - 0.5) * 3, o, 91));
}
// Faixa mostrada na ficha: para jovens o potencial é uma aposta, como no jogo da EA
function potentialLabel(p) {
  if (p.potH && typeof youthRange === 'function') { const [lo, hi] = youthRange(p); return lo === hi ? String(lo) : `${lo}–${hi}`; }
  const pot = potentialOf(p); const a = ageOf(p);
  if (a > 23 || pot - ovr(p) < 1) return String(Math.max(pot, ovr(p)));
  const w = a <= 19 ? 3 : 2; return `${Math.max(ovr(p), pot - w)}–${Math.min(93, pot + w)}`;
}
// Pontos de nota por jogo como titular, pela idade
function devRate(a) {
  if (a <= 18) return 0.13; if (a === 19) return 0.12; if (a === 20) return 0.1; if (a === 21) return 0.085;
  if (a === 22) return 0.065; if (a === 23) return 0.05; if (a === 24) return 0.035; if (a === 25) return 0.025;
  if (a === 26) return 0.015; if (a <= 28) return 0.008; if (a === 29) return 0; if (a === 30) return -0.008;
  if (a === 31) return -0.018; if (a === 32) return -0.028; if (a === 33) return -0.04; return -0.055;
}

// Aplica a evolução guardada no save aos jogadores (no início do jogo, ao carregar e ao reiniciar)
function devApply(pid) {
  const p = PLAYER[pid]; if (!p) return;
  const b = devBaseOf(p); const g = (S.dev && S.dev[pid] && S.dev[pid].g) || 0;
  p.attrs = b.attrs.map((v) => Math.round(clamp(v + g, 22, 99)));
  if (b.valor != null) p.valor = Math.round(b.valor * Math.exp(0.11 * g) * 100) / 100;
}
function devSync() {
  if (!S.dev) S.dev = {};
  Object.keys(DEV_BASE).concat(Object.keys(S.dev)).forEach(devApply);
}

// Depois de cada jogo: quem jogou evolui pela idade e pela nota; quem ficou de fora treina
function devAfterMatch(sim) {
  if (!S.dev) S.dev = {};
  const played = Object.fromEntries((sim.ratings || []).map((r) => [r.pid, r]));
  if (typeof youthTick === 'function') youthTick(played);
  const changes = [];
  S.squad.forEach((pid) => {
    const p = PLAYER[pid]; if (!p) return;
    const ps = S.ps[pid]; if (ps && ps.lesao > 1 && !played[pid]) return; // lesionado não treina
    const a = ageOf(p); let r = devRate(a); const x = played[pid];
    const before = ovr(p);
    let w;
    if (r > 0) {
      const room = potentialOf(p) - (baseOvr(p) + ((S.dev[pid] && S.dev[pid].g) || 0));
      if (room <= 0) return;
      w = x ? (x.sub ? 0.5 : 1) * clamp(1 + (x.nota - 6.6) * 0.35, 0.4, 1.8) : 0.35;
      r *= w * clamp(room / 4, 0.15, 1);
    } else if (r < 0) r *= x ? 1 : 0.7;
    else return;
    const d = S.dev[pid] || (S.dev[pid] = { g: 0, h: [] });
    d.g = Math.round((d.g + r) * 1000) / 1000;
    devApply(pid);
    const after = ovr(p);
    if (after !== before) { changes.push({ pid, from: before, to: after }); d.h = (d.h || []).concat([[S.round, after]]).slice(-20); }
  });
  // junta as mudanças e publica uma matéria a cada três rodadas, para não lotar o noticiário
  const pend = S.devPend || (S.devPend = { at: S.round, ch: {} });
  changes.forEach((c) => { const o = pend.ch[c.pid]; pend.ch[c.pid] = [o ? o[0] : c.from, c.to]; });
  Object.keys(pend.ch).forEach((pid) => { if (pend.ch[pid][0] === pend.ch[pid][1]) delete pend.ch[pid]; });
  if (Object.keys(pend.ch).length && S.round - pend.at >= 3) {
    devNews(Object.entries(pend.ch).map(([pid, [from, to]]) => ({ pid, from, to })).sort((x, y) => (y.to - y.from) - (x.to - x.from)));
    S.devPend = { at: S.round, ch: {} };
  }
  return changes;
}
function devNews(ch) {
  const up = ch.filter((c) => c.to > c.from), down = ch.filter((c) => c.to < c.from);
  const nm = (c) => `${PLAYER[c.pid].nome} (${c.from} → ${c.to})`;
  const lead = up[0] || down[0];
  const title = up.length ? (up.length === 1 ? `${PLAYER[up[0].pid].nome} evolui e chega a ${up[0].to} de nota` : `${up.length} jogadores do Cruzeiro sobem de nota`)
    : `${PLAYER[down[0].pid].nome} sente a idade e cai para ${down[0].to}`;
  const parts = [];
  if (up.length) parts.push(`Em alta: ${up.map(nm).join(', ')}.`);
  if (down.length) parts.push(`Em queda: ${down.map(nm).join(', ')}.`);
  pushNews({ tag: 'club', kicker: 'Evolução do elenco', title, dek: `${parts.join(' ')} Jovens crescem com minutos e boas atuações; veteranos perdem um pouco a cada jogo.`, img: 'cru', pid: lead ? lead.pid : null });
}
// Resumo da evolução de um jogador para a ficha
function devInfo(pid) {
  const p = PLAYER[pid]; if (!p) return null;
  const b = (S.devStart && S.devStart[pid] != null) ? S.devStart[pid] : Math.round(baseOvr(p)); const now = ovr(p);
  return { age: ageOf(p), pot: potentialLabel(p), potN: potentialOf(p), start: b, now, diff: now - b };
}
