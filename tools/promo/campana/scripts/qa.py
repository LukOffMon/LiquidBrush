"""python scripts/qa.py salida/LIQUID_FINAL_60S.mp4"""
import json
import re
import subprocess
import sys
import tempfile
from fractions import Fraction
from pathlib import Path

import cv2
import numpy as np
from scipy.io import wavfile
from scipy.signal import correlate

ROOT = Path(__file__).resolve().parents[1]
RATE = 48000
W, H = 108, 192


def run(*args):
    p = subprocess.run(args, capture_output=True)
    log = p.stderr.decode(errors='replace')
    if p.returncode:
        raise RuntimeError(log.strip()[-500:] or args[0])
    return p.stdout, log


def atoms(path):
    offsets = {}
    end = path.stat().st_size
    with path.open('rb') as f:
        while f.tell() < end:
            pos = f.tell()
            size = int.from_bytes(f.read(4), 'big')
            name = f.read(4)
            if size == 1:
                size = int.from_bytes(f.read(8), 'big')
            elif size == 0:
                size = end - pos
            if not f.tell() <= pos + size <= end:
                raise ValueError('Átomo MP4 inválido')
            offsets.setdefault(name, pos)
            f.seek(pos + size)
    return offsets.get(b'moov'), offsets.get(b'mdat')


def compare_audio(samples, start, check):
    rate, ref = wavfile.read(ROOT / 'remotion/public/musica.wav')
    if rate != RATE:
        raise ValueError(f'musica.wav a {rate} Hz')
    if ref.ndim == 2:
        ref = ref.mean(axis=1, dtype=np.float32)
    ref = ref.astype(np.float32)
    samples -= samples.mean()
    ref -= ref.mean()
    # La normalización global penaliza las coincidencias parciales.
    norm = np.linalg.norm(samples) * np.linalg.norm(ref)
    if not norm:
        raise ValueError('Sin señal para correlacionar')
    corr = correlate(samples, ref, method='fft')
    peak = int(corr.argmax())
    delay = (peak - len(ref) + 1) / RATE + start
    check('Desfase < 10 ms', f'{delay*1000:+.3f} ms', abs(delay) < .010)
    check('Correlación > 0.98', f'{corr[peak]/norm:.6f}', corr[peak]/norm > .98)


def frames(raw, fps, check):
    images = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    check('Cuadros', len(images), len(images) == 1800)
    black = frozen = longest_black = longest_frozen = 0
    delta = np.zeros(len(images))
    previous = anchor = None
    for i, image in enumerate(images):
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        mean, std = cv2.meanStdDev(gray)
        black = black + 1 if mean.item() < 2 and std.item() < 1 else 0
        longest_black = max(longest_black, black)
        # Comparar con el inicio evita acumular movimiento lento como congelación.
        if anchor is None or sum(cv2.mean(cv2.absdiff(image, anchor))[:3]) / 3 > .35:
            anchor = image
            frozen = 0
        frozen += 1
        longest_frozen = max(longest_frozen, frozen)
        hist = cv2.calcHist([image], [0, 1, 2], None, [16]*3, [0, 256]*3)
        if previous is not None:
            delta[i] = cv2.compareHist(previous, hist, cv2.HISTCMP_BHATTACHARYYA)
        previous = hist
    for label, count, limit in [('Negro', longest_black, .5), ('Congelado', longest_frozen, .4)]:
        check(f'{label} máximo', f'{count/fps:.3f} s ({count} cuadros)', count/fps <= limit)
    shots = json.loads((ROOT / 'SHOT_LIST.json').read_text(encoding='utf-8-sig'))
    for shot in shots[1:]:
        target = shot['desde_cuadro']
        if 'transicion' in shot:
            check(f'Corte {target}', 'transición, sin corte duro', None)
            continue
        lo = max(1, target - 6)
        window = delta[lo:target + 7]
        if not window.size:
            check(f'Corte {target}', 'fuera de vídeo', False)
            continue
        index = lo + int(window.argmax())
        # Exigir un salto aislado frente al movimiento habitual del plano.
        hard = delta[index] >= max(.20, 2 * np.median(window))
        value = f'{index} ({index-target:+d})' if hard else 'sin corte claro'
        check(f'Corte {target}', f'{value}, D={delta[index]:.3f}', hard and abs(index-target) <= 1)


