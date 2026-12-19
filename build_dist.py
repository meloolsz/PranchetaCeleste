#!/usr/bin/env python3
"""Gera dist/index.html: o jogo inteiro num arquivo só, que abre direto do disco.

Uso: python3 build_dist.py
- junta styles.css e todos os <script src> do index.html, na mesma ordem;
- tira os comentários do CSS e troca o ícone por uma versão embutida (o arquivo único
  não leva manifesto nem service worker: instalar o app é só pelo servidor);
- confere a sintaxe de cada script com o node, quando ele existe, e os nomes repetidos entre
  arquivos (const/let duplicado derruba a página); avisa se o arquivo passar do limite de tamanho.
"""
import base64, gzip, os, re, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.abspath(__file__))
LIMIT_MB = 4.0

def main():
    os.chdir(ROOT)
    h = open('index.html', encoding='utf-8').read()
    css = open('styles.css', encoding='utf-8').read()
    css = re.sub(r'/\*[\s\S]*?\*/', '', css)
    css = re.sub(r'\n\s*\n+', '\n', css)
    h = re.sub(r'<link rel="stylesheet" href="styles\.css(\?v=\d+)?">', lambda m: '<style>\n' + css + '\n</style>', h)
    icon = 'data:image/svg+xml;base64,' + base64.b64encode(open('icon.svg', 'rb').read()).decode()
    h = re.sub(r'<link rel="manifest"[^>]*>\n?', '', h)
    h = re.sub(r'<link rel="apple-touch-icon"[^>]*>\n?', '', h)
    h = h.replace('<link rel="icon" href="icon.svg" type="image/svg+xml">', f'<link rel="icon" href="{icon}" type="image/svg+xml">')
    srcs = re.findall(r'<script src="([a-z0-9-]+\.js)(?:\?v=\d+)?"></script>', h)
    parts = [open(f, encoding='utf-8').read() for f in srcs]
    node = shutil.which('node')
    if node:
        bad = []
        with tempfile.TemporaryDirectory() as d:
            for f, src in zip(srcs, parts):
                p = os.path.join(d, f); open(p, 'w', encoding='utf-8').write(src)
                r = subprocess.run([node, '--check', p], capture_output=True, text=True)
                if r.returncode: bad.append(f'{f}: {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else "erro"}')
        if bad:
            print('Erro de sintaxe, dist não gerado:\n  ' + '\n  '.join(bad)); sys.exit(1)
    js = '\n;\n'.join(parts)
    # nomes repetidos entre arquivos: no navegador os scripts dividem o mesmo escopo global, e um
    # const ou let declarado duas vezes derruba a página inteira. Juntos num arquivo, o node acusa.
    starts, n = [], 1
    for f, src in zip(srcs, parts): starts.append((n, f)); n += src.count('\n') + 2
    def where(line):
        f0, l0 = srcs[0], 1
        for l, f in starts:
            if l <= line: f0, l0 = f, l
        return f'{f0}:{line - l0 + 1}'
    if node:
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'tudo.js'); open(p, 'w', encoding='utf-8').write(js)
            r = subprocess.run([node, '--check', p], capture_output=True, text=True)
            if r.returncode:
                err = r.stderr.strip().splitlines(); m = re.search(r'tudo\.js:(\d+)', r.stderr)
                msg = next((x for x in err if 'Error' in x), err[-1] if err else 'erro')
                print(f'Conflito entre arquivos, dist não gerado: {msg}' + (f' (em {where(int(m.group(1)))})' if m else '')); sys.exit(1)
    # function com o mesmo nome em dois arquivos não quebra, mas a última vence em silêncio
    seen, dup = {}, []
    for f, src in zip(srcs, parts):
        for name in re.findall(r'^function\s+([A-Za-z_$][\w$]*)', src, re.M):
            if name in seen and seen[name] != f: dup.append(f'{name} ({seen[name]} e {f})')
            seen.setdefault(name, f)
    if dup: print('Aviso: funções com o mesmo nome em arquivos diferentes: ' + ', '.join(dup))
    first = h.index('<script src="'); last = h.rindex('</script>') + len('</script>')
    h = h[:first] + '<script>\n' + js.replace('</script', '<\\/script') + '\n</script>' + h[last:]
    os.makedirs('dist', exist_ok=True)
    out = h.encode('utf-8'); open('dist/index.html', 'wb').write(out)
    mb, gz = len(out) / 1e6, len(gzip.compress(out)) / 1e6
    print(f'dist/index.html: {len(srcs)} scripts, {mb:.2f} MB ({gz:.2f} MB comprimido)')
    if mb > LIMIT_MB:
        print(f'Atenção: passou do limite de {LIMIT_MB} MB.'); sys.exit(1)

if __name__ == '__main__':
    main()
