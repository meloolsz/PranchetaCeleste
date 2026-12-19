#!/usr/bin/env node
/* Roda o teste automático de temporadas no Chrome sem janela e imprime o relatório.
   Uso: node testes/rodar.js [temporadas] [sementes separadas por vírgula]
   Ex.:  node testes/rodar.js 3 1,7,42
   Precisa do servidor do jogo em http://localhost:5173 (configuração "prancheta-celeste").
   O Chrome usa um perfil temporário: o save do seu navegador não é lido nem alterado. */
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const seasons = Number(process.argv[2]) || 2;
const seeds = (process.argv[3] || '1,7,42').split(',').map(Number).filter(Boolean);
const base = process.env.PRANCHETA_URL || 'http://localhost:5173/';
const chrome = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((p) => fs.existsSync(p));
if (!chrome) { console.error('Chrome não encontrado. Defina CHROME=/caminho/do/chrome.'); process.exit(2); }
let failed = 0;
for (const seed of seeds) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'prancheta-teste-'));
  let html = '';
  try {
    html = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${prof}`,
      '--virtual-time-budget=120000', '--dump-dom', `${base}?teste=${seasons}&semente=${seed}`],
      { encoding: 'utf8', timeout: 180000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) { html = e.stdout || ''; }
  fs.rmSync(prof, { recursive: true, force: true });
  const m = html.match(/<pre id="testeReport"[^>]*>([\s\S]*?)<\/pre>/);
  if (!m) { console.log(`semente ${seed}: sem relatório (o servidor está no ar em ${base}?)`); failed++; continue; }
  const R = JSON.parse(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
  console.log(`semente ${seed}: ${R.status.toUpperCase()} · ${R.jogos} jogos em ${R.segundos}s`);
  R.temporadas.forEach((t) => console.log(`  ${t.ano} Série ${t.div}: ${t.pos}º, ${t.pts} pts (${t.v}V ${t.e}E ${t.d}D, ${t.gp}-${t.gc}) · artilheiro ${t.artilheiro} · ${t.copas} jogos de copa · caixa R$ ${t.caixa} mi`));
  R.falhas.forEach((f) => console.log(`  ✗ ${f}`));
  if (R.status !== 'ok') failed++;
}
console.log(failed ? `\n${failed} de ${seeds.length} sementes falharam.` : `\nTudo certo nas ${seeds.length} sementes.`);
process.exit(failed ? 1 : 0);
