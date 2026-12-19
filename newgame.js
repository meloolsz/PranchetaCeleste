/* Prancheta Celeste — novo jogo.
   Ao reiniciar, você escolhe como o elenco começa: com as lesões reais de dezembro de 2026
   ou com todo mundo liberado. A escolha vale para os próximos reinícios também. */
const INJ_KEY = 'prancheta-celeste-lesoes';
const injMode = () => { try { return localStorage.getItem(INJ_KEY) === 'zero' ? 'zero' : 'real'; } catch (e) { return 'real'; } };
const realInjured = () => SQUAD0.filter((p) => p.lesao).map((p) => p.nome);
function newGameDlg() {
  let d = document.getElementById('newGameDlg');
  if (!d) {
    d = document.createElement('dialog'); d.className = 'dlg dlg--newgame'; d.id = 'newGameDlg'; d.setAttribute('aria-labelledby', 'ngTitle');
    document.body.appendChild(d);
  }
  const inj = realInjured(); const m = injMode();
  d.innerHTML = `<div class="dlg__in">
    <button class="dlg__x" data-close="newGameDlg" aria-label="Fechar">×</button>
    <h2 id="ngTitle">Reiniciar o jogo inteiro?</h2>
    <p>Apaga escalação, resultados, contratações, finanças, copas e decisões da gestão, e volta tudo para 14 de dezembro de 2026. O jogo atual fica guardado em Saves, nas cópias automáticas.</p>
    <fieldset class="ng__opts"><legend>Como o elenco começa</legend>
      <label class="ng__opt"><input type="radio" name="ngInj" value="real" ${m === 'real' ? 'checked' : ''}>
        <span><b>Como na vida real</b><small>${inj.length ? `Começam em recuperação: ${esc(inj.join(', '))}.` : 'Ninguém está lesionado agora.'}</small></span></label>
      <label class="ng__opt"><input type="radio" name="ngInj" value="zero" ${m === 'zero' ? 'checked' : ''}>
        <span><b>Elenco inteiro</b><small>Todo mundo começa liberado. As lesões durante a temporada continuam acontecendo.</small></span></label>
    </fieldset>
    <div class="dlg__acts"><button class="btn btn--primary" data-ng="ok">Reiniciar tudo</button><button class="btn btn--ghost" data-close="newGameDlg">Cancelar</button></div>
  </div>`;
  return d;
}
function openNewGame() { newGameDlg(); openDlg('newGameDlg'); const f = document.querySelector('#newGameDlg input:checked'); if (f) f.focus(); }
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-ng="ok"]')) return;
  const v = (document.querySelector('#newGameDlg input[name="ngInj"]:checked') || {}).value || 'real';
  try { localStorage.setItem(INJ_KEY, v); } catch (err) { /* sem armazenamento: vale só agora */ }
  closeDlg('newGameDlg'); resetAll();
});
