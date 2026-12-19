/* Prancheta Celeste — partida jogável em tempo real.
   Você controla o jogador com a bola: corre, toca, enfia, lança e chuta na hora. Sem bola, pressiona, dá o bote,
   o carrinho e troca de jogador. Os companheiros e a máquina se movem sozinhos.
   O motor roda a 60 passos por segundo. No online, só o anfitrião roda o motor: ele recebe os comandos do amigo e
   manda o estado do campo 30 vezes por segundo, e o amigo desenha suavizando entre um envio e outro.
   Os atributos de cada jogador mexem em tudo: VEL na corrida, PAS na precisão do passe, FIN no chute, DRI na
   condução e no domínio, DEF no desarme, FIS no fôlego; o goleiro usa reflexo e posicionamento.
   Unidades em metros: o campo tem 105 × 68, x ao longo do campo e y na largura. */

const AR_W = 105, AR_H = 68, AR_GY0 = 34 - 3.66, AR_GY1 = 34 + 3.66, AR_BAR = 2.44, AR_DT = 1 / 60;
const AR_PH = ['ready', 'kickoff', 'play', 'restart', 'goal', 'half', 'end'];
const AR_HUM = ['#FFC933', '#39D0FF']; // anel de quem você controla: anfitrião e amigo
const AR_LV = {
  facil: { nome: 'Fácil', think: 0.42, press: 0.7, tackle: 0.75, aim: 1.35, pass: 0.75 },
  normal: { nome: 'Normal', think: 0.26, press: 1, tackle: 1, aim: 1, pass: 1 },
  dificil: { nome: 'Difícil', think: 0.15, press: 1.25, tackle: 1.2, aim: 0.8, pass: 1.15 },
};
const AR = { open: false, role: null, G: null, raf: 0, last: 0, acc: 0, step: 0, snaps: [], keys: {}, cnt: { pass: 0, thr: 0, lob: 0, swt: 0, shot: 0, slide: 0 }, held: {}, chargeT: 0, pow: 0, touch: null, worker: null, menu: null, sent: 0 };

const arClamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const arHyp = Math.hypot;
const arAng = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const arGauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;

/* ---------- times e jogadores ---------- */
function arTeamData(clubId, lineup, formation) {
  const slots = FORMATIONS[formation] || FORMATIONS['4-4-2'];
  const c = club(clubId);
  return {
    id: clubId, nome: c.nome, cores: c.cores.slice(), formation,
    pl: lineup.slice(0, 11).map((pid, i) => {
      const p = PLAYER[pid] || {}; const gk = slots[i][0] === 'GOL'; const a = p.attrs || [60, 60, 60, 60, 60, 60];
      return { id: pid, nome: p.nome || '?', curto: (p.nome || '?').split(' ').slice(-1)[0], num: numOf(pid) || i + 1, pos: slots[i][0], slot: slots[i], gk,
        a: gk ? { vel: 55 + (a[4] || 60) / 5, fin: 30, pas: a[3] || 60, dri: 45, def: 50, fis: a[5] || 60, ref: a[0] || 70, posi: a[1] || 70, ovr: Math.round(ovrAt(p, 'GOL') || 70) }
          : { vel: a[0], fin: a[1], pas: a[2], dri: a[3], def: a[4], fis: a[5] } };
    }),
  };
}
function arCruzeiro() {
  let L = (S.lineup || []).slice();
  if (L.filter(Boolean).length < 11) { const st = { ...S, lineup: Array(11).fill(null) }; autoXI(st); L = st.lineup; }
  return arTeamData(CRU, L, S.formation);
}
function arRival(id) {
  const xi = oppXI(S, id); if (!xi) return null;
  return arTeamData(id, xi.map((x) => x.pid), '4-4-2');
}
// cores que não se confundem em campo
function arKits(T0, T1) {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const near = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 120; };
  if (near(T0.cores[0], T1.cores[0])) T1.cores = near(T0.cores[0], T1.cores[1]) ? ['#F2F2F2', '#111111'] : [T1.cores[1], T1.cores[0]];
  if (near(T1.cores[0], '#2E7D3A')) T1.cores = ['#F2F2F2', T1.cores[0]];
}

/* ---------- estado da partida ---------- */
function arNewGame(T0, T1, opt) {
  arKits(T0, T1);
  const pl = [];
  [T0, T1].forEach((T, team) => T.pl.forEach((p, k) => pl.push({ ...p, i: pl.length, team, k, x: 0, y: 0, vx: 0, vy: 0, dir: 0, stam: 1, stun: 0, cd: 0, kcd: 0, sprint: false, think: Math.random() * 0.3, plan: null })));
  return {
    teams: [T0, T1], pl, mode: opt.mode, lv: AR_LV[opt.lv] || AR_LV.normal, human: opt.human, halfDur: opt.dur * 60,
    ball: { x: 52.5, y: 34, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, last: -1, lastTeam: 0, lock: 0, shot: null, pass: null, gkTry: -1 },
    score: [0, 0], t: 0, half: 1, phase: 'ready', phaseT: 0, ctl: [-1, -1], frame: 0, kick: { n: 0, pow: 0 }, msg: { n: 0, txt: '' },
    stats: { shots: [0, 0], on: [0, 0], passes: [0, 0], passOk: [0, 0], poss: [0, 0], tackles: [0, 0] }, goals: [], prev: [{}, {}], IN: [{}, {}], kickTeam: 0,
  };
}
function arNewGameReady(T0, T1, opt) { const G = arNewGame(T0, T1, opt); arPlaceKickoff(G, 0); G.phase = 'ready'; return G; }
const arDirOf = (G, team) => ((team === 0) === (G.half === 1) ? 1 : -1); // 1: ataca para a direita
const arGoalX = (G, team) => (arDirOf(G, team) > 0 ? AR_W : 0); // gol que o time ataca
const arPossTeam = (G) => { const b = G.ball; return b.owner >= 0 ? G.pl[b.owner].team : b.pass ? b.pass.team : b.lastTeam; };
function arMinute(G) { const f = Math.min(1, G.t / G.halfDur - (G.half - 1)); return Math.min(G.half * 45, Math.floor((G.half - 1) * 45 + f * 45) + 1); }
function arSay(G, txt, ms) { G.msg.n++; G.msg.txt = txt; G.msg.ms = ms || 1800; if (AR.role === 'host') onlSend({ type: 'arMsg', txt, ms: G.msg.ms }); arBanner(txt, G.msg.ms); }

/* ---------- posição de cada um conforme a jogada ---------- */
function arHome(G, p, kickoff) {
  const s = p.slot, d = arDirOf(G, p.team);
  const depth = arClamp((91 - s[2]) / 76, 0, 1);
  const poss = arPossTeam(G) === p.team;
  const rel = d > 0 ? G.ball.x : AR_W - G.ball.x;
  let rx;
  if (kickoff) rx = Math.min(50, 5 + depth * 44);
  else if (p.gk) rx = arClamp(2 + rel / 105 * 14, 2, 15);
  else { const back = poss ? arClamp(rel - 32, 10, 50) : arClamp(rel - 24, 7, 36); rx = back + depth * (poss ? 46 : 32); }
  const wf = kickoff ? 0.9 : poss ? 1 : 0.76;
  const sx = d > 0 ? s[1] : 100 - s[1];
  let y = 34 + (sx - 50) / 50 * 31 * wf + (kickoff ? 0 : (G.ball.y - 34) * (poss ? 0.16 : 0.32));
  if (p.gk) y = 34 + (G.ball.y - 34) * 0.12;
  return { x: d > 0 ? arClamp(rx, 1, 104) : AR_W - arClamp(rx, 1, 104), y: arClamp(y, 2, 66) };
}
function arPlaceKickoff(G, team) {
  G.pl.forEach((p) => { const h = arHome(G, p, true); p.x = h.x; p.y = h.y; p.vx = p.vy = 0; p.dir = arDirOf(G, p.team) > 0 ? 0 : Math.PI; p.stun = 0; });
  const b = G.ball; Object.assign(b, { x: 52.5, y: 34, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, shot: null, pass: null, lock: 2 });
  const fw = G.pl.filter((p) => p.team === team && !p.gk).sort((a, c) => arHyp(a.x - 52.5, a.y - 34) - arHyp(c.x - 52.5, c.y - 34))[0];
  fw.x = 52.5 - arDirOf(G, team) * 0.6; fw.y = 34; b.owner = fw.i; b.lastTeam = team; b.last = fw.i;
  G.pl.forEach((p) => { if (p.team !== team && arHyp(p.x - 52.5, p.y - 34) < 9.2) { const a = Math.atan2(p.y - 34, p.x - 52.5); p.x = 52.5 + Math.cos(a) * 9.4; p.y = 34 + Math.sin(a) * 9.4; } });
  G.phase = 'kickoff'; G.phaseT = 1.3; G.kickTeam = team;
  arAutoCtl(G, true);
}

/* ---------- quem você controla ---------- */
function arAutoCtl(G, force) {
  for (let team = 0; team < 2; team++) {
    if (!G.human[team]) { G.ctl[team] = -1; continue; }
    const b = G.ball; const cur = G.pl[G.ctl[team]];
    if (b.owner >= 0 && G.pl[b.owner].team === team && !G.pl[b.owner].gk) { G.ctl[team] = b.owner; continue; }
    if (b.pass && b.pass.team === team && b.pass.to >= 0) { G.ctl[team] = b.pass.to; continue; }
    const near = arNearest(G, team, b.x, b.y);
    if (force || !cur || cur.team !== team || cur.gk) { G.ctl[team] = near.i; continue; }
    const dc = arHyp(cur.x - b.x, cur.y - b.y), dn = arHyp(near.x - b.x, near.y - b.y);
    if (b.owner >= 0 && G.pl[b.owner].team !== team && dc > 14 && dn < dc - 6) G.ctl[team] = near.i;
  }
}
function arNearest(G, team, x, y, skip) {
  let best = null, bd = 1e9;
  G.pl.forEach((p) => { if (p.team !== team || p.gk || p.i === skip) return; const d = arHyp(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } });
  return best;
}
function arSwitch(G, team) {
  const b = G.ball; const gx = AR_W - arGoalX(G, team); // o próprio gol
  let best = null, bv = 1e9;
  G.pl.forEach((p) => {
    if (p.team !== team || p.gk || p.i === G.ctl[team]) return;
    const d = arHyp(p.x - b.x, p.y - b.y); const goalSide = Math.abs(p.x - gx) < Math.abs(b.x - gx) ? -3 : 0;
    if (d + goalSide < bv) { bv = d + goalSide; best = p; }
  });
  if (best) G.ctl[team] = best.i;
}

