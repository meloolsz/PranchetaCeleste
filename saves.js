/* Prancheta Celeste — saves.
   O jogo continua gravando sozinho a cada ação (chave KEY). Este módulo guarda cópias:
   uma automática a cada rodada jogada (as últimas 10) e antes de reiniciar, restaurar ou importar;
   três slots manuais; e exporta e importa o save em arquivo .json, para guardar fora do navegador. */
const SAVE_AUTO = 'prancheta-celeste-auto', AUTO_MAX = 10, SLOTS = 3;
const slotKey = (n) => `prancheta-celeste-slot-${n}`;
let autoTop = null; // rodada da cópia automática mais recente, para não ler o armazenamento a cada gravação

const stateStr = () => JSON.stringify({ ...S, sel: null, selP: null });
const roundKey = (st) => `${st.yr || 2027}-${st.round || 0}`;
function saveMeta(st) {
  const t = st.table || {};
  const rows = Object.entries(t).map(([id, r]) => ({ id, ...r }))
    .sort((a, b) => b.pts - a.pts || b.v - a.v || (b.gp - b.gc) - (a.gp - a.gc) || b.gp - a.gp);
  const me = t[CRU] || {};
  return {
    yr: st.yr || 2027, div: st.divs && st.divs.B && st.divs.B.includes(CRU) ? 'B' : 'A',
    round: st.round || 0, pos: rows.findIndex((r) => r.id === CRU) + 1, pts: me.pts || 0,
  };
}
function metaText(m) {
  if (!m) return '';
  const r = m.round === 0 ? 'antes da 1ª rodada' : `${m.round} ${m.round === 1 ? 'rodada jogada' : 'rodadas jogadas'}`;
  return `${m.yr} · Série ${m.div} · ${r}${m.round ? ` · ${m.pos}º lugar, ${m.pts} pts` : ''}`;
}
const when = (at) => new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
function validState(st) {
  return !!(st && [2, 3].includes(st.v) && FORMATIONS[st.formation] && Array.isArray(st.squad) && st.table && typeof st.round === 'number');
}
function parseSave(str) { try { const o = JSON.parse(str); const st = o && o.state ? o.state : o; return validState(st) ? st : null; } catch (e) { return null; } }

