"""Música original del video de Liquid: 30 s a 120 pulsos por minuto (un compás = 2 s). Todo sintetizado aquí.

    python tools/promo/musica.py salida.wav

Guion: 0-4 s gotas y colchón · 4-22 s ritmo · 22-25 s golpes para las tres palabras · 25-30 s cierre.
"""
import sys
import wave

import numpy as np

SR = 48000
DUR = 30.0
N = int(SR * DUR)
PULSO = 0.5
rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def pista():
    return np.zeros((N, 2))


def pon(p, t, x, vol=1.0, pan=0.0):
    i = int(round(t * SR))
    if i >= N or i < 0:
        return
    x = x[:N - i]
    p[i:i + len(x), 0] += x * vol * np.cos((pan + 1) * np.pi / 4) * 1.414
    p[i:i + len(x), 1] += x * vol * np.sin((pan + 1) * np.pi / 4) * 1.414


def tiempo(d):
    return np.arange(int(SR * d)) / SR


def filtro(x, corte, pasa='bajo'):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / np.sqrt(1 + (f / corte) ** 6)
    if pasa == 'alto':
        g = 1 - g
    return np.fft.irfft(np.fft.rfft(x, axis=0) * (g if x.ndim == 1 else g[:, None]), len(x), axis=0)


def sierra(f, d, arm=26):
    t = tiempo(d)
    return sum(np.sin(2 * np.pi * f * k * t + k * 0.7) / k for k in range(1, arm) if f * k < 15000)


def bombo():
    t = tiempo(0.42)
    fase = 2 * np.pi * np.cumsum(44 + 150 * np.exp(-t * 38)) / SR
    return np.tanh(1.7 * np.sin(fase) * np.exp(-t * 8.5)) + 0.25 * np.exp(-t * 500) * rng.standard_normal(len(t))


def palmada():
    t = tiempo(0.3)
    env = sum(np.where(t >= d, np.exp(-(t - d) * v), 0) for d, v in ((0, 160), (0.011, 160), (0.023, 20)))
    return filtro(filtro(rng.standard_normal(len(t)), 900, 'alto'), 7500) * env


def plato(d, v):
    t = tiempo(d)
    return filtro(rng.standard_normal(len(t)), 7500, 'alto') * np.exp(-t * v)


def gota(m, d=0.5):
    """Una gota: el tono sube al cerrarse la burbuja."""
    t = tiempo(d)
    f = hz(m) * (1 + 0.9 * (1 - np.exp(-t * 26)))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 13) * np.minimum(1, t * 500)


def campana(m, d=1.1):
    t = tiempo(d)
    f = hz(m)
    return np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t * 7) * np.sin(2 * np.pi * f * 3.01 * t)) * np.exp(-t * 4.6) * np.minimum(1, t * 900)