/* ---------- velocidade e movimento ---------- */
function arMax(p, withBall) {
  let v = (5.5 + (p.a.vel - 50) / 50 * 2.5) * (0.8 + 0.2 * p.stam);
  if (withBall) v *= 0.86 + (p.a.dri - 70) / 450;
  return Math.max(3.5, v);
}
function arSteer(p, dx, dy, speed, dt) {
  const acc = 16 + (p.a.vel - 60) / 8;
  const tvx = dx * speed, tvy = dy * speed;
  const ex = tvx - p.vx, ey = tvy - p.vy; const e = arHyp(ex, ey); const m = Math.min(e, acc * dt);
  if (e > 1e-6) { p.vx += ex / e * m; p.vy += ey / e * m; }
}
function arGoTo(p, tx, ty, mul, dt) {
  const dx = tx - p.x, dy = ty - p.y, d = arHyp(dx, dy);
  if (d < 0.25) { arSteer(p, 0, 0, 0, dt); return; }
  const sp = Math.min(arMax(p, false) * mul, d * 2.4);
  arSteer(p, dx / d, dy / d, sp, dt);
}

/* ---------- passe, enfiada, lançamento e chute ---------- */
function arKickSfx(G, pow) { G.kick.n++; G.kick.pow = pow; if (typeof SFX !== 'undefined' && SFX.kick) SFX.kick(pow); }
function arRelease(G, p) { const b = G.ball; b.owner = -1; b.last = p.i; b.lastTeam = p.team; p.kcd = 0.32; b.gkTry = -1; }
function arPressure(G, p) { let m = 99; G.pl.forEach((q) => { if (q.team !== p.team) m = Math.min(m, arHyp(q.x - p.x, q.y - p.y)); }); return m; }
function arPickMate(G, p, ux, uy, kind) {
  let best = null, bv = -1e9;
  const dA = arDirOf(G, p.team);
  G.pl.forEach((q) => {
    if (q.team !== p.team || q.i === p.i) return;
    const dx = q.x - p.x, dy = q.y - p.y, d = arHyp(dx, dy); if (d < 2.5 || d > 62) return;
    const cos = (dx * ux + dy * uy) / d; if (cos < 0.45) return;
    let v = cos * 3 - d / (kind === 'lob' ? 40 : 22);
    if (kind === 'thr') v += (dx * dA) / 15;
    if (q.gk) v -= 2.5;
    v += Math.min(4, arLane(G, p, q)) * 0.25;
    if (v > bv) { bv = v; best = q; }
  });
  return best;
}
function arLane(G, p, q) { // quão livre está a linha de passe
  let m = 9;
  G.pl.forEach((o) => {
    if (o.team === p.team) return;
    const lx = q.x - p.x, ly = q.y - p.y, L = lx * lx + ly * ly || 1;
    const t = arClamp(((o.x - p.x) * lx + (o.y - p.y) * ly) / L, 0, 1);
    m = Math.min(m, arHyp(p.x + lx * t - o.x, p.y + ly * t - o.y));
  });
  return m;
}
function arPass(G, p, ux, uy, kind) {
  const b = G.ball; if (b.owner !== p.i) return;
  if (!ux && !uy) { ux = Math.cos(p.dir); uy = Math.sin(p.dir); }
  const n = arHyp(ux, uy); ux /= n; uy /= n;
  const q = arPickMate(G, p, ux, uy, kind);
  let tx, ty;
  if (q) {
    const dA = arDirOf(G, p.team);
    if (kind === 'thr') { tx = q.x + dA * 7 + q.vx * 0.4; ty = q.y + q.vy * 0.4; }
    else { const tt = arHyp(q.x - p.x, q.y - p.y) / (kind === 'lob' ? 16 : 17); tx = q.x + q.vx * tt * 0.85; ty = q.y + q.vy * tt * 0.85; }
  } else { tx = p.x + ux * (kind === 'lob' ? 28 : 16); ty = p.y + uy * (kind === 'lob' ? 28 : 16); }
  tx = arClamp(tx, 1, AR_W - 1); ty = arClamp(ty, 1, AR_H - 1);
  const press = arPressure(G, p) < 2.2 ? 1.35 : 1;
  const lvl = G.human[p.team] ? 1 : 1 / G.lv.pass;
  const err = (0.018 + (100 - p.a.pas) / 100 * 0.11) * press * lvl * (kind === 'lob' ? 1.3 : 1) * (kind === 'thr' ? 1.15 : 1);
  const d = arHyp(tx - p.x, ty - p.y); const ang = Math.atan2(ty - p.y, tx - p.x) + arGauss() * err;
  arRelease(G, p);
  if (kind === 'lob') {
    const T = arClamp(d / 17, 0.75, 1.9) * (1 + arGauss() * err * 0.6);
    b.vz = 9.81 * T / 2; const v = d / T * 1.04; b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v; b.z = 0.05;
  } else {
    const v = arClamp(d * 1.05 + (kind === 'thr' ? 4.5 : 3.6), 8, 29) * (1 + arGauss() * err * 0.5);
    b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v; b.vz = 0;
  }
  b.pass = { team: p.team, to: q ? q.i : -1, t: 0, tx, ty, kind }; b.shot = null;
  G.stats.passes[p.team]++;
  if (q && G.human[p.team]) G.ctl[p.team] = q.i;
  arKickSfx(G, kind === 'lob' ? 0.55 : 0.35);
}
function arShoot(G, p, pow, aimY) {
  const b = G.ball; if (b.owner !== p.i) return;
  const gx = arGoalX(G, p.team); const gk = G.pl.find((q) => q.gk && q.team !== p.team);
  let ty;
  if (aimY == null || Math.abs(aimY) < 0.25) ty = 34 + ((gk ? gk.y : 34) > 34 ? -2.75 : 2.75);
  else ty = 34 + arClamp(aimY, -1, 1) * 3.1;
  const press = arPressure(G, p) < 1.8 ? 1.3 : 1;
  const lvl = G.human[p.team] ? 1 : G.lv.aim;
  const dist = arHyp(gx - p.x, ty - p.y);
  const err = (0.012 + (100 - p.a.fin) / 100 * 0.085) * (1 + Math.max(0, pow - 0.82) * 2.4) * press * lvl * (1 + Math.max(0, dist - 18) / 30);
  const ang = Math.atan2(ty - p.y, gx - p.x) + arGauss() * err;
  const v = (15 + pow * 17) * (0.9 + p.a.fin / 1000);
  arRelease(G, p);
  b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v;
  b.vz = (0.6 + pow * 3.4 + Math.max(0, pow - 0.86) * 18) * (dist / 22) * (1 + arGauss() * err * 2) + Math.max(0, arGauss() * 0.8);
  b.z = 0.1; b.shot = { team: p.team, by: p.i, t: 0, on: false }; b.pass = null;
  G.stats.shots[p.team]++;
  arKickSfx(G, 0.5 + pow * 0.5);
  if (typeof SFX !== 'undefined' && SFX.crowdLevel) SFX.crowdLevel(1.4, 0.3);
}
function arTackle(G, d, slide) {
  const b = G.ball; if (b.owner < 0 || b.lock > 0 || d.stun > 0 || d.cd > 0) return;
  const o = G.pl[b.owner]; if (o.team === d.team) return;
  const dist = arHyp(o.x - d.x, o.y - d.y); const reach = slide ? 3.1 : 1.75; if (dist > reach) return;
  if (o.gk) return; // goleiro com a bola na mão não se desarma
  const lv = G.human[d.team] ? 1 : G.lv.tackle;
  const p = arClamp((slide ? 0.55 : 0.44) + (d.a.def - o.a.dri) / 105 - (dist > 1.3 ? 0.08 : 0), 0.12, 0.88) * lv;
  d.cd = slide ? 1.1 : 0.7;
  if (slide) { const a = Math.atan2(o.y - d.y, o.x - d.x); d.vx = Math.cos(a) * 8; d.vy = Math.sin(a) * 8; d.stun = 0.9; }
  if (Math.random() < p) {
    G.stats.tackles[d.team]++;
    o.stun = 0.45; arRelease(G, o); b.lastTeam = d.team; b.last = d.i;
    if (!slide && Math.random() < 0.55) { b.owner = d.i; b.lock = 0.25; }
    else { const a = Math.atan2(o.y - d.y, o.x - d.x) + arGauss() * 0.6; b.vx = Math.cos(a) * 6 + d.vx * 0.3; b.vy = Math.sin(a) * 6 + d.vy * 0.3; b.vz = 0; }
    arKickSfx(G, 0.25);
  } else if (!slide) d.stun = 0.55;
}

