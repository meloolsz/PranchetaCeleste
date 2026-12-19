/* Prancheta Celeste — intervalo e melhores momentos.
   No intervalo a transmissão para sozinha: você vê os números do primeiro tempo, os alertas (amarelos,
   pancadas) e fala com o elenco no vestiário. A conversa muda o segundo tempo, para o bem ou para o mal,
   conforme o placar e o clima do vestiário. Dali dá para ir direto a "Mexer no time".
   Depois do apito final, os gols da partida ficam em "Melhores momentos", com replay no campo. */

const HT_TALK = {
  cobrar: { nome: 'Cobrar mais intensidade', dek: (d) => (d > 0 ? 'Arriscado com o placar a favor: pode tirar o time da zona de conforto ou irritar.' : 'Mexe com o brio. Se o grupo aceitar, o time volta pressionando; se não, volta nervoso.') },
  elogiar: { nome: 'Elogiar o primeiro tempo', dek: (d) => (d > 0 ? 'Mantém o time concentrado para segurar o resultado.' : 'Dá confiança, mas pode passar a ideia de que está tudo bem.') },
  calma: { nome: 'Pedir calma e foco', dek: () => 'Efeito pequeno e seguro: menos erro atrás, um pouco mais de capricho na frente.' },
  nada: { nome: 'Deixar o time descansar', dek: () => 'Sem conversa. Nada muda.' },
};
const htMoral = () => (S.mgr && S.mgr.moral != null ? S.mgr.moral : 60);
// efeito da conversa: [multiplicador do ataque, multiplicador dos gols sofridos], mais o texto do lance
function htTalkFx(k, diff) {
  const ok = Math.random() < clamp(0.45 + htMoral() / 200, 0.5, 0.88);
  if (k === 'cobrar') return ok ? { f: [1.1, 1.04], moral: 0, ok, txt: 'No vestiário, o técnico cobrou forte. O Cruzeiro volta ligado, pressionando a saída de bola.' }
    : { f: [0.95, 1.05], moral: -2, ok, txt: 'A bronca no vestiário não caiu bem. O Cruzeiro volta nervoso para o segundo tempo.' };
  if (k === 'elogiar') {
    if (diff > 0) return ok ? { f: [1, 0.92], moral: 1, ok, txt: 'Elogios no vestiário e um pedido: manter a concentração. O Cruzeiro volta fechado e atento.' }
      : { f: [0.95, 1], moral: 1, ok, txt: 'Muitos elogios no intervalo, e o Cruzeiro volta relaxado demais.' };
    return ok ? { f: [1.03, 1], moral: 1, ok, txt: 'O técnico elogiou o que o time fez e pediu mais do mesmo. O Cruzeiro volta confiante.' }
      : { f: [0.96, 1.02], moral: 1, ok, txt: 'O discurso de que estava tudo bem não convenceu. O Cruzeiro volta sem intensidade.' };
  }
  if (k === 'calma') return { f: [1.03, 0.97], moral: 0, ok: true, txt: 'Conversa tranquila no vestiário: calma, foco e atenção na marcação.' };
  return null;
}

