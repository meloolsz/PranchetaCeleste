/* Prancheta Celeste — pênalti interativo.
   Cruzeiro bate: mire com o ponteiro, o dedo ou as setas; segure (clique, toque ou espaço) para dar força e solte.
   Cruzeiro defende: escolha o canto antes da batida, como o goleiro de verdade, que pula antes de ver a bola.
   Câmera atrás do batedor, perspectiva feita à mão no canvas. A física é simples e foi calibrada para que,
   com escolhas ao acaso, a conversão fique perto dos 78% da Série A; boa mira e força certa sobem isso.
   Falta direta: a mesma cena com a câmera atrás da bola, a barreira a 9,15 m (que pula na batida),
   curva escolhida pelo jogador e um goleiro que só reage quando a bola passa a barreira. */
const PK = (() => {
  const GW = 3.66, GH = 2.44, ZG = 20, ZS = 9, CH = 3.0, BR = 0.11, ZK = 19.55;
  const FK_BACK = 9, FK_CAMH = 3.3, WALL_D = 9.15, WALL_H = 1.86, MAN_W = 0.6;
  // goleiro na falta: passo lateral extra, posição inicial, leitura, reação e força máxima da curva
  const FKC = { push: 0.8, x0: 0.3, read: 0.9, react: 0.16, curve: 0.75, dur: 0.5 };
  let root = null, cv = null, g = null, raf = 0, last = 0, st = null, bg = null, ro = null;
  const sz = { w: 0, h: 0, dpr: 1, f: 0, hy: 0, cx: 0 };
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => 1 - Math.pow(1 - clampN(t, 0, 1), 2.4);
  const gaussN = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v); };
  const CAM0 = { x: 0, z: 0, h: CH, c: 1, s: 0 };
  let cam = CAM0;
  const P = (x, y, z) => {
    const dx = x - cam.x, dz = z - cam.z; const zr = Math.max(0.2, dx * cam.s + dz * cam.c);
    return { x: sz.cx + (sz.f * (dx * cam.c - dz * cam.s)) / zr, y: sz.hy - (sz.f * (y - cam.h)) / zr, s: sz.f / zr };
  };
  const depth = (x, z) => (x - cam.x) * cam.s + (z - cam.z) * cam.c;
  // ponto do plano do gol que aparece em (sx, sy) na tela
  const toGoal = (sx, sy) => {
    const a = (sx - sz.cx) / sz.f, bq = -(sy - sz.hy) / sz.f; const dz = ZG - cam.z;
    const dx = (dz * (a * cam.c + cam.s)) / (cam.c - a * cam.s); const zr = dx * cam.s + dz * cam.c;
    return { x: cam.x + dx, y: cam.h + bq * zr };
  };

  /* ---------- física: goleiro, bola e contato ---------- */
  // pose do goleiro no plano do gol: quadril, ângulo do corpo e alcance dos braços
  function keeperPose(k, t) {
    const x0 = k.x0 || 0;
    const e = k.dive ? ease((t - k.t0) / k.dur) : 0;
    const d = k.dive || { x: x0, y: 1.0 };
    const th = Math.atan2(d.x - x0, Math.max(0.15, d.y - 0.35));
    const hipEnd = { x: x0 + clampN(d.x - x0 - k.L * Math.sin(th), -k.push, k.push), y: clampN(d.y - k.L * Math.cos(th), 0.35, 1.25) };
    const hip = { x: lerp(x0, hipEnd.x, e), y: lerp(0.95, hipEnd.y, e) };
    const ang = lerp(0, th, e);
    const ax = Math.sin(ang), ay = Math.cos(ang);
    const reach = lerp(0.45, k.L, e);
    return { hip, ang, e, hands: { x: hip.x + ax * reach, y: hip.y + ay * reach }, feet: { x: hip.x - ax * 0.95, y: hip.y - ay * 0.95 } };
  }
  const segDist = (p, a, b) => {
    const vx = b.x - a.x, vy = b.y - a.y; const L2 = vx * vx + vy * vy || 1e-6;
    const u = clampN(((p.x - a.x) * vx + (p.y - a.y) * vy) / L2, 0, 1);
    return Math.hypot(p.x - (a.x + vx * u), p.y - (a.y + vy * u));
  };
  // desfecho de uma bola que chega ao gol em (x, y) com o goleiro na pose q
  function outcome(b, q) {
    const ax = Math.abs(b.x);
    if (ax > GW + BR + 0.05 || b.y > GH + BR + 0.05) return 'off';
    if ((ax > GW - BR - 0.04 && ax < GW + BR + 0.05) || (b.y > GH - BR - 0.04 && b.y < GH + BR + 0.05)) return Math.random() < 0.3 && ax < GW && b.y < GH ? 'goal' : 'post';
    const body = segDist(b, q.feet, q.hands) < 0.33 + BR;
    const arms = q.e < 0.25 && Math.abs(b.y - (q.hip.y + 0.35)) < 0.32 && Math.abs(b.x - q.hip.x) < 0.62;
    return body || arms ? 'save' : 'goal';
  }

  /* ---------- tela ---------- */
  function mount() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'pk'; root.hidden = true;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'pkTitle');
    root.innerHTML = `<div class="pk__top"><div class="pk__who"><span class="pk__ava" id="pkAva"></span><div><p class="pk__kicker" id="pkKicker"></p><h3 class="pk__title" id="pkTitle"></h3><p class="pk__sub" id="pkSub"></p></div></div>
      <div class="pk__so" id="pkSo" hidden></div><button class="pk__skip" id="pkSkip" type="button">Simular a cobrança</button></div>
      <div class="pk__stage" id="pkStage"><canvas id="pkCv" aria-label="Cobrança de pênalti: o gol visto de trás do batedor"></canvas><p class="pk__banner" id="pkBanner" aria-live="assertive"></p></div>
      <div class="pk__help"><p class="pk__tip" id="pkTip"></p>
        <div class="pk__curve" id="pkCurve" role="group" aria-label="Curva da bola" hidden><button type="button" data-curve="-1" aria-label="Curva para a esquerda">◀</button><output id="pkCurveV" aria-live="polite">Sem curva</output><button type="button" data-curve="1" aria-label="Curva para a direita">▶</button></div>
        <button class="btn btn--primary pk__hold" id="pkHold" type="button">Segure para chutar</button></div>`;
    (document.getElementById('matchCenter') || document.body).appendChild(root);
    cv = root.querySelector('#pkCv'); g = cv.getContext('2d');
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    root.addEventListener('keydown', onKey); root.addEventListener('keyup', onKeyUp);
    const hold = root.querySelector('#pkHold');
    hold.addEventListener('pointerdown', (e) => { e.preventDefault(); if (st && st.mode === 'save') return commitSave(); startCharge(); });
    root.querySelector('#pkCurve').addEventListener('click', (e) => { const b = e.target.closest('[data-curve]'); if (b) addCurve(+b.dataset.curve); });
    if ('ResizeObserver' in window) { ro = new ResizeObserver(resize); ro.observe(root.querySelector('#pkStage')); }
  }
  function resize() {
    if (!cv || root.hidden) return;
    const stage = cv.parentElement; const w = stage.clientWidth;
    const avail = root.querySelector('.pk__stage').clientHeight || window.innerHeight - 250;
    // no celular em pé o palco cresce para cima (mais arquibancada) em vez de deixar um vão vazio
    const h = Math.round(Math.max(200, Math.min(w * (w < 560 ? 1.5 : 0.9), avail - 4)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px';
    // câmera alta, como na TV: a cabeça do batedor fica abaixo da linha do gol e não tampa o goleiro
    const vw = Math.min(w < 560 ? w * 1.2 : w, h / 0.75); // no celular a câmera fecha um pouco no gol
    if (st && st.mode === 'fk') {
      // falta: a bola fica perto da base da tela e o gol, a uns 30 m da câmera, no terço de cima
      const f = 1.55 * vw;
      Object.assign(sz, { w, h, dpr, f, hy: h - 0.13 * vw - (f * (cam.h - BR)) / FK_BACK, cx: w / 2 });
    } else Object.assign(sz, { w, h, dpr, f: 1.62 * vw, hy: h - 0.68 * vw, cx: w / 2 });
    bg = null;
    draw();
  }

  /* ---------- cenário fixo, desenhado uma vez por tamanho ---------- */
  const hsh = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  function buildBg() {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const b = c.getContext('2d'); b.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0);
    const W = sz.w, H = sz.h;
    const sky = b.createLinearGradient(0, 0, 0, H * 0.5); sky.addColorStop(0, '#040918'); sky.addColorStop(1, '#0C1A4A');
    b.fillStyle = sky; b.fillRect(0, 0, W, H);
    // arquibancada atrás do gol, com a torcida nas cores do jogo
    const pal = st.crowd;
    for (let r = 0; r < 60; r++) {
      const z = 29 + r * 0.8, y = 1.5 + r * 0.62; const q = P(0, y, z); if (q.y < -8) break;
      const step = 0.5; const s = Math.max(1.4, q.s * 0.36);
      for (let x = -46; x <= 46; x += step) {
        const i = r * 400 + Math.round((x + 46) / step); const p = P(x + (hsh(i) - 0.5) * 0.3, y, z);
        if (p.x < -4 || p.x > W + 4) continue;
        b.fillStyle = pal[Math.floor(hsh(i * 3.7 + 1) * pal.length)];
        b.fillRect(p.x - s / 2, p.y - s, s, s * 1.25);
      }
    }
    const shade = b.createLinearGradient(0, 0, 0, P(0, 1.2, 28).y); shade.addColorStop(0, 'rgba(4,9,24,.55)'); shade.addColorStop(1, 'rgba(4,9,24,0)');
    b.fillStyle = shade; b.fillRect(0, 0, W, P(0, 1.2, 28).y);
    [[-0.38, 0.02], [0.38, 0.02]].forEach(([fx, fy]) => {
      const x = W / 2 + fx * W * 1.4, y = fy * H; const rg = b.createRadialGradient(x, y, 0, x, y, W * 0.35);
      rg.addColorStop(0, 'rgba(255,248,220,.42)'); rg.addColorStop(1, 'rgba(255,248,220,0)'); b.fillStyle = rg; b.fillRect(0, 0, W, H);
    });
    // placas de publicidade
    for (let x = -34, i = 0; x < 34; x += 6, i++) {
      const a = P(x, 0, 26.5), c2 = P(x + 6, 0.95, 26.5);
      b.fillStyle = i % 2 ? '#1D3FC4' : '#0B1635'; b.fillRect(a.x, c2.y, c2.x - a.x, a.y - c2.y);
      b.fillStyle = i % 2 ? '#FFFFFF' : '#FFC933'; b.font = `800 ${Math.max(7, (a.y - c2.y) * 0.56)}px 'Big Shoulders Display', Arial, sans-serif`;
      b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText(i % 3 === 0 ? 'PRANCHETA CELESTE' : i % 3 === 1 ? 'RAPOSA' : 'NAÇÃO AZUL', (a.x + c2.x) / 2, (a.y + c2.y) / 2 + 1);
    }
    // gramado com faixas de corte
    const quad = (pts, fill) => { b.beginPath(); pts.forEach(([x, y, z], k) => { const p = P(x, y, z); k ? b.lineTo(p.x, p.y) : b.moveTo(p.x, p.y); }); b.closePath(); b.fillStyle = fill; b.fill(); };
    if (st.mode === 'fk') {
      // falta: o gramado começa logo à frente da câmera; faixas em pedaços para não passar por trás dela
      b.fillStyle = '#1C6731'; b.fillRect(0, P(cam.x, 0, 26.5).y - 2, W, H);
      for (let z = -40.05, k = 0; z < 26.5; z += 2.75, k++) {
        const z2 = Math.min(26.5, z + 2.75);
        for (let x = -60; x < 60; x += 6) { if ([[x, z], [x + 6, z], [x, z2], [x + 6, z2]].some(([a, c]) => depth(a, c) < 0.8)) continue; quad([[x, 0, z], [x + 6, 0, z], [x + 6, 0, z2], [x, 0, z2]], k % 2 ? '#22773A' : '#1C6731'); }
      }
    } else for (let z = 1.2, k = 0; z < 26.5; z += 2.75, k++) quad([[-60, 0, z], [60, 0, z], [60, 0, Math.min(26.5, z + 2.75)], [-60, 0, Math.min(26.5, z + 2.75)]], k % 2 ? '#22773A' : '#1C6731');
    const light = b.createRadialGradient(W / 2, P(0, 0, 14).y, 0, W / 2, P(0, 0, 14).y, W * 0.7);
    light.addColorStop(0, 'rgba(255,255,230,.10)'); light.addColorStop(1, 'rgba(0,0,0,.28)');
    b.fillStyle = light; b.fillRect(0, P(0, 0, 26.5).y, W, H);
    // linhas da área
    b.strokeStyle = 'rgba(255,255,255,.88)'; b.lineCap = 'round';
    const ln = (pts) => { b.beginPath(); pts.forEach(([x, z], k) => { const p = P(x, 0, z); k ? b.lineTo(p.x, p.y) : b.moveTo(p.x, p.y); }); b.lineWidth = Math.max(1, P(0, 0, (pts[0][1] + pts[pts.length - 1][1]) / 2).s * 0.12); b.stroke(); };
    ln([[-40, ZG], [40, ZG]]);
    ln([[-9.16, ZG], [-9.16, ZG - 5.5], [9.16, ZG - 5.5], [9.16, ZG]]);
    ln([[-20.16, ZG], [-20.16, 3.2]]); ln([[20.16, ZG], [20.16, 3.2]]);
    ln([[-20.16, 3.2], [20.16, 3.2]].map(([x, z]) => [x, Math.max(z, 1.3)]));
    const sp = P(0, 0, ZS); b.fillStyle = '#FFFFFF'; b.beginPath(); b.ellipse(sp.x, sp.y, sp.s * 0.13, sp.s * 0.05, 0, 0, 6.3); b.fill();
    if (st.mode === 'fk') {
      // meia-lua da área e o spray do árbitro: linha da barreira e o círculo da bola
      b.beginPath(); for (let k = 0; k <= 24; k++) { const an = -0.93 + (1.86 * k) / 24; const p = P(Math.sin(an) * 9.15, 0, ZS - Math.cos(an) * 9.15); if (p.y > sz.hy) (k ? b.lineTo(p.x, p.y) : b.moveTo(p.x, p.y)); } b.lineWidth = Math.max(1, P(0, 0, 0).s * 0.1); b.stroke();
      const m0 = st.men[0], m1 = st.men[st.men.length - 1]; const off = 0.55;
      b.strokeStyle = 'rgba(255,255,255,.75)'; b.setLineDash([3, 3]); b.beginPath();
      const a0 = P(m0.x - st.wd.x * 0.5 - st.wn.x * off, 0, m0.z - st.wd.z * 0.5 - st.wn.z * off), a1 = P(m1.x + st.wd.x * 0.5 - st.wn.x * off, 0, m1.z + st.wd.z * 0.5 - st.wn.z * off);
      b.moveTo(a0.x, a0.y); b.lineTo(a1.x, a1.y); b.lineWidth = Math.max(1.5, a0.s * 0.07); b.stroke(); b.setLineDash([]);
      const bp = P(st.B.x, 0, st.B.z); b.strokeStyle = 'rgba(255,255,255,.7)'; b.lineWidth = 1.5; b.beginPath(); b.ellipse(bp.x, bp.y, bp.s * 0.26, bp.s * 0.09, 0, 0, 6.3); b.stroke();
    }
    // sombra do gol e rede
    quad([[-GW, 0, ZG], [GW, 0, ZG], [GW + 0.8, 0, ZG - 1.4], [-GW - 0.8, 0, ZG - 1.4]], 'rgba(0,0,0,.16)');
    const ZB = ZG + 2.0, HB = 1.5;
    quad([[-GW, GH, ZG], [GW, GH, ZG], [GW, HB, ZB], [-GW, HB, ZB]], 'rgba(255,255,255,.05)');
    quad([[-GW, HB, ZB], [GW, HB, ZB], [GW, 0, ZB], [-GW, 0, ZB]], 'rgba(5,10,30,.38)');
    b.strokeStyle = 'rgba(255,255,255,.28)'; b.lineWidth = 1;
    const l3 = (pts) => { b.beginPath(); pts.forEach(([x, y, z], k) => { const p = P(x, y, z); k ? b.lineTo(p.x, p.y) : b.moveTo(p.x, p.y); }); b.stroke(); };
    for (let k = 0; k <= 24; k++) { const x = -GW + (2 * GW * k) / 24; l3([[x, GH, ZG], [x, HB, ZB], [x, 0, ZB]]); }
    for (let k = 0; k <= 8; k++) { const y = (HB * k) / 8; l3([[-GW, y, ZB], [GW, y, ZB]]); }
    for (let k = 0; k <= 5; k++) { const u = k / 5; l3([[-GW, lerp(GH, HB, u), lerp(ZG, ZB, u)], [GW, lerp(GH, HB, u), lerp(ZG, ZB, u)]]); }
    [-1, 1].forEach((sd) => { for (let k = 0; k <= 8; k++) { const y = (GH * k) / 8; l3([[sd * GW, y, ZG], [sd * GW, Math.min(y, HB), ZB]]); } for (let k = 0; k <= 4; k++) { const z = lerp(ZG, ZB, k / 4); l3([[sd * GW, 0, z], [sd * GW, lerp(GH, HB, k / 4), z]]); } });
    // traves com volume
    const pw = P(0, 0, ZG).s * 0.12;
    const post = (x) => { const a = P(x, 0, ZG), c2 = P(x, GH, ZG); const gr = b.createLinearGradient(a.x - pw / 2, 0, a.x + pw / 2, 0); gr.addColorStop(0, '#C9D2E3'); gr.addColorStop(0.45, '#FFFFFF'); gr.addColorStop(1, '#AEB8CC'); b.fillStyle = gr; b.fillRect(a.x - pw / 2, c2.y - pw / 2, pw, a.y - c2.y + pw / 2); };
    post(-GW); post(GW);
    const l = P(-GW, GH, ZG), r = P(GW, GH, ZG); const gr = b.createLinearGradient(0, l.y - pw / 2, 0, l.y + pw / 2); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#B8C2D6');
    b.fillStyle = gr; b.fillRect(l.x - pw / 2, l.y - pw / 2, r.x - l.x + pw, pw);
    const vg = b.createRadialGradient(W / 2, H * 0.5, H * 0.4, W / 2, H * 0.5, W * 0.78); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.4)');
    b.fillStyle = vg; b.fillRect(0, 0, W, H);
    return c;
  }

  /* ---------- atletas ---------- */
  function limb(a, b2, w, col) { g.strokeStyle = col; g.lineWidth = Math.max(1.2, w); g.lineCap = 'round'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b2.x, b2.y); g.stroke(); }
  // goleiro de frente, no plano do gol, girando o corpo no salto
  function drawKeeper(k, q) {
    const z = ZK; const c = k.kit;
    const R = (lx, ly) => { const ca = Math.cos(q.ang), sa = Math.sin(q.ang); return P(q.hip.x + lx * ca + ly * sa, q.hip.y - lx * sa + ly * ca, z); };
    const s = P(q.hip.x, 0, z).s;
    const gnd = P(q.hip.x, 0, z); g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(gnd.x, gnd.y, s * 0.55, s * 0.1, 0, 0, 6.3); g.fill();
    const e = q.e; const sq = k.dive ? 0 : Math.sin(st.t * 5) * 0.03; // balanço na linha
    const hand = (sd) => (e > 0 ? [sd * lerp(0.48, 0.13, e), lerp(0.32, 1.28, e)] : [sd * 0.5, 0.3 + sq]);
    const foot = (sd) => [sd * lerp(0.2, 0.1, e), -0.95];
    [-1, 1].forEach((sd) => { limb(R(sd * 0.1, -0.02), R(...foot(sd)), s * 0.15, c.socks); const f = R(...foot(sd)); g.fillStyle = '#111'; g.beginPath(); g.arc(f.x, f.y, s * 0.075, 0, 6.3); g.fill(); });
    const h0 = R(-0.2, -0.08), h1 = R(0.2, 0.12); g.fillStyle = c.shorts;
    g.beginPath(); [R(-0.21, 0.08), R(0.21, 0.08), R(0.22, -0.16), R(-0.22, -0.16)].forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    void h0; void h1;
    const torso = [R(-0.23, 0.06), R(0.23, 0.06), R(0.26, 0.62), R(-0.26, 0.62)];
    const tg = g.createLinearGradient(torso[0].x, torso[0].y, torso[1].x, torso[1].y); tg.addColorStop(0, c.dark); tg.addColorStop(0.5, c.shirt); tg.addColorStop(1, c.dark);
    g.fillStyle = tg; g.beginPath(); torso.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    [-1, 1].forEach((sd) => { const sh = R(sd * 0.24, 0.56); const hd = R(...hand(sd)); limb(sh, hd, s * 0.12, c.shirt); g.fillStyle = '#F4F4F4'; g.beginPath(); g.arc(hd.x, hd.y, s * 0.085, 0, 6.3); g.fill(); g.strokeStyle = c.dark; g.lineWidth = 1; g.stroke(); });
    const hp = R(0, 0.78); g.fillStyle = k.skin; g.beginPath(); g.arc(hp.x, hp.y, s * 0.12, 0, 6.3); g.fill();
    g.fillStyle = '#1B120C'; g.beginPath(); g.arc(hp.x, hp.y - s * 0.02, s * 0.12, Math.PI + q.ang, Math.PI * 2 + q.ang); g.fill();
  }
  // batedor de costas, perto da câmera: nome e número na camisa
  function drawKicker(kk) {
    const pos = kk.pos; const z = pos.z; const s = P(pos.x, 0, z).s; const c = kk.kit;
    const base = P(pos.x, 0, z);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(base.x + s * 0.12, base.y, s * 0.34, s * 0.06, 0, 0, 6.3); g.fill();
    const run = kk.run; const sw = Math.sin(kk.ph) * run; const strike = kk.strike;
    const bob = Math.abs(Math.sin(kk.ph)) * run * 0.04 + (kk.jy || 0);
    const lean = strike > 0 ? -0.06 * Math.sin(Math.min(1, strike) * Math.PI) : -0.03 * run;
    const at = (lx, ly) => P(pos.x + lx + (ly > 0.9 ? lean * (ly - 0.9) * 1.5 : 0), ly + bob, z);
    // pernas: coxa, joelho, canela e chuteira; a direita vai à bola no chute
    const leg = (sd, ph) => {
      let knee = [sd * 0.11, 0.5 + Math.max(0, ph) * 0.12], foot = [sd * 0.12, 0.04 + Math.max(0, ph) * 0.22];
      if (sd > 0 && strike > 0) { const k = Math.sin(Math.min(1, strike) * Math.PI); knee = [0.08, 0.5 + k * 0.22]; foot = [0.03 + k * 0.05, 0.08 + k * 0.5]; }
      const hip = at(sd * 0.1, 0.93), kn = at(...knee), ft = at(...foot);
      limb(hip, at(knee[0], 0.7 + (knee[1] - 0.5) * 0.5), s * 0.17, c.shorts === '#FFFFFF' ? '#E9EDF5' : c.shorts);
      limb(at(knee[0], 0.7 + (knee[1] - 0.5) * 0.5), kn, s * 0.13, kk.skin);
      limb(kn, ft, s * 0.12, c.socks);
      g.fillStyle = '#0D0D0D'; g.beginPath(); g.ellipse(ft.x, ft.y, s * 0.065, s * 0.045, 0, 0, 6.3); g.fill();
    };
    const order = sw > 0 ? [[1, sw], [-1, -sw]] : [[-1, -sw], [1, sw]];
    order.forEach(([sd, ph]) => leg(sd, ph));
    // calção
    const sh = [at(-0.21, 0.98), at(0.21, 0.98), at(0.23, 0.72), at(0.02, 0.74), at(-0.02, 0.74), at(-0.23, 0.72)];
    g.fillStyle = c.shorts; g.beginPath(); sh.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    // braços atrás do tronco quando balançam
    const arm = (sd) => {
      const k = strike > 0 ? (sd < 0 ? 0.25 : -0.05) * Math.sin(Math.min(1, strike) * Math.PI) : -sd * sw * 0.1;
      const shd = at(sd * 0.24, 1.42), elb = at(sd * 0.31, 1.18 + k), hand = at(sd * 0.33 + (strike > 0 && sd < 0 ? -0.1 : 0), 0.98 + k * 1.6);
      limb(shd, elb, s * 0.12, c.shirt); limb(elb, hand, s * 0.09, kk.skin);
    };
    arm(-1); arm(1);
    // tronco afunilado, com volume
    const tr = [at(-0.18, 0.95), at(0.18, 0.95), at(0.25, 1.4), at(0.17, 1.49), at(-0.17, 1.49), at(-0.25, 1.4)];
    const tg = g.createLinearGradient(tr[5].x, 0, tr[2].x, 0); tg.addColorStop(0, c.dark); tg.addColorStop(0.45, c.shirt); tg.addColorStop(1, c.dark);
    g.fillStyle = tg; g.beginPath(); tr.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    if (c.stripe) { const a = at(-0.215, 1.36), b2 = at(0.215, 1.33); g.fillStyle = c.stripe; g.fillRect(a.x, a.y, b2.x - a.x, s * 0.025); }
    // nome e número nas costas
    const mid = at(0, 1.2);
    g.fillStyle = c.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (kk.name) { g.font = `800 ${Math.max(7, s * 0.055)}px Archivo, Arial, sans-serif`; g.fillText(kk.name.toUpperCase().slice(0, 16), mid.x, at(0, 1.39).y); }
    if (kk.num) { g.font = `800 ${Math.max(10, s * 0.2)}px 'Big Shoulders Display', Archivo, Arial, sans-serif`; g.fillText(String(kk.num), mid.x, at(0, 1.2).y); }
    // pescoço e cabeça (de costas: quase só cabelo)
    const nk = at(0, 1.5); g.fillStyle = kk.skin; g.fillRect(nk.x - s * 0.045, nk.y - s * 0.06, s * 0.09, s * 0.07);
    const hd = at(0, 1.62); g.fillStyle = kk.skin; g.beginPath(); g.arc(hd.x - s * 0.105, hd.y + s * 0.01, s * 0.025, 0, 6.3); g.arc(hd.x + s * 0.105, hd.y + s * 0.01, s * 0.025, 0, 6.3); g.fill();
    g.fillStyle = kk.hair; g.beginPath(); g.arc(hd.x, hd.y, s * 0.105, 0, 6.3); g.fill();
    g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(hd.x - s * 0.03, hd.y - s * 0.04, s * 0.05, 0, 6.3); g.fill();
  }
  function drawWallMan(m, jy) {
    const c = st.wallKit; const s = P(m.x, 0, m.z).s;
    const at = (lx, ly) => P(m.x + lx * st.wd.x, ly + jy, m.z + lx * st.wd.z);
    const gnd = P(m.x, 0, m.z); g.fillStyle = `rgba(0,0,0,${0.3 - jy * 0.4})`; g.beginPath(); g.ellipse(gnd.x, gnd.y, s * 0.3, s * 0.06, 0, 0, 6.3); g.fill();
    [-1, 1].forEach((sd) => { limb(at(sd * 0.1, 0.9), at(sd * 0.12, 0.42), s * 0.15, m.skin); limb(at(sd * 0.12, 0.42), at(sd * 0.12, 0.06), s * 0.13, c.socks); const f = at(sd * 0.13, 0.04); g.fillStyle = '#0D0D0D'; g.beginPath(); g.ellipse(f.x, f.y, s * 0.07, s * 0.04, 0, 0, 6.3); g.fill(); });
    g.fillStyle = c.shorts; g.beginPath(); [at(-0.2, 1.0), at(0.2, 1.0), at(0.22, 0.72), at(-0.22, 0.72)].forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    const tr = [at(-0.2, 0.96), at(0.2, 0.96), at(0.25, 1.44), at(-0.25, 1.44)];
    const tg = g.createLinearGradient(tr[0].x, 0, tr[1].x, 0); tg.addColorStop(0, c.dark); tg.addColorStop(0.5, c.shirt); tg.addColorStop(1, c.dark);
    g.fillStyle = tg; g.beginPath(); tr.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    [-1, 1].forEach((sd) => { const sh = at(sd * 0.24, 1.38), el = at(sd * 0.2, 1.08), hd = at(sd * 0.05, 0.96); limb(sh, el, s * 0.11, c.shirt); limb(el, hd, s * 0.09, m.skin); });
    const nk = at(0, 1.5); g.fillStyle = m.skin; g.fillRect(nk.x - s * 0.045, nk.y - s * 0.05, s * 0.09, s * 0.07);
    const hp = at(0, 1.64); g.beginPath(); g.arc(hp.x, hp.y, s * 0.11, 0, 6.3); g.fill();
    g.fillStyle = '#16100B'; g.beginPath(); g.arc(hp.x, hp.y - s * 0.02, s * 0.112, Math.PI * 1.05, Math.PI * 1.95); g.fill();
  }
  function drawBall(b) {
    const p = P(b.x, b.y, b.z); const gp = P(b.x, 0, b.z);
    if (!isFinite(p.x) || !isFinite(p.y)) return;
    g.fillStyle = `rgba(0,0,0,${clampN(0.4 - b.y * 0.1, 0.1, 0.4)})`; g.beginPath(); g.ellipse(gp.x, gp.y, p.s * BR * 1.2, p.s * BR * 0.4, 0, 0, 6.3); g.fill();
    const r = Math.max(2.2, p.s * BR);
    if (b.trail && b.trail.length > 1) { g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = r * 1.2; g.lineCap = 'round'; g.beginPath(); b.trail.forEach((q, i) => { const tp = P(q.x, q.y, q.z); i ? g.lineTo(tp.x, tp.y) : g.moveTo(tp.x, tp.y); }); g.stroke(); }
    g.save(); g.beginPath(); g.arc(p.x, p.y, r, 0, 6.3); g.clip();
    g.fillStyle = '#F4F6FA'; g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    const sp = b.spin || 0; g.fillStyle = '#1B2440';
    const pent = (cx, cy, rr, rot) => { g.beginPath(); for (let k = 0; k < 5; k++) { const an = rot + k * 1.2566; const X = cx + Math.cos(an) * rr, Y = cy + Math.sin(an) * rr; k ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.closePath(); g.fill(); };
    const ox = Math.sin(sp) * r * 0.35, oy = Math.cos(sp * 0.8) * r * 0.2;
    pent(p.x + ox, p.y + oy, r * 0.3, sp);
    for (let k = 0; k < 5; k++) { const an = sp * 0.5 + k * 1.2566; pent(p.x + ox + Math.cos(an) * r * 0.95, p.y + oy + Math.sin(an) * r * 0.95, r * 0.26, an); }
    const sh = g.createRadialGradient(p.x - r * 0.4, p.y - r * 0.45, r * 0.1, p.x, p.y, r * 1.05); sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(11,22,53,.45)');
    g.fillStyle = sh; g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    g.restore();
  }

  /* ---------- quadro a quadro ---------- */
  function wobble(t) { const A = st.wob * (st.charging ? 1.3 : 1); return { x: A * (0.6 * Math.sin(1.9 * t) + 0.4 * Math.sin(3.3 * t + 1.3)), y: A * 0.75 * (0.6 * Math.cos(1.6 * t + 0.5) + 0.4 * Math.sin(2.9 * t)) }; }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (st) step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }
  const wallJump = (t) => { const u = st.jt0 == null ? -1 : (t - st.jt0) / 0.55; return u > 0 && u < 1 ? 0.4 * Math.sin(Math.PI * u) : 0; };
  // posição da bola na falta: reta da bola ao alvo, desviada pela curva e levantada pelo efeito por baixo
  function fkBall(u, tgt, curve, loft) {
    const B = st.B; const dx = tgt.x - B.x, dz = ZG - B.z; const L = Math.hypot(dx, dz) || 1; const rx = dz / L, rz = -dx / L;
    const bulge = -curve * FKC.curve * Math.sin(Math.PI * u);
    return { x: lerp(B.x, tgt.x, u) + rx * bulge, z: lerp(B.z, ZG, u) + rz * bulge, y: lerp(BR, tgt.y, u) + loft * Math.sin(Math.PI * u) };
  }
  function stepFk(dt) {
    const kk = st.kicker; const b = st.ball; const k = st.keeper;
    if (st.phase === 'aim' && st.charging) { st.power = Math.min(1.25, st.power + dt * 0.95); if (st.power >= 1.25) release(); }
    if (st.phase === 'run') {
      const u = clampN(st.pt / st.runT, 0, 1);
      kk.pos = { x: lerp(kk.from.x, kk.to.x, u), z: lerp(kk.from.z, kk.to.z, u) };
      kk.run = u < 0.95 ? 1 : 0.4; kk.ph += dt * 12;
      if (u >= 1) strike();
    } else if (st.phase === 'flight') {
      kk.strike = Math.min(1, kk.strike + dt * 3.2); kk.run = 0;
      const u = clampN(st.pt / st.T, 0, 1);
      const q = fkBall(u, st.tgt, st.curveF, st.loft);
      b.x = q.x; b.y = q.y; b.z = q.z; b.spin += dt * (16 + Math.abs(st.curveF) * 6);
      b.trail.push({ x: b.x, y: b.y, z: b.z }); if (b.trail.length > 8) b.trail.shift();
      if (!st.passed) {
        const sd = (b.x - st.W.x) * st.wn.x + (b.z - st.W.z) * st.wn.z;
        if (sd >= 0) {
          st.passed = true;
          const lat = (b.x - st.W.x) * st.wd.x + (b.z - st.W.z) * st.wd.z; const jy = wallJump(st.t);
          const inside = lat > -MAN_W / 2 - BR && lat < (st.men.length - 1) * MAN_W + MAN_W / 2 + BR;
          if (inside && b.y > jy + 0.1 - BR && b.y < WALL_H + jy + BR) return hitWall();
          if (!k.dive) keeperGo(0.08); // passou por cima da barreira: só agora o goleiro vê a bola
        }
      }
      if (!k.dive && !st.screened && st.pt >= FKC.react) keeperGo(0);
      if (u >= 1) resolveShot();
    } else if (st.phase === 'result') {
      kk.strike = Math.min(1, kk.strike + dt * 3.2);
      const v = st.after; b.trail.length = 0;
      b.x += v.x * dt; b.y = Math.max(BR, b.y + v.y * dt); b.z += v.z * dt; v.y -= 9.8 * dt; v.x *= 0.98; v.z *= st.res === 'goal' ? 0.88 : 0.99;
      if (st.res === 'goal' && b.z > ZG + 1.9) { b.z = ZG + 1.9; v.z = 0; v.x *= 0.5; }
      b.spin += dt * 6;
      if (st.pt > (reduce() ? 0.9 : 1.7) && !st.done) finish();
    }
  }
  function keeperGo(extra) {
    const k = st.keeper; const r = st.keeperRating;
    const read = clampN(FKC.read + (r - 76) / 120, 0.7, 0.98);
    k.dive = { x: lerp(k.x0, st.tgt.x, read) + gaussN() * 0.16, y: clampN(st.tgt.y + gaussN() * 0.1, 0.2, 2.3) };
    k.t0 = st.t + extra + clampN(0.06 - (r - 76) / 300, 0.01, 0.14); k.dur = reduce() ? 0.3 : FKC.dur;
  }
  // a bola passa por cima da barreira (o goleiro não a vê) ou pelo lado (vê desde a batida)?
  function screened() {
    const B = st.B; const dx = st.tgt.x - B.x, dz = ZG - B.z;
    const den = dx * st.wn.x + dz * st.wn.z; if (den <= 0) return false;
    let u = WALL_D / den;
    for (let i = 0; i < 3; i++) { const q = fkBall(u, st.tgt, st.curveF, st.loft); const sd = (q.x - st.W.x) * st.wn.x + (q.z - st.W.z) * st.wn.z; u = clampN(u - sd / den, 0, 1); }
    const q = fkBall(u, st.tgt, st.curveF, st.loft); const lat = (q.x - st.W.x) * st.wd.x + (q.z - st.W.z) * st.wd.z;
    return lat > -MAN_W / 2 - 0.4 && lat < (st.men.length - 1) * MAN_W + MAN_W / 2 + 0.4;
  }
  function hitWall() {
    const b = st.ball; st.res = 'wall'; st.phase = 'result'; st.pt = 0;
    st.after = { x: -st.wn.x * 5 + gaussN() * 2, y: 2.4, z: -st.wn.z * 7 };
    b.trail.length = 0;
    banner('NA BARREIRA!', false);
    if (window.SFX && !st.silent) { SFX.kick && SFX.kick(0.7); SFX.ooh(0.6); }
  }
  function step(dt) {
    st.t += dt; st.pt += dt;
    const kk = st.kicker;
    if (st.keys) { const v = 3.2 * dt; if (st.keys.ArrowLeft) st.aim.x -= v; if (st.keys.ArrowRight) st.aim.x += v; if (st.keys.ArrowUp) st.aim.y += v; if (st.keys.ArrowDown) st.aim.y -= v; st.aim.x = clampN(st.aim.x, -4.8, 4.8); st.aim.y = clampN(st.aim.y, 0.05, 3.4); }
    if (st.mode === 'fk') return stepFk(dt);
    if (st.mode === 'ck') return stepCk(dt);
    if (st.phase === 'aim' && st.mode === 'kick' && st.charging) {
      st.power = Math.min(1.25, st.power + dt * 0.95);
      if (st.power >= 1.25) release();
    }
    if (st.phase === 'run') {
      const u = clampN(st.pt / st.runT, 0, 1);
      kk.pos = { x: lerp(kk.from.x, -0.32, u), z: lerp(kk.from.z, ZS - 0.42, u) };
      kk.run = u < 0.95 ? 1 : 0.4; kk.ph += dt * 13;
      if (u >= 1) strike();
    } else if (st.phase === 'flight' || st.phase === 'result') {
      kk.strike = Math.min(1, kk.strike + dt * 3.2); kk.run = 0;
      const b = st.ball;
      if (st.phase === 'flight') {
        const u = clampN(st.pt / st.T, 0, 1);
        b.x = lerp(0, st.tgt.x, u) + st.curve * Math.sin(Math.PI * u);
        b.z = lerp(ZS, ZG, u);
        b.y = lerp(BR, st.tgt.y, u) + st.loft * Math.sin(Math.PI * u);
        b.spin += dt * 18; b.trail.push({ x: b.x, y: b.y, z: b.z }); if (b.trail.length > 7) b.trail.shift();
        if (u >= 1) resolveShot();
      } else {
        // depois do contato: rede, rebote ou bola que sai
        const v = st.after; b.trail.length = 0;
        b.x += v.x * dt; b.y = Math.max(BR, b.y + v.y * dt); b.z += v.z * dt; v.y -= 9.8 * dt; v.x *= 0.98; v.z *= st.res === 'goal' ? 0.88 : 0.99;
        if (st.res === 'goal' && b.z > ZG + 1.9) { b.z = ZG + 1.9; v.z = 0; v.x *= 0.5; }
        b.spin += dt * 6;
        if (st.pt > (reduce() ? 0.9 : 1.7) && !st.done) finish();
      }
    } else if (st.phase === 'aim' && st.mode === 'save') {
      // o batedor do adversário toma distância e corre; você escolhe o canto antes da batida
      const u = clampN(st.pt / st.runT, 0, 1);
      kk.pos = { x: lerp(kk.from.x, -0.32, ease(u)), z: lerp(kk.from.z, ZS - 0.42, u) }; kk.run = u > 0.25 ? 1 : 0; kk.ph += dt * 11;
      root.querySelector('#pkHold').textContent = st.pick ? 'Canto escolhido' : `Pular no centro (${Math.max(0, st.runT - st.pt).toFixed(1)} s)`;
      if (u >= 1) strike();
    }
  }
  function drawFk() {
    const q = keeperPose(st.keeper, st.t); const b = st.ball; const jy = wallJump(st.t);
    if (st.res === 'goal' && st.net) { const p = P(st.net.x, st.net.y, ZG + 1.6); const a = Math.max(0, 1 - st.pt * 1.4); g.strokeStyle = `rgba(255,255,255,${0.5 * a})`; g.lineWidth = 1.2; for (let k = 1; k <= 3; k++) { g.beginPath(); g.ellipse(p.x, p.y, p.s * 0.35 * k, p.s * 0.22 * k, 0, 0, 6.3); g.stroke(); } }
    const items = [{ d: depth(q.hip.x, ZK), f: () => drawKeeper(st.keeper, q) }, { d: depth(b.x, b.z) - 0.02, f: () => drawBall(b) }, { d: depth(st.kicker.pos.x, st.kicker.pos.z), f: () => drawKicker(st.kicker) }];
    st.men.forEach((m) => items.push({ d: depth(m.x, m.z), f: () => drawWallMan(m, jy) }));
    items.sort((a, c) => c.d - a.d).forEach((it) => it.f());
    if (st.phase === 'aim') {
      // começo da trajetória, como a linha-guia dos games: mostra a direção e a curva, não a altura na barreira
      const pw = st.charging ? Math.max(0.3, st.power) : 0.65;
      const tg = { x: st.aim.x, y: st.aim.y }; const lf = fkLoft(pw);
      for (let u = 0.05; u <= 0.3; u += 0.025) { const p3 = fkBall(u, tg, st.curve, lf); const p = P(p3.x, p3.y, p3.z); g.fillStyle = `rgba(255,201,51,${0.85 - u * 2.2})`; g.beginPath(); g.arc(p.x, p.y, Math.max(1.6, p.s * 0.05), 0, 6.3); g.fill(); }
      const w = wobble(st.t); const a = { x: st.aim.x + w.x, y: st.aim.y + w.y }; const p = P(a.x, a.y, ZG);
      const rr = Math.max(8, p.s * (0.2 + st.wob * 0.7));
      g.strokeStyle = '#FFC933'; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, rr, 0, 6.3); g.stroke();
      g.beginPath(); g.moveTo(p.x - rr * 1.5, p.y); g.lineTo(p.x - rr * 0.5, p.y); g.moveTo(p.x + rr * 0.5, p.y); g.lineTo(p.x + rr * 1.5, p.y); g.moveTo(p.x, p.y - rr * 1.5); g.lineTo(p.x, p.y - rr * 0.5); g.moveTo(p.x, p.y + rr * 0.5); g.lineTo(p.x, p.y + rr * 1.5); g.stroke();
      powerBar();
    }
  }
  function draw() {
    if (!g || !st || !sz.w) return;
    g.setTransform(sz.dpr, 0, 0, sz.dpr, 0, 0);
    if (!bg) bg = buildBg();
    g.drawImage(bg, 0, 0, sz.w, sz.h);
    if (st.mode === 'ck') { if (Math.random() < (st.res === 'goal' ? 0.6 : 0.1)) { g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(Math.random() * sz.w, Math.random() * P(0, 1, 28).y * 0.9, 1.6, 0, 6.3); g.fill(); } return drawCk(); }
    if (st.mode === 'fk') { if (Math.random() < (st.res === 'goal' ? 0.6 : 0.12)) { g.fillStyle = 'rgba(255,255,255,.9)'; const x = Math.random() * sz.w, y = Math.random() * Math.max(10, P(0, 1, 28).y) * 0.9; g.beginPath(); g.arc(x, y, 1.6, 0, 6.3); g.fill(); } return drawFk(); }
    // flashes na torcida
    if (Math.random() < (st.res === 'goal' ? 0.6 : 0.12)) { g.fillStyle = 'rgba(255,255,255,.9)'; const x = Math.random() * sz.w, y = Math.random() * P(0, 1, 28).y * 0.9; g.beginPath(); g.arc(x, y, 1.6, 0, 6.3); g.fill(); }
    const q = keeperPose(st.keeper, st.t);
    const b = st.ball;
    // rede estufando no gol
    if (st.res === 'goal' && st.net) { const p = P(st.net.x, st.net.y, ZG + 1.6); const a = Math.max(0, 1 - st.pt * 1.4); g.strokeStyle = `rgba(255,255,255,${0.5 * a})`; g.lineWidth = 1.2; for (let k = 1; k <= 3; k++) { g.beginPath(); g.ellipse(p.x, p.y, p.s * 0.35 * k, p.s * 0.22 * k, 0, 0, 6.3); g.stroke(); } }
    const ballBehind = b.z > ZK;
    if (ballBehind) drawBall(b);
    drawKeeper(st.keeper, q);
    if (!ballBehind) drawBall(b);
    drawKicker(st.kicker);
    // mira, força e escolha do goleiro
    if (st.phase === 'aim' && st.mode === 'kick') {
      const w = wobble(st.t); const a = { x: st.aim.x + w.x, y: st.aim.y + w.y }; const p = P(a.x, a.y, ZG);
      const rr = Math.max(9, p.s * (0.16 + st.wob * 0.6));
      g.strokeStyle = '#FFC933'; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, rr, 0, 6.3); g.stroke();
      g.beginPath(); g.moveTo(p.x - rr * 1.5, p.y); g.lineTo(p.x - rr * 0.5, p.y); g.moveTo(p.x + rr * 0.5, p.y); g.lineTo(p.x + rr * 1.5, p.y); g.moveTo(p.x, p.y - rr * 1.5); g.lineTo(p.x, p.y - rr * 0.5); g.moveTo(p.x, p.y + rr * 0.5); g.lineTo(p.x, p.y + rr * 1.5); g.stroke();
      g.fillStyle = '#FFC933'; g.beginPath(); g.arc(p.x, p.y, 2.5, 0, 6.3); g.fill();
      powerBar();
    }
    if (st.mode === 'save' && st.pick && st.phase === 'aim') {
      const p = P(st.pick.x, st.pick.y, ZG); const r = Math.max(10, p.s * 0.22);
      g.fillStyle = 'rgba(255,201,51,.28)'; g.strokeStyle = '#FFC933'; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, r, 0, 6.3); g.fill(); g.stroke();
    }
    if (st.mode === 'save' && st.phase === 'aim') {
      const u = clampN(st.pt / st.runT, 0, 1); const w = Math.min(260, sz.w * 0.4); const x = sz.w - w - 18, y = sz.h - 22;
      g.fillStyle = 'rgba(11,22,53,.75)'; g.fillRect(x - 4, y - 4, w + 8, 14); g.fillStyle = '#FFC933'; g.fillRect(x, y, w * (1 - u), 6);
    }
  }
  function powerBar() {
    const w = Math.min(260, sz.w * 0.4), h = 12, x = sz.w - w - 18, y = sz.h - 24;
    g.fillStyle = 'rgba(11,22,53,.82)'; g.fillRect(x - 5, y - 5, w + 10, h + 10);
    g.fillStyle = 'rgba(47,191,113,.35)'; g.fillRect(x + w * 0.5, y, w * 0.32, h);
    g.fillStyle = 'rgba(217,58,63,.35)'; g.fillRect(x + w * 0.86, y, w * 0.14, h);
    const p = clampN(st.power, 0, 1); const col = st.power > 0.86 ? '#D93A3F' : st.power > 0.5 ? '#2FBF71' : '#FFC933';
    g.fillStyle = col; g.fillRect(x, y, w * p, h);
    g.fillStyle = '#FFFFFF'; g.font = `700 11px Archivo, Arial, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText('FORÇA', x, y - 7);
  }

  /* ---------- entradas ---------- */
  function ptr(e) { const r = cv.getBoundingClientRect(); return toGoal(e.clientX - r.left, e.clientY - r.top); }
  function onMove(e) {
    if (!st || (st.phase !== 'aim' && !(st.mode === 'ck' && (st.phase === 'cross' || st.phase === 'power')))) return;
    if (st.mode === 'ck' && st.phase === 'aim') return; // no toque 1 o ponteiro só escolhe o atacante
    const p = ptr(e);
    if (st.mode !== 'save') { st.aim = { x: clampN(p.x, -4.8, 4.8), y: clampN(p.y, 0.05, 3.4) }; }
  }
  function onDown(e) {
    if (st && st.mode === 'ck') return ckDown(e);
    if (!st || st.phase !== 'aim') return;
    const p = ptr(e);
    if (st.mode !== 'save') { st.aim = { x: clampN(p.x, -4.8, 4.8), y: clampN(p.y, 0.05, 3.4) }; startCharge(); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* sem captura */ } }
    else pickAt(p);
  }
  function onUp() { if (st && st.charging) release(); }
  function onKey(e) {
    if (!st) return;
    if (st.mode === 'ck' && ckKey(e)) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      if (st.mode !== 'save') { st.keys = st.keys || {}; st.keys[e.key] = true; }
      else if (st.phase === 'aim') {
        const cur = st.pick || { x: 0, y: 1.0 };
        const x = e.key === 'ArrowLeft' ? -2.6 : e.key === 'ArrowRight' ? 2.6 : cur.x;
        const y = e.key === 'ArrowUp' ? 1.8 : e.key === 'ArrowDown' ? 0.4 : cur.y;
        pickAt({ x, y });
      }
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (st.mode !== 'save' && !e.repeat) startCharge(); else if (st.mode === 'save') commitSave();
    } else if (st.mode === 'fk' && (e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E')) {
      e.preventDefault(); addCurve(e.key.toLowerCase() === 'q' ? -1 : 1);
    }
  }
  function onKeyUp(e) {
    if (!st) return;
    if (st.keys) st.keys[e.key] = false;
    if ((e.key === ' ' || e.key === 'Enter') && st.charging) release();
  }
  function pickAt(p) {
    if (!st || st.mode !== 'save' || st.phase !== 'aim') return;
    st.pick = { x: clampN(p.x, -3.5, 3.5), y: clampN(p.y, 0.2, 2.2) };
    const side = Math.abs(st.pick.x) < 0.9 ? 'no meio' : st.pick.x < 0 ? 'para a esquerda' : 'para a direita';
    tip(`Você vai pular ${side}${st.pick.y > 1.5 ? ', no alto' : st.pick.y < 0.7 ? ', rasteiro' : ''}. Dá para trocar até a batida.`);
  }
  function commitSave() { if (st && st.mode === 'save' && st.phase === 'aim' && !st.pick) pickAt({ x: 0, y: 1.0 }); }
  function startCharge() { if (st && st.mode === 'ck') return ckAct(); if (!st || st.mode === 'save' || st.phase !== 'aim' || st.charging) return; st.charging = true; st.power = 0; if (root) root.querySelector('#pkHold').textContent = 'Solte para chutar'; }
  const CURVE_TXT = { '-2': 'Muita curva para a esquerda', '-1': 'Curva para a esquerda', 0: 'Sem curva', 1: 'Curva para a direita', 2: 'Muita curva para a direita' };
  function addCurve(d) { if (!st || st.mode !== 'fk' || st.phase !== 'aim') return; st.curve = clampN(st.curve + d, -2, 2); if (root) root.querySelector('#pkCurveV').textContent = CURVE_TXT[st.curve]; }
  // pouca força = bola alta, que sobe e cai; muita força = chute reto
  const fkLoft = (pw) => 0.5 + (1 - Math.min(1, pw)) * 2.4;
  function release() {
    if (!st || !st.charging) return;
    st.charging = false;
    const w = wobble(st.t); const pw = st.power;
    if (st.mode === 'fk') {
      const over = Math.max(0, pw - 0.9) * 3 + Math.max(0, pw - 1) * 2;
      const sd = 0.18 + (st.dist - 19) * 0.012 + Math.max(0, pw - 0.85) * 0.6 + st.wob * 0.6;
      st.tgt = { x: st.aim.x + w.x + gaussN() * sd, y: Math.max(0.05, st.aim.y + w.y + over + gaussN() * sd * 0.6) };
      st.curveF = st.curve + gaussN() * 0.18; st.loft = fkLoft(pw) + gaussN() * 0.12;
      st.T = Math.hypot(st.tgt.x - st.B.x, ZG - st.B.z) / (15 + 14 * Math.min(1.2, pw));
      st.phase = 'run'; st.pt = 0; st.runT = reduce() ? 0.3 : 0.8;
      if (root && !st.silent) { const hb = root.querySelector('#pkHold'); hb.disabled = true; hb.textContent = 'Lá vai…'; tip(''); }
      return;
    }
    // força: fraca dá tempo ao goleiro; demais leva a bola para cima e espalha a mira
    const over = Math.max(0, pw - 0.86) * 4 + Math.max(0, pw - 1) * 2.4;
    const sd = 0.16 + Math.max(0, pw - 0.8) * 0.7 + st.wob * 0.55;
    st.tgt = { x: st.aim.x + w.x + gaussN() * sd, y: Math.max(0.02, st.aim.y + w.y + over + gaussN() * sd * 0.6) };
    st.T = clampN(0.84 - 0.44 * Math.min(1, pw), 0.38, 0.8);
    st.power = pw;
    st.phase = 'run'; st.pt = 0; st.runT = reduce() ? 0.25 : 0.62;
    const hb = root.querySelector('#pkHold'); hb.disabled = true; hb.textContent = 'Lá vai…'; tip('');
  }
  function strike() {
    const k = st.keeper;
    if (st.mode === 'fk') {
      st.phase = 'flight'; st.pt = 0; st.kicker.strike = 0.01; st.jt0 = st.t + 0.04 + Math.random() * 0.05; st.screened = screened();
      if (window.SFX && !st.silent) SFX.kick(1.6);
      return;
    }
    if (st.mode === 'kick') {
      // o goleiro do adversário escolhe o canto antes; se a bola vem fraca, ele corrige
      const r = Math.random(); const dir = r < 0.44 ? -1 : r < 0.88 ? 1 : 0;
      let dv = dir ? { x: dir * (1.5 + Math.random() * 1.7), y: 0.3 + Math.random() * 1.5 } : { x: (Math.random() - 0.5) * 0.4, y: 0.9 + Math.random() * 0.7 };
      // do lado certo ele ainda corrige a mão; do lado errado só alcança bola fraca
      const same = !dir || Math.sign(st.tgt.x) === dir;
      const read = same ? clampN(0.16 + (st.T - 0.45) * 2.2, 0.1, 0.85) : clampN((st.T - 0.6) * 2.6, 0, 0.6);
      dv = { x: lerp(dv.x, st.tgt.x, read), y: lerp(dv.y, st.tgt.y, read) };
      k.dive = dv; k.t0 = st.t + 0.06 + Math.random() * 0.06;
    } else {
      st.tgt = st.aiTgt; st.T = st.aiT;
      if (st.pick) { const ok = Math.sign(st.pick.x) === Math.sign(st.tgt.x) || Math.abs(st.pick.x) < 0.9; k.dive = ok ? { x: lerp(st.pick.x, st.tgt.x, 0.3), y: lerp(st.pick.y, st.tgt.y, 0.3) } : st.pick; k.t0 = st.t + 0.02; }
      else { k.dive = { x: clampN(st.tgt.x, -0.9, 0.9) * (st.T > 0.55 ? 1 : 0.3), y: 1.0 }; k.t0 = st.t + 0.15; }
    }
    k.dur = reduce() ? 0.3 : 0.48;
    st.curve = (Math.random() - 0.5) * 0.35; st.loft = Math.max(0, st.tgt.y - 0.3) * 0.15 + 0.05;
    st.phase = 'flight'; st.pt = 0; st.kicker.strike = 0.01;
    if (window.SFX) SFX.kick(1.4);
  }
  function resolveShot() {
    const b = st.ball; const q = keeperPose(st.keeper, st.t);
    let res = outcome({ x: b.x, y: b.y }, q);
    st.res = res; st.phase = 'result'; st.pt = 0;
    const away = Math.sign(b.x || 1);
    if (res === 'goal') { st.after = { x: (Math.random() - 0.5) * 1.2, y: 0.6, z: 7 }; st.net = { x: b.x, y: b.y }; }
    else if (res === 'save') st.after = { x: away * (2 + Math.random() * 3), y: 2.5, z: -6 };
    else if (res === 'post') st.after = { x: -away * 2, y: 1.5, z: -8 };
    else st.after = { x: away * 1.5, y: 1.2, z: 6 };
    const mine = st.mode !== 'save';
    const txt = { goal: mine ? 'GOL!' : 'GOL DELES', save: mine ? 'DEFENDEU' : 'DEFENDEU!', post: 'NA TRAVE!', off: b.y > GH ? 'POR CIMA!' : 'PARA FORA!' }[res];
    const good = mine ? res === 'goal' : res !== 'goal';
    banner(txt, good);
    if (window.SFX && !st.silent) {
      if (res === 'goal') { SFX.net && SFX.net(); SFX.goal(mine); }
      else if (res === 'save') { SFX.save && SFX.save(); SFX.ooh(mine ? 0.6 : 1); }
      else SFX.ooh(mine ? 0.6 : 1);
    }
  }
  function banner(t, good) { if (!root || st.silent) return; const el = root.querySelector('#pkBanner'); el.textContent = t; el.className = `pk__banner is-on ${good ? 'is-good' : 'is-bad'}`; }
  function tip(t) { root.querySelector('#pkTip').textContent = t; }
  function finish() {
    st.done = true; const fn = st.resolve; const res = st.res;
    const out = st.mode === 'ck' ? { res, pid: st.men2[st.sel].pid } : res;
    setTimeout(() => fn(out), 60);
  }

  /* ---------- montagem de cada cobrança ---------- */
  function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.round(clampN(v * k, 0, 255)); return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`; }
  function kitFor(side, oppId, gk) {
    const cru = side === 'C'; const col = window.M2D && M2D.colors ? M2D.colors(cru ? CRU : oppId) : { fill: cru ? '#2F55E4' : '#D93A3F', ink: '#FFFFFF', gk: '#2FBF71' };
    if (gk) { const c = cru ? '#F0A020' : col.gk; return { shirt: c, dark: shade(c, 0.72), shorts: '#111827', socks: c }; }
    return { shirt: col.fill, dark: shade(col.fill, 0.7), ink: col.ink, shorts: cru ? '#FFFFFF' : col.ink === '#FFFFFF' ? '#0B1635' : '#FFFFFF', socks: cru ? '#FFFFFF' : col.fill, stripe: cru ? '#FFFFFF' : null };
  }
  const SKINS = ['#8D5524', '#C68642', '#E0AC69', '#F1C27D', '#5C3A21', '#A86B3C'];
  function crowdPal(o) {
    const oc = window.M2D && M2D.colors ? M2D.colors(o.oppId).fill : '#D93A3F';
    return o.home ? ['#2F55E4', '#2F55E4', '#1D3FC4', '#3E6BFF', '#FFFFFF', '#FFFFFF', '#14214F', '#2F55E4', oc] : [oc, oc, oc, '#FFFFFF', '#1A1A1A', oc, '#2F55E4', '#14214F'];
  }
  function header(o) {
    root.querySelector('#pkKicker').textContent = o.kicker || '';
    root.querySelector('#pkTitle').textContent = o.title || '';
    root.querySelector('#pkSub').textContent = o.sub || '';
    root.querySelector('#pkAva').innerHTML = o.ava || '';
  }
  // estado de uma falta: bola a dist metros do gol, barreira cobrindo o canto mais perto
  function fkSetup(o) {
    const dist = clampN(o.dist || 22, 18, 30); let bx = clampN(o.side == null ? (Math.random() - 0.5) * 14 : o.side, -9, 9);
    if (Math.hypot(bx, dist) > 30) bx = Math.sign(bx) * Math.sqrt(900 - dist * dist);
    const B = { x: bx, z: ZG - Math.sqrt(Math.max(1, dist * dist - bx * bx)) };
    const sgn = Math.abs(bx) > 0.5 ? Math.sign(bx) : (Math.random() < 0.5 ? -1 : 1);
    const Pn = { x: sgn * (GW + 0.25), z: ZG }; const L = Math.hypot(Pn.x - B.x, Pn.z - B.z);
    const wn = { x: (Pn.x - B.x) / L, z: (Pn.z - B.z) / L };
    let wd = { x: wn.z, z: -wn.x }; if (Math.sign(wd.x) === sgn) wd = { x: -wd.x, z: -wd.z };
    const W = { x: B.x + wn.x * WALL_D, z: B.z + wn.z * WALL_D };
    const n = dist < 20.5 ? 5 : Math.abs(bx) > 6.5 ? 3 : dist < 25 ? 4 : 3;
    const men = Array.from({ length: n }, (_, i) => ({ x: W.x + wd.x * i * MAN_W, z: W.z + wd.z * i * MAN_W, skin: SKINS[(i * 3 + 1) % SKINS.length] }));
    // câmera atrás da bola, na linha do gol, um pouco alta
    const gx = B.x, gz = B.z - ZG; const gl = Math.hypot(gx, gz);
    const cx = B.x + (gx / gl) * FK_BACK, cz = B.z + (gz / gl) * FK_BACK; const yaw = Math.atan2(-cx, ZG - cz);
    const camF = { x: cx, z: cz, h: FK_CAMH, c: Math.cos(yaw), s: Math.sin(yaw) };
    // batedor destro: corre de trás e da esquerda
    const ux = -gx / gl, uz = -gz / gl; const rx = uz, rz = -ux;
    const from = { x: B.x - ux * 2.6 - rx * 1.4, z: B.z - uz * 2.6 - rz * 1.4 }, to = { x: B.x - ux * 0.42 - rx * 0.32, z: B.z - uz * 0.42 - rz * 0.32 };
    return { dist, B, sgn, wn, wd, W, men, camF, from, to };
  }

  /* ---------- escanteio em 3 toques: quem cabeceia, a força do cruzamento e o tempo do salto ----------
     Quase nada é sorte: a zaga mostra antes da cobrança quem está livre, quem tem marcação individual e
     quem leva dupla; a força certa depende da distância até o alvo e o verde é mais largo para quem passa
     bem; o salto no tempo e o cabeceio do atacante decidem o duelo. O resto é a mira no gol contra a
     leitura do goleiro. No fim, a tela diz por que deu certo ou errado. */
  // posições na área (x lateral, z = distância da câmera; o gol fica em z = 20)
  const CK_SPOTS = [{ x: -2.7, z: 13.9 }, { x: -0.8, z: 12.4 }, { x: 1.1, z: 14.3 }, { x: 2.9, z: 12.7 }];
  const CKC = { T: 1.3, win: 0.22, spd: 7, read: 0.85, per: 1.5 };
  const CK_COVER = { livre: { txt: 'LIVRE', col: '#2FBF71', b: 0.8 }, ind: { txt: 'MARCADO', col: '#C9D2E8', b: 0 }, dupla: { txt: 'DUPLA', col: '#FF7A7F', b: -0.6 } };
  function ckBall(u) {
    const C0 = st.C0, H = st.H;
    return { x: lerp(C0.x, H.x, u), z: lerp(C0.z, H.z, u), y: lerp(C0.y, H.y, u) + 5.2 * Math.sin(Math.PI * u) * (1 - u * 0.35) };
  }
  function ckSetup(o) {
    const sgn = o.side || (Math.random() < 0.5 ? -1 : 1);
    const tg = (o.targets || []).slice(0, 4);
    // a zaga se arma de um jeito a cada escanteio: um atacante fica livre, um leva dupla
    const covers = ['livre', 'dupla', 'ind', 'ind'].slice(0, Math.max(1, tg.length)).sort(() => Math.random() - 0.5);
    const C0 = { x: sgn * 34, z: 19.6 };
    const men2 = tg.map((t, i) => {
      const sp = CK_SPOTS[i]; const c = { x: sp.x * 0.75 + sgn * 0.4, z: sp.z + 2.6 };
      const dist = Math.hypot(c.x - C0.x, c.z - C0.z);
      return { ...t, cover: covers[i] || 'ind', dist, home: { ...sp }, contact: c, kk: { kit: kitFor('C', o.oppId, false), skin: SKINS[(t.num || i) % SKINS.length], hair: '#16100B', name: t.name, num: t.num, pos: { ...sp }, run: 0, ph: i * 1.7, strike: 0, jy: 0 } };
    });
    const dmin = Math.min(...men2.map((m) => m.dist)), dmax = Math.max(...men2.map((m) => m.dist));
    men2.forEach((m) => { m.ideal = 0.42 + 0.4 * (dmax > dmin ? (m.dist - dmin) / (dmax - dmin) : 0.5); });
    const marks = [];
    men2.forEach((m, i) => {
      if (m.cover === 'livre') marks.push({ x: m.home.x + 2.2 * (m.home.x > 0 ? -1 : 1), z: m.home.z + 2.6, skin: SKINS[(i * 5 + 2) % SKINS.length], jy: 0, of: null });
      else marks.push({ x: m.home.x + 0.55, z: m.home.z + 1.0, skin: SKINS[(i * 5 + 2) % SKINS.length], jy: 0, of: i });
      if (m.cover === 'dupla') marks.push({ x: m.home.x - 0.6, z: m.home.z + 0.9, skin: SKINS[(i * 3 + 1) % SKINS.length], jy: 0, of: i, dx: -0.6 });
    });
    marks.push({ x: sgn * 2.9, z: 19.1, skin: SKINS[4], jy: 0 });
    return { sgn, men2, marks };
  }
  const ckHalf = () => clampN(0.05 + ((st.pas || 72) - 60) / 320, 0.045, 0.13); // meia largura do verde
  function ckDown(e) {
    if (!st) return;
    const r = cv.getBoundingClientRect(); const sx = e.clientX - r.left, sy = e.clientY - r.top;
    if (st.phase === 'aim') {
      // toque 1: o atacante que vai cabecear
      let best = -1, bd = 1e9;
      st.men2.forEach((m, i) => { const a = P(m.kk.pos.x, 1.0, m.kk.pos.z); const d = Math.hypot(a.x - sx, (a.y - sy) * 0.6); const lim = Math.max(34, a.s * 0.6); if (d < lim && d < bd) { bd = d; best = i; } });
      if (best >= 0) { ckSelect(best); ckAct(); }
    } else if (st.phase === 'power') ckAct();
    else if (st.phase === 'cross') { const p = toGoal(sx, sy); st.aim = { x: clampN(p.x, -4.8, 4.8), y: clampN(p.y, 0.05, 3.4) }; ckAct(); }
  }
  function ckKey(e) {
    const k = e.key;
    if (st.phase === 'aim' && (k === 'ArrowLeft' || k === 'ArrowRight')) { e.preventDefault(); ckSelect((st.sel + (k === 'ArrowRight' ? 1 : st.men2.length - 1)) % st.men2.length); return true; }
    if (st.phase === 'aim' && /^[1-4]$/.test(k) && +k <= st.men2.length) { e.preventDefault(); ckSelect(+k - 1); ckAct(); return true; }
    if (k === ' ' || k === 'Enter') { e.preventDefault(); if (!e.repeat) ckAct(); return true; }
    return false;
  }
  function ckSelect(i) {
    st.sel = i; const m = st.men2[i];
    if (st.phase === 'aim') ckLabel(`Escolher ${m.name.split(' ').slice(-1)[0]}`);
    if (!st.silent) tip(`${m.name}: cabeceio ${Math.round(m.head)}, ${m.cover === 'livre' ? 'sem marcação' : m.cover === 'dupla' ? 'com dois zagueiros em cima' : 'com um marcador'}. Toque nele, ou aperte ${i + 1}, para escolher.`);
  }
  function ckLabel(t) { if (!st.silent && root) { const hb = root.querySelector('#pkHold'); hb.textContent = t; } }
  function ckAct() {
    if (!st) return;
    if (st.phase === 'aim') {
      // toque 1 feito: começa o medidor de força
      st.phase = 'power'; st.pt = 0; st.pw = 0;
      ckLabel('Parar a força');
      if (!st.silent) tip(`Toque 2: pare a força na faixa verde. Mais longe do batedor pede mais força.`);
    } else if (st.phase === 'power') {
      // toque 2: a força define onde a bola cai, sem sorteio
      const m = st.men2[st.sel]; const dv = st.pw - m.ideal; const half = ckHalf();
      st.acc = clampN(1 - Math.max(0, Math.abs(dv) - half * 0.35) / (half * 3), 0, 1); st.dv = dv;
      const ux = m.contact.x - st.sgn * 34, uz = m.contact.z - 19.6; const ul = Math.hypot(ux, uz) || 1;
      const off = dv * 11; // metros: curta cai antes, longa passa
      st.H = { x: m.contact.x + (ux / ul) * off, y: 2.35, z: clampN(m.contact.z + (uz / ul) * off, 12, 19.4) };
      st.C0 = { x: st.sgn * 34, y: 0.3, z: 19.6 };
      st.T = (reduce() ? CKC.T * 0.85 : CKC.T) * (0.9 + st.pw * 0.2); st.press = null;
      st.phase = 'cross'; st.pt = 0;
      ckLabel('Cabecear!');
      if (!st.silent) { tip('Toque 3: mire no gol e aperte quando o anel amarelo fechar no círculo branco.'); if (window.SFX) SFX.kick(1.1); }
    } else if (st.phase === 'cross' && st.press == null && st.pt > st.T * 0.45) {
      st.press = st.pt;
      if (!st.silent) root.querySelector('#pkHold').disabled = true;
    }
  }
  function ckWhy(extra) {
    const m = st.men2[st.sel]; const a = Math.round((st.acc || 0) * 100), q = Math.round((st.q || 0) * 100);
    const parts = [`cruzamento ${a}%${st.dv < -0.12 ? ' (curto)' : st.dv > 0.12 ? ' (longo)' : ''}`, `tempo do salto ${q}%`, `${m.name.split(' ').slice(-1)[0]} ${m.cover === 'livre' ? 'livre' : m.cover === 'dupla' ? 'com marcação dupla' : 'com marcação individual'}`];
    return `${extra} Por quê: ${parts.join(', ')}.`;
  }
  function ckHeader(err) {
    const m = st.men2[st.sel]; const b = st.ball; const k = st.keeper;
    const q = clampN(1 - Math.abs(err) / CKC.win, 0, 1); st.q = q;
    b.x = st.H.x; b.y = st.H.y; b.z = st.H.z;
    st.hitT = st.t;
    // duelo pelo alto: decidido pelas suas escolhas e pelo cabeceio, com pouca margem para o acaso
    const s = 1.2 * (q - 0.5) + 1.1 * ((st.acc || 0) - 0.5) + CK_COVER[m.cover].b + (m.head - 78) / 12 - ((st.oppDef || 76) - 76) / 14 - 0.84;
    const pWin = Math.min(0.94, 1 / (1 + Math.exp(-3.2 * s)));
    st.pWin = pWin;
    const tooShort = st.dv < -0.3, tooLong = st.dv > 0.3;
    if (q === 0 || tooShort || tooLong || Math.random() > pWin) {
      const mk = st.marks.find((x) => x.of === st.sel);
      let head;
      if (tooShort) { st.res = 'clear'; st.after = { x: -st.sgn * 3, y: 3, z: -6 }; head = 'CRUZAMENTO CURTO'; }
      else if (tooLong) { st.res = 'off'; st.after = { x: -st.sgn * 9, y: 1.4, z: 1.2 }; head = 'PASSOU DE TODO MUNDO'; }
      else if (q === 0 && err > 0) { st.res = 'clear'; st.after = { x: -st.sgn * 3, y: 1.5, z: -1 }; head = 'PULOU ATRASADO'; }
      else if (q === 0) { st.res = 'off'; st.after = { x: -st.sgn * 9, y: 1.4, z: 1.2 }; head = 'PULOU CEDO DEMAIS'; }
      else { st.res = 'clear'; st.after = { x: gaussN() * 3, y: 4.5, z: -9 }; if (mk) mk.jt = st.t; head = 'A ZAGA AFASTA'; }
      st.phase = 'result'; st.pt = 0;
      banner(head, false);
      const duel = head === 'A ZAGA AFASTA';
      if (!st.silent) tip(ckWhy(duel ? `Houve disputa, e a sua chance de ganhar era de ${Math.round(pWin * 100)}%.` : 'O lance acabou antes da disputa com a zaga.'));
      if (window.SFX && !st.silent) SFX.ooh(0.5);
      return;
    }
    // ganhou pelo alto: a bola vai onde você mirou, com erro pequeno que cresce se o salto não foi perfeito
    const fr = m.cover === 'livre' ? 0.85 : m.cover === 'dupla' ? 1.3 : 1; // cabeçada livre sai mais firme e precisa
    const sd = (0.12 + (1 - q) * 0.45 + Math.max(0, 80 - m.head) / 160) * fr;
    const lift = err < 0 ? (1 - q) * 0.7 : -(1 - q) * 0.35; // cedo a bola sobe; tarde, vai no chão
    st.tgt = { x: st.aim.x + gaussN() * sd, y: Math.max(0.05, st.aim.y + lift + gaussN() * sd * 0.5) };
    const dist = Math.hypot(st.tgt.x - b.x, ZG - b.z, st.tgt.y - b.y);
    st.T2 = dist / (CKC.spd + 5 * q + (m.head - 72) / 10 + (m.cover === 'livre' ? 0.8 : 0));
    st.F0 = { x: b.x, y: b.y, z: b.z };
    const r = st.keeperRating; const read = clampN(CKC.read + (r - 76) / 100 - (m.cover === 'livre' ? 0.03 : 0), 0.6, 0.95);
    k.dive = { x: lerp(k.x0 || 0, st.tgt.x, read) + gaussN() * 0.1, y: clampN(st.tgt.y + gaussN() * 0.08, 0.2, 2.3) };
    k.t0 = st.t + clampN(0.03 - (r - 76) / 400, 0, 0.1); k.dur = 0.34;
    st.phase = 'flight'; st.pt = 0; st.won = true;
    if (window.SFX && !st.silent) SFX.kick(1.0);
  }
  function stepCk(dt) {
    const b = st.ball;
    st.men2.forEach((m) => { const kk = m.kk; if (st.phase === 'aim' || st.phase === 'power') { kk.ph += dt * 2; kk.run = 0.15; } });
    if (st.phase === 'power') { const per = reduce() ? CKC.per * 1.4 : CKC.per; const u = (st.pt % per) / per; st.pw = u < 0.5 ? u * 2 : 2 - u * 2; }
    if (st.phase === 'cross') {
      const u = clampN(st.pt / st.T, 0, 1);
      const q = ckBall(u); b.x = q.x; b.y = q.y; b.z = q.z; b.spin += dt * 14;
      b.trail.push({ x: b.x, y: b.y, z: b.z }); if (b.trail.length > 8) b.trail.shift();
      st.men2.forEach((m, i) => {
        const kk = m.kk; const sel = i === st.sel; const go = ease(clampN((st.pt - 0.15) / (st.T - 0.25), 0, 1));
        const to = sel ? { x: st.H.x, z: st.H.z - 0.25 } : { x: m.home.x + (m.contact.x - m.home.x) * 0.5, z: m.home.z + 1.3 };
        kk.pos = { x: lerp(m.home.x, to.x, go), z: lerp(m.home.z, to.z, go) }; kk.run = go < 0.98 ? 1 : 0.3; kk.ph += dt * 11;
        if (sel) { const j0 = (st.press != null ? st.press : st.T) - 0.28; kk.jy = 0.55 * Math.max(0, Math.sin(Math.PI * clampN((st.pt - j0) / 0.6, 0, 1))); }
      });
      st.marks.forEach((mk) => { if (mk.of == null) return; const a = st.men2[mk.of].kk.pos; mk.x = lerp(mk.x, a.x + (mk.dx || 0.5), Math.min(1, dt * 4)); mk.z = lerp(mk.z, a.z + 0.75, Math.min(1, dt * 4)); });
      st.keeper.x0 = lerp(st.keeper.x0 || 0, clampN(st.H.x * 0.4, -1.3, 1.3), Math.min(1, dt * 2.5));
      if (st.press != null && st.pt >= st.T) return ckHeader(st.press - st.T);
      if (st.press == null && st.pt >= st.T + CKC.win) return ckHeader(CKC.win + 0.01);
    } else if (st.phase === 'flight') {
      const u = clampN(st.pt / st.T2, 0, 1);
      b.x = lerp(st.F0.x, st.tgt.x, u); b.z = lerp(st.F0.z, ZG, u); b.y = lerp(st.F0.y, st.tgt.y, u) + 0.25 * Math.sin(Math.PI * u);
      b.spin += dt * 10; b.trail.push({ x: b.x, y: b.y, z: b.z }); if (b.trail.length > 7) b.trail.shift();
      if (u >= 1) { resolveShot(); if (!st.silent) tip(ckWhy(st.res === 'goal' ? 'Gol de cabeça.' : st.res === 'save' ? 'Ganhou pelo alto, mas o goleiro leu a cabeçada: mire mais no canto.' : st.res === 'post' ? 'Na trave, por centímetros.' : 'Ganhou pelo alto, mas a cabeçada saiu: mire um pouco mais para dentro.')); }
    } else if (st.phase === 'result') {
      const v = st.after; b.trail.length = 0;
      b.x += v.x * dt; b.y = Math.max(BR, b.y + v.y * dt); b.z += v.z * dt; v.y -= 9.8 * dt; v.x *= 0.98; v.z *= st.res === 'goal' ? 0.88 : 0.99;
      if (st.res === 'goal' && b.z > ZG + 1.9) { b.z = ZG + 1.9; v.z = 0; v.x *= 0.5; }
      b.spin += dt * 6;
      if (st.pt > (reduce() ? 1.6 : 2.6) && !st.done) finish();
    }
    st.marks.forEach((mk) => { const u = mk.jt == null ? -1 : (st.t - mk.jt + 0.25) / 0.6; mk.jy = u > 0 && u < 1 ? 0.5 * Math.sin(Math.PI * u) : 0; });
    if (st.phase !== 'cross' && st.phase !== 'aim' && st.phase !== 'power') { const kk = st.men2[st.sel].kk; const u = (st.t - (st.hitT || st.t)) / 0.35; kk.jy = Math.max(0, 0.55 * (1 - u)); kk.run = 0; }
  }
  function ckPowerBar() {
    const m = st.men2[st.sel]; const half = ckHalf();
    const w = Math.min(300, sz.w * 0.5), h = 14, x = (sz.w - w) / 2, y = sz.h - 30;
    g.fillStyle = 'rgba(11,22,53,.85)'; g.fillRect(x - 6, y - 22, w + 12, h + 28);
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(47,191,113,.85)'; g.fillRect(x + w * (m.ideal - half), y, w * half * 2, h);
    g.fillStyle = 'rgba(255,201,51,.35)'; g.fillRect(x + w * (m.ideal - half * 3), y, w * half * 2, h); g.fillRect(x + w * (m.ideal + half), y, w * half * 2, h);
    const px = x + w * clampN(st.pw, 0, 1); g.fillStyle = '#FFFFFF'; g.fillRect(px - 2, y - 4, 4, h + 8);
    g.font = `700 11px Archivo, Arial, sans-serif`; g.textBaseline = 'bottom';
    g.textAlign = 'left'; g.fillStyle = '#FFFFFF'; g.fillText('FORÇA DO CRUZAMENTO', x, y - 6);
    g.textAlign = 'right'; g.fillStyle = '#C9D2E8'; g.fillText(`até ${m.name.split(' ').slice(-1)[0]}`, x + w, y - 6);
  }
  function drawCk() {
    const q = keeperPose(st.keeper, st.t); const b = st.ball;
    if (st.res === 'goal' && st.net) { const p = P(st.net.x, st.net.y, ZG + 1.6); const a = Math.max(0, 1 - st.pt * 1.4); g.strokeStyle = `rgba(255,255,255,${0.5 * a})`; g.lineWidth = 1.2; for (let k = 1; k <= 3; k++) { g.beginPath(); g.ellipse(p.x, p.y, p.s * 0.35 * k, p.s * 0.22 * k, 0, 0, 6.3); g.stroke(); } }
    const sm = st.men2[st.sel]; const gp = P(sm.kk.pos.x, 0, sm.kk.pos.z);
    g.strokeStyle = '#FFC933'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(gp.x, gp.y, gp.s * 0.42, gp.s * 0.13, 0, 0, 6.3); g.stroke();
    // na força, o ponto onde a bola vai cair muda com o medidor
    if (st.phase === 'power') {
      const ux = sm.contact.x - st.sgn * 34, uz = sm.contact.z - 19.6; const ul = Math.hypot(ux, uz) || 1; const off = (st.pw - sm.ideal) * 11;
      const lp = P(sm.contact.x + (ux / ul) * off, 0, clampN(sm.contact.z + (uz / ul) * off, 12, 19.4));
      g.fillStyle = 'rgba(255,255,255,.35)'; g.strokeStyle = '#FFFFFF'; g.lineWidth = 2; g.beginPath(); g.ellipse(lp.x, lp.y, lp.s * 0.3, lp.s * 0.09, 0, 0, 6.3); g.fill(); g.stroke();
    }
    const items = [{ d: depth(q.hip.x, ZK), f: () => drawKeeper(st.keeper, q) }, { d: depth(b.x, b.z) - 0.05, f: () => drawBall(b) }];
    st.men2.forEach((m) => items.push({ d: depth(m.kk.pos.x, m.kk.pos.z), f: () => drawKicker(m.kk) }));
    st.marks.forEach((mk) => items.push({ d: depth(mk.x, mk.z), f: () => drawWallMan(mk, mk.jy) }));
    items.sort((a, c) => c.d - a.d).forEach((it) => it.f());
    // toque 1: nome, cabeceio e como a zaga marca cada um
    if (st.phase === 'aim') {
      st.men2.forEach((m, i) => {
        const a = P(m.kk.pos.x, 2.05, m.kk.pos.z); const on = i === st.sel; const cv2 = CK_COVER[m.cover];
        const t = `${i + 1} · ${m.name.split(' ').slice(-1)[0]} ${Math.round(m.head)}`;
        g.font = `800 ${on ? 13 : 11}px Archivo, Arial, sans-serif`; const w = Math.max(g.measureText(t).width, 60) + 12;
        g.fillStyle = on ? '#FFC933' : 'rgba(11,22,53,.86)'; g.fillRect(a.x - w / 2, a.y - 34, w, 18);
        g.fillStyle = on ? '#0B1635' : '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, a.x, a.y - 25);
        g.font = '800 10px Archivo, Arial, sans-serif'; const w2 = g.measureText(cv2.txt).width + 10;
        g.fillStyle = 'rgba(11,22,53,.9)'; g.fillRect(a.x - w2 / 2, a.y - 15, w2, 14);
        g.fillStyle = cv2.col; g.fillText(cv2.txt, a.x, a.y - 8);
      });
    }
    if (st.phase === 'power') ckPowerBar();
    if (st.phase === 'cross') {
      const p = P(st.H.x, st.H.y, st.H.z); const r0 = Math.max(9, p.s * 0.2);
      const u = clampN((st.T - st.pt) / st.T, -0.3, 1); const r = r0 * (1 + 3.2 * Math.max(0, u));
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, r0, 0, 6.3); g.stroke();
      if (st.press == null) { const near = Math.abs(st.T - st.pt) < CKC.win * 0.5; g.strokeStyle = near ? '#2FBF71' : '#FFC933'; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, Math.max(2, r), 0, 6.3); g.stroke(); }
    }
    if (st.phase === 'cross' || st.phase === 'power') {
      const p = P(st.aim.x, st.aim.y, ZG); const rr = Math.max(8, p.s * 0.2);
      g.strokeStyle = '#FFC933'; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, rr, 0, 6.3); g.stroke();
      g.beginPath(); g.moveTo(p.x - rr * 1.5, p.y); g.lineTo(p.x - rr * 0.5, p.y); g.moveTo(p.x + rr * 0.5, p.y); g.lineTo(p.x + rr * 1.5, p.y); g.moveTo(p.x, p.y - rr * 1.5); g.lineTo(p.x, p.y - rr * 0.5); g.moveTo(p.x, p.y + rr * 0.5); g.lineTo(p.x, p.y + rr * 1.5); g.stroke();
    }
  }
  // simulação sem tela, para calibrar: mira, erro de força (pw - ideal), erro de tempo (s) e quem cabeceia
  function ckTrial(o, aim, err, sel, dpw) {
    const keep = st, keepCam = cam;
    const f = ckSetup(o); const r = o.rating || 76;
    st = { mode: 'ck', silent: true, phase: 'aim', t: 0, pt: 0, aim: { ...aim }, res: null, done: false, resolve: () => {}, sgn: f.sgn, men2: f.men2, marks: f.marks, sel: sel || 0,
      pas: o.pas || 74, oppDef: o.oppDef || 76, keeperRating: r, wd: { x: 1, z: 0 },
      ball: { x: 0, y: BR, z: 20, spin: 0, trail: [] },
      keeper: { L: clampN(1.28 + (r - 76) / 90, 1.12, 1.45), push: clampN(1.55 + (r - 76) / 60, 1.35, 1.8), dive: null, t0: 0, dur: 0.44, x0: 0 } };
    if (o.cover) st.men2[st.sel].cover = o.cover;
    cam = CAM0; ckAct(); st.pw = clampN(st.men2[st.sel].ideal + (dpw || 0), 0, 1); ckAct();
    for (let i = 0; i < 900 && st.phase !== 'result'; i++) { step(1 / 120); if (st.phase === 'cross' && st.press == null && err != null && st.pt >= st.T + err) st.press = st.pt; }
    const out = { res: st.res, q: st.q, acc: st.acc, pWin: st.pWin }; st = keep; cam = keepCam; return out;
  }
  // uma cobrança: { mode: 'kick'|'save'|'fk', oppId, home, taker: {name, num, fin}, keeper: {rating}, conv, pressure }
  function one(o) {
    mount();
    return new Promise((resolve) => {
      const kick = o.mode === 'kick';
      const fin = o.taker.fin || 75;
      st = {
        mode: o.mode, phase: 'aim', t: 0, pt: 0, aim: { x: 0, y: 1.0 }, power: 0, charging: false, keys: null, res: null, done: false, resolve,
        wob: clampN((0.2 + (o.pressure || 0) * 0.12) * (1.55 - fin / 100), 0.06, 0.4),
        ball: { x: 0, y: BR, z: ZS, spin: 0, trail: [] },
        crowd: crowdPal(o),
        keeper: { kit: kitFor(kick ? 'O' : 'C', o.oppId, true), skin: SKINS[(o.keeper.num || 1) % SKINS.length], L: clampN(1.28 + ((o.keeper.rating || 76) - 76) / 90, 1.12, 1.45), push: clampN(1.55 + ((o.keeper.rating || 76) - 76) / 60, 1.35, 1.8), dive: null, t0: 0, dur: 0.48 },
        kicker: { kit: kitFor(kick ? 'C' : 'O', o.oppId, false), skin: SKINS[(o.taker.num || 3) % SKINS.length], hair: '#16100B', name: o.taker.name, num: o.taker.num, from: { x: -1.15, z: ZS - 1.55 }, pos: { x: -1.15, z: ZS - 1.55 }, run: 0, ph: 0, strike: 0 },
      };
      const fk = o.mode === 'fk';
      cam = CAM0;
      if (fk) {
        const f = fkSetup(o); const skill = (o.taker.fin || 75) * 0.55 + (o.taker.pas || 70) * 0.45;
        Object.assign(st, { dist: f.dist, B: f.B, wn: f.wn, wd: f.wd, W: f.W, men: f.men, curve: 0, curveF: 0, passed: false, jt0: null, keeperRating: o.keeper.rating || 76,
          aim: { x: -f.sgn * 2.2, y: 1.5 }, wallKit: kitFor('O', o.oppId, false),
          wob: clampN((0.2 + (o.pressure || 0) * 0.12) * (1.55 - skill / 100) + (f.dist - 19) * 0.006, 0.06, 0.45) });
        st.ball = { x: f.B.x, y: BR, z: f.B.z, spin: 0, trail: [] };
        Object.assign(st.kicker, { from: f.from, to: f.to, pos: { ...f.from } });
        Object.assign(st.keeper, { x0: -f.sgn * FKC.x0, push: st.keeper.push + FKC.push, kit: kitFor('O', o.oppId, true) });
        st.kicker.kit = kitFor('C', o.oppId, false);
        cam = f.camF;
      }
      const ck = o.mode === 'ck';
      if (ck) {
        const f = ckSetup(o);
        Object.assign(st, { sgn: f.sgn, men2: f.men2, marks: f.marks, sel: clampN(o.sel || 0, 0, f.men2.length - 1), pas: o.taker.pas || 74, oppDef: o.oppDef || 76,
          keeperRating: o.keeper.rating || 76, wd: { x: 1, z: 0 }, wallKit: kitFor('O', o.oppId, false), aim: { x: -f.sgn * 2.3, y: 0.6 } });
        st.ball = { x: f.sgn * 34, y: BR, z: 19.6, spin: 0, trail: [] };
        st.keeper.kit = kitFor('O', o.oppId, true); st.keeper.x0 = 0;
      }
      if (!kick && !fk && !ck) {
        // o batedor deles: canto preferido, às vezes no meio, e a chance de errar sozinho vem da conversão do jogo
        const conv = o.conv || 0.78; const pMiss = (1 - conv) * 0.38;
        const pref = o.pref || (Math.random() < 0.5 ? -1 : 1); const r = Math.random();
        const side = r < 0.5 ? pref : r < 0.84 ? -pref : 0;
        let tx = side ? side * (1.7 + Math.random() * 1.75) : (Math.random() - 0.5) * 1.2; let ty = 0.15 + Math.random() * (side ? 2.05 : 1.6);
        if (Math.random() < pMiss) { if (Math.random() < 0.5) ty = GH + 0.25 + Math.random() * 0.6; else tx = (side || pref) * (GW + 0.25 + Math.random() * 0.7); }
        st.aiTgt = { x: tx, y: ty }; st.aiT = 0.46 + Math.random() * 0.16; st.runT = reduce() ? 1.2 : 1.9; st.pref = pref;
      }
      header(o);
      const hold = root.querySelector('#pkHold'); hold.disabled = false;
      hold.textContent = ck ? 'Escolher' : kick || fk ? 'Segure para chutar' : 'Pular no centro';
      root.querySelector('#pkCurve').hidden = !fk; root.querySelector('#pkCurveV').textContent = CURVE_TXT[0];
      if (ck) tip(''); else tip(fk ? 'Mire com o ponteiro ou as setas. A curva sai nos botões ou nas teclas Q e E. Pouca força faz a bola subir e cair; força demais a manda por cima. A barreira pula na batida.'
        : kick ? 'Mire no gol com o ponteiro ou as setas. Segure o clique, o toque ou a barra de espaço para dar força e solte. Força demais manda a bola por cima.'
        : `Toque no canto em que vai pular, ou use as setas, antes da batida. ${o.hint || ''}`);
      if (ck) ckSelect(st.sel);
      root.querySelector('#pkBanner').className = 'pk__banner';
      root.querySelector('#pkBanner').textContent = '';
      st.skip = () => {
        if (!st || st.done) return;
        // simula pela conversão do jogo
        const conv = o.conv || (fk ? 0.075 : ck ? 0.1 : 0.78); const u = Math.random();
        if (ck) { const r2 = u < conv ? 'goal' : u < conv + (1 - conv) * 0.25 ? 'save' : u < conv + (1 - conv) * 0.55 ? 'off' : 'clear'; st.done = true; return resolve({ res: r2, pid: st.men2[st.sel].pid }); }
        st.res = fk ? (u < conv ? 'goal' : u < conv + (1 - conv) * 0.3 ? 'save' : u < conv + (1 - conv) * 0.62 ? 'wall' : 'off')
          : u < conv ? 'goal' : u < conv + (1 - conv) * 0.62 ? 'save' : 'off';
        st.done = true; resolve(st.res);
      };
      root.hidden = false; root.parentElement.classList.add('has-pk');
      resize();
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
      setTimeout(() => (kick || fk || ck ? cv : hold).focus({ preventScroll: true }), 40);
      cv.tabIndex = 0;
      if (window.SFX) SFX.whistle('short');
    });
  }
  function close() { cancelAnimationFrame(raf); raf = 0; st = null; cam = CAM0; if (root) { root.hidden = true; root.parentElement.classList.remove('has-pk'); } }
  async function single(o) { const res = await one(o); close(); return res; }

  // disputa por pênaltis: cinco para cada lado e alternadas, depois uma a uma
  async function shootout(o) {
    mount();
    const so = root.querySelector('#pkSo'); so.hidden = false;
    const log = { C: [], O: [] }; let k = 0; let auto = false;
    const first = o.first || (Math.random() < 0.5 ? 'C' : 'O');
    const dots = () => {
      const row = (sd, lab) => `<div class="pk__row"><span>${lab}</span>${Array.from({ length: Math.max(5, log[sd].length) }, (_, i) => { const v = log[sd][i]; return `<i class="${v == null ? '' : v ? 'is-in' : 'is-out'}" aria-label="${v == null ? 'a cobrar' : v ? 'convertido' : 'perdido'}"></i>`; }).join('')}<b>${log[sd].filter(Boolean).length}</b></div>`;
      so.innerHTML = row('C', 'Cruzeiro') + row('O', esc(o.oppName));
    };
    const sum = (sd) => log[sd].filter(Boolean).length;
    const decided = () => {
      const n = 5; const c = sum('C'), d = sum('O'); const lc = n - log.C.length, lo = n - log.O.length;
      if (log.C.length <= n && log.O.length <= n) return c > d + lo || d > c + lc ? true : log.C.length === n && log.O.length === n ? c !== d : false;
      return log.C.length === log.O.length && c !== d;
    };
    root.querySelector('#pkSkip').textContent = 'Simular o resto';
    dots();
    while (!decided()) {
      for (const side of first === 'C' ? ['C', 'O'] : ['O', 'C']) {
        if (decided()) break;
        const i = log[side].length;
        let res;
        if (side === 'C') {
          const t = o.takers[i % o.takers.length];
          const conv = Math.min(0.88, 0.74 + ((t.fin || 75) - 78) / 260);
          if (auto) res = Math.random() < conv ? 'goal' : 'save';
          else res = await one({ mode: 'kick', oppId: o.oppId, home: o.home, taker: t, keeper: { rating: o.oppGk || 76, num: 1 }, conv, pressure: i >= 4 ? 1 : 0.5, kicker: `Disputa por pênaltis · ${i + 1}ª cobrança`, title: t.name, sub: `Conversão esperada ${Math.round(conv * 100)}%`, ava: t.ava });
        } else {
          const num = [9, 10, 11, 7, 8, 5, 6, 4, 3, 2, 1][i % 11]; const conv = o.oppConv || 0.76;
          if (auto) res = Math.random() < conv ? 'goal' : 'save';
          else res = await one({ mode: 'save', oppId: o.oppId, home: o.home, taker: { name: o.oppName, num, fin: 76 }, keeper: o.keeper, conv, pref: Math.random() < 0.5 ? -1 : 1, kicker: `Disputa por pênaltis · ${i + 1}ª cobrança deles`, title: `${o.oppName} · camisa ${num}`, sub: `Você é ${o.keeper.name}`, ava: o.keeper.ava });
        }
        if (st && !st.done) st.done = true;
        if (res === 'auto') auto = true;
        log[side].push(res === 'goal');
        dots();
        k++;
        if (!auto && st && st.skipAll) auto = true;
      }
      if (k > 60) break;
    }
    close(); so.hidden = true; root.querySelector('#pkSkip').textContent = 'Simular a cobrança';
    const c = sum('C'), d = sum('O');
    return { c, o: d, win: c > d, log, interactive: true };
  }
  // no meio da disputa, o botão de pular simula esta e as próximas
  function skipAll() { if (st) { st.skipAll = true; if (st.skip) st.skip(); } }
  function wireShootoutSkip() { if (root) root.querySelector('#pkSkip').onclick = () => (root.querySelector('#pkSo').hidden ? st && st.skip && st.skip() : skipAll()); }

  function fkTrial(o, aim, curve, power) {
    const keep = st, keepCam = cam;
    const f = fkSetup(o); const skill = (o.fin || 78) * 0.55 + (o.pas || 74) * 0.45; const r = o.rating || 76;
    st = { mode: 'fk', silent: true, phase: 'aim', t: Math.random() * 20, pt: 0, power, charging: true, aim: { ...aim }, curve, res: null, done: false, resolve: () => {},
      dist: f.dist, B: f.B, wn: f.wn, wd: f.wd, W: f.W, men: f.men, passed: false, jt0: null, keeperRating: r,
      wob: clampN((0.2 + 0.06) * (1.55 - skill / 100) + (f.dist - 19) * 0.006, 0.06, 0.45),
      ball: { x: f.B.x, y: BR, z: f.B.z, spin: 0, trail: [] },
      keeper: { L: clampN(1.28 + (r - 76) / 90, 1.12, 1.45), push: clampN(1.55 + (r - 76) / 60, 1.35, 1.8) + FKC.push, dive: null, t0: 0, dur: FKC.dur, x0: -f.sgn * FKC.x0 },
      kicker: { from: f.from, to: f.to, pos: { ...f.from }, run: 0, ph: 0, strike: 0 } };
    cam = f.camF; release();
    for (let i = 0; i < 600 && st.phase !== 'result'; i++) step(1 / 120);
    const out = { res: st.res, sgn: f.sgn, n: f.men.length, tgt: st.tgt }; st = keep; cam = keepCam; return out;
  }

  return {
    freekick: (o) => (mount(), wireShootoutSkip(), single({ ...o, mode: 'fk' })),
    corner: (o) => (mount(), wireShootoutSkip(), single({ ...o, mode: 'ck' })),
    _ckTrial: ckTrial, _ckCfg: CKC,
    _fkTrial: fkTrial, _fkSetup: fkSetup, _fkCfg: FKC,
    kick: (o) => (mount(), wireShootoutSkip(), single({ ...o, mode: 'kick' })),
    save: (o) => (mount(), wireShootoutSkip(), single({ ...o, mode: 'save' })),
    shootout: (o) => (mount(), wireShootoutSkip(), shootout(o)),
    abort: () => { if (st && st.skip) st.skip(); close(); },
    open: () => !!(root && !root.hidden),
    _outcome: outcome, _keeperPose: keeperPose,
  };
})();
