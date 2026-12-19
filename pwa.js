/* Prancheta Celeste — app instalável. Registra o service worker quando o jogo roda num servidor
   (no arquivo único aberto direto do disco não há como instalar) e oferece "Instalar" quando o
   navegador permite. */
(() => {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  let prompt = null;
  const btn = () => document.getElementById('installBtn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); prompt = e;
    let b = btn();
    if (!b) {
      const tools = document.querySelector('.subnav__tools'); if (!tools) return;
      b = document.createElement('button'); b.id = 'installBtn'; b.className = 'btn btn--ghost subnav__reset'; b.textContent = 'Instalar app';
      tools.prepend(b);
      b.addEventListener('click', async () => { if (!prompt) return; prompt.prompt(); await prompt.userChoice; prompt = null; b.remove(); });
    }
  });
  window.addEventListener('appinstalled', () => { const b = btn(); if (b) b.remove(); if (typeof toast === 'function') toast('Prancheta Celeste instalada. Abra pelo ícone, com ou sem internet.'); });
  window.addEventListener('offline', () => { if (typeof toast === 'function') toast('Sem internet: o jogo segue normal; notícias reais e fotos novas voltam quando a conexão voltar.'); });
})();
