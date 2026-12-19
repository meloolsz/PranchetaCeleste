/* Prancheta Celeste — armazenamento dos saves.
   O save principal, as cópias automáticas e os slots ficam no IndexedDB do navegador, que tem
   espaço de sobra (o localStorage para em uns 5 MB e as temporadas vão enchendo). O jogo continua
   lendo e gravando na hora, numa cópia em memória; a gravação no banco acontece logo em seguida.
   Segurança:
   - o save principal também fica espelhado no localStorage; na abertura vale o mais recente;
   - na primeira abertura, o que estava no localStorage é copiado e conferido antes de qualquer
     limpeza, e só saem de lá as cópias automáticas (o jogo as refaz a cada rodada);
   - backups antigos (pc-backup-*) e preferências continuam no localStorage, sem mudança;
   - se o IndexedDB não abrir, tudo funciona como antes, só com o localStorage;
   - no modo de teste (?teste) nada é gravado. */
const PCDB = (() => {
  const NAME = 'prancheta-celeste', ST = 'kv', MAIN = 'prancheta-celeste-2027-v2', AUTO = 'prancheta-celeste-auto';
  const own = (k) => k === MAIN || k === AUTO || /^prancheta-celeste-slot-/.test(k);
  const atKey = (k) => `${k}@at`;
  const block = typeof TESTE !== 'undefined' && TESTE;
  const cache = new Map(); const pend = new Map();
  let db = null, mode = 'ls', flushP = null, timer = 0;
  const LS = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } },
  };
  const openDb = () => new Promise((res, rej) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('bloqueado'));
  });
  const readAll = () => new Promise((res, rej) => {
    const out = new Map(); const rq = db.transaction(ST, 'readonly').objectStore(ST).openCursor();
    rq.onsuccess = () => { const c = rq.result; if (c) { out.set(c.key, c.value); c.continue(); } else res(out); };
    rq.onerror = () => rej(rq.error);
  });
  // uma transação com todas as gravações pendentes; null apaga
  const writeMany = (entries) => new Promise((res, rej) => {
    const t = db.transaction(ST, 'readwrite'); const s = t.objectStore(ST);
    entries.forEach(([k, v]) => (v == null ? s.delete(k) : s.put(v, k)));
    t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
  function flush() {
    clearTimeout(timer); timer = 0;
    if (mode !== 'idb' || block || !pend.size) return flushP || Promise.resolve();
    const entries = [...pend.entries()]; pend.clear();
    const prev = flushP || Promise.resolve();
    flushP = prev.then(() => writeMany(entries)).catch((e) => {
      // o banco falhou: o que não foi gravado volta para a fila e o save principal segue no espelho
      entries.forEach(([k, v]) => { if (!pend.has(k)) pend.set(k, v); });
      if (typeof console !== 'undefined') console.warn('IndexedDB', e);
    });
    return flushP;
  }
  const queue = (k, v) => { pend.set(k, v); if (!timer) timer = setTimeout(flush, 0); };

  const ready = (async () => {
    try {
      if (typeof indexedDB === 'undefined') throw new Error('sem IndexedDB');
      db = await Promise.race([openDb(), new Promise((_, rej) => setTimeout(() => rej(new Error('demorou')), 2500))]);
      const all = await readAll(); all.forEach((v, k) => cache.set(k, v));
      // save principal: vale o mais recente entre o banco e o espelho
      const lsMain = LS.get(MAIN), lsAt = +(LS.get(atKey(MAIN)) || 0), dbAt = +(cache.get(atKey(MAIN)) || 0);
      const copy = [];
      if (lsMain && (!cache.has(MAIN) || lsAt > dbAt)) { cache.set(MAIN, lsMain); cache.set(atKey(MAIN), String(lsAt || Date.now())); copy.push(MAIN, atKey(MAIN)); }
      // primeira abertura: traz as cópias automáticas e os slots
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && own(k) && k !== MAIN && !cache.has(k)) { cache.set(k, LS.get(k)); copy.push(k); }
      }
      mode = 'idb';
      if (copy.length && !block) {
        await writeMany(copy.map((k) => [k, cache.get(k)]));
        const back = await readAll(); // confere antes de limpar
        const ok = copy.every((k) => back.get(k) === cache.get(k));
        if (ok && copy.includes(AUTO)) LS.del(AUTO);
        if (!ok) throw new Error('cópia não conferiu');
      }
    } catch (e) {
      mode = 'ls'; cache.clear(); pend.clear();
      if (typeof console !== 'undefined') console.warn('Saves no localStorage:', e && e.message);
    }
    return mode;
  })();
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  }

  return {
    ready, flush,
    mode: () => mode,
    get(k) { if (mode === 'idb' && own(k)) { const v = cache.get(k); return v == null ? null : v; } return LS.get(k); },
    // devolve false só se não couber em lugar nenhum
    set(k, v) {
      if (mode === 'idb' && own(k)) {
        cache.set(k, v);
        if (k === MAIN) { const at = String(Date.now()); cache.set(atKey(k), at); if (!block) { queue(atKey(k), at); if (LS.set(k, v)) LS.set(atKey(k), at); } }
        if (!block) queue(k, v);
        return true;
      }
      if (block && /^prancheta/.test(k)) return true;
      try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
    },
    del(k) { if (mode === 'idb' && own(k)) { cache.delete(k); if (!block) queue(k, null); } if (!block) LS.del(k); },
    keys() { const s = new Set(mode === 'idb' ? [...cache.keys()].filter((k) => !k.endsWith('@at')) : []); try { for (let i = 0; i < localStorage.length; i++) s.add(localStorage.key(i)); } catch (e) { /* sem armazenamento */ } return [...s]; },
  };
})();
