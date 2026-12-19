/* Prancheta Celeste — som da transmissão.
   Só áudios de verdade da pasta sons/: a torcida cantando (torcida.mp3, em loop do início ao fim do jogo),
   o hino nos gols do Cruzeiro (hino.mp3, um trecho curto) e narrações suas, se houver (gol1.mp3 ... gol8.mp3).
   O único som gerado na hora é o do chute na bola. Nada de apito, ruído ou vozes sintéticas.
   O som só começa depois de um clique (regra dos navegadores) e pode ser desligado. */
const SFX = (() => {
  const KEY = 'prancheta-celeste-som', KEY_N = 'prancheta-celeste-narracao';
  let ctx = null, master = null, hit = null, crowd = null;
  let on = localStorage.getItem(KEY) !== '0', narrOn = localStorage.getItem(KEY_N) !== '0';
  const CLIPS = { gol: [], hino: null, torcida: null }; let clipsP = null, clipNow = null, music = null;
  // um canal por tipo de som, cada um com o seu volume (0 a 1, salvo no navegador)
  const KEY_V = 'prancheta-celeste-volume', VOL0 = { torcida: 0.8, hino: 0.8, narr: 1, chute: 0.7 };
  let vol = { ...VOL0 }; try { vol = { ...VOL0, ...JSON.parse(localStorage.getItem(KEY_V) || '{}') }; } catch (e) { /* volume padrão */ }
  const bus = {};
  const curve = (v) => v * v; // o ouvido percebe volume em escala logarítmica: o quadrado deixa o controle uniforme

  function ensure() {
    if (!on) return false;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    if (!ctx) {
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 2.5; comp.attack.value = 0.01; comp.release.value = 0.25;
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(ctx.destination);
      Object.keys(VOL0).forEach((k) => { bus[k] = ctx.createGain(); bus[k].gain.value = curve(vol[k]); bus[k].connect(master); });
      // estalo curto para o contato do pé com a bola (40 ms, decaindo)
      const n = Math.round(ctx.sampleRate * 0.04); hit = ctx.createBuffer(1, n, ctx.sampleRate); const d = hit.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.18));
      setTimeout(loadClips, 30);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  const now = () => ctx.currentTime;

  /* ---------- áudios da pasta sons/ ---------- */
  async function decode(path) {
    try { const r = await fetch(path); if (!r.ok) return null; return await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { return null; }
  }
  function loadClips() {
    if (!ctx) return Promise.resolve();
    if (!clipsP) clipsP = (async () => {
      CLIPS.torcida = await decode('sons/torcida.mp3');
      CLIPS.hino = await decode('sons/hino.mp3');
      for (let i = 1; i <= 8; i++) for (const ext of ['mp3', 'm4a', 'ogg', 'wav']) {
        const b = await decode(`sons/gol${i}.${ext}`); if (b) { CLIPS.gol.push(b); break; }
      }
      CLIPS.ready = true;
    })();
    return clipsP;
  }

  /* ---------- torcida: a gravação em loop, com emendas cruzadas ---------- */
  const XF = 2;
  function crowdStart(home) {
    if (!ensure() || crowd) return;
    const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(bus.torcida);
    const base = home ? 0.55 : 0.4;
    out.gain.exponentialRampToValueAtTime(base, now() + 1.8);
    let input = out;
    if (!home) { // fora de casa a festa celeste vem do setor visitante: mais distante
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600; lp.connect(out); input = lp;
    }
    crowd = { out, input, base, home, nodes: [], bedT: null, bed: false };
    const c = crowd;
    const go = () => { if (crowd === c && CLIPS.torcida && !c.bed) { c.bed = true; bedStep(c, now() + 0.05, Math.random() * CLIPS.torcida.duration * 0.6, true); } };
    if (CLIPS.torcida) go(); else loadClips().then(go);
  }
  function bedStep(c, t0, offset, first) {
    if (crowd !== c || !ctx) return;
    const buf = CLIPS.torcida; const len = buf.duration - offset;
    const s = ctx.createBufferSource(); s.buffer = buf; const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(1, t0 + (first ? 2.5 : XF));
    g.gain.setValueAtTime(1, t0 + len - XF); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    s.connect(g); g.connect(c.input); s.start(t0, offset); s.stop(t0 + len + 0.05);
    c.nodes = c.nodes.filter((x) => x.end > now()).concat({ s, end: t0 + len });
    const next = t0 + len - XF; // a próxima volta entra antes desta acabar
    c.bedT = setTimeout(() => bedStep(c, next, Math.random() * 3, false), Math.max(0, (next - now() - 1) * 1000));
  }
  // a torcida cresce nos lances de perigo e no gol, e murcha no gol do adversário
  function crowdLevel(mult, secs = 0.8) {
    if (!crowd || !ctx) return;
    const t = now(); const g = crowd.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t);
    g.exponentialRampToValueAtTime(Math.max(0.0001, Math.min(1.5, crowd.base * mult)), t + 0.3);
    g.exponentialRampToValueAtTime(crowd.base, t + 0.3 + secs);
  }
  function crowdStop(fade = 1.5) {
    musicStop(Math.max(fade, 3));
    if (!crowd || !ctx) return; const c = crowd; crowd = null;
    clearTimeout(c.bedT);
    const t = now(); c.out.gain.cancelScheduledValues(t); c.out.gain.setValueAtTime(Math.max(0.0001, c.out.gain.value), t); c.out.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    c.nodes.forEach((n) => { try { n.s.stop(t + fade + 0.1); } catch (e) { /* já parado */ } });
  }

  /* ---------- chute: estalo do couro + o "tum" da bola ---------- */
  function kick(power = 0.6) {
    if (!ensure()) return;
    const t0 = now(); const p = Math.min(1.6, Math.max(0.15, power));
    const s = ctx.createBufferSource(); s.buffer = hit; s.playbackRate.value = 0.85 + Math.random() * 0.3;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500 + Math.random() * 500; bp.Q.value = 0.9;
    const gs = ctx.createGain(); gs.gain.value = 0.55 * p; s.connect(bp); bp.connect(gs); gs.connect(bus.chute); s.start(t0);
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(240, t0); o.frequency.exponentialRampToValueAtTime(85, t0 + 0.07);
    const go = ctx.createGain(); go.gain.setValueAtTime(0.0001, t0); go.gain.exponentialRampToValueAtTime(0.5 * p, t0 + 0.004); go.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    o.connect(go); go.connect(bus.chute); o.start(t0); o.stop(t0 + 0.13);
  }
  const save = () => kick(0.8);
  const ooh = (big = 1) => crowdLevel(1 + 0.6 * big, 1.4);
  function goal(loud = true) {
    if (!ensure()) return;
    if (loud) crowdLevel(2.6, 7); else crowdLevel(0.4, 5);
  }

  /* ---------- narração (seus áudios) e hino ---------- */
  function clip(kind = 'gol') {
    if (!on || !narrOn || !ensure()) return 0;
    const list = CLIPS[kind]; if (!list || !list.length) return 0;
    if (clipNow) { try { clipNow.stop(); } catch (e) { /* já acabou */ } }
    const s = ctx.createBufferSource(); s.buffer = list[Math.floor(Math.random() * list.length)];
    s.connect(bus.narr); s.start(now() + 0.15); clipNow = s;
    return s.buffer.duration;
  }
  // hino do Cruzeiro: só um trecho (dur segundos), entrando e saindo suave
  function anthem({ delay = 0.2, dur = 10 } = {}) {
    if (!on || !ensure()) return 0;
    const buf = CLIPS.hino; if (!buf) return 0;
    musicStop(0.4);
    const len = Math.min(dur, buf.duration); const fadeOut = Math.min(2, len / 3);
    const t0 = now() + delay; const s = ctx.createBufferSource(); s.buffer = buf;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.8, t0 + 0.6);
    g.gain.setValueAtTime(0.8, t0 + len - fadeOut); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    s.connect(g); g.connect(bus.hino); s.start(t0); s.stop(t0 + len + 0.05);
    music = { s, g }; s.onended = () => { if (music && music.s === s) music = null; };
    if (crowd) { const cg = crowd.out.gain; const t = now(); cg.cancelScheduledValues(t); cg.setValueAtTime(Math.max(0.0001, cg.value), t); cg.exponentialRampToValueAtTime(crowd.base * 0.7, t + 0.6); cg.setValueAtTime(crowd.base * 0.7, t + len); cg.exponentialRampToValueAtTime(crowd.base, t + len + 1.5); }
    return len;
  }
  function musicStop(fade = 1) {
    if (!music || !ctx) return; const m = music; music = null; const t = now();
    try { m.g.gain.cancelScheduledValues(t); m.g.gain.setValueAtTime(Math.max(0.0001, m.g.gain.value), t); m.g.gain.exponentialRampToValueAtTime(0.0001, t + fade); m.s.stop(t + fade + 0.05); } catch (e) { /* já parou */ }
  }

  function set(v) { on = v; localStorage.setItem(KEY, v ? '1' : '0'); if (!v) { crowdStop(0.3); musicStop(0.3); } }
  function setVol(k, v) {
    if (!(k in VOL0)) return; vol[k] = Math.max(0, Math.min(1, +v || 0));
    try { localStorage.setItem(KEY_V, JSON.stringify(vol)); } catch (e) { /* sem espaço: vale só nesta sessão */ }
    if (ctx && bus[k]) { const t = now(); bus[k].gain.cancelScheduledValues(t); bus[k].gain.setTargetAtTime(curve(vol[k]), t, 0.04); }
  }
  function setNarr(v) { narrOn = v; localStorage.setItem(KEY_N, v ? '1' : '0'); }
  const none = () => {}; // sons sintéticos antigos (apito, rede, cantos, voz) foram retirados
  return {
    kick, save, ooh, goal, setVol, vol: (k) => vol[k], volDefaults: () => ({ ...VOL0 }), crowdStart, crowdStop, crowdLevel, clip, anthem, musicStop, loadClips, set, setNarr,
    whistle: none, net: none, chant: none, shout: none, say: none, hush: none,
    enabled: () => on, narrEnabled: () => narrOn, hasVoice: () => false,
    clipCount: () => CLIPS.gol.length, clipsReady: () => !!CLIPS.ready, hasAnthem: () => !!CLIPS.hino, hasCrowdRec: () => !!CLIPS.torcida,
    crowdInfo: () => crowd && { bed: crowd.bed, home: crowd.home, nodes: crowd.nodes.length }, musicOn: () => !!music,
  };
})();
