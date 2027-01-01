"""Campo de distancia de cada palabra en Unbounded → blender/letras/<palabra>.npz. Blender lo infla con nucleo.letras()."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter

R = Path(__file__).resolve().parent.parent / 'blender'
(R / 'letras').mkdir(exist_ok=True)
for pal, peso, aire in (('Li', 700, .03), ('qu', 700, .0), ('id', 700, .03), ('Liquid', 700, .035)):
    k = 4
    f = ImageFont.truetype(str(R / f'fuentes/Unbounded-{peso}.ttf'), 220 * k)
    x, anchos = 0, []
    for c in pal:
        anchos.append(x)
        x += f.getlength(c) + aire * 220 * k
    m = 40 * k
    im = Image.new('L', (int(x) + 2 * m, 320 * k + 2 * m))
    d = ImageDraw.Draw(im)
    for c, p in zip(pal, anchos):
        d.text((m + p, m), c, 255, f)
    a, b, c, e = im.getbbox()
    im = im.crop((a - m, b - m, c + m, e + m)).resize(((c - a + 2 * m) // k, (e - b + 2 * m) // k), Image.LANCZOS)
    g = np.asarray(im) > 127
    dist = gaussian_filter(edt(g) - edt(~g), 1.1)  # en píxeles; positivo dentro
    np.savez_compressed(R / f'letras/{pal}.npz', d=dist.astype('f4'), margen=m // k)
    print(pal, dist.shape, round(float(dist.max()), 1))