/* ---------- inteligência: companheiros e máquina ---------- */
function arThinkCarrier(G, p, dt) {
  const b = G.ball; const dA = arDirOf(G, p.team); const gx = arGoalX(G, p.team);
  const distG = arHyp(gx - p.x, 34 - p.y); const press = arPressure(G, p);
  p.think -= dt;
  if (p.gk) { if (p.think <= 0) { const q = arPickMate(G, p, dA, 0, 'pass') || arNearest(G, p.team, p.x + dA * 20, 34); if (q) arPass(G, p, q.x - p.x, q.y - p.y, arHyp(q.x - p.x, q.y - p.y) > 30 ? 'lob' : 'pass'); } return; }
  p.hold = (p.hold || 0) + dt;
  if (p.think <= 0) {
    p.think = G.human[p.team] ? 0.2 : G.lv.think * (0.8 + Math.random() * 0.4);
    const angOk = Math.abs(p.y - 34) < 14 + Math.max(0, 22 - distG) * 0.25;
    if (angOk && (distG < 13 || (distG < 21 && press > 2.2)) && Math.random() < (distG < 13 ? 0.7 : 0.3)) {
      arShoot(G, p, arClamp(0.5 + (distG - 8) / 36 + Math.random() * 0.12, 0.42, 0.86), (Math.random() - 0.5) * 1.9); return;
    }
    // melhor opção de passe: livre, à frente e a uma distância boa
    let best = null, bv = -1e9;
    G.pl.forEach((q) => {
      if (q.team !== p.team || q.i === p.i || q.gk) return;
      const d = arHyp(q.x - p.x, q.y - p.y); if (d < 5 || d > 40) return;
      const open = Math.min(5, arLane(G, p, q)), mark = Math.min(6, arPressure(G, q));
      const v = open * 0.55 + mark * 0.3 + (q.x - p.x) * dA * 0.07 - Math.abs(d - 16) * 0.035 - (arHyp(arGoalX(G, p.team) - q.x, 34 - q.y) > distG + 12 ? 0.8 : 0);
      if (v > bv) { bv = v; best = q; }
    });
    const want = press < 2.6 ? 1.2 : p.hold > 0.9 + Math.random() * 1.4 ? 1.9 : 99;
    if (best && bv > want) {
      const dd = arHyp(best.x - p.x, best.y - p.y);
      const thr = (best.x - p.x) * dA > 6 && arLane(G, p, best) > 2.2 && Math.random() < 0.4;
      arPass(G, p, best.x - p.x, best.y - p.y, thr ? 'thr' : dd > 27 || arLane(G, p, best) < 1.2 ? 'lob' : 'pass'); return;
    }
  }
  // conduz para o gol desviando de quem chega
  let ux = (gx - p.x) / (distG || 1), uy = (34 - p.y) / (distG || 1) * 0.6;
  G.pl.forEach((o) => { if (o.team === p.team) return; const dx = p.x - o.x, dy = p.y - o.y, d = arHyp(dx, dy); if (d < 6 && d > 0.01) { ux += dx / d * (6 - d) * 0.35; uy += dy / d * (6 - d) * 0.5; } });
  if (p.y < 4) uy += 0.6; if (p.y > 64) uy -= 0.6;
  const n = arHyp(ux, uy) || 1;
  arSteer(p, ux / n, uy / n, arMax(p, true) * (press < 4 ? 1.08 : 0.92), dt);
}
function arAI(G, dt) {
  const b = G.ball; const poss = arPossTeam(G);
  const chasers = [null, null];
  if (b.owner < 0) for (let t = 0; t < 2; t++) {
    let best = null, bv = 1e9; const px = b.x + b.vx * 0.35, py = b.y + b.vy * 0.35;
    G.pl.forEach((p) => { if (p.team !== t || p.gk || p.stun > 0) return; const d = arHyp(p.x - px, p.y - py); if (d < bv) { bv = d; best = p; } });
    chasers[t] = best;
  }
  const pressers = [[], []];
  if (b.owner >= 0) {
    const o = G.pl[b.owner]; const t = 1 - o.team;
    const list = G.pl.filter((p) => p.team === t && !p.gk).sort((a, c) => arHyp(a.x - o.x, a.y - o.y) - arHyp(c.x - o.x, c.y - o.y));
    pressers[t] = list.slice(0, 2);
  }
  G.pl.forEach((p) => {
    if (p.stun > 0) { arSteer(p, 0, 0, 0, dt); return; }
    if (G.ctl[p.team] === p.i) return; // esse é seu
    if (b.owner === p.i) { arThinkCarrier(G, p, dt); return; }
    if (p.gk) { arKeeper(G, p, dt); return; }
    const lv = G.human[p.team] ? 1 : G.lv.press;
    if (b.pass && b.pass.to === p.i) { const tt = 0.35; arGoTo(p, b.x + b.vx * tt, b.y + b.vy * tt, 1.15, dt); return; }
    if (b.owner < 0 && chasers[p.team] === p) { arGoTo(p, b.x + b.vx * 0.3, b.y + b.vy * 0.3, 1.2, dt); return; }
    if (b.owner >= 0 && G.pl[b.owner].team !== p.team) {
      const o = G.pl[b.owner]; const k = pressers[p.team].indexOf(p);
      const human = G.ctl[p.team] >= 0 ? G.pl[G.ctl[p.team]] : null;
      const humanPress = human && arHyp(human.x - o.x, human.y - o.y) < 6;
      if (k === 0 && !humanPress) { arGoTo(p, o.x + o.vx * 0.3, o.y + o.vy * 0.3, 1.05 * lv, dt); if (arHyp(o.x - p.x, o.y - p.y) < 1.4 && Math.random() < dt * 1.6 * lv) arTackle(G, p, false); return; }
      if (k === 1 || (k === 0 && humanPress)) { const og = AR_W - arGoalX(G, p.team); arGoTo(p, o.x + (og - o.x) * 0.25, o.y + (34 - o.y) * 0.25, 0.95, dt); return; }
    }
    // posição da formação, com corrida para o espaço quando o time ataca
    const h = arHome(G, p, false);
    if (poss === p.team && (p.pos === 'ATA' || p.pos === 'PD' || p.pos === 'PE') && b.owner >= 0) {
      const dA = arDirOf(G, p.team); h.x += dA * (4 + Math.sin(G.t * 0.7 + p.i) * 3);
    }
    arGoTo(p, h.x, h.y, poss === p.team ? 0.85 : 0.92, dt);
  });
}
function arKeeper(G, p, dt) {
  const b = G.ball; const og = AR_W - arGoalX(G, p.team); const sgn = og === 0 ? 1 : -1;
  if (b.shot && b.shot.team !== p.team) {
    const vxIn = b.vx * -sgn; // velocidade em direção ao gol dele
    if (vxIn > 0.5) {
      const tl = Math.abs(b.x - og) / vxIn; const yl = b.y + b.vy * tl;
      const react = 0.16 + (100 - p.a.ref) / 100 * 0.32;
      if (b.shot.t > react) { const tx = og + sgn * 0.7; arGoTo(p, tx, arClamp(yl, AR_GY0 - 1, AR_GY1 + 1), 1.35, dt); }
      return;
    }
  }
  // fica entre a bola e o centro do gol
  const dx = b.x - og, dy = b.y - 34; const d = arHyp(dx, dy) || 1;
  const r = arClamp(d * 0.14, 1, 5.5) * (0.85 + p.a.posi / 400);
  const tx = og + dx / d * r, ty = 34 + arClamp(dy / d * r, -3.2, 3.2);
  if (b.owner < 0 && !b.shot && arHyp(b.x - og, b.y - 34) < 15 && arHyp(b.vx, b.vy) < 9) { arGoTo(p, b.x, b.y, 1.1, dt); return; }
  arGoTo(p, tx, ty, 0.9, dt);
}

