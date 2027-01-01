"""Extrae la pista del vídeo original y escribe AUDIO_MAP.json (rejilla, secciones, transitorios y envolventes por cuadro).

    python scripts/audio_map.py <video.mp4>
"""
import json
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
WAV = RAIZ / 'remotion/public/musica.wav'
FPS, DUR, H = 30, 60, 256
FRASE = 7.935  # 16 pulsos; medido por autocorrelación (0,993 · 1,985 · 3,965 · 7,935 s)
PULSO = FRASE / 16

# Solo los 60 s de canción: lo que sigue en el vídeo es la cortinilla de TikTok. 30 ms de salida evitan el chasquido.
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', sys.argv[1], '-vn', '-af', f'atrim=0:{DUR},apad=whole_dur={DUR},afade=t=out:st=59.94:d=0.06', '-ar', '48000', '-c:a', 'pcm_s16le', str(WAV)], check=True)
y, sr = librosa.load(WAV, sr=None, mono=True)
X = np.abs(librosa.stft(y, n_fft=2048, hop_length=H))
f = librosa.fft_frequencies(sr=sr, n_fft=2048)
t = np.arange(X.shape[1]) * H / sr
bandas = {'grave': (25, 130), 'medio': (1500, 5000), 'agudo': (7000, 15000)}


def flujo(a, z):
    L = np.log1p(20 * X[(f >= a) & (f < z)])
    d = np.maximum(0, np.diff(L, axis=1, prepend=L[:, :1])).mean(0)
    return d / d.max()


def envolvente(a, z):
    e = np.sqrt((X[(f >= a) & (f < z)] ** 2).mean(0))
    e = np.interp(np.arange(FPS * DUR) / FPS, t, e)
    lo, hi = np.percentile(e, [5, 98])
    return [round(float(v), 3) for v in np.clip((e - lo) / (hi - lo), 0, 1)]


trans = {}
for k, b in bandas.items():
    v = flujo(*b)
    p = librosa.util.peak_pick(v, pre_max=18, post_max=18, pre_avg=60, post_avg=60, delta=.14, wait=30)
    trans[k] = [round(float(t[i]), 3) for i in p]

secciones = [
    (0, 'Bucle desnudo: bajo y sintetizador, casi sin agudos', 'contemplación'),
    (1, 'Repite la frase; desde 12,5 s asoman los platos', 'tensión que sube'),
    (2, 'DROP: entran los platos en semicorcheas y el bajo completo', 'energía'),
    (3, 'Segunda vuelta del ritmo completo', 'energía sostenida'),
    (4, 'Se va la melodía: quedan bajo y platos', 'tensión seca'),
    (5, 'La melodía vuelve a trozos y se completa en 44 s', 'clímax'),
    (6, 'Se van los platos: bucle desnudo', 'respiro'),
    (7, 'Vuelve el ritmo; la canción se corta en seco en 60,0', 'resolución'),
]
mapa = {
    'duracion': DUR, 'fps': FPS, 'bpm': round(60 / PULSO, 2), 'pulso_s': round(PULSO, 5), 'compas_s': round(PULSO * 4, 4), 'frase_s': FRASE,
    'pulsos': [round(i * PULSO, 3) for i in range(int(DUR / PULSO) + 1)],
    'secciones': [{'desde': round(n * FRASE, 3), 'hasta': round(min(DUR, (n + 1) * FRASE), 3), 'que_pasa': q, 'papel': p} for n, q, p in secciones],
    'transitorios': trans, 'envolventes': {k: envolvente(*b) for k, b in bandas.items()},
}
# Comprobación: los cortes de frase tienen que caer cerca de un ataque real
ataques = np.array(sorted(sum(trans.values(), [])))
desvio = [round(float(ataques[np.argmin(abs(ataques - s['desde']))] - s['desde']), 3) for s in mapa['secciones']]
mapa['desvio_frase_s'] = desvio
assert max(map(abs, desvio)) < .09, desvio
(RAIZ / 'AUDIO_MAP.json').write_text(json.dumps(mapa, ensure_ascii=False), encoding='utf8')
print(mapa['bpm'], 'BPM · desvíos', desvio, {k: len(v) for k, v in trans.items()})
