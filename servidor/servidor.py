#!/usr/bin/env python3
"""Servidor de música personal de Liquid (corre en la laptop, 24/7).

- Pegas un enlace (playlist o canción de YouTube, YouTube Music, SoundCloud, Spotify…) en Liquid,
  escribes tu contraseña y la laptop la descarga en .m4a.
- Las canciones quedan en tu biblioteca de Liquid y suenan (o se descargan) desde la laptop.
- Todo pide contraseña: agregar música la pide siempre; escuchar usa un pase que Liquid guarda en tu
  dispositivo al entrar una vez. Nadie más puede escuchar ni descargar.

Los datos viven fuera del repositorio, en LIQUID_DATOS (por defecto ~/LiquidMusica):
    musica/            los archivos de audio (una carpeta por playlist)
    config.json        la contraseña (solo su huella scrypt, nunca el texto) y el secreto de los pases
    biblioteca.json    la lista que lee Liquid (se rehace sola)
    descargadas.txt    lo ya bajado con yt-dlp (no se repite)

Uso:
    python servidor.py --clave     # pone o cambia la contraseña (la pide sin mostrarla)
    python servidor.py             # arranca en 127.0.0.1:8787
"""
import argparse
import base64
import getpass
import hashlib
import hmac
import json
import os
import queue
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path

DATOS = Path(os.environ.get('LIQUID_DATOS', Path.home() / 'LiquidMusica')).expanduser()
MUSICA = DATOS / 'musica'
CONFIG = DATOS / 'config.json'
BIBLIOTECA = DATOS / 'biblioteca.json'
ARCHIVO_YTDLP = DATOS / 'descargadas.txt'
PUERTO = int(os.environ.get('LIQUID_PUERTO', '8787'))
# Desde dónde se abre Liquid (CORS). Se puede ampliar con LIQUID_ORIGENES="https://a,https://b"
ORIGENES = [o.strip() for o in os.environ.get(
    'LIQUID_ORIGENES',
    'https://lukoffmon.github.io,http://localhost:8000,http://127.0.0.1:8000,http://localhost:4173,http://127.0.0.1:4173',
).split(',') if o.strip()]
AUDIO = {'.m4a', '.mp3', '.aac', '.flac', '.ogg', '.opus', '.wav'}
PASE_DIAS = 365


# ---------- Contraseña y pases ----------