/* ---------- passo do motor ---------- */
function arStep(G, dt) {
  G.frame++;
  const b = G.ball;
  if (G.phase === 'ready' || G.phase === 'end') return;
  if (G.phase === 'goal' || G.phase === 'half') {
    G.phaseT -= dt; arSyncPrev(G); G.pl.forEach((p) => { arSteer(p, 0, 0, 0, dt); p.x += p.vx * dt; p.y += p.vy * dt; }); arBall(G, dt, true);
    if (G.phaseT <= 0) {
      if (G.phase === 'half') { G.half = 2; arSay(G, 'Começa o segundo tempo', 1500); arPlaceKickoff(G, 1); }
      else arPlaceKickoff(G, G.goals[G.goals.length - 1].team === 0 ? 1 : 0);
    }
    return;
  }
  if (G.phase === 'play') {
    G.t += dt; const pt = arPossTeam(G); if (b.owner >= 0 || b.pass) G.stats.poss[pt] += dt;
    if (G.t >= G.halfDur * G.half && !b.shot) {
      if (G.half === 1) { G.phase = 'half'; G.phaseT = 4; arSay(G, `Intervalo · ${G.teams[0].nome} ${G.score[0]} x ${G.score[1]} ${G.teams[1].nome}`, 3600); if (typeof SFX !== 'undefined') SFX.whistle('half'); return; }
      G.phase = 'end'; arEnd(G); return;
    }
  }
  if (G.phase === 'kickoff' || G.phase === 'restart') { // bola parada: todo mundo espera o apito
    G.phaseT -= dt; arSyncPrev(G);
    if (G.phase === 'restart') {
      const r = G.rs; const tk = G.pl[r.taker]; tk.x += (r.x - r.dx - tk.x) * Math.min(1, dt * 10); tk.y += (r.y - r.dy - tk.y) * Math.min(1, dt * 10); tk.vx = tk.vy = 0;
      G.pl.forEach((p) => { if (p !== tk) { const h = arHome(G, p, false); arGoTo(p, h.x, h.y, 0.7, dt); p.x += p.vx * dt; p.y += p.vy * dt; } });
    } else { G.pl.forEach((p) => { arSteer(p, 0, 0, 0, dt); }); arBall(G, dt, true); }
    if (G.phaseT > 0) return;
    if (G.phase === 'restart') { b.owner = G.rs.taker; b.lock = 1.4; b.lastTeam = G.rs.team; b.last = G.rs.taker; }
    G.phase = 'play';
  }
  arAutoCtl(G, false);
  // pessoas no controle
  for (let team = 0; team < 2; team++) { if (G.human[team] && G.ctl[team] >= 0) arHumanStep(G, team, dt); }
  arAI(G, dt);
  // movimento, fôlego, tempos de recuperação
  G.pl.forEach((p) => {
    if (G.phase === 'kickoff' && b.owner >= 0 && p.i !== b.owner) { const sideOk = (p.x - 52.5) * arDirOf(G, p.team) <= 0; if (!sideOk) { p.vx *= 0.5; p.vy *= 0.5; } }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = arClamp(p.x, -2, AR_W + 2); p.y = arClamp(p.y, -2, AR_H + 2);
    const sp = arHyp(p.vx, p.vy);
    if (sp > 0.6 && !(G.ctl[p.team] === p.i && p.lockDir)) p.dir = Math.atan2(p.vy, p.vx);
    const run = sp / arMax(p, false);
    p.stam = arClamp(p.stam + dt * (run > 1.02 ? -0.055 * (1.4 - p.a.fis / 160) : run > 0.6 ? 0.004 : 0.03), 0.15, 1);
    if (p.stun > 0) p.stun -= dt; if (p.cd > 0) p.cd -= dt; if (p.kcd > 0) p.kcd -= dt;
  });
  // ninguém atravessa ninguém
  for (let i = 0; i < G.pl.length; i++) for (let j = i + 1; j < G.pl.length; j++) {
    const p = G.pl[i], q = G.pl[j]; const dx = q.x - p.x, dy = q.y - p.y, d = arHyp(dx, dy);
    if (d < 0.95 && d > 1e-4) { const push = (0.95 - d) / 2; const ux = dx / d, uy = dy / d; p.x -= ux * push; p.y -= uy * push; q.x += ux * push; q.y += uy * push; }
  }
  arBall(G, dt, false);
}
// toque apertado durante bola parada não vale depois do apito
function arSyncPrev(G) { for (let t = 0; t < 2; t++) { const c = (G.IN[t] && G.IN[t].c) || {}; const pr = G.prev[t]; ['pass', 'thr', 'lob', 'swt', 'shot', 'slide'].forEach((k) => { pr[k] = c[k] || 0; }); pr.init = 1; } }
function arHumanStep(G, team, dt) {
  const IN = G.IN[team] || {}; const pr = G.prev[team]; const p = G.pl[G.ctl[team]]; if (!p) return;
  const b = G.ball; const own = b.owner === p.i;
  const ch = (k) => { const c = (IN.c && IN.c[k]) || 0; const was = pr[k] || 0; pr[k] = c; return c !== was; };
  const fresh = !pr.init; if (fresh) { pr.init = 1; ['pass', 'thr', 'lob', 'swt', 'shot', 'slide'].forEach((k) => { pr[k] = (IN.c && IN.c[k]) || 0; }); }
  const ePass = ch('pass'), eThr = ch('thr'), eLob = ch('lob'), eSwt = ch('swt'), eShot = ch('shot'), eSlide = ch('slide');
  let mx = IN.mx || 0, my = IN.my || 0; const m = arHyp(mx, my); if (m > 1) { mx /= m; my /= m; }
  if (p.stun > 0) return;
  if (own) {
    if (ePass) { arPass(G, p, mx, my, 'pass'); return; }
    if (eThr) { arPass(G, p, mx, my, 'thr'); return; }
    if (eLob) { arPass(G, p, mx, my, 'lob'); return; }
    if (eShot) { arShoot(G, p, arClamp(IN.pw || 0.5, 0.15, 1), my); return; }
  } else {
    if (eSwt) { arSwitch(G, team); return; }
    if (ePass) arTackle(G, p, false);
    if (eSlide || eShot) arTackle(G, p, true);
    if (b.pass && b.pass.to === p.i && m < 0.2) { const tx = b.x + b.vx * 0.3 - p.x, ty = b.y + b.vy * 0.3 - p.y, d = arHyp(tx, ty) || 1; mx = tx / d; my = ty / d; arSteer(p, mx, my, arMax(p, false) * Math.min(1, d), dt); return; } // o passe vem: ele vai buscar
    if (IN.ph && b.owner >= 0 && G.pl[b.owner].team !== team) { const o = G.pl[b.owner]; const dx = o.x - p.x, dy = o.y - p.y, d = arHyp(dx, dy) || 1; mx = dx / d; my = dy / d; } // segurando o passe: pressiona
  }
  const sprint = !!IN.sp && p.stam > 0.2;
  const speed = arMax(p, own) * (sprint ? 1.24 : 1) * (m > 0.05 || IN.ph ? 1 : 0);
  arSteer(p, mx, my, speed * Math.min(1, Math.max(m, IN.ph ? 1 : 0)), dt);
  p.sprint = sprint && m > 0.3;
}
function arBall(G, dt, frozen) {
  const b = G.ball;
  if (b.lock > 0) b.lock -= dt;
  if (b.shot) b.shot.t += dt; if (b.pass) b.pass.t += dt;
  if (b.owner >= 0) {
    const p = G.pl[b.owner];
    const k = p.gk ? 0.45 : 0.72; const tx = p.x + Math.cos(p.dir) * k + p.vx * 0.04, ty = p.y + Math.sin(p.dir) * k + p.vy * 0.04;
    const f = Math.min(1, dt * (12 + p.a.dri / 10)); b.x += (tx - b.x) * f; b.y += (ty - b.y) * f; b.z = p.gk ? 1 : 0; b.vx = p.vx; b.vy = p.vy; b.vz = 0;
    if (!frozen) arOut(G);
    return;
  }
  const px = b.x;
  b.x += b.vx * dt; b.y += b.vy * dt;
  if (b.z > 0 || b.vz > 0) {
    b.vz -= 9.81 * dt; b.z += b.vz * dt;
    if (b.z <= 0) { b.z = 0; if (b.vz < -2.2) { b.vz = -b.vz * 0.42; b.vx *= 0.82; b.vy *= 0.82; } else b.vz = 0; }
    const air = Math.exp(-0.08 * dt); b.vx *= air; b.vy *= air;
  } else { const fr = Math.exp(-1.0 * dt); b.vx *= fr; b.vy *= fr; if (arHyp(b.vx, b.vy) < 0.15) { b.vx = b.vy = 0; } }
  if (frozen) { if (b.x < -1.8) { b.x = -1.8; b.vx = 0; } if (b.x > AR_W + 1.8) { b.x = AR_W + 1.8; b.vx = 0; } return; }
  // goleiro: defesa de chute
  if (b.shot) arSave(G);
  // gol ou saída de bola
  if ((px >= 0 && b.x < 0) || (px <= AR_W && b.x > AR_W)) {
    const end = b.x < 0 ? 0 : AR_W;
    const yl = b.y; // aproximação na linha
    if (yl > AR_GY0 && yl < AR_GY1 && b.z < AR_BAR) { arGoal(G, end); return; }
    if (b.shot && Math.abs(yl - 34) < 6 && b.z < 4) { if (typeof SFX !== 'undefined' && SFX.ooh) SFX.ooh(); }
  }
  if (arOut(G)) return;
  // domínio da bola solta
  if (b.lock > 0 && G.phase !== 'play') return;
  let best = null, bd = 9;
  G.pl.forEach((p) => {
    if (p.stun > 0 || (p.kcd > 0 && b.last === p.i)) return;
    const d = arHyp(p.x - b.x, p.y - b.y); const reach = p.gk ? 1.25 : 0.9; const hz = p.gk ? 2.5 : 1.35;
    if (d < reach && b.z < hz && d < bd) { bd = d; best = p; }
  });
  if (best) arCollect(G, best);
}
function arCollect(G, p) {
  const b = G.ball; const s = arHyp(b.vx, b.vy) + Math.abs(b.vz) * 0.5;
  const inBox = p.gk && Math.abs(b.x - (AR_W - arGoalX(G, p.team))) < 16.5 && b.y > 13.84 && b.y < 54.16;
  if (p.gk && !inBox) { /* fora da área o goleiro joga com os pés */ } else if (p.gk) { arTakeBall(G, p); return; }
  if (b.shot && b.shot.team !== p.team && s > 14) { // bloqueio de chute
    if (Math.random() < 0.6) { b.vx *= -0.35; b.vy = b.vy * 0.4 + arGauss() * 4; b.vz = Math.abs(b.vz) * 0.5 + 1; b.shot = null; b.last = p.i; b.lastTeam = p.team; p.kcd = 0.3; return; }
    return;
  }
  const c = s < 13 ? 1 : arClamp(0.4 + (p.a.dri - 50) / 70 - (s - 13) / 22, 0.15, 0.97);
  if (Math.random() < c) arTakeBall(G, p);
  else { const a = Math.random() * Math.PI * 2; b.vx = b.vx * 0.35 + Math.cos(a) * 3; b.vy = b.vy * 0.35 + Math.sin(a) * 3; b.vz = Math.min(2, s * 0.08); b.last = p.i; b.lastTeam = p.team; p.kcd = 0.25; }
}
function arTakeBall(G, p) {
  const b = G.ball;
  if (b.pass) { if (b.pass.team === p.team) G.stats.passOk[p.team]++; b.pass = null; }
  b.shot = null; b.owner = p.i; b.last = p.i; b.lastTeam = p.team; b.vz = 0; b.z = 0; b.gkTry = -1; p.hold = 0;
  if (p.gk) { p.think = 1.1; b.lock = 1.1; }
}
function arSave(G) {
  const b = G.ball;
  G.pl.forEach((p) => {
    if (!b.shot || !p.gk || p.team === b.shot.team || b.gkTry === p.i) return;
    const og = AR_W - arGoalX(G, p.team);
    const d = arHyp(p.x - b.x, p.y - b.y); const reach = 1.15 + (p.a.ref - 50) / 50 * 1.05;
    if (d > reach || b.z > 2.7 || Math.abs(b.x - og) > 6) return;
    b.gkTry = p.i;
    const s = arHyp(b.vx, b.vy);
    const pS = arClamp(0.58 + (p.a.ovr - 70) / 70 - (s - 20) / 40 - (d - 0.6) * 0.18 - (b.z > 1.8 ? 0.15 : 0), 0.12, 0.95);
    if (Math.random() < pS) {
      const sg = og === 0 ? 1 : -1;
      if (s < 21 && Math.random() < 0.55) { arTakeBall(G, p); }
      else { b.vx = sg * (3 + Math.random() * 4); b.vy = (b.y < 34 ? -1 : 1) * (4 + Math.random() * 6); b.vz = 2 + Math.random() * 2; b.shot = null; b.last = p.i; b.lastTeam = p.team; p.kcd = 0.4; }
      G.stats.on[1 - p.team]++;
      if (typeof SFX !== 'undefined' && SFX.save) SFX.save();
    }
  });
}
function arGoal(G, end) {
  const b = G.ball; const team = G.pl.find((p) => p.gk && (AR_W - arGoalX(G, p.team)) === end).team; const scorer = 1 - team;
  G.score[scorer]++; if (b.shot && b.shot.team === scorer) G.stats.on[scorer]++;
  const lp = G.pl[b.last]; const og = lp && lp.team !== scorer;
  const g = { team: scorer, nome: lp ? lp.nome : '?', min: arMinute(G), og };
  G.goals.push(g);
  Object.assign(b, { vx: b.vx * 0.15, vy: b.vy * 0.15, vz: 0, z: Math.min(b.z, 1), shot: null, pass: null, owner: -1 });
  G.phase = 'goal'; G.phaseT = 3.2;
  arSay(G, `GOL ${scorer === 0 ? 'DO' : 'DO'} ${G.teams[scorer].nome.toUpperCase()}! ${g.nome}${og ? ' (contra)' : ''} ${g.min}'`, 3000);
  if (AR.role === 'host') onlSend({ type: 'arGoal', g, score: G.score });
  arGoalFx(scorer);
}
function arOut(G) {
  const b = G.ball; const inside = b.x >= 0 && b.x <= AR_W && b.y >= 0 && b.y <= AR_H;
  if (inside) return false;
  if (b.owner >= 0) { const p = G.pl[b.owner]; b.last = p.i; b.lastTeam = p.team; b.owner = -1; }
  const lt = b.lastTeam;
  if (b.y < 0 || b.y > AR_H) { arRestart(G, 1 - lt, arClamp(b.x, 1, AR_W - 1), b.y < 0 ? 0.2 : AR_H - 0.2, 'Lateral'); return true; }
  const end = b.x < 0 ? 0 : AR_W; const defTeam = G.pl.find((p) => p.gk && (AR_W - arGoalX(G, p.team)) === end).team;
  if (lt === defTeam) arRestart(G, 1 - defTeam, end === 0 ? 0.6 : AR_W - 0.6, b.y < 34 ? 0.6 : AR_H - 0.6, 'Escanteio');
  else arRestart(G, defTeam, end === 0 ? 5.5 : AR_W - 5.5, 34 + (b.y < 34 ? -4 : 4), 'Tiro de meta');
  return true;
}
function arRestart(G, team, x, y, kind) {
  const b = G.ball; Object.assign(b, { x, y, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, shot: null, pass: null, lock: 1.6, lastTeam: team });
  let taker;
  if (kind === 'Tiro de meta') taker = G.pl.find((p) => p.gk && p.team === team);
  else taker = arNearest(G, team, x, y);
  const dA = arDirOf(G, team); const ix = kind === 'Lateral' ? 0 : -dA * 0.3, iy = kind === 'Lateral' ? (y < 34 ? -0.6 : 0.6) : (y < 34 ? -0.3 : 0.3);
  G.rs = { team, x, y, kind, taker: taker.i, dx: ix, dy: iy };
  taker.dir = Math.atan2(34 - y, (kind === 'Tiro de meta' ? dA : x < 52 ? 1 : -1) * 20);
  G.pl.forEach((p) => { if (p.team !== team) { const d = arHyp(p.x - x, p.y - y); if (d < 7) { const a = Math.atan2(p.y - y, p.x - x); p.x = x + Math.cos(a) * 7.2; p.y = y + Math.sin(a) * 7.2; } } });
  G.phase = 'restart'; G.phaseT = 0.9;
  arSay(G, `${kind} para o ${G.teams[team].nome}`, 1200);
  if (G.human[team]) G.ctl[team] = taker.gk ? G.ctl[team] : taker.i;
}
function arEnd(G) {
  if (typeof SFX !== 'undefined') { SFX.whistle('end'); if (SFX.crowdStop) setTimeout(() => SFX.crowdStop(2), 1800); }
  const sum = arSummary(G);
  if (AR.role === 'host') onlSend({ type: 'arEnd', sum });
  arShowEnd(sum);
}
function arSummary(G) {
  const st = G.stats; const tot = st.poss[0] + st.poss[1] || 1;
  return { teams: G.teams.map((T) => ({ nome: T.nome, cores: T.cores })), score: G.score.slice(), goals: G.goals.slice(),
    rows: [['Posse de bola', `${Math.round(st.poss[0] / tot * 100)}%`, `${Math.round(st.poss[1] / tot * 100)}%`], ['Finalizações', st.shots[0], st.shots[1]], ['No alvo', st.on[0], st.on[1]], ['Passes certos', `${st.passOk[0]}/${st.passes[0]}`, `${st.passOk[1]}/${st.passes[1]}`], ['Desarmes', st.tackles[0], st.tackles[1]]] };
}

