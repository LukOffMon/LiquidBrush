"""Control de los entregables cortos: python scripts/qa_corto.py  (mide los archivos exportados, no el código)."""
import json
import re
import subprocess
from pathlib import Path

import numpy as np

R = Path(__file__).resolve().parent.parent
O = R / 'salida/corto'


def corre(*a):
    return subprocess.run(a, capture_output=True, check=True)


def pcm(f):
    return np.frombuffer(corre('ffmpeg', '-v', 'error', '-i', str(f), '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', '-').stdout, 'f4')


for nombre, pista, cuadros in (('LIQUID_GRITO', 'grito', 588), ('LIQUID_DEPREDADOR', 'caza', 1320)):
    f = O / f'{nombre}.mp4'
    i = json.loads(corre('ffprobe', '-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', str(f)).stdout)
    v = next(s for s in i['streams'] if s['codec_type'] == 'video')
    e = corre('ffmpeg', '-hide_banner', '-nostats', '-i', str(f), '-vf', 'blackdetect=d=0.5:pix_th=0.04,freezedetect=n=-60dB:d=0.7', '-af', 'ebur128=peak=true', '-f', 'null', '-').stderr.decode('utf8', 'ignore')
    a, b = pcm(f), pcm(R / f'remotion/public/{pista}.wav')
    n = min(len(a), len(b))
    c = np.fft.irfft(np.fft.rfft(a[:n], 2 * n) * np.conj(np.fft.rfft(b[:n], 2 * n)))
    k = int(np.argmax(c))
    ms = (k if k < n else k - 2 * n) / 8
    ok = {
        '1080x1920 a 30': (v['width'], v['height'], v['r_frame_rate']) == (1080, 1920, '30/1'), 'cuadros': int(v['nb_read_packets']) == cuadros,
        'bt709': v.get('color_space') == v.get('color_transfer') == 'bt709', 'desfase < 20 ms': abs(ms) < 20, 'menos de 30 MB': f.stat().st_size < 30e6,
        'pico < 0 dBTP': float(re.findall(r'Peak:\s+(-?[\d.]+)', e)[-1]) < 0,
    }
    print(nombre, 'PASA' if all(ok.values()) else 'FALLA', {q: w for q, w in ok.items() if not w}, f'{f.stat().st_size / 1e6:.1f} MB', f'desfase {ms} ms', re.findall(r'I:\s+(-[\d.]+ LUFS)', e)[-1], 'pico', re.findall(r'Peak:\s+(-?[\d.]+)', e)[-1])
    print('  negros:', re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', e), 'congelados:', re.findall(r'freeze_start: ([\d.]+)', e))
