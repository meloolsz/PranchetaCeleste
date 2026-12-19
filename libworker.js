/* Prancheta Celeste — cálculo da Libertadores fora da tela.
   Os 12 mil sorteios e os milhares de campeonatos simulados levavam cerca de meio segundo, e a
   tela travava nesse tempo. Agora o cálculo roda num Web Worker, em paralelo. O worker é montado
   com as mesmas funções do jogo (world.js e engine.js), copiadas como texto: não existe uma
   segunda versão da lógica para manter, e funciona também no arquivo único (dist).
   Se o navegador não tiver Worker, ou algo falhar, o cálculo volta para a tela, como antes.
   No modo de teste (?teste) o cálculo fica na tela, para o sorteio com semente se repetir. */
const LibWorker = (() => {
  let w = null, seq = 0, broken = false; const wait = new Map();
  const FNS = ['poisson', 'libR', 'libLambda', 'libGame', 'libTie', 'libPrelim', 'libDraw', 'libGroupTable', 'libGroupFixtures', 'libR16', 'libSeedPair', 'libRun', 'libMonteCarlo', 'libDrawStats', 'libGroupPass'];
  const ARROWS = ['shuffle', 'formNoise'];
  const DATA = () => ({ LIB_T, LIB_POTS, LIB_GROUPS, LIB_ROUND_ROBIN, LIB_PRE1, LIB_PRE2 });
  function source() {
    const fns = FNS.map((n) => { const f = window[n]; if (typeof f !== 'function') throw new Error(`falta ${n}`); return f.toString(); });
    const arrows = ARROWS.map((n) => `const ${n} = ${(n === 'shuffle' ? shuffle : formNoise).toString()};`);
    const data = Object.entries(DATA()).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`);
    return ['"use strict";', 'const rand = Math.random;', ...data, ...arrows, ...fns,
      `onmessage = (e) => {
        const { id, ctx, fixed, drawN, passN, mcN } = e.data;
        try {
          const draw = drawN ? libDrawStats(ctx, drawN) : null;
          if (draw) draw.top.forEach((t) => { Object.assign(t, libGroupPass([t.ids[0], 'CRU', t.ids[1], t.ids[2]], ctx, passN)); });
          postMessage({ id, ok: true, draw, data: libMonteCarlo(ctx, mcN, fixed) });
        } catch (err) { postMessage({ id, ok: false, err: String(err && err.message || err) }); }
      };`].join('\n');
  }
  function get() {
    if (w || broken) return w;
    try {
      if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || (typeof TESTE !== 'undefined' && TESTE)) throw new Error('sem worker');
      const url = URL.createObjectURL(new Blob([source()], { type: 'text/javascript' }));
      w = new Worker(url);
      w.onmessage = (e) => { const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); e.data.ok ? p.res(e.data) : p.rej(new Error(e.data.err)); };
      w.onerror = (e) => { e.preventDefault && e.preventDefault(); broken = true; wait.forEach((p) => p.rej(new Error('worker'))); wait.clear(); try { w.terminate(); } catch (_) { /* já parado */ } w = null; };
    } catch (e) { broken = true; w = null; }
    return w;
  }
  // devolve uma Promise, ou null se for preciso calcular na tela
  function run(job) {
    const wk = get(); if (!wk) return null;
    const id = ++seq;
    return new Promise((res, rej) => { wait.set(id, { res, rej }); wk.postMessage({ id, ...job }); });
  }
  return { run, available: () => !!get() };
})();