/* ---------- comandos: teclado, controle e toque ---------- */
const AR_KEYS = { s: 'pass', w: 'thr', a: 'lob', d: 'shot', q: 'swt', e: 'slide' };
function arKey(e, down) {
  if (!AR.open) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Shift'].includes(k) || AR_KEYS[k]) e.preventDefault();
  if (down && k === 'Escape') { if (!AR.menu) arMenu('pause'); else if (AR.menu === 'pause') arMenu(null); return; }
  if (AR.menu) return;
  if (down && e.repeat) return;
  AR.keys[k] = down;
  const act = AR_KEYS[k]; if (act) arAct(act, down);
}
function arAct(act, down) {
  if (act === 'shot') { if (down) { AR.chargeT = performance.now(); AR.held.shot = true; } else if (AR.held.shot) { AR.held.shot = false; AR.pow = Math.min(1, (performance.now() - AR.chargeT) / 950); AR.cnt.shot++; } return; }
  if (act === 'pass') AR.held.pass = down;
  if (down) AR.cnt[act]++;
}
function arPad() {
  const gp = navigator.getGamepads && [...navigator.getGamepads()].find((g) => g && g.connected); if (!gp) return null;
  const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
  const map = { 0: 'pass', 1: 'shot', 2: 'lob', 3: 'thr', 4: 'swt', 6: 'slide' };
  AR.padPrev = AR.padPrev || {};
  Object.entries(map).forEach(([i, act]) => { const d = btn(+i); if (d !== !!AR.padPrev[i]) arAct(act, d); AR.padPrev[i] = d; });
  const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
  return { mx: dz(gp.axes[0] || 0), my: dz(gp.axes[1] || 0), sp: btn(7) || btn(5) };
}
function arReadInput() {
  let mx = (AR.keys.ArrowRight ? 1 : 0) - (AR.keys.ArrowLeft ? 1 : 0), my = (AR.keys.ArrowDown ? 1 : 0) - (AR.keys.ArrowUp ? 1 : 0);
  let sp = !!AR.keys.Shift || !!AR.keys[' '];
  const pad = arPad(); if (pad && (pad.mx || pad.my)) { mx = pad.mx; my = pad.my; } if (pad && pad.sp) sp = true;
  if (AR.touch && AR.touch.on) { mx = AR.touch.mx; my = AR.touch.my; } if (AR.held.sprint) sp = true;
  return { mx, my, sp, ph: !!AR.held.pass, c: { ...AR.cnt }, pw: AR.pow, sd: !!AR.held.shot };
}
function arTouchUI() {
  const el = document.getElementById('arTouch'); if (!el) return;
  const stick = el.querySelector('.ar__stick'), knob = el.querySelector('.ar__knob');
  const T = AR.touch = { on: false, mx: 0, my: 0, id: null, ox: 0, oy: 0 };
  stick.addEventListener('pointerdown', (e) => { T.on = true; T.id = e.pointerId; const r = stick.getBoundingClientRect(); T.ox = r.left + r.width / 2; T.oy = r.top + r.height / 2; stick.setPointerCapture(e.pointerId); move(e); });
  const move = (e) => { if (!T.on || e.pointerId !== T.id) return; let dx = e.clientX - T.ox, dy = e.clientY - T.oy; const d = Math.hypot(dx, dy), R = 46; if (d > R) { dx = dx / d * R; dy = dy / d * R; } T.mx = dx / R; T.my = dy / R; knob.style.transform = `translate(${dx}px, ${dy}px)`; };
  const up = (e) => { if (e.pointerId !== T.id) return; T.on = false; T.mx = T.my = 0; knob.style.transform = ''; };
  stick.addEventListener('pointermove', move); stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
  el.querySelectorAll('[data-arbtn]').forEach((b) => {
    const act = b.dataset.arbtn;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('is-on'); if (act === 'sprint') AR.held.sprint = true; else arAct(act, true); });
    const off = () => { if (!b.classList.contains('is-on')) return; b.classList.remove('is-on'); if (act === 'sprint') AR.held.sprint = false; else arAct(act, false); };
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  });
}
document.addEventListener('keydown', (e) => arKey(e, true));
document.addEventListener('keyup', (e) => arKey(e, false));
window.addEventListener('blur', () => { AR.keys = {}; AR.held = {}; });

