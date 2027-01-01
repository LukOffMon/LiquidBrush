"""Destellos (WCAG 2.3.1): por celda de 1/16 de cuadro, pares de cambios opuestos de luminancia ≥ 10 %; falla si más del 25 % del cuadro pasa de 3 en un segundo.
    python scripts/destellos.py video.mp4"""
import subprocess
import sys

import numpy as np

W, H = 36, 64
d = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-vf', f'scale={W}:{H}:flags=area,format=rgb24', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(d, 'u1').reshape(-1, H, W, 3) / 255
x = np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
L = x @ np.array([.2126, .7152, .0722])
n = len(L)
giros = np.zeros((n, H, W), int)
for r in range(H):
    for c in range(W):
        v, ext, dirc = L[:, r, c], L[0, r, c], 0
        for i in range(1, n):  # extremos alternos con salto ≥ 0,1
            s = v[i] - ext
            if dirc >= 0 and s > 0 or dirc <= 0 and s < 0:
                if dirc == 0 and abs(s) < .1:
                    continue
                ext, dirc = v[i], np.sign(s)
            elif abs(s) >= .1 and min(v[i], ext) < .8:
                giros[i, r, c], ext, dirc = 1, v[i], np.sign(s)
ac = np.concatenate([np.zeros((1, H, W), int), giros.cumsum(0)])
peor = [(float(((ac[min(n, i + 30)] - ac[i]) > 6).mean()), i) for i in range(n - 1)]
m, i = max(peor)
print(f'{sys.argv[1]}: peor segundo desde el cuadro {i}: {m:.0%} del cuadro con más de 3 destellos: {"FALLA" if m > .25 else "PASA"}')
print([(j, round(p, 2)) for p, j in peor if p > .25][:40])
