#!/usr/bin/env python3
"""Comprobaciones rápidas antes de publicar (las corre también GitHub Actions).

  python3 tools/check_site.py

- Las listas musica/*.json, catalog.json, tracks.json y el manifest son JSON válido.
- Cada canción tiene id, title y src; los id no se repiten dentro de su lista.
- El hash de la Content-Security-Policy coincide con el script en línea de index.html
  (si editas ese script, corre: python3 tools/bump_version.py --csp).
- Las versiones ?v= de index.html coinciden con las de sw.js.
- Existen los archivos que guarda el service worker y los iconos del manifest.
- app.min.js y styles.min.css corresponden a app.js y styles.css (node tools/minify.mjs --check).
Sale con código 1 si algo falla.
"""
import base64
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
errors = []
warnings = []


def load_json(path):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except Exception as exc:  # noqa: BLE001
        errors.append(f'{path.relative_to(ROOT)}: JSON no válido ({exc})')
        return None


def check_lists():
    total = 0
    for path in sorted((ROOT / 'musica').glob('*.json')):
        rows = load_json(path)
        if not isinstance(rows, list):
            errors.append(f'{path.name}: debe ser una lista')
            continue
        seen = set()
        for i, row in enumerate(rows):
            where = f'{path.name}[{i}]'
            if not isinstance(row, dict):
                errors.append(f'{where}: no es un objeto')
                continue
            for field in ('id', 'title', 'src'):
                if not str(row.get(field) or '').strip():
                    errors.append(f'{where}: falta «{field}»')
            if row.get('id') in seen:
                errors.append(f'{where}: id repetido «{row.get("id")}»')
            seen.add(row.get('id'))
            if row.get('duration') and not re.fullmatch(r'\d{1,3}:\d{2}(:\d{2})?', str(row['duration'])):
                warnings.append(f'{where}: duración rara «{row["duration"]}»')
        total += len(rows)
    print(f'· {total} canciones en musica/*.json')


def check_catalog():
    catalog = load_json(ROOT / 'catalog.json')
    if not isinstance(catalog, dict):
        return
    for key in ('genres', 'playlists'):
        if key not in catalog:
            errors.append(f'catalog.json: falta «{key}»')
    for pl in catalog.get('playlists', []):
        cover = pl.get('cover') if isinstance(pl, dict) else None
        if isinstance(cover, str) and cover.startswith('covers/') and not (ROOT / cover).exists():
            errors.append(f'catalog.json: no existe la portada {cover}')
        src = cover.get('src') if isinstance(cover, dict) else cover
        if isinstance(src, str) and 'covers/propias/' in src:
            errors.append(f'catalog.json: «{pl.get("name")}» usa {src}, una portada reservada a las playlists de cada persona')
    load_json(ROOT / 'tracks.json')


def check_images():
    for carpeta in ('covers', 'covers/songs', 'covers/propias', 'avatars', 'wallpapers/icons'):
        faltan = [j.name for j in (ROOT / carpeta).glob('*.jpg') if not j.with_suffix('.webp').exists()]
        if faltan:
            errors.append(f'{carpeta}: faltan {len(faltan)} .webp, p. ej. {faltan[0]} (python3 tools/optimizar_imagenes.py)')


def check_csp():
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    scripts = re.findall(r'<script>(.*?)</script>', html, re.S)
    expected = {"'sha256-%s'" % base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() for s in scripts}
    found = set(re.findall(r"'sha256-[A-Za-z0-9+/=]+'", html))
    if expected - found:
        errors.append('index.html: la CSP no tiene el hash del script en línea (python3 tools/bump_version.py --csp)')


def check_versions():
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    sw = (ROOT / 'sw.js').read_text(encoding='utf-8')
    for name in ('styles.min.css', 'app.min.js'):
        page = re.search(rf'{re.escape(name)}\?v=(\d+)', html)
        worker = re.search(rf'{re.escape(name)}\?v=(\d+)', sw)
        if not page or not worker or page.group(1) != worker.group(1):
            errors.append(f'{name}: la versión ?v= de index.html y sw.js no coincide')
    app = re.search(r"const APP_VERSION = '(v\d+)'", (ROOT / 'app.js').read_text(encoding='utf-8'))
    if not app or f"const VERSION = '{app.group(1)}'" not in sw:
        errors.append('app.js: APP_VERSION no coincide con VERSION de sw.js (python3 tools/bump_version.py)')
    for lista in ('SHELL', 'DATA_FILES'):
        if f'const {lista} = [' not in sw:
            continue
        for entry in re.findall(r"^\s*'([^']+)',?$", sw.split(f'const {lista} = [')[1].split('];')[0], re.M):
            file = entry.split('?')[0]
            if file not in ('./', '') and not (ROOT / file).exists():
                errors.append(f'sw.js: {lista} incluye «{entry}», que no existe')


def check_manifest():
    manifest = load_json(ROOT / 'manifest.webmanifest')
    if not isinstance(manifest, dict):
        return
    for item in manifest.get('icons', []) + manifest.get('screenshots', []):
        if not (ROOT / item['src']).exists():
            errors.append(f'manifest: no existe {item["src"]}')


def check_lab():
    # lab.html (Liquid Lab) se genera desde index.html: si alguien cambia uno y no regenera, falla
    import build_lab
    lab = ROOT / 'lab.html'
    if not lab.exists():
        errors.append('falta lab.html: ejecuta python3 tools/build_lab.py')
    elif lab.read_text(encoding='utf-8') != build_lab.build():
        errors.append('lab.html no está al día con index.html: ejecuta python3 tools/build_lab.py')


def check_minified():
    # v98: la página carga los .min: si alguien cambia app.js o styles.css sin regenerarlos, se publicaría lo viejo
    if not shutil.which('node'):
        warnings.append('sin Node: no se comprobó que app.min.js y styles.min.css estén al día')
        return
    r = subprocess.run(['node', str(ROOT / 'tools' / 'minify.mjs'), '--check'], capture_output=True, text=True)
    if r.returncode != 0:
        errors.extend(line for line in r.stderr.strip().splitlines() if line.strip())


def main():
    check_minified()
    check_lists()
    check_lab()
    check_catalog()
    check_images()
    check_csp()
    check_versions()
    check_manifest()
    for w in warnings[:20]:
        print(f'  aviso: {w}')
    if len(warnings) > 20:
        print(f'  … y {len(warnings) - 20} avisos más')
    if errors:
        print('\nErrores:')
        for e in errors:
            print(f'  ERROR: {e}')
        sys.exit(1)
    print('OK: todo en orden')


if __name__ == '__main__':
    main()
