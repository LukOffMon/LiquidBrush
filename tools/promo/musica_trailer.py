"""Música original del tráiler: 60 s a 120 pulsos por minuto, con los instrumentos de musica.py.

    python tools/promo/musica_trailer.py tools/promo/salida/trailer.wav

Guion: 0-8 s cuatro gotas y suspenso · 8-40 ritmo · 40-44 ocho golpes · 44-50 pausa y subida · 50-55 clímax · 55-60 cierre.
"""
import sys
import wave
from pathlib import Path

# Los instrumentos son lo que hay en musica.py antes de la canción
exec(Path(__file__).with_name('musica.py').read_text(encoding='utf8').split('ACORDES =')[0].replace('DUR = 30.0', 'DUR = 60.0'))

ACORDES = [[57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [48, 55, 59, 62, 64], [55, 59, 62, 64, 69]]  # Am9 Fmaj9 Cmaj9 G6
colchon, bajo, bateria, melodia, efectos = (pista() for _ in range(5))
RITMO = lambda s: 8 <= s < 44 or 50 <= s < 52


def barrido(d, sube=True):
    t = tiempo(d)
    r = rng.standard_normal(len(t))
    e = (t / d) ** 2.6 if sube else np.exp(-t * 3.2)
    return (filtro(r, 1200, 'alto') * (t / d if sube else 1) + filtro(r, 1200) * 0.4) * e


def impacto(t0, v=1.0):
    """Golpe de cine: subgrave que cae, aire y un metal lejano."""
    t = tiempo(2.6)
    pon(efectos, t0, np.sin(2 * np.pi * np.cumsum(32 + 58 * np.exp(-t * 6)) / SR) * np.exp(-t * 1.9), 0.62 * v)
    pon(efectos, t0, barrido(1.8, False), 0.24 * v)
    pon(efectos, t0, sum(np.sin(2 * np.pi * 110 * k * t) / k ** 0.7 for k in (1, 2.76, 5.4, 8.93)) * np.exp(-t * 3.4), 0.07 * v)


# Colchón y bajo
for c in range(30):
    ini = c * 2.0
    ac = ACORDES[c % 4]
    if ini >= 52:
        ac = [[53, 57, 60, 64, 67], [55, 59, 62, 67, 71], [57, 60, 64, 71, 76], [57, 60, 64, 71, 76]][c - 26]
    t = tiempo(2.5)
    env = np.minimum(1, t / 0.25) * np.minimum(1, np.maximum(0, 2.5 - t) / 0.5)
    if c == 3:
        env *= np.minimum(1, np.maximum(0, 1.45 - t) / 0.1)  # el silencio antes de la caída
    for j, m in enumerate(ac):
        for det, pan in ((-0.07, -0.8), (0.06, 0.8), (0.0, 0)):
            pon(colchon, ini, sierra(hz(m + det), 2.5, 14) * env, 0.027, pan * (0.5 + 0.1 * j))
    for paso, dur in ((0, .4), (.5, .2), (.75, .2), (1.0, .4), (1.5, .2), (1.75, .2)):
        if not RITMO(ini) or 16 <= ini < 18:
            continue
        tt = tiempo(dur)
        raiz = hz(ac[0] - 12 if ac[0] - 12 > 40 else ac[0])
        x = (np.sin(2 * np.pi * raiz * tt) + 0.6 * np.sin(4 * np.pi * raiz * tt) + 0.3 * np.sin(6 * np.pi * raiz * tt)) * np.exp(-tt * 3) * np.minimum(1, tt * 200) * np.minimum(1, (dur - tt) * 60)
        pon(bajo, ini + paso, np.tanh(1.8 * x), 0.30)
    # Acordes a contratiempo: el empuje de la parte fuerte
    if RITMO(ini) and not 16 <= ini < 20 and ini < 40:
        for paso in (0.25, 0.75, 1.125, 1.625):
            tt = tiempo(0.22)
            for j, m in enumerate(ac[1:]):
                pon(melodia, ini + paso, sierra(hz(m + 12), 0.22, 12) * np.exp(-tt * 15) * np.minimum(1, tt * 400), 0.022 if ini < 20 else 0.032, 0.7 * (-1) ** j)

# Batería
BOMBOS = [b * PULSO for b in range(16, 88) if not 33 <= b < 36] + [b * PULSO for b in range(100, 104)] + [52.0, 53.0, 54.0, 55.0]
for t0 in BOMBOS:
    pon(bateria, t0, bombo(), 0.74)
for b in list(range(16, 88)) + list(range(100, 104)):
    if b % 2 and not 32 <= b < 36:
        pon(bateria, b * PULSO, palmada(), 0.42)
    pon(bateria, b * PULSO + 0.25, plato(0.16, 26), 0.17, 0.25)
    if b >= 24:
        for k in (0.125, 0.375):
            pon(bateria, b * PULSO + k, plato(0.06, 70), 0.075, -0.35)
for fin, d in ((16, 1), (20, 1), (28, 1), (36, 1), (40, 1), (50, 2), (52, .5)):  # redobles que empujan al corte
    n = int(d * 8)
    for k in range(n):
        pon(bateria, fin - d + k * 0.125, palmada(), (0.08 + 0.26 * k / n) * (0.7 if d == 1 else 1))
for k in range(24):  # subida final: cada vez más junta
    pon(bateria, 48.5 + 1.5 * (1 - (1 - k / 24) ** 1.8), palmada(), 0.05 + 0.012 * k, 0.5 * np.sin(k))

# Las cuatro gotas y el latido
for t0, m in ((1.0, 69), (2.0, 72), (3.0, 76), (4.0, 79)):
    pon(melodia, t0, gota(m, 0.7), 0.42, (t0 - 2.5) * 0.4)
    pon(efectos, t0, bombo(), 0.42)
for t0 in (0.0, 5.0, 5.5, 6.0, 6.25, 6.5, 6.75, 7.0, 7.125, 7.25, 7.375):
    pon(efectos, t0, filtro(bombo(), 160), 0.55)
for k in range(9):
    pon(melodia, 5.05 + k * 0.1, gota(72 + 2 * k, 0.3), 0.11, 0.7 * np.sin(k * 2))

# Melodía de campanas
PASOS = [0, 0.25, 0.5, 0.875, 1.0, 1.25, 1.625, 1.75]
FORMA = [4, 2, 3, 1, 4, 3, 2, 4]
for c in range(4, 26):
    ac = ACORDES[c % 4]
    pausa = 22 <= c < 25
    for k, (p, g) in enumerate(zip(PASOS, FORMA)):
        if pausa and k % 2:
            continue
        pon(melodia, c * 2 + p, campana(ac[g] + 12 + (12 if k == 4 and c % 2 else 0), 1.8 if pausa else 1.1), 0.15 if pausa else 0.105, 0.55 * np.sin(k * 2.1 + c))
for c in range(10, 20):  # desde el 20, un canto encima
    for p, g, d in ((0, 3, .7), (0.75, 4, .4), (1.25, 2, .7)):
        tt = tiempo(d)
        m = ACORDES[c % 4][g] + 12
        pon(melodia, c * 2 + p, sum(sierra(hz(m + x), d, 16) for x in (-.08, .08)) * np.minimum(1, tt * 60) * np.exp(-tt * 3.2) * np.minimum(1, (d - tt) * 30), 0.026, 0.2)
for k in range(8):  # ocho golpes del montaje
    pon(melodia, 40 + k * .5, sum(sierra(hz(m + (k % 4 // 2) * 2), 0.4, 18) for m in (57, 64, 69, 76)) * np.exp(-tiempo(0.4) * 9), 0.045)
for i, t0 in enumerate((52.0, 53.0, 54.0)):  # Gratis · Sin anuncios · Open source
    for m in ([53, 60, 64, 69], [55, 62, 67, 71], [57, 64, 69, 76])[i]:
        pon(melodia, t0, sierra(hz(m), 0.8, 18) * np.exp(-tiempo(0.8) * 4.5), 0.085, 0.4 if m % 2 else -0.4)
for t0, m in ((55.0, 81), (55.5, 84), (56.0, 88), (56.5, 83), (57.0, 81), (57.75, 76), (58.5, 72)):
    pon(melodia, t0, campana(m, 2.0), 0.13, 0.4 * np.sin(m))

# Efectos: subidas, cortes e impactos
for fin, d, v in ((7.55, 2.6, .20), (12, 1, .1), (16, 1.2, .12), (24, 1, .1), (32, 1, .1), (44, 1, .1), (50, 3.5, .24), (55, .8, .14)):
    pon(efectos, fin - d, barrido(d), v)
for t0 in (12, 16, 20, 24, 28, 32, 36, 40):
    pon(efectos, t0, barrido(0.9, False), 0.12)
for k in range(1, 8):
    pon(efectos, 40 + k * .5 - .12, barrido(0.12), 0.12, (-1) ** k * 0.5)
for t0, v in ((8.0, 1.2), (20.0, .6), (32.0, .6), (44.0, 1.0), (50.0, 1.2), (52.0, .7), (53.0, .7), (54.0, .8), (55.0, 1.1)):
    impacto(t0, v)

# El bombo aparta al resto (compresión lateral)
aparta = np.ones(N)
for t0 in BOMBOS:
    i = int(t0 * SR)
    t = tiempo(0.36)[:N - i]
    aparta[i:i + len(t)] = np.minimum(aparta[i:i + len(t)], 1 - 0.72 * np.exp(-t * 9))
abierto = np.interp(np.arange(N) / SR, [0, 5, 7.4, 8, 16, 16.1, 20, 40, 44, 44.2, 50, 52, 55, 60], [0.05, 0.15, 0.7, 0.85, 1, 0.35, 1, 1, 1, 0.3, 1, 1, 0.8, 0.4])[:, None]
colchon = filtro(colchon, 650) * (1 - abierto) + filtro(colchon, 4600) * abierto
seco = colchon * aparta[:, None] + bajo * (0.35 + 0.65 * aparta[:, None]) + bateria + melodia * (0.45 + 0.55 * aparta[:, None]) + efectos
ti = tiempo(2.6)
ir = np.stack([filtro(rng.standard_normal(len(ti)), 5200) * np.exp(-ti * 2.5) for _ in range(2)], 1)
ir /= np.sqrt((ir ** 2).sum(0))
envio = melodia * 0.55 + colchon * 0.22 + efectos * 0.16 + filtro(bateria, 500, 'alto') * 0.06
L = 2 ** int(np.ceil(np.log2(N + len(ti))))
sala = np.fft.irfft(np.fft.rfft(envio, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:N]
eco = np.zeros_like(melodia)
for k, g in ((0.375, .30), (0.75, .15), (1.125, .07)):
    i = int(k * SR)
    eco[i:] += melodia[:-i, ::-1] * g
mezcla = filtro(seco + sala * 0.55 + eco, 28, 'alto')
mezcla = np.tanh(mezcla * 1.6 / np.percentile(np.abs(mezcla), 99.7) * 0.62)
mezcla *= np.interp(np.arange(N) / SR, [0, 0.03, 7.62, 7.72, 7.98, 7.995, 58.2, 59.95, 60], [0, 1, 1, .06, .02, 1, 1, 0, 0])[:, None]
mezcla *= 0.89 / np.abs(mezcla).max()

with wave.open(sys.argv[1] if len(sys.argv) > 1 else 'trailer.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mezcla * 32767).astype('<i2').tobytes())
print('RMS:', ' '.join(f'{a}-{b}s {20 * np.log10(np.sqrt((mezcla[int(a * SR):int(b * SR)] ** 2).mean()) + 1e-9):.1f}' for a, b in ((0, 5), (5, 7), (8, 16), (16, 20), (20, 40), (40, 44), (44, 50), (50, 55), (55, 59))), 'dB')
