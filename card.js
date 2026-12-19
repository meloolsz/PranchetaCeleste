/* Prancheta Celeste — card do resultado.
   Uma imagem 1080 x 1350 (formato retrato das redes) com placar, escudos, autores dos gols, craque
   do jogo e a competição. Os dados ficam guardados na crônica (n.card), então o card de qualquer
   jogo da temporada pode ser refeito na página da matéria. */

function resultCardData(sim) {
  const byS = (type, key) => { const m = new Map(); sim.events.filter((e) => e.type === type && e[key] && PLAYER[e[key]]).forEach((e) => { const k = e[key]; m.set(k, (m.get(k) || []).concat(String(e.min).replace("'", ''))); }); return [...m].map(([pid, mins]) => [PLAYER[pid].nome, mins.join(', ')]); };
  const gc = byS('golC', 'pid'), go = byS('golO', 'op');
  const cq = typeof matchCraque === 'function' ? matchCraque(sim) : null;
  const date = sim.fx && sim.fx.date ? new Date(sim.fx.date) : (sim.nx && sim.nx.date) || (sim.comp === 'br' ? roundDate(sim.round) : null);
  const comp = sim.comp === 'br' ? `${typeof leagueName === 'function' ? leagueName() : 'Brasileirão'} ${S.yr} · ${sim.round + 1}ª rodada` : (sim.nx && sim.nx.label) || sim.label || 'Copa';
  return {
    h: sim.h, a: sim.a, hg: sim.hg, ag: sim.ag, home: sim.home, comp, venue: sim.venue || '',
    date: date ? date.getTime() : null, pens: sim.pens ? { c: sim.pens.c, o: sim.pens.o } : null,
    sh: sim.home ? gc : go, sa: sim.home ? go : gc,
    cq: cq ? { pid: cq.pid, club: cq.club, nota: cq.nota } : null,
    res: sim.gc > sim.go || (sim.pens && sim.pens.win) ? 'v' : sim.gc === sim.go && !sim.pens ? 'e' : 'd',
  };
}

