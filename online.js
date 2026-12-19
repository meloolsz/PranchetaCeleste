/* Prancheta Celeste — amistoso online por código de sala.
   A conexão é direta entre os dois navegadores (WebRTC), sem servidor do jogo: quem cria a sala gera um
   código, o amigo cola no jogo dele e devolve um código de resposta. Um servidor público STUN do Google
   só ajuda os dois a descobrirem o endereço um do outro; a partida não passa por ele.
   Quem cria a sala joga com o Cruzeiro do próprio save; quem entra escolhe o rival. Cada um define o plano de jogo
   (passes e marcação) e pode mudá-lo com a bola rolando. O anfitrião
   simula a partida e manda os lances; os dois assistem ao vivo. No intervalo cada um fala com o seu
   vestiário (o anfitrião também pode mexer no time) e o segundo tempo é refeito com as escolhas dos dois.
   O amistoso não conta na temporada de ninguém. */

const ONL_V = 1;
const ONL_ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
/* Plano de jogo: como cada time passa a bola e onde marca. a = quanto o time cria, c = quanto o rival cria contra ele. */
const ONL_PASS = {
  curto: { nome: 'Toque curto', dek: 'Fica com a bola e se expõe menos, mas cria menos.', a: 0.96, c: 0.94 },
  longo: { nome: 'Bola longa', dek: 'Ligação direta: chega rápido e devolve a bola rápido.', a: 1.04, c: 1.05 },
  pontas: { nome: 'Pelas pontas', dek: 'Abre o campo e cruza na área. Rende contra time fechado.', a: 1.02, c: 1 },
  meio: { nome: 'Pelo meio', dek: 'Tabelas por dentro. Rende contra pressão, trava contra time fechado.', a: 1.03, c: 1.02 },
};
const ONL_MARK = {
  recuada: { nome: 'Recuada', txt: 'marcação recuada', dek: 'Linhas baixas: sofre menos e ataca pouco.', a: 0.9, c: 0.88 },
  media: { nome: 'Média', txt: 'marcação no meio-campo', dek: 'Marca no meio-campo, sem correr riscos.', a: 1, c: 1 },
  alta: { nome: 'Pressão alta', txt: 'pressão alta', dek: 'Rouba a bola lá na frente, mas deixa espaço nas costas.', a: 1.06, c: 1.08 },
};
// como um time passa × como o outro marca
const ONL_DUEL = { 'longo|alta': 1.1, 'curto|alta': 0.93, 'meio|alta': 1.04, 'pontas|recuada': 1.07, 'meio|recuada': 0.92, 'longo|recuada': 0.95 };
const ONL_CHG_MAX = 3, ONL_CHG_GAP = 5; // mudanças de plano com a bola rolando, por time; minutos entre elas
const onlPlan0 = () => ({ C: { pass: 'curto', mark: 'media' }, R: { pass: 'curto', mark: 'media' } });
const onlPlanOk = (p) => ({ pass: p && ONL_PASS[p.pass] ? p.pass : 'curto', mark: p && ONL_MARK[p.mark] ? p.mark : 'media' });
const onlPlanTxt = (p) => `${ONL_PASS[p.pass].nome.toLowerCase()} e ${ONL_MARK[p.mark].txt}`;
const ONL_NAME_KEY = 'prancheta-celeste-online-nome';
COMP_NAME.amistoso = 'Amistoso'; // nomes de competição que a transmissão mostra
const ONL = { step: 'idle', role: null, pc: null, dc: null, code: '', peer: '', clubs: [], rival: null, plan: onlPlan0(), gTalk: [1, 1], chg: { C: 0, R: 0 }, lastChg: { C: -99, R: -99 }, hostTick: 0, draft: null, pend: false, planHT: null, picked: false, err: '', htGuest: null, htWait: null, htSend: false, st: null, restore: null, parts: {} };
const onlName = () => { try { return localStorage.getItem(ONL_NAME_KEY) || 'Torcedor celeste'; } catch (e) { return 'Torcedor celeste'; } };
const onlIsOn = () => !!(ONL.dc && ONL.dc.readyState === 'open');
const onlFriendly = () => !!(live && live.sim && live.sim.amistoso);
function onlMods() { // [gols do Cruzeiro, gols do rival]
  const C = onlPlanOk(ONL.plan.C), Rv = onlPlanOk(ONL.plan.R), g = ONL.gTalk || [1, 1];
  const side = (a, d) => ONL_PASS[a.pass].a * ONL_MARK[a.mark].a * ONL_PASS[d.pass].c * ONL_MARK[d.mark].c * (ONL_DUEL[`${a.pass}|${d.mark}`] || 1);
  return [side(C, Rv) * g[1], side(Rv, C) * g[0]];
}

/* ---------- código de sala: SDP comprimido em base64 ---------- */
const onlB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const onlUnB64 = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
async function onlPack(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === 'undefined') return `PC0.${onlB64(raw)}`;
  const z = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
  return `PC1.${onlB64(new Uint8Array(z))}`;
}
async function onlUnpack(code) {
  const c = String(code || '').replace(/\s+/g, '');
  const m = /^PC([01])\.([A-Za-z0-9_-]+)$/.exec(c); if (!m) throw new Error('Código inválido. Copie o código inteiro, começando por PC1.');
  let u8 = onlUnB64(m[2]);
  if (m[1] === '1') u8 = new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const o = JSON.parse(new TextDecoder().decode(u8));
  if (o.v !== ONL_V) throw new Error('O código é de outra versão do jogo. Atualizem os dois (F5) e tentem de novo.');
  return o;
}