/* ---------- laço: anfitrião simula, convidado desenha ---------- */
function arLoop(now) {
  if (!AR.open) return;
  const dt = Math.min(0.1, (now - AR.last) / 1000 || 0); AR.last = now;
  arTick(dt);
  arRender();
  AR.raf = requestAnimationFrame(arLoop);
}
function arTick(dt) {
  const G = AR.G; if (!G) return;
  const inp = arReadInput();
  if (AR.role === 'guest') {
    AR.sent += dt; if (AR.sent >= 1 / 30) { AR.sent = 0; arFast({ type: 'aI', ...inp }); }
    return;
  }
  G.IN[AR.side] = inp;
  if (AR.menu === 'pause' && G.mode === 'cpu') return;
  AR.acc += dt;
  while (AR.acc >= AR_DT) {
    arStep(G, AR_DT); AR.acc -= AR_DT;
    if (AR.role === 'host' && G.frame % 2 === 0) arFast({ type: 'aS', s: arSnap(G) });
  }
}
// aba escondida: o navegador para de desenhar, mas o anfitrião continua jogando
function arWorker(on) {
  if (!on) { if (AR.worker) { AR.worker.terminate(); AR.worker = null; } return; }
  if (AR.worker || typeof Worker === 'undefined') return;
  try {
    AR.worker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16);'], { type: 'text/javascript' })));
    let t = performance.now();
    AR.worker.onmessage = () => { const n = performance.now(); if (document.hidden && AR.open) arTick(Math.min(0.1, (n - t) / 1000)); t = n; };
  } catch (e) { AR.worker = null; }
}

/* ---------- online ---------- */
function arFast(o) { const f = ONL.fast; if (f && f.readyState === 'open') { try { f.send(JSON.stringify(o)); return true; } catch (e) { /* canal cheio */ } } return onlSend(o); }
function arBindFast(ch) { ONL.fast = ch; ch.onmessage = (e) => { try { arRecv(JSON.parse(e.data)); } catch (err) { /* pacote perdido */ } }; }
const r2 = (v) => Math.round(v * 100);
function arSnap(G) {
  const b = G.ball;
  const a = [G.frame, AR_PH.indexOf(G.phase), Math.round(G.t * 10), G.half, G.score[0], G.score[1], G.ctl[0], G.ctl[1], r2(b.x), r2(b.y), r2(b.z), b.owner, G.kick.n, Math.round(G.kick.pow * 100)];
  G.pl.forEach((p) => a.push(r2(p.x), r2(p.y), Math.round(p.dir * 100), (p.stun > 0 ? 1 : 0) | (p.sprint ? 2 : 0), Math.round(p.stam * 99)));
  return a;
}
function arApplySnap(G, s, into) {
  const o = into || {};
  o.frame = s[0]; o.phase = AR_PH[s[1]]; o.t = s[2] / 10; o.half = s[3]; o.score = [s[4], s[5]]; o.ctl = [s[6], s[7]];
  o.ball = { x: s[8] / 100, y: s[9] / 100, z: s[10] / 100, owner: s[11] }; o.kickN = s[12]; o.kickPow = s[13] / 100;
  o.pl = []; for (let i = 0, k = 14; i < 22; i++, k += 5) o.pl.push({ x: s[k] / 100, y: s[k + 1] / 100, dir: s[k + 2] / 100, stun: s[k + 3] & 1, sprint: !!(s[k + 3] & 2), stam: s[k + 4] / 99 });
  return o;
}
function arRecv(m) {
  if (m.type === 'aI' && AR.role === 'host' && AR.G) { AR.G.IN[1] = m; AR.lastIn = performance.now(); return; }
  if (m.type === 'aS' && AR.role === 'guest' && AR.G) {
    const now = performance.now(); AR.snaps.push({ at: now, s: arApplySnap(AR.G, m.s) });
    if (AR.snaps.length > 12) AR.snaps.shift();
    const last = AR.snaps[AR.snaps.length - 1].s; if (last.kickN !== AR.kickSeen) { if (AR.kickSeen != null && typeof SFX !== 'undefined' && SFX.kick) SFX.kick(last.kickPow); AR.kickSeen = last.kickN; }
  }
}
const _arRecv = onlRecv;
onlRecv = function (m) {
  if (m.type === 'aI' || m.type === 'aS') return arRecv(m);
  if (m.type === 'arStart' && ONL.role === 'guest') { arOpenGuest(m); return; }
  if (m.type === 'arGo' && ONL.role === 'guest') { if (AR.G) { AR.G.phase = 'kickoff'; arMenu(null); arCountdown(); } return; }
  if (m.type === 'arReady' && ONL.role === 'host') { AR.peerReady = true; arMaybeStart(); return; }
  if (m.type === 'arMsg' && ONL.role === 'guest') { arBanner(m.txt, m.ms); return; }
  if (m.type === 'arGoal' && ONL.role === 'guest') { if (AR.G) AR.G.goals.push(m.g); arGoalFx(m.g.team); return; }
  if (m.type === 'arEnd' && ONL.role === 'guest') { arShowEnd(m.sum); return; }
  if (m.type === 'arQuit') { if (AR.open) { toast(`${ONL.peer || 'O amigo'} saiu da partida.`); if (ONL.role === 'host' && AR.G && AR.G.phase !== 'end') { AR.G.human[1] = false; arBanner('Seu amigo saiu: a máquina assume o time dele', 2600); } else arClose(); } return; }
  return _arRecv(m);
};
const _arLost = onlLost;
onlLost = function () { if (AR.open && AR.role === 'guest') arClose(); if (AR.open && AR.role === 'host' && AR.G) AR.G.human[1] = false; return _arLost.apply(this, arguments); };

/* ---------- abrir e fechar a partida ---------- */
function arStartCPU(rivalId, lv, dur) {
  const T1 = arRival(rivalId); if (!T1) return toast('Esse clube não tem elenco suficiente.');
  AR.role = 'solo'; AR.side = 0;
  AR.G = arNewGameReady(arCruzeiro(), T1, { mode: 'cpu', lv, dur, human: [true, false] });
  arOpen(); arMenu('ready');
}
function arStartHost(dur) {
  if (!onlIsOn() || !ONL.rival) return toast('Espere o amigo escolher o clube.');
  const T1 = arRival(ONL.rival); if (!T1) return toast('Esse clube não tem elenco suficiente.');
  AR.role = 'host'; AR.side = 0; AR.peerReady = false; AR.meReady = false;
  AR.G = arNewGameReady(arCruzeiro(), T1, { mode: 'online', lv: 'normal', dur, human: [true, true] });
  onlSend({ type: 'arStart', teams: AR.G.teams, dur, peer: onlName() });
  arOpen(); arMenu('ready');
}
function arOpenGuest(m) {
  AR.role = 'guest'; AR.side = 1; AR.snaps = []; AR.kickSeen = null;
  AR.G = arNewGameReady(m.teams[0], m.teams[1], { mode: 'online', lv: 'normal', dur: m.dur, human: [true, true] });
  arOpen(); arMenu('ready');
}
function arReady() {
  AR.meReady = true;
  if (AR.role === 'guest') { onlSend({ type: 'arReady' }); arMenu('wait'); return; }
  if (AR.role === 'solo') { arMenu(null); arBegin(); return; }
  arMaybeStart();
}
function arMaybeStart() {
  if (AR.role !== 'host' || !AR.meReady) { if (AR.role === 'host' && !AR.meReady) return; }
  if (!AR.peerReady) { arMenu('wait'); return; }
  onlSend({ type: 'arGo' }); arMenu(null); arBegin();
}
function arBegin() {
  const G = AR.G; arPlaceKickoff(G, 0); G.phaseT = 3.4; arCountdown();
  if (typeof SFX !== 'undefined' && SFX.enabled && SFX.enabled() && SFX.crowdStart) { try { SFX.crowdStart(true); } catch (e) { /* sem som */ } }
}
function arCountdown() {
  let n = 3; arBanner('3', 900);
  const tk = () => { n--; if (!AR.open) return; if (n > 0) { arBanner(String(n), 900); setTimeout(tk, 1000); } else arBanner('Valendo!', 1000); };
  setTimeout(tk, 1000);
}
function arRoot() {
  let el = document.getElementById('arena'); if (el) return el;
  el = document.createElement('div'); el.id = 'arena'; el.className = 'ar'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Partida jogável');
  el.innerHTML = `<canvas class="ar__cv" id="arCv"></canvas>
    <header class="ar__hud" id="arHud"></header>
    <div class="ar__ban" id="arBan" aria-live="assertive"></div>
    <canvas class="ar__radar" id="arRadar" width="210" height="136" aria-hidden="true"></canvas>
    <button class="ar__menu" type="button" data-ar="menu" aria-label="Menu da partida">II</button>
    <div class="ar__touch" id="arTouch" hidden>
      <div class="ar__stick" aria-label="Direção"><i class="ar__knob"></i></div>
      <div class="ar__btns">
        <button type="button" data-arbtn="shot" class="ar__b ar__b--shot">Chute</button>
        <button type="button" data-arbtn="pass" class="ar__b ar__b--pass">Passe</button>
        <button type="button" data-arbtn="thr" class="ar__b">Enfiada</button>
        <button type="button" data-arbtn="lob" class="ar__b">Lançar</button>
        <button type="button" data-arbtn="swt" class="ar__b">Trocar</button>
        <button type="button" data-arbtn="sprint" class="ar__b">Correr</button>
      </div>
    </div>
    <div class="ar__rotate" id="arRotate">Gire o celular para jogar deitado.</div>
    <div class="ar__panel" id="arPanel" hidden></div>`;
  document.body.appendChild(el);
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (coarse) { el.querySelector('#arTouch').hidden = false; el.classList.add('is-touch'); }
  arTouchUI();
  return el;
}
function arOpen() {
  const el = arRoot(); el.hidden = false; AR.open = true; AR.menu = null; AR.keys = {}; AR.held = {}; AR.acc = 0; AR.cnt = { pass: 0, thr: 0, lob: 0, swt: 0, shot: 0, slide: 0 };
  document.documentElement.classList.add('ar-on');
  AR.cam = null; AR.last = performance.now(); cancelAnimationFrame(AR.raf); AR.raf = requestAnimationFrame(arLoop);
  if (AR.role !== 'guest') arWorker(true);
  if (typeof live !== 'undefined' && live) closeLive();
}
function arClose(silent) {
  if (!AR.open) return;
  if (!silent && AR.role !== 'solo') onlSend({ type: 'arQuit' });
  AR.open = false; cancelAnimationFrame(AR.raf); arWorker(false);
  const el = document.getElementById('arena'); if (el) el.hidden = true;
  document.documentElement.classList.remove('ar-on');
  if (typeof SFX !== 'undefined' && SFX.crowdStop) SFX.crowdStop(0.8);
  AR.G = null; AR.role = null; AR.menu = null;
  if (typeof renderOnline === 'function') renderOnline();
}