/* ---------- cópias automáticas ---------- */
function readAuto() { try { const l = JSON.parse(PCDB.get(SAVE_AUTO) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function writeList(key, list) {
  // se o armazenamento encher, descarta as cópias mais antigas até caber
  for (;;) {
    if (PCDB.set(key, JSON.stringify(list))) return true; if (list.length <= 1) return false; list = list.slice(0, -1);
  }
}
function trimAuto() { const l = readAuto(); if (l.length <= 1) return false; return PCDB.set(SAVE_AUTO, JSON.stringify(l.slice(0, 1))); }
function autoSnap(why) {
  if (typeof S === 'undefined' || !S) return;
  const data = stateStr(); const k = roundKey(S);
  const list = readAuto().filter((x) => !(x.k === k && x.why === why)); // uma por rodada e motivo
  list.unshift({ at: Date.now(), why, k, meta: saveMeta(S), data });
  writeList(SAVE_AUTO, list.slice(0, AUTO_MAX));
  autoTop = k;
}
// chamada depois de cada gravação: tira a cópia quando uma rodada nova foi jogada
function savesTick() {
  if (autoTop === null) { const l = readAuto(); autoTop = l[0] ? l[0].k : ''; }
  if (roundKey(S) !== autoTop) autoSnap('Automática');
}

/* ---------- slots ---------- */
function slotRead(n) { try { const o = JSON.parse(PCDB.get(slotKey(n)) || 'null'); return o && o.data ? o : null; } catch (e) { return null; } }
function slotWrite(n) {
  try { return PCDB.set(slotKey(n), JSON.stringify({ at: Date.now(), meta: saveMeta(S), data: stateStr() })); }
  catch (e) { return false; }
}
// cópias que fiz durante os testes (pc-backup-*): só para restaurar
function oldBackups() {
  const out = [];
  for (const k of PCDB.keys()) {
    if (!/^pc-backup/.test(k)) continue;
    const st = parseSave(PCDB.get(k)); if (st) out.push({ k, meta: saveMeta(st) });
  }
  return out.sort((a, b) => (b.meta.yr - a.meta.yr) || (b.meta.round - a.meta.round));
}

/* ---------- carregar, exportar, importar ---------- */
function restoreData(data, why) {
  const st = parseSave(data);
  if (!st) { toast('Esse save não pôde ser lido.'); return; }
  if (typeof live !== 'undefined' && live && !live.done) { toast('Termine a partida antes de carregar outro save.'); return; }
  autoSnap(why || 'Antes de carregar'); // o jogo atual vira uma cópia: dá para voltar
  if (!PCDB.set(KEY, JSON.stringify(st))) { toast('Não há espaço no navegador para carregar esse save.'); return; }
  PCDB.flush().then(() => location.reload()); // grava no banco antes de recarregar
}
function exportSave() {
  const st = { ...S, sel: null, selP: null }; const m = saveMeta(st);
  const blob = new Blob([JSON.stringify({ app: 'prancheta-celeste', formato: 1, exportadoEm: new Date().toISOString(), meta: m, state: st })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `prancheta-celeste-${m.yr}-serie-${m.div.toLowerCase()}-rodada-${String(m.round).padStart(2, '0')}.json`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('Save exportado. Guarde o arquivo num lugar seguro.');
}
function importSave(file) {
  if (!file) return;
  const rd = new FileReader();
  rd.onload = () => {
    const st = parseSave(String(rd.result));
    if (!st) { toast('Esse arquivo não é um save do Prancheta Celeste.'); return; }
    confirmBox(`Carregar o save de ${metaText(saveMeta(st))}?`, 'O jogo atual vira uma cópia automática antes da troca, então dá para voltar depois.', 'Carregar save', () => restoreData(JSON.stringify(st), 'Antes de importar'));
  };
  rd.onerror = () => toast('Não foi possível ler o arquivo.');
  rd.readAsText(file);
}

/* ---------- tela ---------- */
function savesDlg() {
  let d = document.getElementById('savesDlg');
  if (!d) {
    d = document.createElement('dialog'); d.className = 'dlg dlg--saves'; d.id = 'savesDlg'; d.setAttribute('aria-labelledby', 'savesTitle');
    d.innerHTML = '<div class="dlg__in"><button class="dlg__x" data-close="savesDlg" aria-label="Fechar">×</button><div id="savesBody"></div>'
      + '<input type="file" id="savesFile" accept=".json,application/json" hidden></div>';
    document.body.appendChild(d);
    d.querySelector('#savesFile').addEventListener('change', (e) => { importSave(e.target.files[0]); e.target.value = ''; });
  }
  return d;
}
function renderSaves() {
  const autos = readAuto(); const olds = oldBackups();
  const slots = Array.from({ length: SLOTS }, (_, i) => {
    const n = i + 1; const s = slotRead(n);
    return `<li class="sv__slot${s ? '' : ' is-empty'}">
      <span class="sv__n">Slot ${n}</span>
      <div class="sv__meta">${s ? `<b>${esc(metaText(s.meta))}</b><small>Salvo em ${when(s.at)}</small>` : '<b>Vazio</b><small>Guarde aqui o jogo atual</small>'}</div>
      <div class="sv__acts">
        <button type="button" class="btn btn--ghost" data-sv="slot-save:${n}">Salvar aqui</button>
        ${s ? `<button type="button" class="btn btn--ghost" data-sv="slot-load:${n}">Carregar</button><button type="button" class="sv__del" data-sv="slot-del:${n}" aria-label="Apagar o slot ${n}">Apagar</button>` : ''}
      </div></li>`;
  }).join('');
  const autoList = autos.length ? autos.map((a, i) => `<li><div class="sv__meta"><b>${esc(metaText(a.meta))}</b><small>${esc(a.why)} · ${when(a.at)}</small></div><button type="button" class="btn btn--ghost" data-sv="auto:${i}">Restaurar</button></li>`).join('')
    : '<li class="sv__none">A primeira cópia sai quando você jogar a próxima rodada.</li>';
  const oldList = olds.map((o) => `<li><div class="sv__meta"><b>${esc(metaText(o.meta))}</b><small>Cópia de segurança</small></div><button type="button" class="btn btn--ghost" data-sv="old:${esc(o.k)}">Restaurar</button></li>`).join('');
  $('#savesBody').innerHTML = `
    <p class="eyebrow">Saves</p>
    <h2 id="savesTitle">Salvar e carregar</h2>
    <p class="sv__lede">O jogo grava sozinho a cada ação neste navegador. Aqui você guarda cópias e leva o save para outro lugar.</p>
    <section class="sv__now" aria-label="Jogo atual">
      <div class="sv__meta"><span class="sv__k">Jogo atual</span><b>${esc(metaText(saveMeta(S)))}</b></div>
      <div class="sv__acts"><button type="button" class="btn btn--primary" data-sv="export" data-autofocus>Exportar arquivo</button><button type="button" class="btn btn--ghost" data-sv="import">Importar arquivo</button></div>
    </section>
    <h3>Slots</h3>
    <ul class="sv__slots">${slots}</ul>
    <h3>Cópias automáticas</h3>
    <p class="sv__hint">Uma a cada rodada jogada e antes de reiniciar ou carregar outro save. Ficam as ${AUTO_MAX} mais recentes.</p>
    <ul class="sv__list">${autoList}</ul>
    ${olds.length ? `<details class="sv__old"><summary>Cópias de segurança antigas (${olds.length})</summary><ul class="sv__list">${oldList}</ul></details>` : ''}`;
}
function openSaves() { savesDlg(); renderSaves(); openDlg('savesDlg'); }

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-act="saves"]')) return openSaves();
  const b = e.target.closest('[data-sv]'); if (!b) return;
  const [act, arg] = b.dataset.sv.split(/:(.*)/);
  if (act === 'export') return exportSave();
  if (act === 'import') return document.getElementById('savesFile').click();
  if (act === 'slot-save') {
    const go = () => { if (slotWrite(+arg)) toast(`Jogo salvo no slot ${arg}.`); else toast('Não há espaço no navegador. Exporte o save em arquivo.'); openSaves(); };
    const s = slotRead(+arg);
    return s ? confirmBox(`Substituir o slot ${arg}?`, `Ele guarda ${metaText(s.meta)}. Esse save será trocado pelo jogo atual.`, 'Substituir', go) : go();
  }
  if (act === 'slot-load') { const s = slotRead(+arg); if (!s) return; return confirmBox(`Carregar o slot ${arg}?`, `${metaText(s.meta)}. O jogo atual vira uma cópia automática antes da troca.`, 'Carregar', () => restoreData(s.data, 'Antes de carregar')); }
  if (act === 'slot-del') { const s = slotRead(+arg); if (!s) return; return confirmBox(`Apagar o slot ${arg}?`, `${metaText(s.meta)}. Não dá para desfazer.`, 'Apagar', () => { PCDB.del(slotKey(+arg)); toast(`Slot ${arg} apagado.`); openSaves(); }); }
  if (act === 'auto') { const a = readAuto()[+arg]; if (!a) return; return confirmBox('Restaurar esta cópia?', `${metaText(a.meta)}. O jogo atual vira uma cópia automática antes da troca.`, 'Restaurar', () => restoreData(a.data, 'Antes de restaurar')); }
  if (act === 'old') { const data = PCDB.get(arg); const st = parseSave(data); if (!st) return; return confirmBox('Restaurar esta cópia?', `${metaText(saveMeta(st))}. O jogo atual vira uma cópia automática antes da troca.`, 'Restaurar', () => restoreData(data, 'Antes de restaurar')); }
});