/* ---------- conexão ---------- */
function onlNewPC() {
  const pc = new RTCPeerConnection({ iceServers: ONL_ICE });
  pc.onconnectionstatechange = () => { if (ONL.pc === pc && ['failed', 'closed'].includes(pc.connectionState)) onlLost(pc.connectionState === 'failed' ? 'Não deu para conectar. Uma das redes pode bloquear conexão direta (acontece em alguns 4G e redes de empresa). Tentem outra rede.' : ''); };
  return pc;
}
function onlIce(pc) {
  return new Promise((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const f = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', f); res(); } };
    pc.addEventListener('icegatheringstatechange', f); setTimeout(res, 5000);
  });
}
function onlBind(dc) {
  ONL.dc = dc;
  dc.onopen = () => {
    ONL.step = 'lobby'; ONL.err = '';
    onlSend({ type: 'hello', nome: onlName(), clubs: ONL.role === 'host' ? onlClubs() : null });
    toast('Conectado! A sala está aberta.'); renderOnline();
  };
  dc.onmessage = (e) => { try { onlRecv(JSON.parse(e.data)); } catch (err) { console.error('online', err); } };
  dc.onclose = () => { if (ONL.dc === dc) onlLost(`A conexão com ${ONL.peer || 'o amigo'} caiu.`); };
}
async function onlCreate() {
  onlReset(); ONL.role = 'host'; ONL.step = 'busy'; renderOnline();
  try {
    const pc = onlNewPC(); ONL.pc = pc; onlBind(pc.createDataChannel('prancheta', { ordered: true }));
    if (typeof arBindFast === 'function') arBindFast(pc.createDataChannel('campo', { ordered: false, maxRetransmits: 0 })); // posições do campo: chega o mais novo, sem esperar perdido
    await pc.setLocalDescription(await pc.createOffer()); await onlIce(pc);
    ONL.code = await onlPack({ v: ONL_V, k: 'o', sdp: pc.localDescription.sdp, nome: onlName() }); ONL.step = 'host-code';
  } catch (e) { ONL.err = 'Este navegador não conseguiu criar a sala.'; ONL.step = 'idle'; console.error(e); }
  renderOnline();
}
async function onlHostAccept(code) {
  try {
    const o = await onlUnpack(code); if (o.k !== 'a') throw new Error('Esse é um código de sala, não de resposta. Cole o código que o seu amigo devolveu.');
    ONL.peer = o.nome || 'Amigo'; ONL.step = 'connecting'; renderOnline();
    await ONL.pc.setRemoteDescription({ type: 'answer', sdp: o.sdp });
  } catch (e) { ONL.err = e.message || 'Código inválido.'; renderOnline(); }
}
async function onlJoin(code) {
  onlReset(); ONL.role = 'guest'; ONL.step = 'busy'; renderOnline();
  try {
    const o = await onlUnpack(code); if (o.k !== 'o') throw new Error('Esse é um código de resposta. Cole o código da sala que o anfitrião mandou.');
    ONL.peer = o.nome || 'Amigo';
    const pc = onlNewPC(); ONL.pc = pc; pc.ondatachannel = (e) => (e.channel.label === 'campo' ? arBindFast(e.channel) : onlBind(e.channel));
    await pc.setRemoteDescription({ type: 'offer', sdp: o.sdp });
    await pc.setLocalDescription(await pc.createAnswer()); await onlIce(pc);
    ONL.code = await onlPack({ v: ONL_V, k: 'a', sdp: pc.localDescription.sdp, nome: onlName() }); ONL.step = 'guest-code';
  } catch (e) { ONL.err = e.message || 'Código inválido.'; ONL.step = 'idle'; }
  renderOnline();
}
function onlReset() {
  const { pc, dc } = ONL; ONL.pc = null; ONL.dc = null;
  try { if (ONL.fast) ONL.fast.close(); } catch (e) { /* já fechado */ } ONL.fast = null;
  if (typeof AR !== 'undefined' && AR.open && AR.role !== 'solo') arClose(true);
  try { if (dc) dc.close(); } catch (e) { /* já fechado */ }
  try { if (pc) pc.close(); } catch (e) { /* já fechado */ }
  Object.assign(ONL, { step: 'idle', role: null, code: '', peer: '', clubs: [], rival: null, plan: onlPlan0(), gTalk: [1, 1], chg: { C: 0, R: 0 }, lastChg: { C: -99, R: -99 }, hostTick: 0, draft: null, pend: false, planHT: null, picked: false, err: '', htGuest: null, htWait: null, htSend: false, parts: {} });
}
function onlLost(msg) {
  const wasLive = onlFriendly();
  const role = ONL.role; onlReset(); ONL.err = msg || '';
  if (wasLive && live && live.htOpen) { // ninguém fica preso no vestiário
    if (role === 'host') { const t = live.htWaitThen || 'go'; live.htWaitThen = null; _onlCloseHT(t); } else onlGuestResume(null);
  }
  if (msg) toast(msg);
  renderOnline();
}
// mensagens grandes (a partida inteira) vão em pedaços
function onlSend(o) {
  if (!onlIsOn()) return false;
  const s = JSON.stringify(o); const N = 60000;
  if (s.length <= N) { ONL.dc.send(s); return true; }
  const id = Math.random().toString(36).slice(2, 8); const n = Math.ceil(s.length / N);
  for (let i = 0; i < n; i++) ONL.dc.send(JSON.stringify({ type: 'part', id, i, n, d: s.slice(i * N, (i + 1) * N) }));
  return true;
}
function onlRecv(m) {
  if (m.type === 'part') {
    const P = ONL.parts[m.id] || (ONL.parts[m.id] = []); P[m.i] = m.d;
    if (P.filter((x) => x != null).length === m.n) { delete ONL.parts[m.id]; onlRecv(JSON.parse(P.join(''))); }
    return;
  }
  if (m.type === 'hello') { ONL.peer = m.nome || ONL.peer; if (m.clubs) { ONL.clubs = m.clubs.filter(([id]) => CLUBS[id]); if (!ONL.rival && ONL.clubs.length) ONL.rival = ONL.clubs[0][0]; } renderOnline(); return; }
  if (m.type === 'pick' && ONL.role === 'host') { ONL.rival = CLUBS[m.rival] ? m.rival : null; ONL.plan.R = onlPlanOk(m.plan); ONL.picked = !!ONL.rival; renderOnline(); return; }
  if (m.type === 'tk' && ONL.role === 'guest') { ONL.hostTick = m.t; return; }
  if (m.type === 'plan' && ONL.role === 'host') { if (!onlReplan('R', m.plan)) onlSend({ type: 'planNo' }); return; }
  if (m.type === 'planNo' && ONL.role === 'guest') { ONL.pend = false; ONL.draft = null; toast('A instrução não chegou a tempo. Tente de novo.'); onlBar(); return; }
  if (m.type === 'sim3' && ONL.role === 'guest') { onlGuestSim3(m); return; }
  if (m.type === 'start' && ONL.role === 'guest') { onlGuestStart(m); return; }
  if (m.type === 'ht' && ONL.role === 'host') {
    ONL.htGuest = m;
    if (live && live.htOpen && live.htWaitThen) { const t = live.htWaitThen; live.htWaitThen = null; _onlCloseHT(t); onlAfterHT(t); }
    return;
  }
  if (m.type === 'sim2' && ONL.role === 'guest') { onlGuestResume(m); return; }
  if (m.type === 'bye') { onlLost(`${ONL.peer || 'O amigo'} saiu da sala.`); }
}

