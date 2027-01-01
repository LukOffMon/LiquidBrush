"""Pistas y mapas de los dos anuncios cortos, a partir de los vídeos con las canciones.

    python scripts/pistas.py <video canción 1> <video canción 2>

CAZA: la canción entera más una segunda vuelta de su propio estribillo. El redoble de 29,86 s es el de 9,65 s, así que
      tras 30,33 s entra otra vez 10,12 s y el corte cae en un golpe. Después salta al respiro final (4 compases = 10,106 s).
GRITO: la canción hasta 17,33 s. En los dos se quita la cortinilla de TikTok y se añade una cola de reverberación.
"""
import json
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

RAIZ = Path(__file__).resolve().parent.parent
SR, FPS = 48000, 30


def pega(x, trozos):
    n = int(.006 * SR)
    sal = np.zeros((0, 2))
    for a, b in trozos:
        t = x[int(a * SR):int(b * SR) + n].copy()
        k = min(n, len(t))
        if len(sal):
            r = np.linspace(0, 1, n)[:, None]
            t[:n] = t[:n] * r + sal[-n:] * (1 - r)
            sal = sal[:-n]
        sal = np.concatenate([sal, t])
    sal[-k:] *= np.linspace(1, 0, k)[:, None]
    return sal


def cola(x, total, nivel):
    """Reverberación solo del último medio segundo: el golpe final se queda en el aire."""
    n = int(2.6 * SR)
    ruido = np.random.default_rng(7).standard_normal((n, 2)) * np.exp(-np.arange(n) / SR * 2.6)[:, None]
    ruido = np.stack([np.convolve(ruido[:, c], np.ones(9) / 9, 'same') for c in (0, 1)], 1)
    a = int(.5 * SR)
    seco = x[-a:]
    m = a + n
    hum = np.fft.irfft(np.fft.rfft(seco, m, axis=0) * np.fft.rfft(ruido, m, axis=0), m, axis=0)
    hum *= nivel * np.abs(seco).max() / np.abs(hum).max()
    y = np.zeros((int(total * SR), 2))
    y[:len(x)] = x
    i = len(x) - a
    k = min(m, len(y) - i)
    y[i:i + k] += hum[:k]
    y[-int(.25 * SR):] *= np.linspace(1, 0, int(.25 * SR))[:, None]
    return y


def mapa(nombre, y, pico=.87):
    y = y * pico / np.abs(y).max()  # sin recortes: la segunda canción llega a 1,09
    m, h = y.mean(1).astype('f4'), 256
    X = np.abs(librosa.stft(m, n_fft=2048, hop_length=h))
    f, t = librosa.fft_frequencies(sr=SR, n_fft=2048), np.arange(X.shape[1]) * h / SR
    cuadros = round(len(y) / SR * FPS)
    e = {}
    for k, (a, z) in {'grave': (25, 130), 'medio': (300, 4000), 'agudo': (6000, 15000)}.items():
        v = np.interp((np.arange(cuadros) + .5) / FPS, t, np.sqrt((X[(f >= a) & (f < z)] ** 2).mean(0)))
        e[k] = [round(float(q), 3) for q in np.clip(v / np.percentile(v, 97), 0, 1)]
    ataque = librosa.onset.onset_strength(S=librosa.power_to_db(X ** 2, ref=np.max), sr=SR)
    g = librosa.onset.onset_detect(onset_envelope=ataque, sr=SR, hop_length=h, units='time', delta=.12)
    sf.write(RAIZ / f'remotion/public/{nombre}.wav', y, SR, subtype='PCM_16')
    (RAIZ / f'MAPA_{nombre.upper()}.json').write_text(json.dumps({'duracion': len(y) / SR, 'cuadros': cuadros, 'golpes': [round(float(q), 3) for q in g], 'envolventes': e}), encoding='utf8')
    print(nombre, cuadros, 'cuadros · pico', round(float(np.abs(y).max()), 3), '\n', np.round(g, 2).tolist())


def lee(v):
    d = subprocess.run(['ffmpeg', '-v', 'error', '-i', v, '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(d, 'f4').reshape(-1, 2).astype('f8')


a, b = lee(sys.argv[1]), lee(sys.argv[2])
C4 = 10.106
mapa('caza', cola(pega(a, [(0, 30.33), (10.12, 19.17), (19.17 + C4, 30.77)]), 44.0, .5))
mapa('grito', cola(pega(b, [(0, 17.33)]), 19.6, .5), .74)  # al comprimir a AAC sube 1,2 dB
