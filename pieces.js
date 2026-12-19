/* Prancheta Celeste — bola parada: quem bate pênalti, falta e escanteio, e quem é o alvo do cruzamento.
   Os nomes valem quando o jogador está em campo; se ele não estiver, o jogo escolhe o melhor disponível. */

const PIECES = [
  { k: 'cobrador', label: 'Pênalti', what: 'finalização', score: (p) => p.attrs[1], help: 'Quem bate os pênaltis durante o jogo.' },
  { k: 'cobradorFalta', label: 'Falta perigosa', what: 'finalização e passe', score: (p) => p.attrs[1] * 0.55 + p.attrs[2] * 0.45, help: 'A cobrança direta perto da área; você bate ao vivo.' },
  { k: 'cobradorEscanteio', label: 'Escanteio', what: 'passe', score: (p) => p.attrs[2], help: 'Um bom passador erra menos o cruzamento.' },
  { k: 'alvoEscanteio', label: 'Alvo na área', what: 'cabeceio', score: (p) => headOf(p.id), help: 'Recebe mais cruzamentos nos escanteios.' },
];
function piecesDlg() {
  let d = document.getElementById('piecesDlg');
  if (!d) {
    d = document.createElement('dialog'); d.className = 'dlg dlg--pieces'; d.id = 'piecesDlg'; d.setAttribute('aria-labelledby', 'piecesTitle');
    d.innerHTML = `<div class="dlg__in"><button class="dlg__x" data-close="piecesDlg" aria-label="Fechar">×</button>
      <p class="eyebrow">Prancheta</p><h2 id="piecesTitle">Bola parada</h2>
      <p class="rules__dek">Escolha os batedores e o alvo dos escanteios. Se o escolhido não estiver em campo, vale o melhor disponível.</p>
      <div id="piecesBody"></div><div class="dlg__acts"><button class="btn btn--primary" type="button" data-close="piecesDlg">Pronto</button></div></div>`;
    document.body.appendChild(d);
  }
  return d;
}
function renderPieces() {
  const r = rules(); const xi = new Set(S.lineup.filter(Boolean));
  const field = S.squad.filter((id) => PLAYER[id] && !isGK(PLAYER[id].pos));
  $('#piecesBody').innerHTML = PIECES.map((pc) => {
    const ranked = field.slice().sort((a, b) => pc.score(PLAYER[b]) - pc.score(PLAYER[a]));
    const best = ranked.filter((id) => xi.has(id)).slice(0, 3);
    const cur = r[pc.k] && PLAYER[r[pc.k]] ? r[pc.k] : null;
    const auto = best[0] ? PLAYER[best[0]].nome : '—';
    return `<fieldset class="piece"><legend>${pc.label}</legend><p class="piece__help">${esc(pc.help)}</p>
      <label class="rule__sel"><span class="sr-only">${pc.label}</span><select data-piece="${pc.k}">
        <option value="">Automático: ${esc(auto)}, o melhor em ${pc.what} no time titular</option>
        ${ranked.map((id) => `<option value="${id}" ${cur === id ? 'selected' : ''}>${esc(PLAYER[id].nome)} · ${Math.round(pc.score(PLAYER[id]))}${xi.has(id) ? '' : ' · reserva'}</option>`).join('')}
      </select></label>
      <div class="piece__top">${best.map((id) => `<button type="button" class="chip ${cur === id ? 'is-on' : ''}" data-piecepick="${pc.k}:${id}">${avatar(PLAYER[id], 'sm')}<span>${esc(PLAYER[id].nome)}</span><b>${Math.round(pc.score(PLAYER[id]))}</b></button>`).join('')}</div>
      ${cur && !xi.has(cur) ? `<p class="piece__warn">${esc(PLAYER[cur].nome)} não está entre os titulares: até ele entrar, bate ${esc(auto)}.</p>` : ''}
    </fieldset>`;
  }).join('');
}
function openPieces() { piecesDlg(); renderPieces(); openDlg('piecesDlg'); }
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="pieces"],[data-piecepick]'); if (!b) return;
  if (b.dataset.act === 'pieces') return openPieces();
  const [k, id] = b.dataset.piecepick.split(':'); const r = rules(); r[k] = r[k] === id ? null : id; save(); renderPieces();
  if (typeof renderRulesLine === 'function') renderRulesLine();
});
document.addEventListener('change', (e) => {
  const s = e.target.closest && e.target.closest('[data-piece]'); if (!s) return;
  rules()[s.dataset.piece] = s.value || null; save(); renderPieces();
  if (typeof renderRulesLine === 'function') renderRulesLine();
});