/* ---------- o amistoso ---------- */
function onlClubs() {
  return Object.keys(CLUBS).filter((id) => id !== CRU && MODEL[id] && typeof oppXI === 'function' && oppXI(S, id))
    .map((id) => [id, CLUBS[id].nome]).sort((a, b) => a[1].localeCompare(b[1]));
}
// estado do Cruzeiro no amistoso: todo mundo descansado, regras normais e sem a mão nos pênaltis
function onlState() {
  const ps = Object.fromEntries(Object.entries(S.ps).map(([k, v]) => [k, { ...v, energia: 100, lesao: 0, suspenso: 0, amarelos: 0, cAm: {} }]));
  const st = { ...S, ps, rules: { ...RULES0, cobrar: false }, nextComp: 'amistoso', lineup: S.lineup.slice() };
  if (st.lineup.filter(Boolean).length < 11) { st.lineup = Array(11).fill(null); autoXI(st); }
  return st;
}
// as re-simulações do intervalo usam o mesmo estado de descanso
const _onlSimulate = simulateMatch;
simulateMatch = function (state, fx, R) {
  if (!fx || fx.comp !== 'amistoso') return _onlSimulate(state, fx, R);
  if (ONL.st) state = { ...state, ps: ONL.st.ps, rules: ONL.st.rules };
  const sim = _onlSimulate(state, fx, R);
  return Object.assign(sim, { amistoso: true, committed: true, online: (R && R.online) || (live && live.sim && live.sim.online) || 'host' }); // o intervalo refaz a partida: continua amistoso
};
function onlPlayers(sim) {
  const ids = new Set([...(sim.lineup || []), ...Object.keys(sim.perf || {}), ...(sim.oxi || []), ...(sim.ratingsO || []).map((r) => r.pid)]);
  sim.events.forEach((e) => ['pid', 'aid', 'inId', 'op', 'oa', 'gk', 'taker'].forEach((k) => { if (e[k]) ids.add(e[k]); }));
  return [...ids].filter((id) => PLAYER[id]).map((id) => { const p = PLAYER[id]; return { id, nome: p.nome, pos: p.pos, num: numOf(id), alt: p.alt, funcao: p.funcao, attrs: p.attrs, foto: p.foto, idade: p.idade, nat: p.nat }; });
}
function onlHtSnap(sim) {
  const h1 = (sim.events.find((e) => e.min === 'INT') || {}).t; const sn = h1 && sim.snaps && sim.snaps[h1];
  return sn ? { gc: sn.gc, go: sn.go, st: sn.st, perf: sn.perf } : null;
}
function onlPayload(sim) { const o = JSON.parse(JSON.stringify(sim)); o.htSnap = onlHtSnap(sim); return { sim: o, players: onlPlayers(sim), plan: ONL.plan, chg: ONL.chg, lastChg: ONL.lastChg }; }
function onlLiveOn() {
  ONL.restore = { cobrar: (S.rules || {}).cobrar };
  S.rules = { ...(S.rules || {}), cobrar: false };
  const t = document.getElementById('mcTactics'); if (t) t.hidden = ONL.role === 'guest'; // o rival troca jogadores sozinho
  const pg = document.querySelector('.mcc__grp--pace'); if (pg) pg.hidden = true; // ritmo igual para os dois
  setTimeout(() => { if (live) live.fast = false; onlBar(); }, 0);
}
function onlLiveOff() {
  if (!ONL.restore) return;
  S.rules = { ...(S.rules || {}), cobrar: ONL.restore.cobrar }; ONL.restore = null; ONL.st = null;
  const t = document.getElementById('mcTactics'); if (t) t.hidden = false;
  const pg = document.querySelector('.mcc__grp--pace'); if (pg) pg.hidden = false;
  const b = document.getElementById('onlBar'); if (b) b.hidden = true;
}
function onlStart() {
  if (ONL.role !== 'host' || !onlIsOn()) return;
  if (!ONL.rival) return toast(`Espere ${ONL.peer || 'o amigo'} escolher o clube.`);
  if (live) return toast('Feche a partida aberta antes.');
  ONL.st = onlState();
  Object.assign(ONL, { gTalk: [1, 1], chg: { C: 0, R: 0 }, lastChg: { C: -99, R: -99 }, draft: null, pend: false });
  const sim = simulateMatch(ONL.st, { oppId: ONL.rival, home: true, neutral: false, comp: 'amistoso', label: `Amistoso online contra ${ONL.peer}`, round: S.round, venue: 'Mineirão', oppMod: onlMods() });
  Object.assign(sim, { amistoso: true, committed: true, online: 'host' });
  ONL.htGuest = null;
  onlSend({ type: 'start', ...onlPayload(sim) });
  onlLiveOn(); openLive(sim); renderOnline();
}
function onlPrepare(m) {
  if (m.plan) ONL.plan = m.plan; if (m.chg) ONL.chg = m.chg; if (m.lastChg) ONL.lastChg = m.lastChg;
  (m.players || []).forEach((p) => { if (!PLAYER[p.id]) PLAYER[p.id] = { ...p, alt: p.alt || [] }; });
  const sim = m.sim; Object.assign(sim, { amistoso: true, committed: true, online: 'guest' }); return sim;
}
function onlGuestStart(m) {
  if (live) closeLive();
  ONL.hostTick = 0; const sim = onlPrepare(m);
  onlLiveOn(); openLive(sim); renderOnline();
}