/* ---------- tela ---------- */
function arBanner(txt, ms) {
  const el = document.getElementById('arBan'); if (!el) return;
  el.textContent = txt; el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on');
  clearTimeout(AR.banT); AR.banT = setTimeout(() => el.classList.remove('is-on'), ms || 1600);
}
function arGoalFx(team) {
  if (typeof SFX !== 'undefined') { if (SFX.goal) SFX.goal(team === AR.side || AR.role === 'solo' ? team === 0 : false); if (SFX.net) SFX.net(); }
  const el = document.getElementById('arena'); if (el) { el.classList.remove('is-goal'); void el.offsetWidth; el.classList.add('is-goal'); }
}
function arView() { // o que desenhar: estado do motor ou estado interpolado do anfitrião
  const G = AR.G; if (!G) return null;
  if (AR.role !== 'guest') return G;
  const sn = AR.snaps; if (!sn.length) return G;
  const rt = performance.now() - 70;
  let a = sn[0], b = sn[sn.length - 1];
  for (let i = sn.length - 1; i > 0; i--) if (sn[i - 1].at <= rt) { a = sn[i - 1]; b = sn[i]; break; }
  const f = b.at > a.at ? arClamp((rt - a.at) / (b.at - a.at), 0, 1) : 1;
  const L = (x, y) => x + (y - x) * f;
  const V = { ...b.s, teams: G.teams, goals: G.goals, halfDur: G.halfDur, human: G.human, ball: { ...b.s.ball, x: L(a.s.ball.x, b.s.ball.x), y: L(a.s.ball.y, b.s.ball.y), z: L(a.s.ball.z, b.s.ball.z) } };
  V.pl = b.s.pl.map((p, i) => ({ ...G.pl[i], ...p, x: L(a.s.pl[i].x, p.x), y: L(a.s.pl[i].y, p.y), dir: a.s.pl[i].dir + arAng(p.dir - a.s.pl[i].dir) * f }));
  return V;
}
function arRender() {
  const V = arView(); const cv = document.getElementById('arCv'); if (!cv || !V) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1); const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sc = Math.min(Math.max(w, h) / 52, Math.min(w, h) / 34); const viewW = w / sc, viewH = h / sc; // câmera de transmissão: uns 50 m de campo à vista
  // câmera: segue a bola com folga, um pouco à frente de quem você controla
  const b = V.ball; const me = V.ctl && V.ctl[AR.side] >= 0 ? V.pl[V.ctl[AR.side]] : null;
  let cx = b.x, cy = b.y; if (me) { cx = b.x * 0.8 + me.x * 0.2; cy = b.y * 0.8 + me.y * 0.2; }
  cx = viewW >= AR_W + 8 ? AR_W / 2 : arClamp(cx, viewW / 2 - 4, AR_W - viewW / 2 + 4); cy = viewH >= AR_H + 8 ? AR_H / 2 : arClamp(cy, viewH / 2 - 5, AR_H - viewH / 2 + 5);
  if (!AR.cam) AR.cam = { x: cx, y: cy }; AR.cam.x += (cx - AR.cam.x) * 0.12; AR.cam.y += (cy - AR.cam.y) * 0.12;
  const X = (x) => (x - AR.cam.x) * sc + w / 2, Y = (y) => (y - AR.cam.y) * sc + h / 2;
  g.fillStyle = '#1E5A2B'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#2E7D3A' : '#2A7335'; g.fillRect(X(i * 5.25), Y(0), 5.25 * sc + 1, AR_H * sc); }
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.5, 0.12 * sc);
  g.strokeRect(X(0), Y(0), AR_W * sc, AR_H * sc);
  g.beginPath(); g.moveTo(X(52.5), Y(0)); g.lineTo(X(52.5), Y(AR_H)); g.stroke();
  g.beginPath(); g.arc(X(52.5), Y(34), 9.15 * sc, 0, Math.PI * 2); g.stroke();
  [0, AR_W].forEach((ex) => {
    const s = ex === 0 ? 1 : -1;
    g.strokeRect(X(ex === 0 ? 0 : AR_W - 16.5), Y(13.84), 16.5 * sc, 40.32 * sc);
    g.strokeRect(X(ex === 0 ? 0 : AR_W - 5.5), Y(24.84), 5.5 * sc, 18.32 * sc);
    g.beginPath(); g.arc(X(ex + s * 11), Y(34), 9.15 * sc, s > 0 ? -0.93 : Math.PI - 0.93, s > 0 ? 0.93 : Math.PI + 0.93); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(X(ex + s * 11), Y(34), 0.22 * sc, 0, 7); g.fill();
    // gol e rede
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(X(ex === 0 ? -2 : AR_W), Y(AR_GY0), 2 * sc, 7.32 * sc);
    g.save(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; for (let k = 0; k <= 8; k++) { g.beginPath(); g.moveTo(X(ex), Y(AR_GY0 + k * 0.915)); g.lineTo(X(ex - s * 2), Y(AR_GY0 + k * 0.915)); g.stroke(); } g.restore();
    g.lineWidth = Math.max(2.5, 0.2 * sc); g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(X(ex), Y(AR_GY0)); g.lineTo(X(ex - s * 2), Y(AR_GY0)); g.lineTo(X(ex - s * 2), Y(AR_GY1)); g.lineTo(X(ex), Y(AR_GY1)); g.stroke();
    g.lineWidth = Math.max(1.5, 0.12 * sc); g.strokeStyle = 'rgba(255,255,255,.85)';
  });
  g.beginPath(); g.arc(X(52.5), Y(34), 0.22 * sc, 0, 7); g.fillStyle = '#fff'; g.fill();
  // jogadores
  const R = 0.62 * sc;
  const order = V.pl.map((p, i) => i).sort((i, j) => V.pl[i].y - V.pl[j].y);
  order.forEach((i) => {
    const p = V.pl[i]; const T = V.teams[p.team]; const sx = X(p.x), sy = Y(p.y);
    if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return;
    const human = V.ctl && V.ctl[p.team] === i && V.human[p.team];
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(sx + R * 0.3, sy + R * 0.45, R * 1.05, R * 0.6, 0, 0, 7); g.fill();
    if (human) { g.strokeStyle = AR_HUM[p.team === 0 ? 0 : 1]; g.lineWidth = Math.max(2.5, 0.16 * sc); g.beginPath(); g.arc(sx, sy, R * 1.65, 0, 7); g.stroke(); }
    const cor = p.gk ? (p.team === 0 ? '#F2C100' : '#6B6B6B') : T.cores[0];
    g.globalAlpha = p.stun ? 0.55 : 1;
    g.fillStyle = cor; g.beginPath(); g.arc(sx, sy, R, 0, 7); g.fill();
    g.lineWidth = Math.max(1.5, 0.1 * sc); g.strokeStyle = p.gk ? '#111' : T.cores[1]; g.stroke();
    g.fillStyle = p.gk ? '#111' : T.cores[1]; g.beginPath(); const fx = Math.cos(p.dir), fy = Math.sin(p.dir);
    g.moveTo(sx + fx * R * 1.45, sy + fy * R * 1.45); g.lineTo(sx + fx * R * 0.85 - fy * R * 0.45, sy + fy * R * 0.85 + fx * R * 0.45); g.lineTo(sx + fx * R * 0.85 + fy * R * 0.45, sy + fy * R * 0.85 - fx * R * 0.45); g.fill();
    g.font = `800 ${Math.max(9, R * 1.05)}px ${AR.font || (AR.font = getComputedStyle(document.body).getPropertyValue('--f-ui').trim() || 'sans-serif')}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(p.num || ''), sx, sy + 0.5);
    g.globalAlpha = 1;
    if (human || V.ball.owner === i) {
      g.font = `700 ${Math.max(11, R * 0.95)}px sans-serif`; const nm = p.curto || p.nome;
      const tw = g.measureText(nm).width + 10; g.fillStyle = 'rgba(11,22,53,.82)'; g.fillRect(sx - tw / 2, sy - R * 3.2, tw, R * 1.4);
      g.fillStyle = human ? AR_HUM[p.team === 0 ? 0 : 1] : '#fff'; g.fillText(nm, sx, sy - R * 2.5);
      if (human) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(sx - R, sy + R * 1.4, R * 2, 3); g.fillStyle = p.stam > 0.35 ? '#3BD17A' : '#FF6B6B'; g.fillRect(sx - R, sy + R * 1.4, R * 2 * p.stam, 3); }
    }
  });
  // bola
  const bx = X(b.x), by = Y(b.y), br = Math.max(4, 0.24 * sc) * (1 + b.z * 0.07);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(bx + b.z * 0.25 * sc, by + 0.15 * sc, br, br * 0.6, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.strokeStyle = '#0B1635'; g.lineWidth = 1.5; g.beginPath(); g.arc(bx, by - b.z * 0.55 * sc, br, 0, 7); g.fill(); g.stroke();
  // força do chute
  if (AR.held.shot && me) { const pw = Math.min(1, (performance.now() - AR.chargeT) / 950); const sx = X(me.x), sy = Y(me.y) + R * 2.4; g.fillStyle = 'rgba(11,22,53,.8)'; g.fillRect(sx - 32, sy, 64, 8); g.fillStyle = pw > 0.86 ? '#FF6B6B' : '#FFC933'; g.fillRect(sx - 31, sy + 1, 62 * pw, 6); }
  arHud(V); arRadar(V);
}
function arHud(V) {
  const el = document.getElementById('arHud'); if (!el) return;
  const min = V.phase === 'end' ? 'FIM' : `${Math.min(90, Math.max(0, Math.floor(((V.half - 1) * 45) + Math.min(1, V.t / V.halfDur - (V.half - 1)) * 45)))}'`;
  const key = `${V.score}|${min}|${V.half}`; if (el.dataset.k === key) return; el.dataset.k = key;
  const T = V.teams; const you = (t) => (AR.role === 'solo' ? t === 0 : t === AR.side) ? ' <small>você</small>' : '';
  el.innerHTML = `<span class="ar__team"><i style="background:${T[0].cores[0]}"></i>${esc(T[0].nome)}${you(0)}</span>
    <b class="ar__score">${V.score[0]} <span>:</span> ${V.score[1]}</b>
    <span class="ar__team ar__team--r">${you(1)}${esc(T[1].nome)}<i style="background:${T[1].cores[0]}"></i></span>
    <span class="ar__clock">${min}${V.half === 2 && V.phase !== 'end' ? ' · 2º tempo' : ''}</span>`;
}
function arRadar(V) {
  const cv = document.getElementById('arRadar'); if (!cv) return; const g = cv.getContext('2d'); const W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(11,22,53,.72)'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.strokeRect(4, 4, W - 8, H - 8); g.beginPath(); g.moveTo(W / 2, 4); g.lineTo(W / 2, H - 4); g.stroke();
  const X = (x) => 4 + x / AR_W * (W - 8), Y = (y) => 4 + y / AR_H * (H - 8);
  V.pl.forEach((p, i) => { g.fillStyle = V.ctl && V.ctl[p.team] === i && V.human[p.team] ? AR_HUM[p.team === 0 ? 0 : 1] : V.teams[p.team].cores[0]; g.beginPath(); g.arc(X(p.x), Y(p.y), 3.2, 0, 7); g.fill(); });
  g.fillStyle = '#fff'; g.beginPath(); g.arc(X(V.ball.x), Y(V.ball.y), 2.6, 0, 7); g.fill();
}

/* ---------- menus: antes do jogo, pausa, fim ---------- */
const AR_HELP = [['Setas', 'Correr para a direção'], ['S', 'Passe. Sem a bola: dar o bote (segure para pressionar)'], ['W', 'Enfiada: passe no espaço, à frente do companheiro'], ['A', 'Lançamento pelo alto'], ['D', 'Chute: segure para dar força e solte. Sem a bola: carrinho'], ['Shift ou espaço', 'Arrancar (gasta fôlego)'], ['Q', 'Trocar de jogador na defesa'], ['Esc', 'Menu']];
function arMenu(kind) {
  AR.menu = kind; AR.keys = {}; AR.held = {}; const el = document.getElementById('arPanel'); if (!el) return;
  if (!kind) { el.hidden = true; return; }
  const help = `<div class="ar__help"><table><tbody>${AR_HELP.map(([k, d]) => `<tr><th><kbd>${k}</kbd></th><td>${d}</td></tr>`).join('')}</tbody></table>
    <p class="ar__fine">Controle de videogame: analógico corre, A passe, B chute, Y enfiada, X lançamento, LB troca, RT arranca. No celular, use o direcional e os botões na tela.</p></div>`;
  const G = AR.G; const T = G ? G.teams : null;
  let html = '';
  if (kind === 'ready') html = `<p class="eyebrow">${AR.role === 'solo' ? `Contra a máquina · ${esc(G.lv.nome)}` : 'Amistoso online'}</p>
    <h2>${esc(T[0].nome)} × ${esc(T[1].nome)}</h2>
    <p class="ar__dek">Você joga com o <b>${esc(T[AR.side].nome)}</b>, marcado pelo anel ${AR.side === 0 ? 'amarelo' : 'azul'}. Dois tempos de ${Math.round(G.halfDur / 60)} min. Os atributos de cada jogador contam: quem tem mais VEL corre mais, mais PAS erra menos o passe, mais FIN chuta melhor.</p>
    ${help}<div class="ar__acts"><button class="btn btn--primary" type="button" data-ar="ready">Estou pronto</button><button class="btn btn--ghost" type="button" data-ar="quit">Sair</button></div>`;
  else if (kind === 'wait') html = `<p class="eyebrow">Amistoso online</p><h2>Esperando ${esc(ONL.peer || 'o amigo')}…</h2><p class="ar__dek">A partida começa quando os dois apertarem "Estou pronto".</p>${help}<div class="ar__acts"><button class="btn btn--ghost" type="button" data-ar="quit">Sair</button></div>`;
  else if (kind === 'pause') html = `<p class="eyebrow">${AR.role === 'solo' ? 'Jogo pausado' : 'Menu · a partida continua'}</p><h2>${esc(T[0].nome)} ${G.score ? G.score[0] : ''} × ${G.score ? G.score[1] : ''} ${esc(T[1].nome)}</h2>${help}
    <div class="ar__acts"><button class="btn btn--primary" type="button" data-ar="resume">Voltar ao jogo</button><button class="btn btn--ghost" type="button" data-ar="quit">Sair da partida</button></div>`;
  el.innerHTML = `<div class="ar__card">${html}</div>`; el.hidden = false;
  const f = el.querySelector('.btn--primary'); if (f) f.focus({ preventScroll: true });
}
function arShowEnd(sum) {
  AR.menu = 'end'; const el = document.getElementById('arPanel'); if (!el) return;
  const T = sum.teams;
  const gl = (t) => sum.goals.filter((g) => g.team === t).map((g) => `${esc(g.nome)}${g.og ? ' (contra)' : ''} ${g.min}'`).join(', ') || '—';
  el.innerHTML = `<div class="ar__card ar__card--end"><p class="eyebrow">Fim de jogo · amistoso</p>
    <h2>${esc(T[0].nome)} ${sum.score[0]} × ${sum.score[1]} ${esc(T[1].nome)}</h2>
    <p class="ar__dek"><b>${esc(T[0].nome)}:</b> ${gl(0)}<br><b>${esc(T[1].nome)}:</b> ${gl(1)}</p>
    <table class="ar__stats"><thead><tr><th>${esc(T[0].nome)}</th><th></th><th>${esc(T[1].nome)}</th></tr></thead><tbody>${sum.rows.map((r) => `<tr><td>${r[1]}</td><th>${r[0]}</th><td>${r[2]}</td></tr>`).join('')}</tbody></table>
    <p class="ar__fine">O amistoso não conta na sua temporada.</p>
    <div class="ar__acts">${AR.role !== 'guest' ? '<button class="btn btn--primary" type="button" data-ar="again">Jogar de novo</button>' : ''}<button class="btn btn--ghost" type="button" data-ar="quit">Voltar</button></div></div>`;
  el.hidden = false;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-ar]'); if (!b) return;
  const a = b.dataset.ar;
  if (a === 'ready') arReady();
  else if (a === 'resume') arMenu(null);
  else if (a === 'menu') arMenu(AR.menu === 'pause' ? null : 'pause');
  else if (a === 'quit') arClose();
  else if (a === 'again') {
    const G = AR.G; if (!G) return;
    if (AR.role === 'solo') { const lv = Object.keys(AR_LV).find((k) => AR_LV[k] === G.lv); arClose(true); arStartCPU(G.teams[1].id, lv, G.halfDur / 60); }
    else { const dur = G.halfDur / 60; arClose(true); arStartHost(dur); }
  }
});

