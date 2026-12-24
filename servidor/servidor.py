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
    listas.json        el nombre que le pusiste a cada playlist (si no, el de la carpeta)
    pendientes.json    los enlaces sin terminar (siguen solos si la laptop se reinicia)
    ordenes.json       el orden de cada playlist y qué canciones pone Liquid (no se bajan otra vez)
    miradas/           las listas leídas antes de descargar (se borran a los 2 días)

Uso:
    python servidor.py --clave     # pone o cambia la contraseña (la pide sin mostrarla)
    python servidor.py             # arranca en 127.0.0.1:8787
"""
import argparse
import asyncio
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
LISTAS = DATOS / 'listas.json'
PENDIENTES = DATOS / 'pendientes.json'
ORDENES = DATOS / 'ordenes.json'
MIRADAS = DATOS / 'miradas'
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


def leer_json(ruta: Path, defecto):
    try:
        datos = json.loads(ruta.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return defecto
    return datos if isinstance(datos, type(defecto)) else defecto


def guardar_json(ruta: Path, datos) -> None:
    DATOS.mkdir(parents=True, exist_ok=True)
    tmp = ruta.with_suffix('.tmp')
    tmp.write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding='utf-8')
    tmp.replace(ruta)


def guardar_config(cfg: dict) -> None:
    guardar_json(CONFIG, cfg)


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

FICHA = 2  # se sube al leer datos nuevos de los archivos: las fichas viejas se vuelven a leer
candado = threading.RLock()


def ficha(ruta: Path) -> dict:
    """Lo que dicen las etiquetas del archivo (vacío lo que falte)."""
    datos = {'duracion': '', 'titulo': '', 'artista': '', 'album': '', 'genero': '', 'anio': ''}
    try:
        from mutagen import File as MutagenFile
        audio = MutagenFile(ruta, easy=True)
    except Exception:  # noqa: BLE001 - un archivo raro no debe tumbar la biblioteca
        audio = None
    if audio is None:
        return datos
    seg = int(getattr(audio.info, 'length', 0) or 0)
    datos['duracion'] = f'{seg // 60}:{seg % 60:02d}' if seg else ''
    tags = audio.tags if audio.tags is not None else {}

    def tag(nombre: str) -> str:
        try:
            v = tags.get(nombre)
        except (KeyError, ValueError):
            return ''
        v = v if isinstance(v, list) else [v] if v else []
        return ', '.join(x for x in (str(i).strip() for i in v) if x)

    datos.update(titulo=tag('title'), artista=tag('artist'), album=tag('album'), genero=tag('genre'),
                 anio=(re.match(r'\d{4}', tag('date')) or [''])[0])
    return datos


def portada(ruta: Path) -> tuple[bytes, str] | None:
    """La portada que va dentro del archivo: (imagen, tipo)."""
    try:
        from mutagen import File as MutagenFile
        audio = MutagenFile(ruta)
        if audio is None:
            return None
        if getattr(audio, 'pictures', None):  # FLAC
            datos = bytes(audio.pictures[0].data)
        elif audio.tags is None:
            return None
        elif 'covr' in audio.tags:  # M4A
            datos = bytes(audio.tags['covr'][0])
        else:  # MP3
            apic = audio.tags.getall('APIC') if hasattr(audio.tags, 'getall') else []
            if not apic:
                return None
            datos = bytes(apic[0].data)
    except Exception:  # noqa: BLE001
        return None
    # Solo imágenes de verdad: el tipo sale de los primeros bytes, no de lo que diga el archivo
    if datos[:3] == b'\xff\xd8\xff':
        return datos, 'image/jpeg'
    if datos[:8] == b'\x89PNG\r\n\x1a\n':
        return datos, 'image/png'
    return None


def limpiar_artista(a: str) -> str:
    return re.sub(r'\s*-\s*Topic$', '', a or '').strip()


def rehacer_biblioteca() -> list[dict]:
    """Recorre musica/ y escribe biblioteca.json con las filas que entiende Liquid."""
    with candado:
        MUSICA.mkdir(parents=True, exist_ok=True)
        guardadas = leer_json(BIBLIOTECA, [])
        previas = {f['src']: f for f in guardadas if isinstance(f, dict) and 'src' in f}
        filas = []
        for ruta in sorted(MUSICA.rglob('*')):
            try:
                if ruta.suffix.lower() not in AUDIO or not ruta.is_file():
                    continue
                cambio = int(ruta.stat().st_mtime)
            except OSError:  # spotDL lo acaba de mover o borrar
                continue
            rel = ruta.relative_to(MUSICA).as_posix()
            previa = previas.get(rel)
            if previa and previa.get('_t') == cambio and previa.get('_f') == FICHA:
                filas.append(previa)
                continue
            f = ficha(ruta)
            if not f['duracion'] and time.time() - cambio < 120:
                continue  # a medio escribir: entrará en la próxima vuelta
            titulo, artista = f['titulo'], f['artista']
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
                'album': f['album'],
                'genero': f['genero'],
                'anio': f['anio'],
                'duration': f['duracion'],
                'portada': portada(ruta) is not None,
                'src': rel,
                '_t': cambio,
                '_f': FICHA,
            })
        if filas != guardadas:
            guardar_json(BIBLIOTECA, filas)
        return filas


def carpeta_de(fila: dict) -> str:
    return fila['src'].rsplit('/', 1)[0] if '/' in fila['src'] else ''


def id_lista(carpeta: str) -> str:
    return hashlib.sha1(carpeta.encode('utf-8')).hexdigest()[:12]


def ver_listas(filas: list[dict]) -> list[dict]:
    """Una playlist por carpeta. «canciones» son las de la laptop, según llegaron; «todas» sigue el orden original
    e incluye las que ya tenía Liquid (con su id de Liquid)."""
    nombres = leer_json(LISTAS, {})
    ordenes = leer_json(ORDENES, {})
    grupos: dict[str, list[dict]] = {}
    for f in filas:
        carpeta = carpeta_de(f)
        if carpeta and carpeta != 'Sueltas':
            grupos.setdefault(carpeta, []).append(f)
    for carpeta in ordenes:  # una playlist que ya estaba entera en Liquid no tiene carpeta
        grupos.setdefault(carpeta, [])
    listas = []
    for c, fs in grupos.items():
        fs = sorted(fs, key=lambda f: (f.get('_t', 0), f['src']))
        listas.append({'id': id_lista(c), 'nombre': nombres.get(c) or c.rsplit('/', 1)[-1],
                       'canciones': [f['id'] for f in fs], 'todas': ordenar(fs, ordenes.get(c) or [])})
    return listas


def clave_texto(texto) -> str:
    return re.sub(r'[\W_]+', '', str(texto or '').casefold())


def ordenar(filas: list[dict], orden: list[dict]) -> list[str]:
    """Los ids de una playlist en su orden original; al final, lo que haya en la carpeta y no estuviera en ella."""
    quedan = list(filas)
    ids = []
    for c in orden:
        if c.get('liquid'):
            ids.append(c['liquid'])
            continue
        video, titulo = c.get('video'), clave_texto(c.get('titulo'))
        artista = clave_texto(str(c.get('artista') or '').split(',')[0])
        fila = next((f for f in quedan if video and f"[{video}]" in f['src']), None) \
            or next((f for f in quedan if titulo and clave_texto(f['title']) == titulo and artista in clave_texto(f['artist'])), None)
        if fila:
            quedan.remove(fila)
            ids.append(f"laptop:{fila['id']}")
    return list(dict.fromkeys(ids + [f"laptop:{f['id']}" for f in quedan]))


def guardar_orden(carpeta: str, orden: list[dict]) -> None:
    """Lo real nunca se borra: volver a agregar una playlist suma y reordena, pero no quita lo que ya tenía aunque en
    el enlace ya no esté. (Las canciones bajadas siguen solas, por su archivo; aquí se conservan las de Liquid.)"""
    with candado:
        ordenes = leer_json(ORDENES, {})
        estan = {c.get('liquid') for c in orden}
        ordenes[carpeta] = orden + [c for c in ordenes.get(carpeta) or [] if c.get('liquid') and c['liquid'] not in estan]
        guardar_json(ORDENES, ordenes)


def carpeta_para(nombre: str, filas: list[dict]) -> str:
    """La carpeta que ya usa esa playlist (los descargadores cambian los signos que Windows no admite) o una nueva."""
    clave = clave_texto(nombre)
    for f in filas:
        if clave and clave_texto(carpeta_de(f)) == clave:
            return carpeta_de(f)
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]', '', nombre).strip(' .') or 'Playlist'


def nombrar_lista(carpeta: str, nombre: str) -> None:
    with candado:
        nombres = leer_json(LISTAS, {})
        nombres[carpeta] = nombre
        guardar_json(LISTAS, nombres)


def limpiar_nombre(texto) -> str:
    return re.sub(r'\s+', ' ', re.sub(r'[\x00-\x1f]', ' ', str(texto or ''))).strip()[:60]


# ---------- Descargas ----------

trabajos: dict[str, dict] = {}
cola: queue.Queue[str] = queue.Queue()
ENLACE = re.compile(r'^https?://[^\s]+$', re.I)
ID_LIQUID = re.compile(r'^[a-z0-9]{2,12}:[^\s]{1,200}$')
SIN_BUFER = {**os.environ, 'PYTHONUNBUFFERED': '1', 'PYTHONUTF8': '1'}


# ---------- Mirar antes de bajar ----------

def mirar_spotify(url: str) -> tuple[str, list[dict]]:
    """La lista tal como la enseña el reproductor público de Spotify (hasta 100 canciones). Al momento y sin su API,
    que a menudo hace esperar minutos."""
    from urllib.request import Request as Peticion, urlopen
    m = re.search(r'open\.spotify\.com/(?:intl-\w+/)?(?:embed/)?(playlist|album|track)/(\w+)', url)
    if not m:
        raise RuntimeError('No reconozco ese enlace de Spotify.')
    with urlopen(Peticion(f'https://open.spotify.com/embed/{m[1]}/{m[2]}', headers={'User-Agent': 'Mozilla/5.0'}), timeout=20) as r:
        pagina = r.read(3_000_000).decode('utf-8', 'replace')
    datos = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', pagina, re.S)
    return leer_embed(json.loads(datos[1]) if datos else {}, m[1])


def leer_embed(datos: dict, tipo: str) -> tuple[str, list[dict]]:
    ficha_ = datos
    for k in ('props', 'pageProps', 'state', 'data', 'entity'):
        ficha_ = (ficha_ or {}).get(k) or {}
    nombre = str(ficha_.get('name') or ficha_.get('title') or '')
    pistas = ficha_.get('trackList') or []
    if tipo == 'track' and ficha_:
        pistas = [{'uri': ficha_.get('uri'), 'title': nombre, 'duration': ficha_.get('duration'),
                   'subtitle': ', '.join(a.get('name', '') for a in ficha_.get('artists') or [])}]
    canciones = [{'titulo': p['title'], 'artista': re.sub(r'\s+', ' ', p.get('subtitle') or ''), 'album': '',
                  'segundos': int(p.get('duration') or 0) // 1000, 'spotify': str(p.get('uri') or '').rsplit(':', 1)[-1]}
                 for p in pistas if p.get('title')]
    if not canciones:
        raise RuntimeError('No encontré música en ese enlace.')
    return ('' if tipo == 'track' else nombre), canciones


def faltan_spotify(t: dict) -> Path | None:
    """Pide a spotDL la lista completa con sus datos y deja en un archivo solo lo que Liquid no tiene."""
    ruta = MIRADAS / f"{t['mirada']}.json"
    mirada = leer_json(ruta, {})
    reusadas = {c['spotify']: t['reusar'][str(n)] for n, c in enumerate(mirada['canciones']) if str(n) in t['reusar']}
    if len(reusadas) == len(mirada['canciones']) < 100:
        t['total'] = 0
        return None
    archivo = MIRADAS / f"{t['mirada']}.spotdl"
    # «--lyrics» vacío: si no, spotDL busca aquí la letra de cada canción
    subprocess.run([sys.executable, '-m', 'spotdl', 'save', t['url'], '--save-file', str(archivo), '--lyrics'],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=SIN_BUFER, timeout=1800)
    datos = leer_json(archivo, [])
    if not datos:
        raise RuntimeError('Spotify no responde ahora. Prueba dentro de un rato.')
    # La lista entera (la vista previa llega a 100): el orden y lo reutilizado se guardan con ella
    mirada['canciones'] = [{'titulo': c.get('name') or '', 'artista': ', '.join(c.get('artists') or []),
                            'spotify': c.get('song_id') or ''} for c in datos]
    guardar_json(ruta, mirada)
    t['reusar'] = {str(n): reusadas[c['spotify']] for n, c in enumerate(mirada['canciones']) if c['spotify'] in reusadas}
    guardar_pendientes()  # sus números son los de la lista entera: si la laptop se reinicia, siguen cuadrando
    faltan = [c for c in datos if c.get('song_id') not in reusadas]
    t['total'] = len(faltan)
    if not faltan:
        return None
    guardar_json(archivo, faltan)
    return archivo


def mirar_ytdlp(url: str) -> tuple[str, list[dict]]:
    import yt_dlp
    with yt_dlp.YoutubeDL({'extract_flat': 'in_playlist', 'quiet': True, 'no_warnings': True, 'socket_timeout': 20}) as ydl:
        info = ydl.extract_info(url, download=False) or {}
    es_lista = info.get('entries') is not None
    canciones = []
    for n, c in enumerate(info['entries'] if es_lista else [info], 1):
        if not c or c.get('title') in ('[Private video]', '[Deleted video]'):
            continue
        titulo = c.get('track') or c.get('title') or ''
        artista = c.get('artist') or limpiar_artista(c.get('channel') or c.get('uploader') or '')
        if not c.get('track') and ' - ' in titulo:
            artista, titulo = titulo.split(' - ', 1)
        canciones.append({'titulo': titulo, 'artista': artista, 'album': c.get('album') or '',
                          'segundos': int(c.get('duration') or 0), 'video': str(c.get('id') or ''), 'puesto': n})
    if not canciones:
        raise RuntimeError('No encontré música en ese enlace.')
    return (str(info.get('title') or '') if es_lista else ''), canciones


def mirar(url: str) -> dict:
    MIRADAS.mkdir(parents=True, exist_ok=True)
    for viejo in MIRADAS.iterdir():
        if time.time() - viejo.stat().st_mtime > 2 * 86400:
            viejo.unlink(missing_ok=True)
    mid = uuid.uuid4().hex
    nombre, canciones = mirar_spotify(url) if 'spotify.com' in url else mirar_ytdlp(url)
    guardar_json(MIRADAS / f'{mid}.json', {'url': url, 'nombre': nombre, 'canciones': canciones})
    return {'id': mid, 'nombre': nombre, 'canciones': [{'n': n, **{k: c[k] for k in ('titulo', 'artista', 'album', 'segundos')}}
                                                    for n, c in enumerate(canciones)]}


def leer_mirada(mid: str, url: str) -> dict | None:
    if not re.fullmatch(r'[0-9a-f]{32}', mid or ''):
        return None
    datos = leer_json(MIRADAS / f'{mid}.json', {})
    return datos if datos.get('url') == url else None


def limpiar_reusar(datos, cuantas: int) -> dict[str, str]:
    """{número de canción: id de Liquid}; solo lo que tiene forma de id y cabe en la lista."""
    if not isinstance(datos, dict):
        return {}
    return {str(k): v for k, v in datos.items()
            if str(k).isdigit() and int(k) < cuantas and isinstance(v, str) and ID_LIQUID.match(v)}


def bajar_spotify(t: dict) -> None:
    """Spotify no deja bajar su audio: spotDL busca cada canción en YouTube Music y la baja de ahí."""
    salida = MUSICA / '{list-name}' / '{artists} - {title}.{output-ext}'
    origen = t['url']
    if t.get('reusar'):  # solo las que faltan: las demás las pone Liquid
        archivo = faltan_spotify(t)
        if not archivo:
            return
        origen = str(archivo)
    cmd = [sys.executable, '-m', 'spotdl', 'download', origen, '--format', 'm4a', '--bitrate', 'disable',
           '--output', str(salida), '--overwrite', 'skip']
    # Sin búfer: si no, spotDL suelta sus mensajes de 8 en 8 KB y el contador parece congelado muchos minutos
    entorno = {**os.environ, **{k: SIN_BUFER[k] for k in ('PYTHONUNBUFFERED', 'PYTHONUTF8')}}
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8',
                            errors='replace', env=entorno)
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
        if info.get('n_entries') and not t.get('reusar'):
            t['total'] = int(info['n_entries'])

    opciones = {
        # .m4a tal cual sale de YouTube (sin recodificar: misma calidad, sin gastar CPU)
        'format': 'bestaudio[ext=m4a]/bestaudio',
        'outtmpl': str(MUSICA / '%(playlist_title|Sueltas)s' / '%(artist,creator,uploader|)s - %(track,title)s [%(id)s].%(ext)s'),
        'writethumbnail': True,
        'postprocessors': [
            {'key': 'FFmpegExtractAudio', 'preferredcodec': 'm4a'},
            {'key': 'FFmpegMetadata', 'add_metadata': True},
            {'key': 'FFmpegThumbnailsConvertor', 'format': 'jpg', 'when': 'before_dl'},
            {'key': 'EmbedThumbnail'},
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
    if t.get('reusar'):
        canciones = (leer_mirada(t['mirada'], t['url']) or {}).get('canciones') or []
        puestos = [c['puesto'] for n, c in enumerate(canciones) if str(n) not in t['reusar']]
        t['total'] = len(puestos)
        if not puestos:
            return
        opciones['playlist_items'] = ','.join(map(str, puestos))
    with yt_dlp.YoutubeDL(opciones) as ydl:
        fallo = ydl.download([t['url']])
    # Con «ignoreerrors» un enlace que no sirve acaba sin avisar: si no bajó nada, es un error
    if fallo and not t['hechas']:
        raise RuntimeError('No encontré música en ese enlace.')


def es_mi_direccion(url: str, host_peticion: str) -> bool:
    """¿Pegaron la dirección de la laptop en vez de la playlist?"""
    from urllib.parse import urlsplit
    try:
        host = (urlsplit(url).hostname or '').lower()
    except ValueError:
        return False
    return host in {'localhost', '127.0.0.1', (host_peticion or '').rsplit(':', 1)[0].lower()} or host.endswith('.ts.net')


def encolar(url: str, nombre: str = '', tid: str = '', mirada: str = '', reusar: dict | None = None) -> str:
    tid = tid or uuid.uuid4().hex[:10]
    trabajos[tid] = {'id': tid, 'url': url, 'nombre': nombre, 'estado': 'en cola', 'hechas': 0, 'total': 0, 'nuevas': 0,
                     'inicio': time.time(), 'error': '', 'listas': [], 'mirada': mirada, 'reusar': reusar or {},
                     'reusadas': len(reusar or {})}
    cola.put(tid)
    return tid


def guardar_pendientes() -> None:
    with candado:
        guardar_json(PENDIENTES, [{k: t[k] for k in ('id', 'url', 'nombre', 'mirada', 'reusar')}
                                  for t in list(trabajos.values()) if t['estado'] in ('en cola', 'descargando')])


def retomar_pendientes() -> None:
    for p in leer_json(PENDIENTES, []):
        if isinstance(p, dict) and ENLACE.match(str(p.get('url', ''))):
            datos = leer_mirada(str(p.get('mirada') or ''), p['url'])
            encolar(p['url'], limpiar_nombre(p.get('nombre')), str(p.get('id') or ''), p['mirada'] if datos else '',
                    limpiar_reusar(p.get('reusar'), len(datos['canciones'])) if datos else {})


def cerrar_lista(t: dict, filas: list[dict], carpetas: list[str]) -> list[str]:
    """Guarda el orden de la playlist que se leyó y su nombre. Devuelve sus carpetas."""
    datos = leer_mirada(t['mirada'], t['url'])
    if datos and datos['nombre']:
        carpeta = carpetas[0] if len(carpetas) == 1 else carpeta_para(datos['nombre'], filas)
        guardar_orden(carpeta, [{'titulo': c['titulo'], 'artista': c['artista'], 'video': c.get('video', ''),
                                 'liquid': t['reusar'].get(str(n), '')} for n, c in enumerate(datos['canciones'])])
        carpetas = [carpeta]
        if not t['nombre'] and carpeta not in leer_json(LISTAS, {}):
            nombrar_lista(carpeta, limpiar_nombre(datos['nombre']))
    if t['nombre'] and len(carpetas) == 1:
        nombrar_lista(carpetas[0], t['nombre'])
    return carpetas


def trabajador() -> None:
    while True:
        tid = cola.get()
        t = trabajos[tid]
        t['estado'] = 'descargando'
        antes = {f['id'] for f in rehacer_biblioteca()}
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
            filas = rehacer_biblioteca()
            nuevas = [f for f in filas if f['id'] not in antes]
            t['nuevas'] = len(nuevas)
            carpetas = sorted({carpeta_de(f) for f in nuevas} - {'', 'Sueltas'})
            if t['estado'] == 'listo' or carpetas:
                carpetas = cerrar_lista(t, filas, carpetas)
            t['listas'] = [id_lista(c) for c in carpetas]
            t['fin'] = time.time()
            guardar_pendientes()
            cola.task_done()


# ---------- Web ----------

def crear_app():
    from fastapi import FastAPI, HTTPException, Request
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.concurrency import run_in_threadpool
    from fastapi.responses import FileResponse, JSONResponse, Response

    app = FastAPI(title='Liquid · tu laptop', docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ORIGENES,
        allow_methods=['GET', 'POST', 'OPTIONS'],
        allow_headers=['Authorization', 'Content-Type', 'Range'],
        expose_headers=['Content-Range', 'Accept-Ranges', 'Content-Length'],
    )

    mirando = asyncio.Lock()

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
        return {'liquid': True, 'version': 3}

    @app.post('/api/entrar')
    async def entrar(req: Request):
        cuerpo = await req.json()
        exigir_clave(str(cuerpo.get('clave', '')))
        return {'pase': nuevo_pase()}

    @app.post('/api/mirar')
    async def ver_antes(req: Request):
        # Qué canciones trae un enlace, para que Liquid ofrezca las que ya tiene en vez de bajarlas otra vez
        exigir_pase(req)
        url = str((await req.json()).get('url', '')).strip()
        if not ENLACE.match(url) or es_mi_direccion(url, req.headers.get('host', '')):
            raise HTTPException(400, 'Pega el enlace de una playlist o canción.')
        if mirando.locked():
            raise HTTPException(429, 'La laptop ya está leyendo otra playlist. Espera un momento.')
        async with mirando:
            try:
                return await run_in_threadpool(mirar, url)
            except Exception as e:  # noqa: BLE001 - Liquid sigue sin este paso
                raise HTTPException(502, str(e)[:300] or 'No pude leer ese enlace.') from e

    @app.post('/api/importar')
    async def importar(req: Request):
        cuerpo = await req.json()
        # Agregar música pide la contraseña cada vez (no basta el pase)
        exigir_clave(str(cuerpo.get('clave', '')))
        url = str(cuerpo.get('url', '')).strip()
        if not ENLACE.match(url):
            raise HTTPException(400, 'Pega un enlace que empiece por https://')
        if es_mi_direccion(url, req.headers.get('host', '')):
            raise HTTPException(400, 'Esa es la dirección de tu laptop. Pega aquí el enlace de la playlist o canción.')
        mirada = str(cuerpo.get('mirada') or '')
        datos = leer_mirada(mirada, url)
        tid = encolar(url, limpiar_nombre(cuerpo.get('nombre')), '', mirada if datos else '',
                      limpiar_reusar(cuerpo.get('reusar'), len(datos['canciones'])) if datos else {})
        guardar_pendientes()
        return {'trabajo': tid, 'pase': nuevo_pase()}

    @app.get('/api/trabajos')
    def ver_trabajos(req: Request):
        exigir_pase(req)
        recientes = sorted(trabajos.values(), key=lambda t: t['inicio'], reverse=True)[:20]
        return {'trabajos': [{k: v for k, v in t.items() if k not in ('ultimo', 'reusar', 'mirada')} for t in recientes]}

    @app.get('/api/biblioteca')
    def biblioteca(req: Request):
        exigir_pase(req)
        # Al momento, también a mitad de una descarga (solo se leen los archivos nuevos)
        filas = rehacer_biblioteca()
        return JSONResponse([{k: v for k, v in f.items() if not k.startswith('_')} for f in filas],
                            headers={'Cache-Control': 'no-store'})

    @app.get('/api/listas')
    def listas(req: Request):
        exigir_pase(req)
        return JSONResponse({'listas': ver_listas(rehacer_biblioteca())}, headers={'Cache-Control': 'no-store'})

    @app.post('/api/listas/{lista}')
    async def renombrar(lista: str, req: Request):
        exigir_pase(req)
        nombre = limpiar_nombre((await req.json()).get('nombre'))
        if not nombre:
            raise HTTPException(400, 'Escribe un nombre.')
        for carpeta in {carpeta_de(f) for f in leer_json(BIBLIOTECA, [])} | set(leer_json(ORDENES, {})):
            if carpeta and id_lista(carpeta) == lista:
                nombrar_lista(carpeta, nombre)
                return {'ok': True}
        raise HTTPException(404, 'No está.')

    @app.get('/portada/{cancion}')
    def ver_portada(cancion: str, req: Request):
        exigir_pase(req)
        fila = next((f for f in leer_json(BIBLIOTECA, []) if f.get('id') == cancion), None)
        imagen = portada(MUSICA / fila['src']) if fila else None
        if not imagen:
            raise HTTPException(404, 'No está.')
        return Response(imagen[0], media_type=imagen[1], headers={'Cache-Control': 'private, max-age=2592000'})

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
    retomar_pendientes()
    threading.Thread(target=trabajador, daemon=True).start()
    import uvicorn
    uvicorn.run(crear_app(), host='127.0.0.1', port=PUERTO, log_level='warning', proxy_headers=True)


if __name__ == '__main__':
    main()
