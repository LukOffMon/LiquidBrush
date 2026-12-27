#!/usr/bin/env python3
"""Versiones WebP de las imágenes de Liquid (v128): lo mismo a la vista y mucho menos que bajar.

  python3 tools/optimizar_imagenes.py             # crea las que falten o hayan cambiado
  python3 tools/optimizar_imagenes.py --check     # falla si falta alguna (lo usa check_site.py)
  python3 tools/optimizar_imagenes.py --avatar foto.jpg 18 [x y lado]   # nueva foto de perfil número 18

Los .jpg se quedan: los usan las vistas previas de los enlaces compartidos (s/, og:image) y quien tenga
abierta una versión anterior. La app pide siempre los .webp (app.js, fitSrc).
Las pequeñas (-sm, -xs) salen de la grande, no de otra copia ya comprimida.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CARPETAS = ['covers', 'covers/songs', 'covers/propias', 'avatars', 'wallpapers/icons']


def calidad(lado):
    return 72 if lado <= 176 else 74 if lado <= 352 else 78


def pendientes():
    for carpeta in CARPETAS:
        for jpg in sorted((ROOT / carpeta).glob('*.jpg')):
            webp = jpg.with_suffix('.webp')
            if not webp.exists() or webp.stat().st_mtime < jpg.stat().st_mtime:
                yield jpg, webp


def crear(jpg, webp):
    from PIL import Image
    grande = jpg.with_name(jpg.name.replace('-sm.jpg', '.jpg').replace('-xs.jpg', '.jpg'))
    with Image.open(jpg) as im:
        tam = im.size
    with Image.open(grande) as im:
        im = im.convert('RGB')
        if im.size != tam:
            im = im.resize(tam, Image.LANCZOS)
        im.save(webp, 'WEBP', quality=calidad(max(tam)), method=6)


def avatar(origen, numero, recorte=None):
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(Image.open(origen)).convert('RGB')
    if recorte:
        x, y, lado = recorte
    else:
        lado = min(im.size)
        x, y = (im.width - lado) // 2, (im.height - lado) // 2
    im = im.crop((x, y, x + lado, y + lado))
    for tam, sufijo in ((512, ''), (160, '-sm')):
        destino = ROOT / 'avatars' / f'avatar-{int(numero):02d}{sufijo}.webp'
        im.resize((tam, tam), Image.LANCZOS).save(destino, 'WEBP', quality=calidad(tam), method=6)
        print(f'{destino.relative_to(ROOT)}: {destino.stat().st_size // 1024} KB')


def main():
    if '--avatar' in sys.argv:
        args = sys.argv[sys.argv.index('--avatar') + 1:]
        avatar(args[0], args[1], [int(n) for n in args[2:5]] if len(args) >= 5 else None)
        return 0
    if '--check' in sys.argv:
        faltan = [str(j.relative_to(ROOT)) for c in CARPETAS for j in (ROOT / c).glob('*.jpg') if not j.with_suffix('.webp').exists()]
        if faltan:
            print(f'Faltan {len(faltan)} imágenes .webp (python3 tools/optimizar_imagenes.py): {", ".join(faltan[:5])}')
        return 1 if faltan else 0
    hechas = list(pendientes())
    for jpg, webp in hechas:
        crear(jpg, webp)
    antes = sum(j.stat().st_size for c in CARPETAS for j in (ROOT / c).glob('*.jpg'))
    ahora = sum(j.with_suffix('.webp').stat().st_size for c in CARPETAS for j in (ROOT / c).glob('*.jpg'))
    print(f'{len(hechas)} imágenes convertidas · {antes / 1e6:.1f} MB en JPG → {ahora / 1e6:.1f} MB en WebP')
    return 0


if __name__ == '__main__':
    sys.exit(main())