ACORDES = [[57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [48, 55, 59, 62, 64], [55, 59, 62, 64, 69]]  # Am9 Fmaj9 Cmaj9 G6
colchon, bajo, bateria, melodia, efectos = (pista() for _ in range(5))

for c in range(15):
    ac = ACORDES[c % 4] if c < 11 else [[53, 57, 60, 64, 67], [57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [57, 60, 64, 71, 76]][c - 11]
    ini, d = c * 2.0, 2.0 if c != 14 else 2.0
    t = tiempo(d + 0.5)
    env = np.minimum(1, t / 0.25) * np.minimum(1, np.maximum(0, d + 0.5 - t) / 0.5)
    for j, m in enumerate(ac):
        for det, pan in ((-0.07, -0.8), (0.06, 0.8), (0.0, 0)):
            pon(colchon, ini, sierra(hz(m + det), d + 0.5, 14) * env, 0.030 if c < 2 else 0.026, pan * (0.5 + 0.1 * j))
    if 2 <= c < 11:
        for paso, dur in ((0, .4), (.75, .2), (1.0, .4), (1.5, .2), (1.75, .2)):
            tt = tiempo(dur)
            raiz = hz(ac[0] - 12 if ac[0] - 12 > 40 else ac[0])
            x = (np.sin(2 * np.pi * raiz * tt) + 0.5 * np.sin(4 * np.pi * raiz * tt) + 0.2 * np.sin(6 * np.pi * raiz * tt)) * np.exp(-tt * 3) * np.minimum(1, tt * 200) * np.minimum(1, (dur - tt) * 60)
            pon(bajo, ini + paso, np.tanh(1.5 * x), 0.30)

BOMBOS = [b * PULSO for b in range(8, 44)] + [22.0, 23.0, 24.0, 25.0]
for t0 in sorted(set(BOMBOS)):
    pon(bateria, t0, bombo(), 0.72)
for b in range(8, 44):
    if b % 2:
        pon(bateria, b * PULSO, palmada(), 0.40)
    pon(bateria, b * PULSO + 0.25, plato(0.16, 26), 0.17, 0.25)
    if b >= 16:
        for k in (0.125, 0.375):
            pon(bateria, b * PULSO + k, plato(0.06, 70), 0.075, -0.35)
for k in range(6):  # redoble antes de las palabras
    pon(bateria, 21.25 + k * 0.125, palmada(), 0.13 + 0.05 * k)

# Melodía: gotas que caen en el arpegio
PASOS = [0, 0.25, 0.5, 0.875, 1.0, 1.25, 1.625, 1.75]
FORMA = [4, 2, 3, 1, 4, 3, 2, 4]
for c in range(2, 11):
    ac = ACORDES[c % 4]
    for k, (p, g) in enumerate(zip(PASOS, FORMA)):
        pon(melodia, c * 2 + p, campana(ac[g] + 12 + (12 if k == 4 and c % 2 else 0)), 0.115 if c >= 4 else 0.085, 0.55 * np.sin(k * 2.1 + c))
for t0, m, v in ((0.35, 76, .30), (1.1, 83, .16), (1.6, 79, .2), (2.25, 88, .15), (2.6, 76, .2), (3.0, 84, .17), (3.25, 86, .17), (3.5, 88, .2), (3.75, 91, .22)):
    pon(melodia, t0, gota(m), v, 0.5 * np.sin(m))
for i, t0 in enumerate((22.0, 23.0, 24.0)):  # Gratis · Sin anuncios · Open source
    for m in ([53, 60, 64, 69], [55, 62, 67, 71], [57, 64, 69, 76])[i]:
        pon(melodia, t0, sierra(hz(m), 0.55, 18) * np.exp(-tiempo(0.55) * 6), 0.075, 0.4 if m % 2 else -0.4)
for t0, m in ((25.0, 81), (25.5, 84), (26.0, 88), (26.5, 83), (27.0, 81), (27.75, 76), (28.5, 72)):
    pon(melodia, t0, campana(m, 2.0), 0.13, 0.4 * np.sin(m))
pon(melodia, 29.0, gota(81, 0.6), 0.2)


def barrido(d, sube=True):
    t = tiempo(d)
    r = rng.standard_normal(len(t))
    e = (t / d) ** 2.6 if sube else np.exp(-t * 3.2)
    return (filtro(r, 1200, 'alto') * (t / d if sube else 1) + filtro(r, 1200) * 0.4) * e


pon(efectos, 2.4, barrido(1.6), 0.10)
pon(efectos, 20.4, barrido(1.6), 0.10)
for t0, v in ((4.0, .20), (22.0, .12), (25.0, .22)):
    pon(efectos, t0, barrido(1.8, False), v)
    tt = tiempo(1.6)
    pon(efectos, t0, np.sin(2 * np.pi * np.cumsum(34 + 46 * np.exp(-tt * 5)) / SR) * np.exp(-tt * 2.6), 0.42)
for t0 in (8.0, 12.0, 16.0, 19.0):
    pon(efectos, t0 - 0.35, barrido(0.35), 0.10)

# El bombo aparta al resto (compresión lateral)
aparta = np.ones(N)
for t0 in BOMBOS:
    i = int(t0 * SR)
    t = tiempo(0.36)[:N - i]
    aparta[i:i + len(t)] = np.minimum(aparta[i:i + len(t)], 1 - 0.72 * np.exp(-t * 9))
abierto = np.interp(np.arange(N) / SR, [0, 2, 4, 8, 22, 25, 30], [0.12, 0.3, 0.75, 1, 1, 0.8, 0.4])[:, None]
colchon = filtro(colchon, 650) * (1 - abierto) + filtro(colchon, 4200) * abierto

seco = colchon * aparta[:, None] + bajo * (0.35 + 0.65 * aparta[:, None]) + bateria + melodia * (0.45 + 0.55 * aparta[:, None]) + efectos
# Sala: respuesta de ruido que se apaga
ti = tiempo(2.4)
ir = np.stack([filtro(rng.standard_normal(len(ti)), 5200) * np.exp(-ti * 2.7) for _ in range(2)], 1)
ir /= np.sqrt((ir ** 2).sum(0))
envio = melodia * 0.55 + colchon * 0.22 + efectos * 0.18 + filtro(bateria, 500, 'alto') * 0.05
L = N + len(ti)
sala = np.fft.irfft(np.fft.rfft(envio, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:N]
eco = np.zeros_like(melodia)
for k, g in ((0.375, .30), (0.75, .15), (1.125, .07)):
    i = int(k * SR)
    eco[i:] += melodia[:-i, ::-1] * g
mezcla = filtro(seco + sala * 0.55 + eco, 28, 'alto')
mezcla = np.tanh(mezcla * 1.55 / np.percentile(np.abs(mezcla), 99.7) * 0.62)
mezcla *= np.interp(np.arange(N) / SR, [0, 0.05, 28.4, 29.95, 30], [0, 1, 1, 0, 0])[:, None]
mezcla *= 0.89 / np.abs(mezcla).max()

salida = sys.argv[1] if len(sys.argv) > 1 else 'liquid-promo.wav'
with wave.open(salida, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mezcla * 32767).astype('<i2').tobytes())
rms = [20 * np.log10(np.sqrt((mezcla[int(a * SR):int(b * SR)] ** 2).mean()) + 1e-9) for a, b in ((0, 4), (4, 8), (8, 22), (22, 25), (25, 29))]
print(salida, 'RMS por tramo:', ' '.join(f'{x:.1f}' for x in rms), 'dB')