/* ---------- intervalo nos dois lados ---------- */
const _onlAfterTick = afterTick;
afterTick = function (hold) {
  if (onlFriendly() && !live.done && !live.htDone && live.sim.events.some((e) => e.t === live.tick && e.min === 'INT')) {
    live.htDone = true; live.timer = setTimeout(openHalftime, (hold || 0) + 600); return;
  }
  return _onlAfterTick(hold);
};
const _onlHtScore = htScore;
htScore = function () {
  const s = onlFriendly() && live.sim.htSnap;
  return s ? { gc: s.gc, go: s.go, st: s.st, perf: JSON.parse(s.perf) } : _onlHtScore();
};
// o que o rival escolheu entra no segundo tempo do anfitrião
function htExtra(T) {
  if (!onlFriendly() || live.sim.online !== 'host') return null;
  const g = ONL.htGuest;
  if (g) { if (g.plan) ONL.plan.R = onlPlanOk(g.plan); if (g.f) ONL.gTalk = g.f; }
  const p0 = ONL.planHT, pc = ONL.plan.C;
  const mine = p0 && (p0.pass !== pc.pass || p0.mark !== pc.mark) ? `O Cruzeiro volta do intervalo com ${onlPlanTxt(pc)}.` : null;
  const txt = [g && g.txt, mine].filter(Boolean).join(' ');
  ONL.draft = null;
  return { mod: onlMods(), ev: txt ? { t: T, min: 'INT', type: 'info', user: true, text: txt } : null };
}
const _onlOpenHT = openHalftime;
openHalftime = function () {
  if (!onlFriendly()) return _onlOpenHT();
  if (live.sim.online === 'guest') return onlGuestHT();
  ONL.planHT = { ...ONL.plan.C };
  _onlOpenHT(); onlBar();
};
const _onlRenderHT = renderHalftime;
renderHalftime = function () {
  const r = _onlRenderHT.apply(this, arguments);
  if (!onlFriendly() || live.sim.online !== 'host') return r;
  const d = document.querySelector('#htPanel .tac__dek');
  if (d) d.insertAdjacentHTML('beforeend', ` <b>${esc(ONL.peer || 'Seu amigo')} também está no vestiário do ${esc(club(live.sim.oppId).nome)}.</b>`);
  const acts = document.querySelector('#htPanel .tac__acts');
  if (acts) acts.insertAdjacentHTML('beforebegin', `<p class="eyebrow tac__subs">Plano do Cruzeiro no segundo tempo</p><div id="onlHthPlan">${onlPlanHtml(ONL.plan.C, false, 'hth')}</div>`);
  return r;
};
const _onlCloseHT = closeHalftime;
closeHalftime = function (then) {
  if (!onlFriendly()) return _onlCloseHT(then);
  if (live.sim.online === 'guest') return; // o convidado sai do vestiário pelo próprio painel
  if (onlIsOn() && !ONL.htGuest) { // espera o rival terminar a conversa
    live.htWaitThen = then;
    const acts = document.querySelector('#htPanel .tac__acts');
    if (acts) acts.innerHTML = `<p class="onl__wait" role="status">Esperando ${esc(ONL.peer || 'o amigo')} sair do vestiário…</p>`;
    return;
  }
  _onlCloseHT(then); onlAfterHT(then);
};
function onlAfterHT(then) {
  if (then === 'tac') { ONL.htSend = true; return; } // manda depois de "Mexer no time"
  onlSend({ type: 'sim2', ...onlPayload(live.sim), T: live.tick });
}
const _onlApplyTac = applyTactics;
applyTactics = function (cancel) {
  const r = _onlApplyTac(cancel);
  if (onlFriendly() && live.sim.online === 'host') {
    if (ONL.htSend) { ONL.htSend = false; onlSend({ type: 'sim2', ...onlPayload(live.sim), T: live.tick }); }
    else if (!cancel) onlSend({ type: 'sim3', ...onlPayload(live.sim), T: live.tick }); // substituição com a bola rolando
  }
  return r;
};
const ONL_TALK_TXT = {
  cobrar: [(n) => `No vestiário do ${n}, a cobrança foi forte. O time volta ligado para o segundo tempo.`, (n) => `A bronca no vestiário do ${n} não caiu bem. O time volta nervoso.`],
  elogiar: [(n) => `O técnico do ${n} elogiou o primeiro tempo e pediu concentração. O time volta confiante.`, (n) => `Muitos elogios no vestiário do ${n}, e o time volta relaxado demais.`],
  calma: [(n) => `Conversa tranquila no vestiário do ${n}: calma, foco e atenção na marcação.`],
};
let onlHT = { k: 'nada', plan: onlPlan0().R, sent: false };
function onlGuestHT() {
  clearTimeout(live.timer); live.htOpen = true;
  onlHT = { k: 'nada', plan: { ...ONL.plan.R }, sent: false };
  onlGuestHTRender(); onlBar();
  const el = htRoot(); el.hidden = false; document.getElementById('matchCenter').classList.add('has-tac');
}
function onlGuestHTRender() {
  const sim = live.sim; const h = htScore(); const s = h.st; const rn = club(sim.oppId).nome; const diff = h.go - h.gc;
  const row = (l, a, b) => `<div class="ht__st"><b>${a}</b><span>${l}</span><b>${b}</b></div>`;
  const talk = Object.entries(HT_TALK).map(([k, t]) => `<button type="button" class="choice ht__talk" data-onltalk="${k}" aria-pressed="${onlHT.k === k}" ${onlHT.sent ? 'disabled' : ''}><span>${esc(t.nome)}</span><small>${esc(t.dek(diff))}</small></button>`).join('');
  const est = onlPlanHtml(onlHT.plan, onlHT.sent, 'ht');
  htRoot().innerHTML = `<div class="tac__in">
    <header class="tac__head"><div><p class="eyebrow">Intervalo · ${esc($('#mcScore').textContent)}</p><h3 id="htTitle">Vestiário do ${esc(rn)}</h3>
      <p class="tac__dek">${diff > 0 ? `O ${esc(rn)} vai vencendo.` : diff < 0 ? 'O Cruzeiro está na frente.' : 'Tudo igual no primeiro tempo.'} O que você decidir agora vale para o segundo tempo do seu time.</p></div></header>
    <div class="ht__stats">${row('Finalizações', s.shotsO, s.shotsC)}${row('No alvo', s.onO, s.onC)}${row('Gols esperados (xG)', s.xgO.toFixed(2), s.xgC.toFixed(2))}<p class="ht__legend"><span>${esc(rn)}</span><span>Cruzeiro</span></p></div>
    <p class="eyebrow tac__subs">Plano para o segundo tempo</p>${est}
    <p class="eyebrow tac__subs">Conversa com o elenco</p>
    <div class="ht__talks" role="group" aria-label="Conversa no vestiário">${talk}</div>
    <div class="tac__acts">${onlHT.sent ? `<p class="onl__wait" role="status">Esperando o técnico do Cruzeiro (${esc(ONL.peer || 'anfitrião')}) sair do vestiário…</p>` : '<button class="btn btn--primary" type="button" data-onlht="go">Pronto para o segundo tempo</button>'}</div>
  </div>`;
}
function onlGuestSendHT() {
  const h = htScore(); const diff = h.go - h.gc; const rn = club(live.sim.oppId).nome;
  const fx = htTalkFx(onlHT.k, diff); // a mesma regra do vestiário, com o clima do seu elenco
  const t1 = fx && ONL_TALK_TXT[onlHT.k] ? (ONL_TALK_TXT[onlHT.k][fx.ok ? 0 : 1] || ONL_TALK_TXT[onlHT.k][0])(rn) : null;
  const pc = onlHT.plan.pass !== ONL.plan.R.pass || onlHT.plan.mark !== ONL.plan.R.mark;
  const t2 = pc ? `O ${rn} volta do intervalo com ${onlPlanTxt(onlHT.plan)}.` : null;
  const txt = [t1, t2].filter(Boolean).join(' ') || null;
  ONL.plan.R = { ...onlHT.plan }; onlHT.sent = true;
  if (!onlSend({ type: 'ht', talk: onlHT.k, plan: onlHT.plan, f: fx ? fx.f : null, txt })) return onlGuestResume(null);
  onlGuestHTRender();
}
function onlGuestResume(m) {
  if (!live || live.done) return;
  if (m) {
    const T = live.tick; const sim = onlPrepare(m);
    sim.events.filter((e) => e.t === T && e.user).forEach(addFeed);
    live.sim = sim;
  }
  live.htOpen = false; htRoot().hidden = true; document.getElementById('matchCenter').classList.remove('has-tac');
  ONL.draft = null; onlBar();
  live.timer = setTimeout(stepLive, 450);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-onltalk],[data-onlht]'); if (!b || !live || !live.htOpen) return;
  if (b.dataset.onltalk) onlHT.k = b.dataset.onltalk;
  else return onlGuestSendHT();
  onlGuestHTRender();
});
const _onlFinish = finishLive;
finishLive = function () { const r = _onlFinish.apply(this, arguments); if (onlFriendly()) onlBar(); return r; };
const _onlCloseLive = closeLive;
closeLive = function () { const r = _onlCloseLive.apply(this, arguments); onlLiveOff(); renderOnline(); return r; };

