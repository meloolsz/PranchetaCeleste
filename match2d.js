/* Prancheta Celeste — transmissão 2D: bolinhas dos 22 jogadores e da bola.
   Os movimentos são ilustrativos; quem decide chutes, gols e cartões é a simulação.
   Cada lance de finalização vira uma jogada: troca de passes até a área, chute e desfecho. */
const M2D = (() => {
  const W = 105, H = 68, M = 3;
  const OPP_SHAPE = FORMATIONS['4-4-2'];
  const OPP_NUMS = [1, 2, 3, 4, 6, 5, 8, 7, 11, 9, 10];
  let cv = null, g = null, raf = 0, last = 0, st = null, sz = { w: 0, h: 0, s: 1, dpr: 1 }, ro = null;
  let mode = '2d', camPreset = 'tv';
  const cam = { x: W / 2, z: 1, look: W / 2, lead: 0, ly: 0, shake: 0 };
  const REPLAY_SECS = 4.3, REPLAY_SPEED = 0.58;
  let fx3 = null; // gradientes e brilho dos refletores, refeitos só quando o tamanho muda
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const cdist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const lum = (h) => { const [r, gg, b] = rgb(h); return (0.299 * r + 0.587 * gg + 0.114 * b) / 255; };
  function teamColors(id) {
    if (id === CRU) return { fill: '#2F55E4', ink: '#FFFFFF', ring: '#FFFFFF', gk: '#F0A020' };
    const k = KITS[id] || ['solid', '#D93A3F', '#D93A3F', '#FFFFFF'];
    const bad = (c) => cdist(c, '#2F55E4') < 130 || cdist(c, '#0E1F57') < 120;
    let fill = k[1];
    if (bad(fill)) fill = k[2] && !bad(k[2]) ? k[2] : '#F4F4F4';
    return { fill, ink: lum(fill) > 0.55 ? '#0B1635' : '#FFFFFF', ring: lum(fill) > 0.55 ? '#0B1635' : '#FFFFFF', gk: '#2FBF71' };
  }

  // posição-base: d = profundidade (0 = próprio gol, 1 = gol adversário), l = lateral (0 = esquerda do time)
  function base(p, dirTeam) {
    const x = dirTeam > 0 ? 4 + p.d * 62 : W - 4 - p.d * 62;
    const y = dirTeam > 0 ? p.l * H : (1 - p.l) * H;
    return { x, y };
  }
  const sideDir = (side) => (side === 'C' ? st.dir : -st.dir);
  const goalX = (side) => (sideDir(side) > 0 ? W : 0); // gol que o time ataca

  function makePlayers(sim) {
    const slots = FORMATIONS[sim.formation];
    const C = slots.map(([pos, x, y], i) => ({ side: 'C', pid: sim.lineup[i], pos, d: (100 - y) / 100, l: x / 100 }))
      .filter((p) => p.pid).map((p) => ({ ...p, num: numOf(p.pid) }));
    // adversário com elenco real: cada vaga do 4-4-2 tem o seu atleta (sim.oxi segue a mesma ordem)
    const O = OPP_SHAPE.map(([pos, x, y], i) => ({ side: 'O', pos, d: (100 - y) / 100, l: x / 100, num: OPP_NUMS[i], pid: sim.oxi ? sim.oxi[i] : null }));
    return C.concat(O).map((p, i) => ({ ...p, i, x: 0, y: 0, card: null, gone: false }));
  }

  function init(sim, canvas, startHalf, m) {
    cv = canvas; g = cv.getContext('2d'); mode = m || '2d';
    st = {
      sim, dir: startHalf === 2 ? -1 : 1, players: makePlayers(sim), poss: 'C', owner: null,
      ball: { x: W / 2, y: H / 2, fx: 0, fy: 0, tx: 0, ty: 0, t: 1, dur: 0, h: 0, to: null }, nextAct: 0.6, script: null, time: 0,
      col: { C: teamColors(CRU), O: teamColors(sim.oppId) }, posse: sim.posse / 100, banner: null, rec: [], replay: null,
    };
    // aplica o que já aconteceu (quando a visão 2D é ligada no meio do jogo)
    sim.events.forEach((e) => { if (e.t <= (live ? live.tick : 0)) onEvent(e, true); });
    kickoff(st.poss);
    st.crowd = makeCrowd(sim);
    Object.assign(cam, { x: W / 2, z: 1, look: W / 2, lead: 0 });
    resize();
    if (!ro && 'ResizeObserver' in window) { ro = new ResizeObserver(resize); ro.observe(cv.parentElement); }
    cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; if (st) st.script = null; }
  function resize() {
    if (!cv) return;
    const w = cv.parentElement.clientWidth; const s = w / (W + 2 * M);
    const h = mode === '3d' ? Math.round(Math.min(w * 0.5625, window.innerHeight * 0.62)) : Math.round((H + 2 * M) * s);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px';
    sz = { w, h, s, dpr }; fx3 = null;
    draw();
  }

  const onField = (side) => st.players.filter((p) => p.side === side && !p.gone);
  const nearest = (list, x, y) => list.reduce((b, p) => (!b || Math.hypot(p.x - x, p.y - y) < Math.hypot(b.x - x, b.y - y) ? p : b), null);
  function setMode(m) { mode = m; Object.assign(cam, { x: st && st.ball ? st.ball.x : W / 2, z: 1 }); resize(); }
  function setCam(p) { camPreset = p; }
  function kickoff(side) {
    st.players.forEach((p) => { const b = base(p, sideDir(p.side)); p.x = b.x; p.y = b.y; p.vx = 0; p.vy = 0; p.sp = 0; });
    st.poss = side; st.ball = { ...st.ball, x: W / 2, y: H / 2, t: 1, h: 0, to: null };
    const fwd = onField(side).filter((p) => p.pos !== 'GOL').sort((a, b) => b.d - a.d)[0];
    st.owner = fwd || null; if (fwd) { fwd.x = W / 2 - sideDir(side) * 0.8; fwd.y = H / 2; }
    st.nextAct = 0.8;
  }
  function passTo(p, dur, h = 0.4) {
    const b = st.ball;
    const tx = Math.max(1, Math.min(W - 1, p.x + (p.vx || 0) * dur * 0.6)); const ty = Math.max(1, Math.min(H - 1, p.y + (p.vy || 0) * dur * 0.6));
    Object.assign(b, { fx: b.x, fy: b.y, tx, ty, t: 0, dur, h, to: p });
    st.owner = null; SFX.kick(0.35 + h * 0.4);
  }
  function kickTo(x, y, dur, h) { const b = st.ball; Object.assign(b, { fx: b.x, fy: b.y, tx: x, ty: y, t: 0, dur, h, to: null }); st.owner = null; SFX.kick(1.3); }

  // jogo corrido: passes, avanço e roubadas na proporção da posse simulada
  function regularPlay(dt) {
    st.nextAct -= dt;
    if (st.nextAct > 0 || !st.owner || st.ball.t < 1) return;
    const side = st.owner.side; const dirT = sideDir(side);
    const q = side === 'C' ? 0.22 * (1 - st.posse) / 0.5 : 0.22 * st.posse / 0.5;
    const mates = onField(side).filter((p) => p !== st.owner && (p.pos !== 'GOL' || Math.random() < 0.15));
    if (!mates.length) return;
    const w = mates.map((p) => Math.exp(-Math.hypot(p.x - st.owner.x, p.y - st.owner.y) / 22) * (1 + Math.max(-6, Math.min(12, (p.x - st.owner.x) * dirT)) * 0.05));
    let r = Math.random() * w.reduce((a, b) => a + b, 0); let target = mates[0];
    for (let i = 0; i < mates.length; i++) { r -= w[i]; if (r <= 0) { target = mates[i]; break; } }
    if (Math.random() < q) {
      const other = side === 'C' ? 'O' : 'C';
      const mx = (st.owner.x + target.x) / 2, my = (st.owner.y + target.y) / 2;
      const thief = nearest(onField(other).filter((p) => p.pos !== 'GOL'), mx, my);
      if (thief) { passTo(thief, 0.45); st.poss = other; }
    } else passTo(target, 0.35 + Math.hypot(target.x - st.owner.x, target.y - st.owner.y) / 45);
    st.nextAct = 0.55 + Math.random() * 0.9;
  }

  // jogada de finalização: aproximação, chute e desfecho
  function play(e, onResolve) {
    if (!st) { onResolve(); return 0; }
    const side = e.type.endsWith('C') ? 'C' : 'O';
    const res = e.type.startsWith('gol') ? 'goal' : e.res || 'save';
    const team = onField(side);
    const sid = side === 'C' ? e.pid : e.op, aid = side === 'C' ? e.aid : e.oa;
    let shooter = sid ? team.find((p) => p.pid === sid && !p.gone) : null;
    if (!shooter) shooter = team.filter((p) => p.pos !== 'GOL').sort((a, b) => b.d - a.d + (Math.random() - 0.5) * 0.3)[0];
    let assist = aid ? team.find((p) => p.pid === aid && !p.gone) : null;
    if (!assist) assist = team.filter((p) => p !== shooter && p.pos !== 'GOL').sort(() => Math.random() - 0.5)[0];
    const quick = reduce() ? 0.35 : 1;
    const replay = mode === '3d' && res === 'goal' && !reduce() ? REPLAY_SECS : 0;
    const dur = { build: (e.pk ? 1.7 : 1.0) * quick, shot: (e.pk ? 0.36 : 0.42) * quick, after: (res === 'goal' ? 1.5 : 0.8) * quick + replay };
    if (e.pk) {
      // pênalti é jogo parado: todo mundo já fora da área, batedor tomando distância
      assist = null; st.ball.t = 1; st.owner = null; const gx = goalX(side), dk = sideDir(side); st.ball.x = gx - dk * 11; st.ball.y = H / 2;
      st.players.forEach((p) => {
        if (p.gone) return; p.vx = 0; p.vy = 0; p.sp = 0;
        if (p === shooter) { p.x = gx - dk * 14.2; p.y = H / 2 - 1.8; return; }
        if (p.pos === 'GOL') { if (p.side === side) { const b = base(p, sideDir(p.side)); p.x = b.x; p.y = b.y; } else { p.x = gx - dk * 0.4; p.y = H / 2; } return; }
        const sl = pkSlot(p, gx, dk); p.x = sl.x; p.y = sl.y;
      });
    }
    st.script = { side, res, shooter, assist, phase: 'build', t: 0, dur, onResolve, passed: !!e.pk, pk: !!e.pk };
    SFX.crowdLevel(1.7, 1.2); // a torcida sobe o tom quando o ataque chega
    st.poss = side;
    if (st.ball.t >= 1 && !e.pk) passTo(assist || shooter, 0.4);
    return Math.round((dur.build + dur.shot + dur.after) * 1000) + 60;
  }
  function runScript(dt) {
    const sc = st.script; sc.t += dt;
    const dirT = sideDir(sc.side); const gx = goalX(sc.side);
    if (sc.phase === 'build' && sc.pk) {
      // pênalti: bola na marca, batedor toma distância e corre; o resto fica fora da área
      const spot = gx - dirT * 11; st.ball.x = spot; st.ball.y = H / 2; st.ball.t = 1; st.owner = null;
      const run = sc.t > sc.dur.build * 0.62;
      sc.shooter.tx = run ? spot - dirT * 0.5 : spot - dirT * 3.2; sc.shooter.ty = run ? H / 2 - 0.3 : H / 2 - 1.8;
      if (sc.t >= sc.dur.build) {
        sc.phase = 'shot'; sc.t = 0; sc.shotAt = st.time;
        const gy = H / 2 + (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 2.2);
        if (sc.res === 'goal') kickTo(gx + dirT * 1.6, gy, sc.dur.shot, 0.25);
        else if (sc.res === 'save') kickTo(gx - dirT * 1.0, gy, sc.dur.shot, 0.3);
        else kickTo(gx + dirT * 2.5, H / 2 + (Math.random() < 0.5 ? -1 : 1) * (4.2 + Math.random() * 2), sc.dur.shot, 0.7);
      }
    } else if (sc.phase === 'build') {
      // o finalizador ataca a área; a assistência sai no meio da jogada
      sc.shooter.tx = gx - dirT * (11 + Math.random() * 0.5); sc.shooter.ty = H / 2 + (sc.shooter.l - 0.5) * 22;
      if (!sc.passed && sc.t > sc.dur.build * 0.45 && st.ball.t >= 1) { sc.passed = true; passTo(sc.shooter, sc.dur.build * 0.4, 0.6); }
      if (sc.t >= sc.dur.build) {
        sc.phase = 'shot'; sc.t = 0; sc.shotAt = st.time;
        const gy = H / 2 + (Math.random() - 0.5) * 6;
        if (sc.res === 'goal') kickTo(gx + dirT * 1.6, gy, sc.dur.shot, 0.3);
        else if (sc.res === 'save') kickTo(gx - dirT * 1.2, gy, sc.dur.shot, 0.4);
        else kickTo(gx + dirT * 2.5, H / 2 + (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4), sc.dur.shot, 0.8);
        st.owner = null; st.ball.x = sc.shooter.x; st.ball.y = sc.shooter.y; st.ball.fx = sc.shooter.x; st.ball.fy = sc.shooter.y;
      }
    } else if (sc.phase === 'shot') {
      const gk = onField(sc.side === 'C' ? 'O' : 'C').find((p) => p.pos === 'GOL');
      if (gk) { gk.tx = gx - dirT * 1.5; gk.ty = st.ball.ty; }
      if (sc.t >= sc.dur.shot) {
        sc.phase = 'after'; sc.t = 0;
        if (sc.res === 'save' && gk) { st.owner = gk; st.poss = gk.side; SFX.save(); }
        if (sc.res === 'goal') SFX.net();
        if (sc.res === 'goal') { st.banner = { text: 'GOL', side: sc.side, t: 0 }; st.net = { gx: gx > W / 2 ? W : 0, y: st.ball.ty, t: 0 }; cam.shake = 1; }
        const fn = sc.onResolve; sc.onResolve = null; if (fn) fn();
      }
    } else if (sc.res === 'goal' && mode === '3d' && !sc.replayed && sc.t >= 1.15 && sc.dur.after > 2 && st.rec.length) {
      // replay em câmera lenta, de trás do gol
      sc.replayed = true;
      const t0 = (sc.shotAt || st.time) - 1.7, t1 = (sc.shotAt || st.time) + 0.75;
      const frames = st.rec.filter((f) => f.t >= t0 && f.t <= t1);
      if (frames.length > 4) { st.replay = { frames, t: 0, span: frames[frames.length - 1].t - frames[0].t, gx: gx > W / 2 ? W : 0 }; st.banner = null; }
    } else if (st.replay && sc.phase === 'after') {
      st.replay.t += dt * REPLAY_SPEED;
      if (st.replay.t >= st.replay.span) st.replay = null;
    }
    if (sc.phase === 'after' && sc.t >= sc.dur.after) {
      const other = sc.side === 'C' ? 'O' : 'C';
      st.script = null; st.replay = null;
      if (sc.res === 'goal') { st.banner = null; kickoff(other); }
      else if (sc.res === 'off') { const gk = onField(other).find((p) => p.pos === 'GOL'); st.poss = other; if (gk) { st.ball.x = gk.x; st.ball.y = gk.y; st.owner = gk; } st.nextAct = 0.5; }
      else st.nextAct = 0.6;
    }
  }

  function targets(t) {
    if (st.celeb) return celebTargets();
    const b = st.ball; const sc = st.script;
    const defSide = st.poss === 'C' ? 'O' : 'C';
    const press = onField(defSide).filter((p) => p.pos !== 'GOL').sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y)).slice(0, 2);
    st.players.forEach((p) => {
      if (p.gone) return;
      if (sc && (p === sc.shooter || (sc.phase !== 'build' && p.pos === 'GOL' && p.side !== sc.side))) return;
      const dirT = sideDir(p.side); const bp = base(p, dirT);
      const inPoss = st.poss === p.side;
      if (sc && sc.res === 'goal' && sc.phase === 'after' && p.side === sc.side && p.pos !== 'GOL') {
        p.tx = sc.shooter.x - dirT * 2 + Math.sin(p.i) * 3; p.ty = sc.shooter.y + Math.cos(p.i) * 3; return;
      }
      if (sc && sc.pk && sc.phase !== 'after') {
        const gxk = goalX(sc.side), dk = sideDir(sc.side);
        if (p.pos === 'GOL') { if (p.side === sc.side) { p.tx = bp.x; p.ty = H / 2; } else { p.tx = gxk - dk * 0.4; p.ty = H / 2; } return; }
        const sl = pkSlot(p, gxk, dk); p.tx = sl.x; p.ty = sl.y; return;
      }
      if (p.pos === 'GOL') { p.tx = bp.x + (b.x - W / 2) * 0.06; p.ty = H / 2 + (b.y - H / 2) * 0.22; return; }
      const push = inPoss ? 11 : -3;
      p.tx = bp.x + (b.x - W / 2) * 0.42 + push * dirT + Math.sin(t * 0.8 + p.i * 1.7) * 1.1;
      p.ty = bp.y + (b.y - H / 2) * 0.28 + Math.cos(t * 0.6 + p.i) * 1.1;
      if (press.includes(p)) { p.tx = b.x - dirT * 1.6; p.ty = b.y + (p.y > b.y ? 1 : -1); }
      if (b.to === p && b.t < 1) { p.tx = b.tx; p.ty = b.ty; }
      if (st.owner === p) { p.tx = Math.max(6, Math.min(W - 6, b.x + dirT * 2.2)); p.ty = b.y + Math.sin(t * 0.9 + p.i) * 1.5; }
    });
  }

  function frame(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = Math.max(last, now);
    if (st && dt > 0) {
      st.time += dt;
      const b = st.ball;
      const bx0 = b.x, by0 = b.y;
      if (b.t < 1) {
        b.t = Math.min(1, b.t + dt / Math.max(0.05, b.dur));
        const e = 1 - Math.pow(1 - b.t, 1.7);
        b.x = b.fx + (b.tx - b.fx) * e; b.y = b.fy + (b.ty - b.fy) * e;
        if (b.t >= 1 && b.to) { st.owner = b.to; st.poss = b.to.side; b.to = null; }
      } else if (st.owner) {
        // condução: a bola anda colada no pé e avança aos poucos
        const o = st.owner; const vm = Math.hypot(o.vx || 0, o.vy || 0);
        const ux = vm > 0.6 ? o.vx / vm : sideDir(o.side), uy = vm > 0.6 ? o.vy / vm : 0;
        const kb = Math.min(1, dt * 10);
        b.x += (o.x + ux * 0.9 - b.x) * kb; b.y += (o.y + uy * 0.9 - b.y) * kb;
      }
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) { const o = st.owner && Number.isFinite(st.owner.x) ? st.owner : null; b.x = o ? o.x : W / 2; b.y = o ? o.y : H / 2; b.t = 1; b.to = null; }
      b.roll = (b.roll || 0) + (Math.hypot(b.x - bx0, b.y - by0) || 0);
      if (st.net) st.net.t += dt;
      if (st.celeb) celebStep(dt); else if (st.script) runScript(dt); else regularPlay(dt);
      targets(st.time);
      const snap = reduce();
      st.players.forEach((p) => {
        if (p.gone) return;
        p.ox = p.x; p.oy = p.y;
        const sprint = (st.script && p === st.script.shooter && st.script.phase === 'build') || (st.celeb && p.side === 'C' && p.pos !== 'GOL' && !p.cheer);
        const gain = sprint ? 3.4 : 2.6, vmax = sprint ? 40 : 16, acc = sprint ? 130 : 42;
        if (snap) { p.x += (p.tx - p.x) * Math.min(1, dt * gain); p.y += (p.ty - p.y) * Math.min(1, dt * gain); p.vx = 0; p.vy = 0; }
        else {
          const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
          const want = d > 0.02 ? Math.min(vmax, d * gain) / d : 0;
          let ax = dx * want - (p.vx || 0), ay = dy * want - (p.vy || 0);
          const am = Math.hypot(ax, ay), lim = acc * dt; if (am > lim && am > 0) { ax *= lim / am; ay *= lim / am; }
          p.vx = (p.vx || 0) + ax; p.vy = (p.vy || 0) + ay;
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) { const bb = base(p, sideDir(p.side)); p.x = bb.x; p.y = bb.y; p.vx = 0; p.vy = 0; p.sp = 0; }
        p.x = Math.max(0.5, Math.min(W - 0.5, p.x)); p.y = Math.max(1, Math.min(H - 1, p.y));
        if (p.card && (p.card.t -= dt) <= 0) p.card = null;
        const v = Math.hypot(p.x - p.ox, p.y - p.oy) / Math.max(dt, 1e-3);
        p.sp = (p.sp || 0) + (v - (p.sp || 0)) * Math.min(1, dt * 8);
        p.ph = (p.ph || 0) + dt * Math.min(13, 1.5 + p.sp * 0.95); // passada: cadência limitada, sem tremedeira
        const fx = p.vx || (p.x - p.ox); if (Math.abs(fx) > 0.4) p.face = fx > 0 ? 1 : -1;
      });
      if (mode === '3d') {
        updateCam(dt);
        if (!st.replay) {
          const bz = b.t < 1 ? Math.sin(Math.PI * b.t) * b.h * 7 : 0.11;
          st.rec.push({ t: st.time, b: [b.x, b.y, bz, b.roll || 0], p: st.players.map((p) => [p.x, p.y, p.ph || 0, p.sp || 0, p.face || 1, p.gone ? 1 : 0, p.pid, p.num]) });
          while (st.rec.length && st.time - st.rec[0].t > 4.5) st.rec.shift();
        }
      }
      if (st.banner) st.banner.t += dt;
    }
    raf = requestAnimationFrame(frame); // agenda antes: um quadro com erro não congela a transmissão
    try { draw(); } catch (err) { if (!frame.warned) { frame.warned = true; console.warn('Transmissão: quadro ignorado', err); } }
  }

  function draw() {
    if (!g || !st) return;
    if (mode === '3d') return draw3d();
    const { s, dpr } = sz; const X = (x) => (x + M) * s, Y = (y) => (y + M) * s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#0E1F57'; g.fillRect(0, 0, sz.w, sz.h);
    g.fillStyle = '#12276A';
    for (let i = 0; i < 12; i += 2) g.fillRect(X(i * W / 12), Y(0), (W / 12) * s, H * s);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = Math.max(1, s * 0.22);
    g.strokeRect(X(0), Y(0), W * s, H * s);
    g.beginPath(); g.moveTo(X(W / 2), Y(0)); g.lineTo(X(W / 2), Y(H)); g.stroke();
    g.beginPath(); g.arc(X(W / 2), Y(H / 2), 9.15 * s, 0, Math.PI * 2); g.stroke();
    [0, W].forEach((gx) => {
      const d = gx === 0 ? 1 : -1;
      g.strokeRect(X(gx === 0 ? 0 : W - 16.5), Y(H / 2 - 20.16), 16.5 * s, 40.32 * s);
      g.strokeRect(X(gx === 0 ? 0 : W - 5.5), Y(H / 2 - 9.16), 5.5 * s, 18.32 * s);
      g.beginPath(); g.arc(X(gx + d * 11), Y(H / 2), 9.15 * s, d > 0 ? -0.93 : Math.PI - 0.93, d > 0 ? 0.93 : Math.PI + 0.93); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(X(gx === 0 ? -1.8 : W), Y(H / 2 - 3.66), 1.8 * s, 7.32 * s);
    });
    // atletas
    const r = Math.max(5.5, 1.55 * s);
    st.players.forEach((p) => {
      if (p.gone) return;
      const c = st.col[p.side]; const gk = p.pos === 'GOL';
      g.beginPath(); g.arc(X(p.x), Y(p.y) + r * 0.25, r, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.28)'; g.fill();
      g.beginPath(); g.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2); g.fillStyle = gk ? c.gk : c.fill; g.fill();
      g.lineWidth = st.owner === p ? 2.4 : 1.4; g.strokeStyle = st.owner === p ? '#FFC933' : c.ring; g.stroke();
      g.fillStyle = gk ? '#0B1635' : c.ink; g.font = `800 ${Math.round(r * 0.95)}px Archivo, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(p.num || ''), X(p.x), Y(p.y) + 0.5);
      if (p.card) { g.fillStyle = p.card.c; g.fillRect(X(p.x) + r * 0.55, Y(p.y) - r * 1.9, r * 0.7, r * 0.95); }
    });
    if (st.celeb) {
      const p = st.celeb.scorer; const pr = r * (1.6 + 0.25 * Math.sin(st.time * 6));
      g.beginPath(); g.arc(X(p.x), Y(p.y), pr, 0, Math.PI * 2); g.lineWidth = 2.5; g.strokeStyle = '#FFC933'; g.stroke();
    }
    // bola, com sombra e altura no chute
    const b = st.ball; const arc = b.t < 1 ? Math.sin(Math.PI * b.t) * b.h : 0; const br = Math.max(3.2, 0.75 * s) * (1 + arc * 0.5);
    g.beginPath(); g.arc(X(b.x) + arc * 4, Y(b.y) + arc * 6 + 1.5, br * 0.9, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill();
    g.beginPath(); g.arc(X(b.x), Y(b.y) - arc * 6, br, 0, Math.PI * 2); g.fillStyle = '#FFFFFF'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#0B1635'; g.stroke();
    if (st.banner) {
      const a = Math.min(1, st.banner.t * 4);
      g.globalAlpha = a; g.fillStyle = st.banner.side === 'C' ? '#FFC933' : '#FFFFFF';
      g.font = `900 ${Math.round(sz.h * 0.22)}px 'Big Shoulders Display', Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(st.banner.side === 'C' ? 'GOL!' : 'GOL', sz.w / 2, sz.h / 2); g.globalAlpha = 1;
    }
    if (st.celeb) celebLowerThird();
  }

  /* ---------- comemoração do gol do Cruzeiro ----------
     Corte de câmera para perto do gol: o autor corre para a linha de fundo e pula de braços para cima,
     os companheiros chegam e se juntam; o goleiro comemora no lugar e o adversário volta para o seu campo. */
  function celebrate(pid, name) {
    if (!st) return false;
    st.script = null; st.replay = null; st.banner = null;
    const team = onField('C').filter((p) => p.pos !== 'GOL');
    const scorer = team.find((p) => p.pid === pid) || team.slice().sort((a, b) => b.d - a.d)[0];
    if (!scorer) return false;
    const dir = sideDir('C'); const gx = goalX('C');
    const flag = { x: gx - dir * 14, y: H * 0.78 }; // na quina da área, do lado da câmera (dentro do quadro)
    // o corte: o autor na entrada da área, o time espalhado no ataque, o rival no seu campo
    scorer.x = gx - dir * 9; scorer.y = H / 2 + 2; scorer.vx = 0; scorer.vy = 0;
    team.forEach((p, k) => { if (p === scorer) return; p.x = gx - dir * (16 + (k % 4) * 6); p.y = 10 + ((k * 13) % 48); p.vx = 0; p.vy = 0; p.cheer = 0; });
    st.players.forEach((p) => { if (p.side === 'O' && !p.gone && p.pos !== 'GOL') { p.x = gx - dir * (6 + (p.i % 5) * 3.5); p.y = 14 + ((p.i * 11) % 40); p.vx = 0; p.vy = 0; } });
    Object.assign(st.ball, { x: W / 2, y: H / 2, t: 1, to: null }); st.owner = null;
    st.celeb = { scorer, flag, t: 0, name: name || '', fx: scorer.x, fy: scorer.y };
    cam.x = Math.max(14, Math.min(W - 14, scorer.x)); cam.lead = 0;
    return true;
  }
  function celebStep(dt) {
    const c = st.celeb; c.t += dt;
    const s = c.scorer;
    // foco da câmera: o autor do gol e, depois, o centro do grupo que comemora com ele
    const grp = st.players.filter((p) => p.side === 'C' && !p.gone && p.pos !== 'GOL' && (p === s || (p.cheer && Math.hypot(p.x - s.x, p.y - s.y) < 4)));
    const gx = grp.reduce((a, p) => a + p.x, 0) / grp.length, gy = grp.reduce((a, p) => a + p.y, 0) / grp.length;
    const kf = 1 - Math.exp(-3 * dt); c.fx += (gx - c.fx) * kf; c.fy += (gy - c.fy) * kf;
    if (!s.cheer && (Math.hypot(s.x - c.flag.x, s.y - c.flag.y) < 1.6 || c.t > 3)) s.cheer = 0.01;
    st.players.forEach((p) => {
      if (p.side !== 'C' || p.gone) return;
      if (p.pos === 'GOL') { p.cheer = Math.min(1, (p.cheer || 0) + dt * 0.8); return; }
      if (p.cheer) p.cheer = Math.min(1, p.cheer + dt * 3);
      else if (p !== s && s.cheer && Math.hypot(p.x - s.x, p.y - s.y) < 3.6) p.cheer = 0.01;
    });
  }
  function celebTargets() {
    const c = st.celeb; const s = c.scorer; const dir = sideDir('C');
    s.tx = c.flag.x; s.ty = c.flag.y;
    let k = 0;
    st.players.forEach((p) => {
      if (p.gone || p === s) return;
      const bp = base(p, sideDir(p.side));
      if (p.pos === 'GOL') { p.tx = bp.x; p.ty = H / 2; return; }
      if (p.side === 'O') { p.tx = bp.x; p.ty = bp.y; return; } // volta cabisbaixo para o seu campo
      // os companheiros chegam em sequência e formam uma roda em volta do autor
      const late = c.t < 0.5 + (p.i % 6) * 0.35;
      const a = Math.PI * (0.55 + (k++ / 9) * 0.9);
      if (late) { p.tx = p.x; p.ty = p.y; return; }
      p.tx = s.x - dir * Math.cos(a) * 2.4; p.ty = s.y - Math.abs(Math.sin(a)) * 2.4;
    });
  }
  function celebEnd() {
    if (!st || !st.celeb) return;
    st.celeb = null; st.players.forEach((p) => { p.cheer = 0; });
    kickoff('O');
  }
  function celebLowerThird() {
    const c = st.celeb; if (!c || !c.name) return;
    const a = Math.min(1, Math.max(0, (c.t - 0.6) * 3));
    if (a <= 0) return;
    const fs = Math.max(16, Math.min(30, sz.w / 26)); const pad = fs * 0.55;
    g.save(); g.globalAlpha = a;
    g.font = `900 ${fs}px 'Big Shoulders Display', Arial, sans-serif`;
    const nm = c.name.toUpperCase(); const wN = g.measureText(nm).width;
    g.font = `700 ${Math.round(fs * 0.48)}px Archivo, Arial, sans-serif`;
    const sub = 'GOL DO CRUZEIRO · COMEMORA COM A TORCIDA'; const wS = g.measureText(sub).width;
    const bw = Math.max(wN, wS) + pad * 2 + 6; const bh = fs * 1.95; const x = 12 + (1 - a) * -30; const y = 12 + Math.max(11, Math.min(15, sz.w / 60)) * 1.9 + 10; // logo abaixo do placar
    g.fillStyle = 'rgba(11,22,53,.92)'; g.fillRect(x, y, bw, bh);
    g.fillStyle = '#FFC933'; g.fillRect(x, y, 6, bh);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#FFFFFF'; g.font = `900 ${fs}px 'Big Shoulders Display', Arial, sans-serif`; g.fillText(nm, x + 6 + pad, y + fs * 1.05);
    g.fillStyle = '#9DB9FF'; g.font = `700 ${Math.round(fs * 0.48)}px Archivo, Arial, sans-serif`; g.fillText(sub, x + 6 + pad, y + fs * 1.65);
    g.restore();
  }

  // eventos que não são chute: cartões, expulsões, lesões e intervalo
  function onEvent(e, silent) {
    if (!st) return;
    if (e.type === 'yellow' || e.type === 'red') {
      const p = st.players.find((x) => x.side === 'C' && x.pid === e.pid);
      if (p && !silent) p.card = { c: e.type === 'red' ? '#D93A3F' : '#FFC933', t: 2 };
      if (e.type === 'red' && p) { if (silent) p.gone = true; else setTimeout(() => { p.gone = true; if (st.owner === p) st.owner = null; }, 900); }
    } else if (e.type === 'yellowO' || e.type === 'redO') {
      const list = onField('O').filter((p) => p.pos !== 'GOL'); const p = (e.op && list.find((x) => x.pid === e.op)) || list[Math.floor(Math.random() * list.length)];
      if (p && !silent) p.card = { c: e.type === 'redO' ? '#D93A3F' : '#FFC933', t: 2 };
      if (e.type === 'redO' && p) { if (silent) p.gone = true; else setTimeout(() => { p.gone = true; if (st.owner === p) st.owner = null; }, 900); }
    } else if (e.type === 'subO') {
      const p = st.players.find((x) => x.side === 'O' && x.pid === e.op); if (p) p.pid = e.inId;
    } else if (e.type === 'inj' || e.type === 'sub') {
      const p = st.players.find((x) => x.side === 'C' && x.pid === e.pid);
      if (p) { if (e.inId) { p.pid = e.inId; p.num = numOf(e.inId); } else p.gone = true; }
    } else if (e.min === 'INT' && !silent) halftime();
    else if (e.min === 'INT' && silent) st.dir = -1;
  }
  // posição de cada um na entrada da área durante o pênalti: os dois times intercalados
  function pkSlot(p, gx, dk) {
    const o = p.side === 'O' ? 1 : 0; const k = ((p.i % 11) * 4 + 3) % 10;
    return { x: gx - dk * (17.6 + (k % 2) * 1.5 + o * 0.7), y: H / 2 + (k - 4.5) * 3.1 + (o ? 1.5 : 0) };
  }
  // depois da cobrança feita por você: reinício pelo meio ou goleiro com a bola
  function afterPk(e) {
    if (!st) return;
    st.script = null; st.replay = null;
    const side = e.type.endsWith('C') ? 'C' : 'O'; const other = side === 'C' ? 'O' : 'C';
    if (e.type.startsWith('gol')) { st.net = { gx: goalX(side), y: H / 2, t: 0 }; kickoff(other); }
    else { const gk = onField(other).find((p) => p.pos === 'GOL'); if (gk) { st.owner = gk; st.poss = other; st.ball.x = gk.x; st.ball.y = gk.y; st.ball.t = 1; } st.nextAct = 0.6; }
  }
  function halftime() { if (!st) return; st.dir = -1; st.script = null; st.banner = null; kickoff('O'); cam.x = W / 2; cam.lead = 0; }
  function finish() { if (st) { st.script = null; st.banner = null; } }

  /* ================= Transmissão 3D =================
     Projeção em perspectiva feita à mão no canvas 2D: câmera de TV na lateral, acompanhando a bola
     com suavização exponencial (1 - e^(-k·dt), igual em qualquer taxa de quadros), antecipação na
     direção do ataque, zona morta e limite para não mostrar além do estádio. */
  const SKIN = ['#8D5524', '#C68642', '#E0AC69', '#F1C27D', '#5C3A21', '#A86B3C'];
  const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  function makeCrowd(sim) {
    const home = sim.h === CRU; const oc = teamColors(sim.oppId).fill;
    const pal = home ? ['#2F55E4', '#2F55E4', '#1D3FC4', '#3E6BFF', '#FFFFFF', '#FFFFFF', '#14214F', '#2F55E4', oc]
      : [oc, oc, oc, '#FFFFFF', '#1A1A1A', oc, '#2F55E4', '#2F55E4', '#14214F'];
    const pts = [];
    for (let r = 0; r < 16; r++) {
      for (let x = -14; x <= W + 14; x += 0.95) {
        const i = pts.length; const j = hash(i + 1);
        pts.push({ x: x + (j - 0.5) * 0.6, y: -9.5 - r * 1.55, z: 1.3 + r * 1.05, c: pal[Math.floor(hash(i * 3.3 + 7) * pal.length)], ph: j * 6.28 });
      }
    }
    pts.sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : 0));
    return pts;
  }
  function updateCam(dt) {
    const b = st.ball; const sc = st.script;
    const dirT = st.poss ? sideDir(st.poss) : 0;
    // antecipação: olha alguns metros à frente de quem ataca, com troca suave de lado
    cam.lead += ((dirT * 7) - cam.lead) * (1 - Math.exp(-1.6 * dt));
    let tx = b.x + cam.lead;
    if (sc) tx = goalX(sc.side) - sideDir(sc.side) * 18;
    if (st.celeb) {
      const s = st.celeb.scorer; const k = 1 - Math.exp(-2.4 * dt);
      cam.x += (Math.max(14, Math.min(W - 14, s.x)) - cam.x) * k;
      cam.z += (1.22 - cam.z) * (1 - Math.exp(-1.5 * dt));
      cam.ly += ((s.y - H / 2) * 0.55 - cam.ly) * (1 - Math.exp(-1.5 * dt));
      cam.shake = (cam.shake || 0) * Math.exp(-3.2 * dt);
      return;
    }
    // zona morta de 3 m: a câmera só corre quando o alvo sai dela
    const dz = 3; const off = tx - cam.x; const want = Math.abs(off) > dz ? cam.x + off - Math.sign(off) * dz : cam.x;
    const rate = reduce() ? 30 : sc ? 3.2 : 2.1;
    cam.x += (want - cam.x) * (1 - Math.exp(-rate * dt));
    cam.x = Math.max(14, Math.min(W - 14, cam.x)); // limita a visão, não o centro
    const zt = sc ? (sc.phase === 'after' && sc.res === 'goal' ? 1.32 : 1.16) : 1;
    cam.z += (zt - cam.z) * (1 - Math.exp(-1.8 * dt));
    // inclina um pouco para o lado do campo onde está a bola; a tremida do gol some sozinha
    cam.ly += ((b.y - H / 2) * 0.22 - cam.ly) * (1 - Math.exp(-1.4 * dt));
    cam.shake = (cam.shake || 0) * Math.exp(-3.2 * dt);
  }
  function camFrom(C, T, foc) {
    let f = [T.x - C.x, T.y - C.y, T.z - C.z]; const fl = Math.hypot(...f); f = f.map((v) => v / fl);
    let r = [-f[1], f[0], 0]; const rl = Math.hypot(...r) || 1; r = r.map((v) => v / rl);
    const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    return { C, f, r, u, foc };
  }
  function camera() {
    if (st.celeb) {
      // câmera da comemoração: na lateral, baixa e fechada no grupo (teleobjetiva), deslizando devagar
      const c = st.celeb; const drift = reduce() ? 0 : Math.sin(c.t * 0.32) * 7;
      return camFrom({ x: c.fx + drift, y: H + 12, z: 3.6 }, { x: c.fx, y: c.fy, z: 1.05 }, sz.w * (sz.w < 520 ? 1.9 : 2.4));
    }
    if (st.replay) {
      const d = st.replay.gx === W ? 1 : -1; const k = st.replay.t / Math.max(0.1, st.replay.span);
      return camFrom({ x: st.replay.gx + d * 15, y: H / 2 + 10 - k * 6, z: 7.5 }, { x: st.replay.gx - d * 15, y: H / 2 - 1, z: 0.4 }, sz.w * 1.05);
    }
    const hi = camPreset === 'alta', near = camPreset === 'perto';
    const sh = cam.shake > 0.01 ? cam.shake : 0;
    const C = { x: cam.x + Math.sin(st.time * 37) * sh * 0.35, y: H + (hi ? 30 : near ? 17 : 24), z: (hi ? 42 : near ? 9.5 : 13.5) + Math.cos(st.time * 41) * sh * 0.2 };
    const T = { x: cam.x, y: H * (hi ? 0.5 : 0.47) + cam.ly, z: 0 };
    return camFrom(C, T, sz.w * (hi ? 0.78 : near ? 2.2 : 1.75) * cam.z);
  }
  function proj(K, x, y, z) {
    const vx = x - K.C.x, vy = y - K.C.y, vz = z - K.C.z;
    const cz = vx * K.f[0] + vy * K.f[1] + vz * K.f[2]; if (cz < 0.6) return null;
    const cx = vx * K.r[0] + vy * K.r[1] + vz * K.r[2]; const cy = vx * K.u[0] + vy * K.u[1] + vz * K.u[2];
    return { x: sz.w / 2 + (K.foc * cx) / cz, y: sz.h * 0.5 - (K.foc * cy) / cz, s: K.foc / cz, d: cz };
  }
  function poly(K, pts, fill) {
    const P = pts.map(([x, y, z]) => proj(K, x, y, z || 0)); if (P.some((p) => !p)) return;
    g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fillStyle = fill; g.fill();
  }
  function line3(K, pts, close) {
    const P = pts.map(([x, y, z]) => proj(K, x, y, z || 0)); if (P.some((p) => !p)) return;
    g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); if (close) g.closePath(); g.stroke();
  }
  const arcPts = (cx, cy, r, a0, a1, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]; });
  function fxCache() {
    if (fx3) return fx3;
    const sky = g.createLinearGradient(0, 0, 0, sz.h * 0.5); sky.addColorStop(0, '#040918'); sky.addColorStop(1, '#0E1F57');
    const vg = g.createRadialGradient(sz.w / 2, sz.h * 0.55, sz.h * 0.35, sz.w / 2, sz.h * 0.55, sz.w * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.42)');
    const glow = document.createElement('canvas'); glow.width = glow.height = 128; const gg = glow.getContext('2d');
    const rg = gg.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,248,220,.6)'); rg.addColorStop(0.35, 'rgba(255,248,220,.18)'); rg.addColorStop(1, 'rgba(255,248,220,0)');
    gg.fillStyle = rg; gg.fillRect(0, 0, 128, 128);
    const pitchLight = g.createRadialGradient(sz.w / 2, sz.h * 0.62, sz.h * 0.1, sz.w / 2, sz.h * 0.62, sz.w * 0.62); pitchLight.addColorStop(0, 'rgba(255,255,225,.09)'); pitchLight.addColorStop(1, 'rgba(0,10,0,.22)');
    fx3 = { sky, vg, glow, pitchLight };
    return fx3;
  }
  // no replay, o desenho usa as posições gravadas, interpoladas no tempo lento
  function withReplay(fn) {
    const R = st.replay; if (!R) return fn();
    const T = R.frames[0].t + R.t; let i = 1; while (i < R.frames.length - 1 && R.frames[i].t < T) i++;
    const a = R.frames[i - 1], c = R.frames[i]; const u = Math.max(0, Math.min(1, (T - a.t) / Math.max(1e-3, c.t - a.t)));
    const L = (x, y) => x + (y - x) * u;
    const keep = st.players.map((p) => [p.x, p.y, p.ph, p.sp, p.face, p.gone, p.pid, p.num]); const kb = [st.ball.x, st.ball.y, st.ball.roll];
    st.players.forEach((p, k) => { const A = a.p[k], C = c.p[k]; if (!A || !C) return; p.x = L(A[0], C[0]); p.y = L(A[1], C[1]); p.ph = L(A[2], C[2]); p.sp = L(A[3], C[3]); p.face = C[4]; p.gone = !!C[5]; p.pid = C[6]; p.num = C[7]; });
    st.ball.x = L(a.b[0], c.b[0]); st.ball.y = L(a.b[1], c.b[1]); st.ball.roll = L(a.b[3], c.b[3]); st.bzR = L(a.b[2], c.b[2]);
    try { fn(); } finally {
      st.players.forEach((p, k) => { [p.x, p.y, p.ph, p.sp, p.face, p.gone, p.pid, p.num] = keep[k]; });
      [st.ball.x, st.ball.y, st.ball.roll] = kb; st.bzR = null;
    }
  }
  function draw3d() { withReplay(draw3dScene); }
  function draw3dScene() {
    const { dpr } = sz; const K = camera(); const FX = fxCache();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // céu noturno e refletores
    g.fillStyle = FX.sky; g.fillRect(0, 0, sz.w, sz.h);
    const towers = [[-10, -46], [30, -46], [75, -46], [115, -46], [-14, H + 40], [W + 14, H + 40]];
    towers.forEach(([lx, ly]) => {
      const p = proj(K, lx, ly, 34); if (!p || p.x < -sz.w * 0.3 || p.x > sz.w * 1.3) return;
      const R0 = Math.min(sz.w * 0.2, Math.max(sz.w * 0.06, p.s * 9));
      g.drawImage(FX.glow, p.x - R0, p.y - R0, R0 * 2, R0 * 2);
      g.fillStyle = '#FFF8DC'; g.fillRect(p.x - 6 * (p.s / 8), p.y - 2, 12 * (p.s / 8), 4);
    });
    // arquibancada e torcida
    poly(K, [[-20, -8, 0.8], [W + 20, -8, 0.8], [W + 20, -36, 19], [-20, -36, 19]], '#0A1435');
    poly(K, [[-20, -36, 19], [W + 20, -36, 19], [W + 20, -38, 24], [-20, -38, 24]], '#060C22');
    const t = st.time;
    const party = (st.banner && st.banner.side === 'C') || st.celeb ? 0.55 : 0.07;
    let curC = null;
    g.beginPath();
    for (const c of st.crowd) {
      if (c.c !== curC) { if (curC) { g.fillStyle = curC; g.fill(); g.beginPath(); } curC = c.c; }
      const p = proj(K, c.x, c.y, c.z + Math.max(0, Math.sin(t * 6 + c.ph)) * party); if (!p || p.x < -4 || p.x > sz.w + 4) continue;
      const sq = Math.max(1.2, p.s * 0.5); g.rect(p.x - sq / 2, p.y - sq, sq, sq * 1.2);
    }
    if (curC) { g.fillStyle = curC; g.fill(); }
    if (Math.random() < 0.05) { const c = st.crowd[Math.floor(Math.random() * st.crowd.length)]; const p = proj(K, c.x, c.y, c.z + 0.8); if (p) { g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(p.x, p.y, 1.8, 0, 6.3); g.fill(); } }
    // placas de publicidade
    const off = (st.time * 1.6) % 72;
    for (let k = -7, x = -10 - 72 + off; x < W + 10; k++, x = -10 - 72 + off + (k + 7) * 12) {
      const i = ((k % 6) + 6) % 6; if (x + 12 < -16) continue;
      poly(K, [[x, -4.2, 0], [x + 12, -4.2, 0], [x + 12, -4.2, 1], [x, -4.2, 1]], i % 2 ? '#1D3FC4' : '#0B1635');
      const p = proj(K, x + 6, -4.2, 0.5); if (p) { g.fillStyle = i % 2 ? '#FFFFFF' : '#FFC933'; g.font = `800 ${Math.max(6, p.s * 0.62)}px 'Big Shoulders Display', Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i % 3 === 0 ? 'PRANCHETA CELESTE' : i % 3 === 1 ? (st.sim.comp && st.sim.comp !== 'br' ? (COMP_NAME[st.sim.comp] || 'Amistoso').toUpperCase() : 'BRASILEIRÃO 2027') : (club(st.sim.h).estadio || st.sim.venue || "").toUpperCase(), p.x, p.y); }
    }
    // gramado com faixas de corte
    poly(K, [[-6, -3.5], [W + 6, -3.5], [W + 6, H + 8], [-6, H + 8]], '#1F6B33');
    for (let i = 0; i < 14; i++) { const x0 = (i * W) / 14; poly(K, [[x0, -3.5], [x0 + W / 14, -3.5], [x0 + W / 14, H + 8], [x0, H + 8]], i % 2 ? '#24783A' : '#1C6430'); }
    for (let j = 0; j < 6; j++) { const y0 = (j * H) / 6; if (j % 2) poly(K, [[-6, y0], [W + 6, y0], [W + 6, y0 + H / 6], [-6, y0 + H / 6]], 'rgba(255,255,255,.035)'); }
    g.fillStyle = FX.pitchLight; g.fillRect(0, 0, sz.w, sz.h);
    // linhas
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1, sz.w / 700); g.lineJoin = 'round';
    line3(K, [[0, 0], [W, 0], [W, H], [0, H]], true);
    line3(K, [[W / 2, 0], [W / 2, H]]);
    line3(K, arcPts(W / 2, H / 2, 9.15, 0, Math.PI * 2, 40));
    [0, W].forEach((gx) => {
      const d = gx === 0 ? 1 : -1;
      line3(K, [[gx, H / 2 - 20.16], [gx + d * 16.5, H / 2 - 20.16], [gx + d * 16.5, H / 2 + 20.16], [gx, H / 2 + 20.16]]);
      line3(K, [[gx, H / 2 - 9.16], [gx + d * 5.5, H / 2 - 9.16], [gx + d * 5.5, H / 2 + 9.16], [gx, H / 2 + 9.16]]);
      const a = 0.93; line3(K, d > 0 ? arcPts(gx + 11, H / 2, 9.15, -a, a, 14) : arcPts(gx - 11, H / 2, 9.15, Math.PI - a, Math.PI + a, 14));
    });
    // gols: rede e traves (o do fundo antes dos atletas)
    const goal = (gx) => {
      const d = gx === 0 ? -1 : 1; const y0 = H / 2 - 3.66, y1 = H / 2 + 3.66, z = 2.44, b = gx + d * 2;
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1;
      const n = st.net && st.net.gx === gx ? st.net : null;
      const bulge = (yy) => (n ? -d * 1.3 * Math.exp(-n.t * 2.2) * Math.abs(Math.cos(n.t * 9)) * Math.exp(-((yy - n.y) ** 2) / 5) : 0);
      for (let k = 0; k <= 8; k++) { const yy = y0 + ((y1 - y0) * k) / 8; const bb = b - bulge(yy); line3(K, [[gx, yy, z], [bb, yy, z * 0.7], [bb, yy, 0]]); }
      for (let k = 0; k <= 4; k++) { const zz = (z * k) / 4; line3(K, [[b, y0, zz * 0.7 + (k ? 0 : 0)], [b, y1, zz * 0.7]]); }
      g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(2, sz.w / 380);
      line3(K, [[gx, y0, 0], [gx, y0, z], [gx, y1, z], [gx, y1, 0]]);
    };
    goal(0); goal(W);
    // atletas e bola, do fundo para a frente
    const ents = [];
    st.players.forEach((p) => { if (!p.gone) { const q = proj(K, p.x, p.y, 0); if (q) ents.push({ k: 'p', p, q }); } });
    const b = st.ball; const bz = st.bzR != null ? st.bzR : b.t < 1 ? Math.sin(Math.PI * b.t) * b.h * 7 : 0.11;
    const bq = proj(K, b.x, b.y, bz); const bs = proj(K, b.x, b.y, 0);
    if (bq) ents.push({ k: 'b', q: bs || bq, bq, bs });
    ents.sort((a, c) => c.q.d - a.q.d);
    ents.forEach((e) => (e.k === 'p' ? drawMan(K, e.p, e.q) : drawBall(e.bq, e.bs, bz)));
    // etiqueta de quem está com a bola
    const lab = st.owner || st.ball.to;
    if (lab && !lab.gone) {
      const o = lab; const q = proj(K, o.x, o.y, 2.35);
      if (q) {
        const name = o.pid && PLAYER[o.pid] ? PLAYER[o.pid].nome : `${club(st.sim.oppId).nome} · ${o.num}`;
        g.font = `700 ${Math.max(10, Math.min(13, sz.w / 70))}px Archivo, Arial, sans-serif`; const tw = g.measureText(name).width + 12;
        g.fillStyle = o.side === 'C' ? 'rgba(29,63,196,.92)' : 'rgba(11,22,53,.85)'; g.beginPath(); g.roundRect ? g.roundRect(q.x - tw / 2, q.y - 20, tw, 17, 4) : g.rect(q.x - tw / 2, q.y - 20, tw, 17); g.fill();
        g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, q.x, q.y - 11.5);
      }
    }
    // vinheta de transmissão
    g.fillStyle = FX.vg; g.fillRect(0, 0, sz.w, sz.h);
    if (st.replay) {
      // faixas de cinema e selo de replay
      const bh = sz.h * 0.07; g.fillStyle = 'rgba(0,0,0,.85)'; g.fillRect(0, 0, sz.w, bh); g.fillRect(0, sz.h - bh, sz.w, bh);
      const fs = Math.max(12, Math.min(18, sz.w / 46)); g.font = `900 ${fs}px 'Big Shoulders Display', Arial, sans-serif`;
      const tw = g.measureText('REPLAY').width + 22; g.fillStyle = '#FFC933'; g.fillRect(30, bh + 10, tw, fs * 1.6);
      g.fillStyle = '#0B1635'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('REPLAY', 30 + tw / 2, bh + 10 + fs * 0.82);
      if (Math.sin(st.time * 6) > 0) { g.fillStyle = '#D93A3F'; g.beginPath(); g.arc(18, bh + 10 + fs * 0.8, 5, 0, 6.3); g.fill(); }
      return;
    }
    scorebug();
    if (st.celeb) celebLowerThird();
    if (st.banner) {
      const a = Math.min(1, st.banner.t * 4); const sc = 1 + Math.max(0, 0.25 - st.banner.t) * 1.2;
      g.save(); g.globalAlpha = a; g.translate(sz.w / 2, sz.h * 0.46); g.scale(sc, sc);
      g.font = `900 ${Math.round(sz.h * 0.24)}px 'Big Shoulders Display', Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
      g.fillStyle = st.banner.side === 'C' ? '#FFC933' : '#FFFFFF'; g.fillText(st.banner.side === 'C' ? 'GOL DO CRUZEIRO!' : 'GOL', 0, 0);
      g.restore();
    }
  }
  function drawMan(K, p, q) {
    const c = st.col[p.side]; const gk = p.pos === 'GOL';
    const hgt = 1.82 * q.s; const w = hgt * 0.3; const x = q.x; let y = q.y;
    if (hgt < 3) return;
    // sombras dos quatro refletores, cada uma para um lado, como nos jogos à noite
    g.fillStyle = 'rgba(0,0,0,.13)';
    for (const [ox, oy] of [[-0.42, -0.06], [0.42, -0.06], [-0.3, 0.05], [0.3, 0.05]]) { g.beginPath(); g.ellipse(x + ox * hgt * 0.5, y + oy * hgt * 0.2, w * 1.25, w * 0.24, ox * 0.5, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y, w * 0.6, w * 0.2, 0, 0, Math.PI * 2); g.fill();
    const run = Math.min(1, (p.sp || 0) / 6); const sw = Math.sin(p.ph || 0) * run;
    y -= Math.abs(Math.sin(p.ph || 0)) * run * hgt * 0.03; // sobe e desce a cada passada
    const ch = p.cheer || 0; // comemoração: pula com os braços para cima
    if (ch && !reduce()) y -= Math.abs(Math.sin(st.time * 5.5 + p.i * 0.9)) * hgt * 0.09 * ch;
    const shirt = gk ? c.gk : c.fill; const shorts = p.side === 'C' ? '#FFFFFF' : (c.ink === '#FFFFFF' ? '#0B1635' : '#FFFFFF');
    const sock = p.side === 'C' ? '#FFFFFF' : shirt;
    // pernas
    g.lineCap = 'round'; g.lineWidth = Math.max(1.2, w * 0.3);
    [[-1, sw], [1, -sw]].forEach(([sd, k]) => {
      const hx = x + sd * w * 0.18; const hy = y - hgt * 0.47; const fx = hx + k * w * 0.55; const fy = y - Math.max(0, -k) * hgt * 0.04;
      g.strokeStyle = sock; g.beginPath(); g.moveTo(hx, hy); g.lineTo(fx, fy); g.stroke();
      g.strokeStyle = '#111'; g.lineWidth = Math.max(1.2, w * 0.32); g.beginPath(); g.moveTo(fx - 0.5, fy); g.lineTo(fx + (p.face || 1) * w * 0.18, fy); g.stroke(); g.lineWidth = Math.max(1.2, w * 0.3);
    });
    // calção e camisa
    g.fillStyle = shorts; g.fillRect(x - w * 0.5, y - hgt * 0.56, w, hgt * 0.12);
    if (hgt > 14) { const sg = g.createLinearGradient(x - w * 0.55, 0, x + w * 0.55, 0); sg.addColorStop(0, shade3(shirt, 0.72)); sg.addColorStop(0.42, shirt); sg.addColorStop(1, shade3(shirt, 0.62)); g.fillStyle = sg; } else g.fillStyle = shirt;
    g.beginPath(); (g.roundRect ? g.roundRect(x - w * 0.55, y - hgt * 0.82, w * 1.1, hgt * 0.28, w * 0.2) : g.rect(x - w * 0.55, y - hgt * 0.82, w * 1.1, hgt * 0.28)); g.fill();
    if (p.side === 'C' && !gk && hgt > 26) { g.fillStyle = '#FFFFFF'; g.fillRect(x - w * 0.55, y - hgt * 0.8, w * 1.1, hgt * 0.025); }
    // braços balançando
    g.strokeStyle = shirt; g.lineWidth = Math.max(1, w * 0.24);
    if (ch > 0.4) [-1, 1].forEach((sd) => { const wave = reduce() ? 0 : Math.sin(st.time * 9 + sd + p.i) * w * 0.12; g.beginPath(); g.moveTo(x + sd * w * 0.5, y - hgt * 0.79); g.lineTo(x + sd * w * 1.0 + wave, y - hgt * 1.1); g.stroke(); });
    else [[-1, -sw], [1, sw]].forEach(([sd, k]) => { g.beginPath(); g.moveTo(x + sd * w * 0.5, y - hgt * 0.79); g.lineTo(x + sd * w * 0.62 + k * w * 0.3, y - hgt * 0.6); g.stroke(); });
    // cabeça
    const skin = SKIN[(p.i * 7 + (p.num || 0)) % SKIN.length];
    g.fillStyle = skin; g.beginPath(); g.arc(x, y - hgt * 0.9, w * 0.33, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1B120C'; g.beginPath(); g.arc(x, y - hgt * 0.92, w * 0.33, Math.PI, Math.PI * 2); g.fill();
    // número nas costas quando dá para ler
    if (hgt > 34 && p.num) { g.fillStyle = gk ? '#0B1635' : c.ink; g.font = `800 ${Math.round(hgt * 0.12)}px Archivo, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(p.num), x, y - hgt * 0.69); }
    if (p.card) { g.fillStyle = p.card.c; g.fillRect(x + w * 0.6, y - hgt * 1.12, w * 0.45, w * 0.6); }
    if (st.owner === p) { g.strokeStyle = '#FFC933'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, w * 1.1, w * 0.38, 0, 0, Math.PI * 2); g.stroke(); }
  }
  const shadeMemo = {};
  function shade3(hex, k) { const key = hex + k; if (shadeMemo[key]) return shadeMemo[key]; if (hex[0] !== '#') return hex; const n = parseInt(hex.slice(1), 16); const f = (v) => Math.round(Math.max(0, Math.min(255, v * k))); return (shadeMemo[key] = `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`); }
  function drawBall(bq, bs, bz) {
    if (!bq || !Number.isFinite(bq.x) || !Number.isFinite(bq.y) || !Number.isFinite(bq.s)) return;
    // rastro quando a bola vai forte
    const b0 = st.ball;
    if (b0.t < 1 && b0.dur < 0.6 && !st.replay) {
      const K = camera(); const pts = [];
      for (let k = 1; k <= 5; k++) { const tt = Math.max(0, b0.t - k * 0.045); const e = 1 - Math.pow(1 - tt, 1.7); const q = proj(K, b0.fx + (b0.tx - b0.fx) * e, b0.fy + (b0.ty - b0.fy) * e, Math.sin(Math.PI * tt) * b0.h * 7); if (q) pts.push(q); }
      if (pts.length > 1) { g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineCap = 'round'; g.lineWidth = Math.max(2, bq.s * 0.18); g.beginPath(); g.moveTo(bq.x, bq.y); pts.forEach((q) => g.lineTo(q.x, q.y)); g.stroke(); }
    }
    if (bs) { g.fillStyle = `rgba(0,0,0,${Math.max(0.12, 0.4 - bz * 0.04)})`; g.beginPath(); g.ellipse(bs.x, bs.y, Math.max(2, bs.s * 0.2), Math.max(1, bs.s * 0.07), 0, 0, Math.PI * 2); g.fill(); }
    const r = Math.max(2.4, bq.s * 0.13);
    const gr = g.createRadialGradient(bq.x - r * 0.35, bq.y - r * 0.35, r * 0.1, bq.x, bq.y, r);
    gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#B9C3D6');
    g.fillStyle = gr; g.beginPath(); g.arc(bq.x, bq.y, r, 0, Math.PI * 2); g.fill();
    const rot = (st.ball.roll || 0) * 2.4;
    g.fillStyle = '#0B1635';
    for (let k = 0; k < 2; k++) { const a = rot + k * Math.PI; const ox = Math.cos(a) * r * 0.45; g.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(a + Math.PI / 2)); g.beginPath(); g.arc(bq.x + ox, bq.y + r * 0.05, r * 0.3, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  }
  function scorebug() {
    const sim = st.sim; const sc = (document.getElementById('mcScore') || {}).textContent || '0 : 0'; const clk = (document.getElementById('mcClock') || {}).textContent || '';
    const [hs, as] = sc.split(':').map((x) => x.trim());
    const ab = (id) => id;
    const fs = Math.max(11, Math.min(15, sz.w / 60)); g.font = `800 ${fs}px Archivo, Arial, sans-serif`;
    const x = 12, y = 12, h = fs * 1.9; const wName = fs * 3; const wSc = fs * 1.9;
    g.fillStyle = 'rgba(11,22,53,.9)'; g.fillRect(x, y, wName * 2 + wSc + fs * 3.8, h);
    g.fillStyle = sim.h === CRU ? '#2F55E4' : st.col.O.fill; g.fillRect(x, y, 4, h);
    g.fillStyle = sim.a === CRU ? '#2F55E4' : st.col.O.fill; g.fillRect(x + wName * 2 + wSc + 4, y, 4, h);
    g.fillStyle = '#FFFFFF'; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillText(ab(sim.h), x + 4 + wName / 2, y + h / 2);
    g.fillStyle = '#FFC933'; g.fillRect(x + 4 + wName, y, wSc, h); g.fillStyle = '#0B1635'; g.fillText(`${hs}-${as}`, x + 4 + wName + wSc / 2, y + h / 2);
    g.fillStyle = '#FFFFFF'; g.fillText(ab(sim.a), x + 4 + wName + wSc + wName / 2, y + h / 2);
    g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(clk, x + wName * 2 + wSc + fs * 2.3, y + h / 2);
  }
  return { init, play, onEvent, stop, finish, resize, setMode, setCam, afterPk, celebrate, celebEnd, celebrating: () => !!(st && st.celeb), colors: teamColors, replaying: () => !!(st && st.replay), mode: () => mode, active: () => !!raf };
})();