def leer_config() -> dict:
    try:
        return json.loads(CONFIG.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {}


def guardar_config(cfg: dict) -> None:
    DATOS.mkdir(parents=True, exist_ok=True)
    tmp = CONFIG.with_suffix('.tmp')
    tmp.write_text(json.dumps(cfg, indent=2), encoding='utf-8')
    tmp.replace(CONFIG)


def huella(clave: str, sal: bytes) -> bytes:
    return hashlib.scrypt(clave.encode('utf-8'), salt=sal, n=2 ** 15, r=8, p=1, maxmem=64 * 1024 * 1024, dklen=32)


def poner_clave(clave: str) -> None:
    cfg = leer_config()
    sal = secrets.token_bytes(16)
    cfg['sal'] = sal.hex()
    cfg['huella'] = huella(clave, sal).hex()
    # Cambiar la contraseña invalida los pases de todos los dispositivos
    cfg['secreto'] = secrets.token_hex(32)
    guardar_config(cfg)


def clave_ok(clave: str) -> bool:
    cfg = leer_config()
    if not cfg.get('huella') or not isinstance(clave, str) or not clave:
        return False
    return hmac.compare_digest(huella(clave, bytes.fromhex(cfg['sal'])).hex(), cfg['huella'])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip('=')


def nuevo_pase() -> str:
    cuerpo = b64(json.dumps({'exp': int(time.time()) + PASE_DIAS * 86400}).encode())
    firma = b64(hmac.new(bytes.fromhex(leer_config()['secreto']), cuerpo.encode(), hashlib.sha256).digest())
    return f'{cuerpo}.{firma}'


def pase_ok(pase: str | None) -> bool:
    if not pase or '.' not in pase:
        return False
    cfg = leer_config()
    if not cfg.get('secreto'):
        return False
    cuerpo, firma = pase.rsplit('.', 1)
    esperada = b64(hmac.new(bytes.fromhex(cfg['secreto']), cuerpo.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(firma, esperada):
        return False
    try:
        datos = json.loads(base64.urlsafe_b64decode(cuerpo + '=' * (-len(cuerpo) % 4)))
    except ValueError:
        return False
    return int(datos.get('exp', 0)) > time.time()


class Freno:
    """Tras 5 contraseñas mal en 10 minutos, espera 10 minutos (contra quien intente adivinarla)."""

    def __init__(self) -> None:
        self.fallos: list[float] = []
        self.lock = threading.Lock()

    def bloqueado(self) -> bool:
        with self.lock:
            ahora = time.time()
            self.fallos = [t for t in self.fallos if ahora - t < 600]
            return len(self.fallos) >= 5

    def fallo(self) -> None:
        with self.lock:
            self.fallos.append(time.time())


freno = Freno()


# ---------- Biblioteca ----------

def duracion_y_datos(ruta: Path) -> tuple[str, str, str]:
    """(duración «m:ss», título, artista) leídos del archivo; vacíos si no se pueden leer."""
    try:
        from mutagen import File as MutagenFile
        audio = MutagenFile(ruta, easy=True)
    except Exception:  # noqa: BLE001 - un archivo raro no debe tumbar la biblioteca
        audio = None
    if not audio:
        return '', '', ''
    seg = int(getattr(audio.info, 'length', 0) or 0)
    dur = f'{seg // 60}:{seg % 60:02d}' if seg else ''
    tags = audio.tags or {}

    def tag(nombre: str) -> str:
        v = tags.get(nombre) if hasattr(tags, 'get') else None
        return (v[0] if isinstance(v, list) and v else v or '').strip() if v else ''

    return dur, tag('title'), tag('artist')


def limpiar_artista(a: str) -> str:
    return re.sub(r'\s*-\s*Topic$', '', a or '').strip()


def rehacer_biblioteca() -> list[dict]:
    """Recorre musica/ y escribe biblioteca.json con las filas que entiende Liquid."""
    MUSICA.mkdir(parents=True, exist_ok=True)
    try:
        previas = {f['src']: f for f in json.loads(BIBLIOTECA.read_text(encoding='utf-8'))}
    except (OSError, ValueError):
        previas = {}
    filas = []
    for ruta in sorted(MUSICA.rglob('*')):
        if ruta.suffix.lower() not in AUDIO or not ruta.is_file():
            continue
        rel = ruta.relative_to(MUSICA).as_posix()
        previa = previas.get(rel)
        if previa and previa.get('_t') == int(ruta.stat().st_mtime):
            filas.append(previa)
            continue
        dur, titulo, artista = duracion_y_datos(ruta)
        nombre = re.sub(r'\s*\[[\w-]{6,}\]$', '', ruta.stem)  # quita el «[id]» de yt-dlp
        if not titulo or not artista:
            partes = nombre.split(' - ', 1)
            if len(partes) == 2:
                artista = artista or partes[0]
                titulo = titulo or partes[1]
        filas.append({
            # El id no cambia nunca para el mismo archivo: favoritas y playlists se guardan por id
            'id': hashlib.sha1(rel.encode('utf-8')).hexdigest()[:14],
            'title': titulo or nombre,
            'artist': limpiar_artista(artista),
            'album': ruta.parent.name if ruta.parent != MUSICA else '',
            'duration': dur,
            'src': rel,
            '_t': int(ruta.stat().st_mtime),
        })
    tmp = BIBLIOTECA.with_suffix('.tmp')
    tmp.write_text(json.dumps(filas, ensure_ascii=False, indent=1), encoding='utf-8')
    tmp.replace(BIBLIOTECA)
    return filas


# ---------- Descargas ----------

trabajos: dict[str, dict] = {}
cola: queue.Queue[str] = queue.Queue()
ENLACE = re.compile(r'^https?://[^\s]+$', re.I)


def nombre_carpeta(texto: str) -> str:
    limpio = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '', texto or '').strip(' .')
    return limpio[:80] or 'Sueltas'


def bajar_spotify(t: dict) -> None:
    """Spotify no deja bajar su audio: spotDL busca cada canción en YouTube Music y la baja de ahí."""
    salida = MUSICA / '{list-name}' / '{artists} - {title}.{output-ext}'
    cmd = [sys.executable, '-m', 'spotdl', 'download', t['url'], '--format', 'm4a', '--bitrate', 'disable',
           '--output', str(salida), '--overwrite', 'skip']
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace')
    for linea in proc.stdout:
        linea = linea.strip()
        m = re.search(r'Found (\d+) songs', linea)
        if m:
            t['total'] = int(m.group(1))
        if linea.startswith('Downloaded') or 'Skipping' in linea:
            t['hechas'] += 1
        t['ultimo'] = linea[-160:]
    if proc.wait() != 0 and not t['hechas']:
        raise RuntimeError(t.get('ultimo') or 'spotDL falló')


def bajar_ytdlp(t: dict) -> None:
    import yt_dlp

    def progreso(d: dict) -> None:
        if d.get('status') == 'finished':
            t['hechas'] += 1
        info = d.get('info_dict') or {}
        if info.get('n_entries'):
            t['total'] = int(info['n_entries'])

    opciones = {
        # .m4a tal cual sale de YouTube (sin recodificar: misma calidad, sin gastar CPU)
        'format': 'bestaudio[ext=m4a]/bestaudio',
        'outtmpl': str(MUSICA / '%(playlist_title|Sueltas)s' / '%(artist,creator,uploader|)s - %(track,title)s [%(id)s].%(ext)s'),
        'postprocessors': [
            {'key': 'FFmpegExtractAudio', 'preferredcodec': 'm4a'},
            {'key': 'FFmpegMetadata', 'add_metadata': True},
        ],
        'download_archive': str(ARCHIVO_YTDLP),
        'ignoreerrors': True,
        'noplaylist': False,
        'quiet': True,
        'no_warnings': True,
        'restrictfilenames': False,
        'windowsfilenames': True,
        'progress_hooks': [progreso],
        'retries': 5,
    }
    with yt_dlp.YoutubeDL(opciones) as ydl:
        ydl.download([t['url']])


def trabajador() -> None:
    while True:
        tid = cola.get()
        t = trabajos[tid]
        t['estado'] = 'descargando'
        antes = len(rehacer_biblioteca())
        try:
            if 'spotify.com' in t['url']:
                bajar_spotify(t)
            else:
                bajar_ytdlp(t)
            t['estado'] = 'listo'
        except Exception as e:  # noqa: BLE001 - se informa en Liquid
            t['estado'] = 'error'
            t['error'] = str(e)[:300]
        finally:
            t['nuevas'] = max(0, len(rehacer_biblioteca()) - antes)
            t['fin'] = time.time()
            cola.task_done()


# ---------- Web ----------

def crear_app():
    from fastapi import FastAPI, HTTPException, Request
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import FileResponse, JSONResponse

    app = FastAPI(title='Liquid · tu laptop', docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ORIGENES,
        allow_methods=['GET', 'POST', 'OPTIONS'],
        allow_headers=['Authorization', 'Content-Type', 'Range'],
        expose_headers=['Content-Range', 'Accept-Ranges', 'Content-Length'],
    )

    def pase_de(req: Request) -> str | None:
        auth = req.headers.get('authorization', '')
        if auth.lower().startswith('bearer '):
            return auth[7:].strip()
        return req.query_params.get('k')

    def exigir_pase(req: Request) -> None:
        if not pase_ok(pase_de(req)):
            raise HTTPException(401, 'Entra con tu contraseña en Liquid.')

    def exigir_clave(clave: str) -> None:
        if freno.bloqueado():
            raise HTTPException(429, 'Demasiados intentos. Espera unos minutos.')
        if not clave_ok(clave):
            freno.fallo()
            raise HTTPException(401, 'Contraseña incorrecta.')

    @app.get('/api/hola')
    def hola():
        return {'liquid': True, 'version': 1}

    @app.post('/api/entrar')
    async def entrar(req: Request):
        cuerpo = await req.json()
        exigir_clave(str(cuerpo.get('clave', '')))
        return {'pase': nuevo_pase()}

    @app.post('/api/importar')
    async def importar(req: Request):
        cuerpo = await req.json()
        # Agregar música pide la contraseña cada vez (no basta el pase)
        exigir_clave(str(cuerpo.get('clave', '')))
        url = str(cuerpo.get('url', '')).strip()
        if not ENLACE.match(url):
            raise HTTPException(400, 'Pega un enlace que empiece por https://')
        tid = uuid.uuid4().hex[:10]
        trabajos[tid] = {'id': tid, 'url': url, 'estado': 'en cola', 'hechas': 0, 'total': 0, 'nuevas': 0,
                         'inicio': time.time(), 'error': ''}
        cola.put(tid)
        return {'trabajo': tid, 'pase': nuevo_pase()}

    @app.get('/api/trabajos')
    def ver_trabajos(req: Request):
        exigir_pase(req)
        recientes = sorted(trabajos.values(), key=lambda t: t['inicio'], reverse=True)[:20]
        return {'trabajos': [{k: v for k, v in t.items() if k != 'ultimo'} for t in recientes]}

    @app.get('/api/biblioteca')
    def biblioteca(req: Request):
        exigir_pase(req)
        try:
            filas = json.loads(BIBLIOTECA.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            filas = rehacer_biblioteca()
        return JSONResponse([{k: v for k, v in f.items() if not k.startswith('_')} for f in filas],
                            headers={'Cache-Control': 'no-store'})

    @app.get('/musica/{ruta:path}')
    def musica(ruta: str, req: Request):
        exigir_pase(req)
        archivo = (MUSICA / ruta).resolve()
        # Nada fuera de la carpeta de música
        if MUSICA.resolve() not in archivo.parents or not archivo.is_file() or archivo.suffix.lower() not in AUDIO:
            raise HTTPException(404, 'No está.')
        tipo = {'.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.aac': 'audio/aac', '.flac': 'audio/flac',
                '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav'}[archivo.suffix.lower()]
        cabeceras = {'Cache-Control': 'private, max-age=604800'}
        if req.query_params.get('descargar'):
            return FileResponse(archivo, media_type=tipo, filename=archivo.name, headers=cabeceras)
        return FileResponse(archivo, media_type=tipo, headers=cabeceras)

    return app


def main() -> None:
    ap = argparse.ArgumentParser(description='Servidor de música personal de Liquid')
    ap.add_argument('--clave', action='store_true', help='pone o cambia la contraseña')
    ap.add_argument('--clave-stdin', action='store_true', help='lee la contraseña de la entrada (para instaladores)')
    args = ap.parse_args()
    if args.clave or args.clave_stdin:
        if args.clave_stdin:
            clave = sys.stdin.readline().rstrip('\r\n')
        else:
            clave = getpass.getpass('Contraseña nueva: ')
            if clave != getpass.getpass('Repítela: '):
                sys.exit('No coinciden.')
        if len(clave) < 8:
            sys.exit('Usa al menos 8 caracteres.')
        poner_clave(clave)
        print('Contraseña guardada (solo su huella).')
        return
    if not leer_config().get('huella'):
        sys.exit('Falta la contraseña: ejecuta  python servidor.py --clave')
    if not shutil.which('ffmpeg'):
        print('Aviso: falta ffmpeg; las descargas pueden fallar.', file=sys.stderr)
    MUSICA.mkdir(parents=True, exist_ok=True)
    rehacer_biblioteca()
    threading.Thread(target=trabajador, daemon=True).start()
    import uvicorn
    uvicorn.run(crear_app(), host='127.0.0.1', port=PUERTO, log_level='warning', proxy_headers=True)


if __name__ == '__main__':
    main()