/* ---------- tela ---------- */
function onlCopyBox(id, code, label) {
  return `<label class="onl__code"><span>${label}</span><textarea id="${id}" readonly rows="3" spellcheck="false">${esc(code)}</textarea></label>
    <button class="btn btn--primary" type="button" data-onl="copy:${id}">Copiar código</button>`;
}
function renderOnline() {
  const box = document.getElementById('onlBody'); if (!box) return;
  const err = ONL.err ? `<p class="onl__err" role="alert">${esc(ONL.err)}</p>` : '';
  const xi = typeof lineupStrength === 'function' ? Math.round(lineupStrength(S).ovr) : null;
  let html = '';
  if (ONL.step === 'idle') {
    html = `<div class="car__grid">
      <article class="car__card onl__card"><p class="eyebrow">Você joga com o Cruzeiro</p><h3>Criar sala</h3>
        <p class="trn__dek">O Cruzeiro entra com a escalação e a tática do seu save${xi ? ` (força ${xi})` : ''}, com o elenco todo descansado. O jogo gera um código para você mandar ao seu amigo por WhatsApp ou e-mail.</p>
        <label class="onl__name"><span>Seu nome na sala</span><input id="onlNome" maxlength="24" value="${esc(onlName())}"></label>
        <button class="btn btn--primary" type="button" data-onl="create">Criar sala</button></article>
      <article class="car__card onl__card"><p class="eyebrow">Você joga com o rival</p><h3>Entrar numa sala</h3>
        <p class="trn__dek">Cole o código que o seu amigo mandou. Você escolhe o clube adversário e joga com ele contra o Cruzeiro do seu amigo.</p>
        <label class="onl__code"><span>Código da sala</span><textarea id="onlJoinCode" rows="3" spellcheck="false" placeholder="PC1…"></textarea></label>
        <button class="btn btn--primary" type="button" data-onl="join">Entrar</button></article>
    </div>
    <p class="onl__fine">A conexão é direta entre os dois navegadores, sem servidor do jogo no meio. Um serviço público do Google só ajuda os dois a se encontrarem. O amigo precisa do Prancheta Celeste aberto no navegador dele: o arquivo index.html da pasta dist funciona sozinho. O amistoso não conta na temporada de ninguém.</p>
    ${arSoloHtml()}`;
  } else if (ONL.step === 'busy') {
    html = '<p class="onl__wait" role="status">Preparando a conexão…</p>';
  } else if (ONL.step === 'host-code') {
    html = `<div class="onl__steps"><article class="car__card"><p class="eyebrow">Passo 1 de 2</p><h3>Mande o código da sala</h3>
        ${onlCopyBox('onlHostCode', ONL.code, 'Código da sala')}</article>
      <article class="car__card"><p class="eyebrow">Passo 2 de 2</p><h3>Cole a resposta</h3>
        <p class="trn__dek">O seu amigo cola o código no jogo dele, e o jogo dele gera um código de resposta. Cole a resposta aqui.</p>
        <label class="onl__code"><span>Código de resposta</span><textarea id="onlAnswer" rows="3" spellcheck="false" placeholder="PC1…"></textarea></label>
        <button class="btn btn--primary" type="button" data-onl="accept">Conectar</button></article></div>
      <button class="btn btn--ghost" type="button" data-onl="leave">Cancelar</button>`;
  } else if (ONL.step === 'guest-code') {
    html = `<article class="car__card"><p class="eyebrow">Quase lá</p><h3>Devolva este código</h3>
      <p class="trn__dek">Mande este código de resposta para ${esc(ONL.peer)}. Assim que ele colar, a sala abre aqui sozinha.</p>
      ${onlCopyBox('onlGuestCode', ONL.code, 'Código de resposta')}
      <p class="onl__wait" role="status">Esperando ${esc(ONL.peer)} conectar…</p></article>
      <button class="btn btn--ghost" type="button" data-onl="leave">Cancelar</button>`;
  } else if (ONL.step === 'connecting') {
    html = `<p class="onl__wait" role="status">Conectando com ${esc(ONL.peer)}…</p><button class="btn btn--ghost" type="button" data-onl="leave">Cancelar</button>`;
  } else if (ONL.step === 'lobby') {
    const rn = ONL.rival && CLUBS[ONL.rival] ? CLUBS[ONL.rival].nome : null;
    const playing = typeof AR !== 'undefined' && AR.open;
    if (ONL.role === 'host') {
      html = `<article class="car__card onl__lobby"><p class="eyebrow">Sala aberta · você é o Cruzeiro</p>
        <h3>Cruzeiro × ${rn && ONL.picked ? esc(rn) : '?'}</h3>
        <p class="trn__dek">${ONL.picked ? `${esc(ONL.peer)} vem com o <b>${esc(rn)}</b>.` : `Esperando ${esc(ONL.peer)} escolher o clube…`} O Cruzeiro entra com a sua escalação atual${xi ? ` (força ${xi})` : ''}. Para mudar, ajuste em <a href="#escalacao">Escalação</a> antes de começar.</p>
        ${arDurHtml('onlDur')}
        <div class="onl__acts"><button class="btn btn--primary" type="button" data-onl="start" ${ONL.picked && !playing ? '' : 'disabled'}>${playing ? 'Partida em andamento' : 'Começar a partida'}</button>
        <button class="btn btn--ghost" type="button" data-onl="leave">Sair da sala</button></div></article>`;
    } else {
      const opts = ONL.clubs.map(([id, nm]) => `<option value="${id}" ${id === ONL.rival ? 'selected' : ''}>${esc(nm)}</option>`).join('');
      html = `<article class="car__card onl__lobby"><p class="eyebrow">Sala de ${esc(ONL.peer)} · ele é o Cruzeiro</p>
        <h3>Escolha o seu time</h3>
        <div class="trn__form"><label><span>Clube</span><select id="onlRival">${opts || '<option>Carregando…</option>'}</select></label></div>
        <p class="trn__dek">${playing ? '' : ONL.picked ? `<b>Escolha enviada.</b> Esperando ${esc(ONL.peer)} começar a partida.` : ''}</p>
        <div class="onl__acts"><button class="btn btn--primary" type="button" data-onl="pick" ${playing ? 'disabled' : ''}>${ONL.picked ? 'Atualizar escolha' : 'Estou pronto'}</button>
        <button class="btn btn--ghost" type="button" data-onl="leave">Sair da sala</button></div></article>`;
    }
  }
  box.innerHTML = err + html;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-onl]'); if (!b) return;
  const [act, arg] = b.dataset.onl.split(':');
  if (act === 'create') { const n = document.getElementById('onlNome'); if (n && n.value.trim()) { try { localStorage.setItem(ONL_NAME_KEY, n.value.trim().slice(0, 24)); } catch (err) { /* sem armazenamento */ } } onlCreate(); }
  else if (act === 'join') { const c = document.getElementById('onlJoinCode').value; if (!c.trim()) return toast('Cole o código da sala.'); onlJoin(c); }
  else if (act === 'accept') { const c = document.getElementById('onlAnswer').value; if (!c.trim()) return toast('Cole o código de resposta.'); ONL.err = ''; onlHostAccept(c); }
  else if (act === 'copy') {
    const t = document.getElementById(arg); if (!t) return;
    try { await navigator.clipboard.writeText(t.value); toast('Código copiado.'); } catch (err) { t.select(); document.execCommand && document.execCommand('copy'); toast('Código selecionado. Copie com Cmd+C.'); }
  } else if (act === 'pick') {
    const sel = document.getElementById('onlRival'); ONL.rival = sel ? sel.value : ONL.rival;
    ONL.picked = onlSend({ type: 'pick', rival: ONL.rival, plan: ONL.plan.R }); renderOnline();
  } else if (act === 'start') { const d = document.getElementById('onlDur'); arStartHost(d ? +d.value : 3); }
  else if (act === 'replan') onlAskReplan();
  else if (act === 'leave') { onlSend({ type: 'bye' }); onlReset(); renderOnline(); }
});
document.addEventListener('change', (e) => { if (e.target && e.target.id === 'onlRival') ONL.rival = e.target.value; });
window.addEventListener('pagehide', () => { try { onlSend({ type: 'bye' }); } catch (e) { /* fechando */ } });