let htState = null;
function htRoot() {
  let el = document.getElementById('htPanel');
  if (!el) {
    el = document.createElement('div'); el.id = 'htPanel'; el.className = 'tac ht'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'htTitle');
    document.getElementById('matchCenter').appendChild(el);
  }
  return el;
}
function htScore() {
  const sn = live.sim.snaps && live.sim.snaps[live.tick];
  return sn ? { gc: sn.gc, go: sn.go, st: sn.st, perf: JSON.parse(sn.perf) } : { gc: 0, go: 0, st: live.sim.stats, perf: live.sim.perf };
}
function openHalftime() {
  if (!live || live.done || live.tacOpen || live.pkWait) return;
  clearTimeout(live.timer); live.htOpen = true;
  const h = htScore(); htState = { k: 'nada', diff: h.gc - h.go };
  SFX.crowdLevel && SFX.crowdLevel(0.5, 0.6);
  renderHalftime();
  const el = htRoot(); el.hidden = false; document.getElementById('matchCenter').classList.add('has-tac');
  setTimeout(() => { const b = el.querySelector('[data-ht="go"]'); if (b) b.focus({ preventScroll: true }); }, 30);
}
function renderHalftime() {
  const { sim } = live; const h = htScore(); const s = h.st; const opp = club(sim.oppId).nome;
  const row = (l, a, b) => `<div class="ht__st"><b>${a}</b><span>${l}</span><b>${b}</b></div>`;
  const alerts = [];
  Object.entries(h.perf).forEach(([pid, pf]) => {
    const p = PLAYER[pid]; if (!p || !lineupAt(sim, live.tick).includes(pid)) return;
    if (pf.y && !pf.r) alerts.push(`<li><b>${esc(p.nome)}</b> tem amarelo: mais uma falta dura e ele é expulso.</li>`);
    if (pf.knock) alerts.push(`<li><b>${esc(p.nome)}</b> levou uma pancada.</li>`);
    if (pf.g) alerts.push(`<li class="is-good"><b>${esc(p.nome)}</b> marcou ${pf.g > 1 ? `${pf.g} gols` : 'um gol'}.</li>`);
  });
  const tired = lineupAt(sim, live.tick).filter((pid) => pid && S.ps[pid] && S.ps[pid].energia < 62);
  tired.forEach((pid) => alerts.push(`<li><b>${esc(PLAYER[pid].nome)}</b> entrou cansado (${Math.round(S.ps[pid].energia)}% de energia) e deve cair no segundo tempo.</li>`));
  const talk = Object.entries(HT_TALK).map(([k, t]) => `<button type="button" class="choice ht__talk" data-httalk="${k}" aria-pressed="${htState.k === k}"><span>${esc(t.nome)}</span><small>${esc(t.dek(htState.diff))}</small></button>`).join('');
  const stop = (S.rules || {}).intervalo !== false;
  htRoot().innerHTML = `<div class="tac__in">
    <header class="tac__head"><div><p class="eyebrow">Intervalo · ${esc($('#mcScore').textContent)}</p><h3 id="htTitle">Vestiário</h3>
      <p class="tac__dek">${htState.diff > 0 ? 'O Cruzeiro vai vencendo.' : htState.diff < 0 ? `O ${esc(opp)} está na frente.` : 'Tudo igual no primeiro tempo.'} O que você disser agora vale para o segundo tempo.</p></div></header>
    <div class="ht__stats">${row('Finalizações', s.shotsC, s.shotsO)}${row('No alvo', s.onC, s.onO)}${row('Gols esperados (xG)', s.xgC.toFixed(2), s.xgO.toFixed(2))}<p class="ht__legend"><span>Cruzeiro</span><span>${esc(opp)}</span></p></div>
    ${alerts.length ? `<ul class="ht__alerts">${alerts.slice(0, 5).join('')}</ul>` : ''}
    <p class="eyebrow tac__subs">Conversa com o elenco · vestiário em ${Math.round(htMoral())}</p>
    <div class="ht__talks" role="group" aria-label="Conversa no vestiário">${talk}</div>
    <label class="ht__stop"><input type="checkbox" data-htstop ${stop ? 'checked' : ''}> Parar sempre no intervalo</label>
    <div class="tac__acts"><button class="btn btn--primary" type="button" data-ht="go">Voltar para o segundo tempo</button><button class="btn btn--ghost" type="button" data-ht="tac">Mexer no time antes</button></div>
  </div>`;
}
// refaz o segundo tempo com o efeito da conversa (o placar, os cartões e o árbitro continuam os mesmos)
function htApply() {
  const { sim } = live; const T = Math.max(0, live.tick); const fx = htTalkFx(htState.k, htState.diff);
  const extra = typeof htExtra === 'function' ? htExtra(T) : null; // amistoso online: o que o rival escolheu
  if (!fx && !extra) return;
  const ev = fx ? { t: T, min: 'INT', type: 'info', user: true, talk: htState.k, text: fx.txt } : null;
  const R = resumeFrom(sim, T); if (ev) { R.ev.push(ev); R.talk = fx.f; }
  if (extra) { R.oppMod = extra.mod; if (extra.ev) R.ev.push(extra.ev); }
  R.subIn = R.ev.filter((e) => e.inId).map((e) => e.inId);
  const tac = live.tac || { estilo: S.estilo, pressao: S.pressao };
  const ns = simulateMatch({ ...S, lineup: lineupAt(sim, T), estilo: tac.estilo, pressao: tac.pressao }, sim.fx, R);
  Object.assign(ns, { nx: sim.nx, lineup: sim.lineup.slice(), formation: sim.formation, pkPatched: sim.pkPatched, label: sim.label });
  live.sim = ns;
  if (fx && fx.moral && S.mgr && !sim.amistoso) S.mgr.moral = clamp(S.mgr.moral + fx.moral, 0, 100);
  if (ev) addFeed(ev); if (extra && extra.ev) addFeed(extra.ev);
}
function closeHalftime(then) {
  if (!live || !live.htOpen) return;
  live.htOpen = false; htRoot().hidden = true; document.getElementById('matchCenter').classList.remove('has-tac');
  htApply();
  if (then === 'tac') openTactics(); else live.timer = setTimeout(stepLive, 450);
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-httalk],[data-ht]'); if (!t || !live || !live.htOpen) return;
  if (t.dataset.httalk) { htState.k = t.dataset.httalk; renderHalftime(); return; }
  closeHalftime(t.dataset.ht);
});
document.addEventListener('change', (e) => {
  if (!e.target.matches || !e.target.matches('[data-htstop]')) return;
  S.rules = { ...(S.rules || {}), intervalo: e.target.checked }; save();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && live && live.htOpen) { e.preventDefault(); e.stopPropagation(); closeHalftime('go'); } }, true);

