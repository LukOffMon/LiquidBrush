#!/usr/bin/env python3
"""Publica en Liquid, para todos, una playlist de tu laptop: comunidad.json.

Solo se publica la LISTA (título, artista, álbum y duración), nunca el audio ni la dirección de tu laptop. Cada
persona la oye con lo que ya tiene en Liquid, y lo que le falte lo puede buscar.

  python tools/comunidad.py                               # qué playlists hay en la laptop y cuáles están publicadas
  python tools/comunidad.py publicar "Nombre" [--como "Otro nombre"] [--descripcion "…"]
  python tools/comunidad.py quitar "Nombre"

Volver a publicar una playlist la pone al día. Después: commit y push, como cualquier otro cambio de Liquid.
"""
import argparse
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SALIDA = ROOT / 'comunidad.json'
sys.path.insert(0, str(ROOT / 'servidor'))
import servidor  # noqa: E402

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')


def leer() -> dict:
    datos = servidor.leer_json(SALIDA, {})
    return {'version': 1, 'playlists': datos.get('playlists') or []}


def guardar(datos: dict) -> None:
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')


def main() -> None:
    ap = argparse.ArgumentParser(description='Playlists de la comunidad de Liquid')
    ap.add_argument('accion', nargs='?', choices=['ver', 'publicar', 'quitar'], default='ver')
    ap.add_argument('nombre', nargs='?', default='')
    ap.add_argument('--como', default='', help='nombre con el que se publica')
    ap.add_argument('--descripcion', default='')
    args = ap.parse_args()

    filas = {f['id']: f for f in servidor.leer_json(servidor.BIBLIOTECA, [])}
    listas = servidor.ver_listas(list(filas.values()))
    datos = leer()
    publicadas = {p['id']: p for p in datos['playlists']}

    if args.accion == 'ver':
        for li in listas:
            marca = 'publicada' if f"c-{li['id']}" in publicadas else '         '
            print(f"{marca}  {li['nombre']}  ({len(li['canciones'])} canciones)")
        return
    if args.accion == 'quitar':
        quedan = [p for p in datos['playlists'] if args.nombre not in (p['nombre'], p['id'])]
        if len(quedan) == len(datos['playlists']):
            sys.exit('Esa playlist no está publicada.')
        guardar({**datos, 'playlists': quedan})
        print('Quitada de la comunidad.')
        return

    elegidas = [li for li in listas if args.nombre in (li['nombre'], li['id'])]
    if len(elegidas) != 1:
        sys.exit('No encuentro esa playlist en la laptop. Mira los nombres con:  python tools/comunidad.py')
    lista = elegidas[0]
    pid = f"c-{lista['id']}"
    previa = publicadas.get(pid, {})
    nueva = {
        'id': pid,
        'nombre': servidor.limpiar_nombre(args.como) or previa.get('nombre') or lista['nombre'],
        'descripcion': args.descripcion or previa.get('descripcion', ''),
        'creada': previa.get('creada') or date.today().isoformat(),
        'canciones': [[f['title'], f['artist'], f['album'], f['duration']] for f in (filas[i] for i in lista['canciones'])],
    }
    guardar({**datos, 'playlists': [nueva] + [p for p in datos['playlists'] if p['id'] != pid]})
    print(f"Publicada «{nueva['nombre']}» con {len(nueva['canciones'])} canciones. Falta el commit y el push.")


if __name__ == '__main__':
    main()