const CARD_W = 1080, CARD_H = 1350;
const imgCache = {};
function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (!imgCache[src]) imgCache[src] = new Promise((ok) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; setTimeout(() => ok(null), 6000); });
  return imgCache[src];
}
function fitText(g, text, max, size, weight, family) {
  let s = size; g.font = `${weight} ${s}px ${family}`;
  while (g.measureText(text).width > max && s > 18) { s -= 2; g.font = `${weight} ${s}px ${family}`; }
  return s;
}
function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
async function drawResultCard(d) {
  try { await Promise.all(['900 120px "Big Shoulders Display"', '800 40px "Big Shoulders Display"', '600 30px Archivo', '700 30px Archivo', '600 34px "Source Serif 4"'].map((f) => document.fonts.load(f))); } catch (e) { /* usa a fonte reserva */ }
  const DISP = '"Big Shoulders Display", "Arial Narrow", sans-serif', UI = 'Archivo, Arial, sans-serif', SERIF = '"Source Serif 4", Georgia, serif';
  const cv = document.createElement('canvas'); cv.width = CARD_W; cv.height = CARD_H; const g = cv.getContext('2d');
  // fundo: azul celeste da noite de jogo, com faixas diagonais e o Cruzeiro do Sul ao fundo
  const bg = g.createLinearGradient(0, 0, CARD_W, CARD_H); bg.addColorStop(0, '#13307F'); bg.addColorStop(0.55, '#0E1F57'); bg.addColorStop(1, '#070F2E');
  g.fillStyle = bg; g.fillRect(0, 0, CARD_W, CARD_H);
  g.save(); g.globalAlpha = 0.05; g.fillStyle = '#fff'; for (let x = -CARD_H; x < CARD_W; x += 150) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 75, 0); g.lineTo(x + 75 + CARD_H, CARD_H); g.lineTo(x + CARD_H, CARD_H); g.fill(); } g.restore();
  g.save(); g.globalAlpha = 0.09; g.fillStyle = '#fff'; [[860, 170, 34], [960, 300, 28], [800, 330, 22], [900, 430, 40], [990, 520, 14]].forEach(([x, y, r]) => star(g, x, y, r)); g.restore();
  const P = 72;
  // cabeçalho
  g.fillStyle = '#fff'; g.font = `900 46px ${DISP}`; g.textBaseline = 'alphabetic'; g.fillText('PRANCHETA', P, 112);
  const w1 = g.measureText('PRANCHETA ').width; g.fillStyle = '#9DB9FF'; g.fillText('CELESTE', P + w1, 112);
  g.fillStyle = '#FFC933'; g.font = `700 26px ${UI}`; g.fillText(d.comp.toUpperCase(), P, 166);
  const dl = [d.date ? new Date(d.date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) : '', d.venue].filter(Boolean).join(' · ');
  g.fillStyle = '#C9D6FF'; g.font = `600 26px ${UI}`; fitText(g, dl, CARD_W - 2 * P, 26, 600, UI); g.fillText(dl, P, 206);
  // placar
  const [ch, ca] = await Promise.all([loadImg(CREST_IMG[d.h]), loadImg(CREST_IMG[d.a])]);
  const cy = 420, cs = 210;
  const crestAt = (im, id, x) => {
    if (im) { const k = Math.min(cs / im.width, cs / im.height); g.drawImage(im, x - (im.width * k) / 2, cy - (im.height * k) / 2, im.width * k, im.height * k); }
    else { g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x, cy, cs / 2.2, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.font = `900 64px ${DISP}`; g.textAlign = 'center'; g.fillText(id, x, cy + 22); g.textAlign = 'left'; }
    g.fillStyle = '#fff'; g.textAlign = 'center'; const nm = club(id).nome.toUpperCase(); fitText(g, nm, 300, 40, 800, DISP); g.fillText(nm, x, cy + cs / 2 + 62); g.textAlign = 'left';
  };
  crestAt(ch, d.h, 220); crestAt(ca, d.a, CARD_W - 220);
  g.textAlign = 'center'; g.fillStyle = '#FFC933'; g.font = `900 210px ${DISP}`; g.fillText(`${d.hg}`, CARD_W / 2 - 92, cy + 72); g.fillText(`${d.ag}`, CARD_W / 2 + 92, cy + 72);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `800 80px ${DISP}`; g.fillText('x', CARD_W / 2, cy + 46);
  if (d.pens) { g.fillStyle = '#C9D6FF'; g.font = `700 28px ${UI}`; const ph = d.home ? `${d.pens.c} x ${d.pens.o}` : `${d.pens.o} x ${d.pens.c}`; g.fillText(`Pênaltis: ${ph}`, CARD_W / 2, cy + 128); }
  g.textAlign = 'left';
  // autores dos gols, cada lado sob o seu escudo
  const scorers = (list, x, align) => {
    g.textAlign = align; g.fillStyle = '#E4EAFF'; let y = cy + cs / 2 + 120;
    list.slice(0, 5).forEach(([nm, mins]) => { const t = `${nm} ${mins}'`; fitText(g, t, 420, 30, 600, UI); g.fillText(t, x, y); y += 42; });
    if (list.length > 5) { g.font = `600 26px ${UI}`; g.fillText(`+${list.length - 5}`, x, y); }
    g.textAlign = 'left';
  };
  scorers(d.sh, P, 'left'); scorers(d.sa, CARD_W - P, 'right');
  if (!d.sh.length && !d.sa.length) { g.textAlign = 'center'; g.fillStyle = '#C9D6FF'; g.font = `600 34px ${SERIF}`; g.fillText(d.venue ? `Sem gols ${d.venue === 'Mineirão' ? 'no' : 'em'} ${d.venue}` : 'Sem gols', CARD_W / 2, cy + cs / 2 + 150); g.textAlign = 'left'; }
  // faixa do resultado
  const word = { v: 'VITÓRIA CELESTE', e: 'EMPATE', d: 'DERROTA' }[d.res];
  const by = 868; g.fillStyle = d.res === 'v' ? '#FFC933' : d.res === 'e' ? '#9DB9FF' : '#E8EDF9'; g.fillRect(0, by, CARD_W, 92);
  g.fillStyle = '#0E1F57'; g.font = `900 64px ${DISP}`; g.textAlign = 'center'; g.fillText(word, CARD_W / 2, by + 68); g.textAlign = 'left';
  // craque do jogo
  if (d.cq && PLAYER[d.cq.pid]) {
    const p = PLAYER[d.cq.pid]; const ph = await loadImg(p.foto);
    const top = by + 92; const H2 = CARD_H - top;
    if (ph) { g.save(); g.beginPath(); g.rect(0, top, CARD_W, H2); g.clip(); const h = H2 + 40; const k = h / ph.height; const w = ph.width * k; g.drawImage(ph, CARD_W - w - 40, top + 10, w, h); g.restore();
      const fade = g.createLinearGradient(0, 0, CARD_W, 0); fade.addColorStop(0.35, 'rgba(7,15,46,1)'); fade.addColorStop(0.75, 'rgba(7,15,46,0)'); g.fillStyle = fade; g.fillRect(0, top, CARD_W, H2); }
    g.fillStyle = '#FFC933'; g.font = `700 26px ${UI}`; g.fillText('CRAQUE DO JOGO', P, top + 80);
    g.fillStyle = '#fff'; fitText(g, p.nome.toUpperCase(), 600, 76, 900, DISP); g.fillText(p.nome.toUpperCase(), P, top + 158);
    g.fillStyle = '#C9D6FF'; g.font = `600 30px ${SERIF}`; g.fillText(`${club(d.cq.club).nome} · nota ${d.cq.nota.toFixed(1)}`, P, top + 206);
  }
  g.fillStyle = 'rgba(201,214,255,.6)'; g.font = `500 20px ${UI}`; g.fillText('Prancheta Celeste · jogo de torcedor', P, CARD_H - 34);
  return cv;
}
async function downloadCard(d) {
  const cv = await drawResultCard(d);
  return new Promise((ok) => cv.toBlob((b) => {
    if (!b) return ok(false);
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = `cruzeiro-${d.home ? `${d.hg}x${d.ag}-${club(d.a).nome}` : `${club(d.h).nome}-${d.hg}x${d.ag}`}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9x-]+/g, '-').toLowerCase() + '.png';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); ok(true);
  }, 'image/png'));
}
async function cardPreview(d, imgEl) { const cv = await drawResultCard(d); imgEl.src = cv.toDataURL('image/jpeg', 0.82); }
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-card]'); if (!b) return;
  const d = b.dataset.card === 'live' ? (live && live.sim ? resultCardData(live.sim) : null) : (ARTICLES[b.dataset.card] || {}).card;
  if (!d) return;
  const t = b.textContent; b.disabled = true; b.textContent = 'Gerando a imagem…';
  const ok = await downloadCard(d).catch(() => false);
  b.disabled = false; b.textContent = t;
  toast(ok ? 'Card do resultado salvo na pasta de downloads.' : 'Não foi possível gerar a imagem agora.');
});