// para no intervalo (uma vez por jogo), depois que os lances do minuto terminam
const _htAfterTick = afterTick;
afterTick = function (hold) {
  if (live && !live.done && !live.htDone && (S.rules || {}).intervalo !== false && live.sim.events.some((e) => e.t === live.tick && e.min === 'INT')) {
    live.htDone = true; live.timer = setTimeout(openHalftime, (hold || 0) + 600); return;
  }
  return _htAfterTick(hold);
};

/* ---------- melhores momentos ---------- */
function hlGoals(sim) { return sim.events.filter((e) => (e.type === 'golC' || e.type === 'golO') && !e.pen && e.min !== 'PÊN'); }
function hlLabel(e, sim) {
  const who = e.type === 'golC' ? (e.pid && PLAYER[e.pid] ? PLAYER[e.pid].nome : 'Cruzeiro') : (e.op && PLAYER[e.op] ? PLAYER[e.op].nome : club(sim.oppId).nome);
  return `${e.min} · ${who}${e.pk ? ' (pênalti)' : e.fk ? ' (falta)' : e.ck ? ' (escanteio)' : ''}`;
}
function hlRender() {
  const box = document.getElementById('mcHigh'); if (!box || !live) return;
  const goals = hlGoals(live.sim);
  if (!goals.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = `<p class="eyebrow">Melhores momentos</p><div class="mc__hl">${goals.map((e, i) => `<button type="button" class="mc__hlb is-${e.type === 'golC' ? 'cru' : 'opp'}" data-hl="${i}"><span aria-hidden="true">${e.type === 'golC' ? '●' : '○'}</span>${esc(hlLabel(e, live.sim))}</button>`).join('')}${goals.length > 1 ? '<button type="button" class="btn btn--ghost mc__hlall" data-hl="all">Ver todos em sequência</button>' : ''}</div>
    <p class="mc__hlcap" id="mcHlCap" aria-live="polite"></p>`;
}
function hlPlay(list) {
  if (!live || !live.done || !list.length) return;
  const sim = live.sim; const e = list[0];
  const wrap = document.getElementById('mcPitchWrap'); const view = live.view !== 'lista' ? live.view : '3d';
  wrap.hidden = false; wrap.classList.toggle('is-3d', view === '3d');
  const h1 = (sim.events.find((x) => x.min === 'INT') || { t: 0 }).t;
  const keep = live.tick; live.tick = e.t - 1; M2D.init(sim, document.getElementById('mcPitch'), e.t > h1 ? 2 : 1, view); live.tick = keep;
  const cap = document.getElementById('mcHlCap'); if (cap) cap.textContent = `Replay: ${hlLabel(e, sim)}`;
  live.hlBusy = true;
  wrap.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const hold = M2D.play(e, () => {});
  clearTimeout(live.hlTimer);
  live.hlTimer = setTimeout(() => {
    if (!live) return;
    if (list.length > 1) return hlPlay(list.slice(1));
    live.hlBusy = false; M2D.stop(); if (cap) cap.textContent = '';
  }, (hold || 3000) + 700);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-hl]'); if (!b || !live || !live.done) return;
  const goals = hlGoals(live.sim);
  hlPlay(b.dataset.hl === 'all' ? goals : [goals[+b.dataset.hl]].filter(Boolean));
});

const _htFinish = finishLive;
finishLive = function () {
  if (live && live.htOpen) { live.htOpen = false; htRoot().hidden = true; document.getElementById('matchCenter').classList.remove('has-tac'); }
  const r = _htFinish.apply(this, arguments);
  try { hlRender(); } catch (err) { console.error('melhores momentos', err); }
  return r;
};
const _htClose = closeLive;
closeLive = function () {
  if (live) { clearTimeout(live.hlTimer); live.hlBusy = false; }
  return _htClose.apply(this, arguments);
};
// o botão "Mexer no time" da transmissão, apertado no intervalo, fecha o vestiário primeiro
const _htOpenTac = openTactics;
openTactics = function () { if (live && live.htOpen) return closeHalftime('tac'); return _htOpenTac.apply(this, arguments); };