def audit(path, check):
    data, _ = run('ffprobe', '-v', 'error', '-show_streams', '-show_packets',
                  '-show_entries', 'packet=stream_index,pts,duration', '-of', 'json', path)
    info = json.loads(data)
    video, audio = [next(s for s in info['streams'] if s['codec_type'] == kind)
                    for kind in ('video', 'audio')]
    for stream, fields in [(video, dict(codec_name='h264', pix_fmt='yuv420p',
                                        color_primaries='bt709', color_transfer='bt709',
                                        color_space='bt709')),
                           (audio, dict(codec_name='aac', sample_rate='48000'))]:
        for key, expected in fields.items():
            value = stream.get(key, 'ausente')
            check(f"{stream['codec_type']} {key}", value, value == expected)
        duration = int(stream['duration_ts']) * Fraction(stream['time_base'])
        check('Duración ' + stream['codec_type'], f'{float(duration):.6f} s',
              abs(duration - 60) <= Fraction(1, 30))
    size = (video['width'], video['height'])
    check('Resolución', '%dx%d' % size, size == (1080, 1920))
    packets = [p for p in info['packets'] if p['stream_index'] == video['index']]
    pts = sorted(int(p['pts']) for p in packets)
    tick = Fraction(1, 30) / Fraction(video['time_base'])
    bad = sum(b-a != tick for a, b in zip(pts, pts[1:]))
    bad_duration = sum(int(p.get('duration', 0)) != tick for p in packets)
    fps = video['avg_frame_rate']
    check('FPS constantes', f'{fps}, {bad} intervalos y {bad_duration} duraciones irregulares',
          fps == '30/1' and bad == bad_duration == 0)
    bitrate = int(audio.get('bit_rate', 0))
    check('AAC kb/s', f'{bitrate/1000:.3f}', bitrate >= 256000)
    moov, mdat = atoms(path)
    check('Faststart', f'moov={moov}, mdat={mdat}', None not in (moov, mdat) and moov < mdat)

    # El PCM temporal permite sacar ambas pistas en una pasada sin bloquear las tuberías.
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        pcm = Path(tmp) / 'audio.f32'
        raw, log = run('ffmpeg', '-hide_banner', '-nostats', '-nostdin', '-xerror', '-i', path,
                       '-map', '0:v:0', '-vf', f'scale={W}:{H}:flags=area',
                       '-fps_mode', 'passthrough', '-pix_fmt', 'bgr24', '-f', 'rawvideo', 'pipe:1',
                       '-map', '0:a:0', '-af', 'ebur128=peak=true:framelog=verbose',
                       '-ac', '1', '-ar', str(RATE), '-f', 'f32le', pcm)
        samples = np.fromfile(pcm, '<f4')
    frames(raw, float(Fraction(fps)), check)
    for key, unit in [('I', 'LUFS'), ('Peak', 'dBTP')]:
        values = re.findall(rf'(?m)^\s*{key}:\s*([-+.\dinf]+)', log)
        check(unit, values[-1] if values else 'sin lectura', None)
    compare_audio(samples, float(audio['start_time']) - float(video['start_time']), check)


def main():
    print('| Prueba | Estado | Medición |\n|---|---|---|')
    failures = []

    def check(name, value, ok):
        status = 'INFO' if ok is None else 'PASA' if ok else 'FALLA'
        if status == 'FALLA':
            failures.append(name)
        print(f'| {name} | {status} | {value} |')

    try:
        audit(Path(sys.argv[1]).resolve(strict=True), check)
    except Exception as error:
        check('Análisis', ' '.join(str(error).split()) or type(error).__name__, False)
    return int(bool(failures))


if __name__ == '__main__':
    sys.exit(main())