/* ---------- plano de jogo com a bola rolando ---------- */
function onlPlanHtml(plan, dis, ctx) {
  const row = (key, lbl, tbl) => `<div class="onl__prow"><span class="mcc__lbl">${lbl}</span><div class="mcc__seg onl__seg" role="group" aria-label="${lbl}">${Object.entries(tbl).map(([k, t]) => `<button type="button" data-onlplan="${ctx}:${key}:${k}" aria-pressed="${plan[key] === k}" title="${esc(t.dek)}" ${dis ? 'disabled' : ''}>${esc(t.nome)}</button>`).join('')}</div></div>`;
  return `<div class="onl__plan">${row('pass', 'Passes', ONL_PASS)}${row('mark', 'Marcação', ONL_MARK)}<p class="onl__pdek">${esc(ONL_PASS[plan.pass].dek)} ${esc(ONL_MARK[plan.mark].dek)}</p></div>`;
}
const onlSide = () => (live && live.sim.online === 'host' ? 'C' : 'R');
const onlWait = (side) => Math.max(0, ONL.lastChg[side] + ONL_CHG_GAP - live.tick);
const onlBarKey = () => { const sd = onlSide(); return [ONL.chg[sd], onlWait(sd), onlPlanTxt(ONL.plan.C), onlPlanTxt(ONL.plan.R), !!live.htOpen, ONL.pend, live.done].join('|'); };
function onlBar() {
  let el = document.getElementById('onlBar');
  if (!el) { const c = document.getElementById('mcControls'); if (!c) return; el = document.createElement('section'); el.id = 'onlBar'; el.className = 'onl__bar'; el.setAttribute('aria-label', 'Plano de jogo'); c.insertAdjacentElement('afterend', el); }
  if (!onlFriendly() || live.done) { el.hidden = true; return; }
  const side = onlSide(), other = side === 'C' ? 'R' : 'C';
  const cur = ONL.plan[side]; const d = ONL.draft || (ONL.draft = { ...cur });
  const left = ONL_CHG_MAX - ONL.chg[side], wait = onlWait(side);
  const changed = d.pass !== cur.pass || d.mark !== cur.mark;
  const oname = side === 'C' ? club(live.sim.oppId).nome : 'Cruzeiro';
  const note = ONL.pend ? 'Instrução a caminho do campo…' : live.htOpen ? 'No intervalo, o plano se acerta no vestiário.' : left <= 0 ? 'As 3 mudanças já foram usadas.' : wait > 0 ? `${left} de ${ONL_CHG_MAX} mudanças · a próxima em ${wait} min` : `${left} de ${ONL_CHG_MAX} mudanças`;
  const ok = changed && left > 0 && !wait && !live.htOpen && !ONL.pend;
  el.hidden = false; el.dataset.key = onlBarKey();
  el.innerHTML = `<header class="onl__bhead"><b>Plano de jogo</b><span>${esc(oname)} joga com ${esc(onlPlanTxt(ONL.plan[other]))}</span></header>
    ${onlPlanHtml(d, live.htOpen || ONL.pend || left <= 0, 'bar')}
    <div class="onl__bacts"><small>${esc(note)}</small><button class="btn btn--primary" type="button" data-onl="replan" ${ok ? '' : 'disabled'}>Passar a instrução</button></div>`;
}
function onlBarTick() { const el = document.getElementById('onlBar'); if (el && !el.hidden && el.dataset.key !== onlBarKey()) onlBar(); }
// só o anfitrião refaz a partida; o convidado recebe o jogo novo
function onlReplan(side, plan) {
  if (!onlFriendly() || live.done || live.sim.online !== 'host' || live.htOpen) return false;
  const T = Math.max(0, live.tick); plan = onlPlanOk(plan);
  if (ONL.chg[side] >= ONL_CHG_MAX || T - ONL.lastChg[side] < ONL_CHG_GAP) return false;
  const sim = live.sim; ONL.plan[side] = plan; ONL.chg[side]++; ONL.lastChg[side] = T;
  const nome = side === 'C' ? 'Cruzeiro' : club(sim.oppId).nome;
  const ev = { t: T, min: clockFor(sim, T), type: 'info', user: true, plan: side, text: `Muda o ${nome}: agora é ${onlPlanTxt(plan)}.` };
  const R = resumeFrom(sim, T); R.ev.push(ev); R.oppMod = onlMods();
  R.subIn = R.ev.filter((e) => e.inId).map((e) => e.inId);
  const tac = live.tac || { estilo: S.estilo, pressao: S.pressao };
  const ns = simulateMatch({ ...S, lineup: lineupAt(sim, T), estilo: tac.estilo, pressao: tac.pressao }, sim.fx, R);
  Object.assign(ns, { nx: sim.nx, lineup: sim.lineup.slice(), formation: sim.formation, pkPatched: sim.pkPatched, label: sim.label });
  live.sim = ns; addFeed(ev);
  if (side === 'C') ONL.draft = null;
  onlSend({ type: 'sim3', ...onlPayload(ns), T });
  onlBar(); return true;
}
function onlAskReplan() {
  if (!onlFriendly() || !ONL.draft) return;
  if (onlSide() === 'C') { if (!onlReplan('C', ONL.draft)) toast('Ainda não dá para mudar o plano.'); return; }
  if (onlSend({ type: 'plan', plan: ONL.draft })) { ONL.pend = true; onlBar(); } else toast('A conexão caiu.');
}
function onlGuestSim3(m) {
  if (!live || live.done) return;
  const T = m.T; const sim = onlPrepare(m);
  if (live.tick >= T) sim.events.filter((e) => e.t === T && e.user && e.min !== 'INT').forEach(addFeed); // o resto chega no relógio
  live.sim = sim; ONL.pend = false; ONL.draft = null; onlBar();
}
// o relógio do anfitrião manda: o convidado nunca passa à frente e, se ficar para trás, acelera
const _onlStep = stepLive;
stepLive = function () {
  if (!onlFriendly() || !live || live.done) return _onlStep();
  if (live.sim.online === 'host') { const r = _onlStep(); onlSend({ type: 'tk', t: live.tick }); onlBarTick(); return r; }
  if (onlIsOn() && live.tick >= ONL.hostTick) { clearTimeout(live.timer); live.timer = setTimeout(stepLive, 150); return; }
  live.fast = onlIsOn() && ONL.hostTick - live.tick > 2;
  const r = _onlStep(); onlBarTick(); return r;
};
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-onlplan]'); if (!b || b.disabled) return;
  const [ctx, key, val] = b.dataset.onlplan.split(':');
  if (ctx === 'ht') { if (live && live.htOpen && !onlHT.sent) { onlHT.plan[key] = val; onlGuestHTRender(); } }
  else if (ctx === 'hth') { ONL.plan.C[key] = val; const box = document.getElementById('onlHthPlan'); if (box) box.innerHTML = onlPlanHtml(ONL.plan.C, false, 'hth'); }
  else if (ctx === 'lobby') { ONL.plan[ONL.role === 'host' ? 'C' : 'R'][key] = val; renderOnline(); }
  else if (ctx === 'bar' && ONL.draft) { ONL.draft[key] = val; onlBar(); }
});

const _onlRenderAll = renderAll;
renderAll = function () { _onlRenderAll(); try { const b = document.getElementById('onlBody'); if (b && !b.innerHTML) renderOnline(); } catch (e) { console.error('online', e); } };
