"""Carpeta pública ligera (enlaces duros) para CAZA y GRITO: Remotion copia la carpeta entera y la completa pesa 2,3 GB."""
import os
import shutil
from pathlib import Path

P = Path(__file__).resolve().parent.parent / 'remotion'
A, Z = P / 'public', P / 'public-corto'
if Z.exists():
    shutil.rmtree(Z)
n = 0
for q in ('cgi/OJO', 'cgi/FAUCES', 'ui2', 'portadas', 'fuentes', 'grano.png', 'caza.wav', 'grito.wav'):
    for f in ([A / q] if (A / q).is_file() else [x for x in (A / q).rglob('*') if x.is_file()]):
        d = Z / f.relative_to(A)
        d.parent.mkdir(parents=True, exist_ok=True)
        os.link(f, d)
        n += 1
print(n, 'archivos')
