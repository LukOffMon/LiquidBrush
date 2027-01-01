"""Storyboard y styleframes sacados del vídeo final: python scripts/laminas.py salida/LIQUID_FINAL_60S.mp4"""
import json
import sys
from pathlib import Path

import cv2
from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).parent.parent
FUENTES = RAIZ / 'blender/fuentes'
ESTILO = [('01-cimatica', 95), ('02-escultura', 190), ('03-nombre', 330), ('04-macro', 440), ('05-suena', 560), ('06-letra', 690),
          ('07-mp3', 765), ('08-tele', 940), ('09-irisado', 1000), ('10-cartel', 1095), ('11-calma', 1590), ('12-cierre', 1780)]

video = cv2.VideoCapture(sys.argv[1])


def cuadro(n):
    video.set(cv2.CAP_PROP_POS_FRAMES, n)
    ok, img = video.read()
    assert ok, f'no se pudo leer el cuadro {n}'
    return Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))


docs = RAIZ / 'docs'
(docs / 'styleframes').mkdir(parents=True, exist_ok=True)
for nombre, n in ESTILO:
    cuadro(n).save(docs / 'styleframes' / f'{nombre}.jpg', quality=93, subsampling=0)

planos = json.loads((RAIZ / 'SHOT_LIST.json').read_text(encoding='utf8'))
fuente = next(f for f in sorted(FUENTES.iterdir()) if f.name.startswith('Onest'))
titulo, texto = ImageFont.truetype(str(fuente), 30), ImageFont.truetype(str(fuente), 22)
W, H, COLS, PIE = 216, 384, 2, 104
ancho = COLS * (4 * (W + 8) + 40)
hoja = Image.new('RGB', (ancho, (len(planos) + 1) // 2 * (H + PIE) + 40), '#0a0a0b')
d = ImageDraw.Draw(hoja)
for i, p in enumerate(planos):
    x0, y0 = 20 + i % COLS * (4 * (W + 8) + 40), 20 + i // COLS * (H + PIE)
    a, b = p['desde_cuadro'], p['hasta_cuadro']
    d.text((x0, y0), f"{p['plano']}  {p['titulo']}   {p['desde_s']:.2f}–{p['hasta_s']:.2f} s", font=titulo, fill='#f4f4f4')
    d.text((x0, y0 + 38), p['texto'], font=texto, fill='#b9a0ff')
    for k, t in enumerate((.12, .4, .68, .95)):
        hoja.paste(cuadro(int(a + (b - a) * t)).resize((W, H), Image.LANCZOS), (x0 + k * (W + 8), y0 + 72))
hoja.save(docs / 'STORYBOARD.jpg', quality=92)
print('docs/STORYBOARD.jpg y', len(ESTILO), 'styleframes')