/* ---------- na página: treino contra a máquina e duração ---------- */
function arDurHtml(id) {
  return `<label class="onl__dur"><span>Duração de cada tempo</span><select id="${id}"><option value="2">2 minutos</option><option value="3" selected>3 minutos</option><option value="5">5 minutos</option></select></label>`;
}
function arSoloHtml() {
  const rivals = (typeof onlClubs === 'function' ? onlClubs() : []).map(([id, nm]) => `<option value="${id}">${esc(nm)}</option>`).join('');
  return `<article class="car__card onl__card ar__solo"><p class="eyebrow">Sozinho · para treinar os controles</p><h3>Jogar contra a máquina</h3>
    <p class="trn__dek">A mesma partida jogável, com o computador no outro time. Você conduz o Cruzeiro: corre, toca, enfia, lança e chuta na hora.</p>
    <div class="trn__form ar__form"><label><span>Adversário</span><select id="arRival">${rivals}</select></label>
      <label><span>Dificuldade</span><select id="arLv">${Object.entries(AR_LV).map(([k, v]) => `<option value="${k}" ${k === 'normal' ? 'selected' : ''}>${v.nome}</option>`).join('')}</select></label>
      ${arDurHtml('arDur')}</div>
    <button class="btn btn--primary" type="button" data-ar="solo">Entrar em campo</button></article>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-ar="solo"]'); if (!b) return;
  const v = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
  arStartCPU(v('arRival'), v('arLv') || 'normal', +(v('arDur') || 3));
});
