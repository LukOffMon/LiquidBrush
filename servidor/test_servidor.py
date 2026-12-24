"""Pruebas del servidor de la laptop, con datos en una carpeta temporal y sin red.

    servidor\\.venv\\Scripts\\python servidor\\test_servidor.py
"""
import asyncio
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

TMP = tempfile.mkdtemp(prefix='liquid-prueba-')
os.environ['LIQUID_DATOS'] = TMP
sys.path.insert(0, str(Path(__file__).parent))
import servidor as s  # noqa: E402

JPG = b'\xff\xd8\xff\xe0' + b'0' * 40


def llamar(app, metodo, ruta, cuerpo=None, pase=None, consulta=''):
    """Una petición a la app sin abrir ningún puerto."""
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else b''
    cab = [(b'host', b'laptop.prueba.test:8443')] + ([(b'authorization', f'Bearer {pase}'.encode())] if pase else [])
    salida = {'cuerpo': b''}

    async def recibir():
        return {'type': 'http.request', 'body': datos, 'more_body': False}

    async def enviar(m):
        if m['type'] == 'http.response.start':
            salida['estado'] = m['status']
            salida['cab'] = dict(m['headers'])
        else:
            salida['cuerpo'] += m.get('body', b'')

    asyncio.run(app({'type': 'http', 'asgi': {'version': '3.0'}, 'http_version': '1.1', 'method': metodo, 'path': ruta,
                     'raw_path': ruta.encode(), 'query_string': consulta.encode(), 'headers': cab, 'scheme': 'http',
                     'server': ('x', 80), 'client': ('x', 1), 'root_path': ''}, recibir, enviar))
    return salida


def cancion(ruta, orden, **tags):
    from mutagen.mp4 import MP4, MP4Cover
    ruta.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=d=2', '-c:a', 'aac', str(ruta)], check=True)
    a = MP4(ruta)
    for k, v in tags.items():
        a[{'titulo': '\xa9nam', 'artista': '\xa9ART', 'album': '\xa9alb', 'fecha': '\xa9day'}[k]] = v
    a['covr'] = [MP4Cover(JPG)]
    a.save()
    os.utime(ruta, (1700000000 + orden, 1700000000 + orden))


class Servidor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        s.poner_clave('clave-de-prueba')
        cancion(s.MUSICA / 'Mi lista ñ' / 'B.m4a', 1, titulo='Primera', artista=['Uno', 'Dos'], album='Disco', fecha='1993-02-16')
        cancion(s.MUSICA / 'Mi lista ñ' / 'A.m4a', 2, titulo='Segunda', artista=['Tres'])
        cancion(s.MUSICA / 'Sueltas' / 'Quien - Suelta [abc123xyz].m4a', 3)
        cls.app = s.crear_app()
        cls.pase = s.nuevo_pase()

    def pedir(self, *a, **k):
        r = llamar(self.app, *a, **k)
        r['json'] = json.loads(r['cuerpo']) if r['cab'].get(b'content-type', b'').startswith(b'application/json') else None
        return r

    def test_todo_pide_pase(self):
        for ruta in ('/api/biblioteca', '/api/listas', '/api/trabajos', '/portada/x', '/musica/x.m4a'):
            self.assertEqual(self.pedir('GET', ruta)['estado'], 401, ruta)
        self.assertEqual(self.pedir('POST', '/api/listas/x', {'nombre': 'a'})['estado'], 401)

    def test_datos_y_portada(self):
        filas = {f['title']: f for f in self.pedir('GET', '/api/biblioteca', pase=self.pase)['json']}
        f = filas['Primera']
        self.assertEqual((f['artist'], f['album'], f['anio'], f['duration'], f['portada']), ('Uno, Dos', 'Disco', '1993', '0:02', True))
        self.assertEqual(filas['Suelta']['artist'], 'Quien')
        self.assertFalse(any(k.startswith('_') for k in f))
        p = self.pedir('GET', f"/portada/{f['id']}", consulta=f'k={self.pase}')
        self.assertEqual((p['estado'], p['cab'][b'content-type'], p['cuerpo']), (200, b'image/jpeg', JPG))

    def test_listas_en_orden_y_renombrar(self):
        filas = {f['title']: f['id'] for f in self.pedir('GET', '/api/biblioteca', pase=self.pase)['json']}
        listas = self.pedir('GET', '/api/listas', pase=self.pase)['json']['listas']
        self.assertEqual(len(listas), 1)  # «Sueltas» no es una playlist
        self.assertEqual((listas[0]['nombre'], listas[0]['canciones']), ('Mi lista ñ', [filas['Primera'], filas['Segunda']]))
        ruta = f"/api/listas/{listas[0]['id']}"
        self.assertEqual(self.pedir('POST', ruta, {'nombre': '  Otro \n nombre '}, pase=self.pase)['estado'], 200)
        self.assertEqual(self.pedir('GET', '/api/listas', pase=self.pase)['json']['listas'][0]['nombre'], 'Otro nombre')
        self.assertEqual(self.pedir('POST', '/api/listas/nada', {'nombre': 'a'}, pase=self.pase)['estado'], 404)
        s.LISTAS.unlink()

    def test_importar(self):
        base = {'clave': 'clave-de-prueba'}
        for malo in ('https://laptop.prueba.test:8443', 'https://otra.red.ts.net/x', 'http://127.0.0.1:8787', 'hola'):
            self.assertEqual(self.pedir('POST', '/api/importar', {**base, 'url': malo})['estado'], 400, malo)
        r = self.pedir('POST', '/api/importar', {**base, 'url': 'https://open.spotify.com/playlist/1', 'nombre': 'Mía'})
        self.assertEqual(r['estado'], 200)
        # Un reinicio no pierde lo que estaba en la cola
        s.trabajos.clear()
        s.retomar_pendientes()
        t = s.trabajos[r['json']['trabajo']]
        self.assertEqual((t['url'], t['nombre'], t['estado']), ('https://open.spotify.com/playlist/1', 'Mía', 'en cola'))

    def test_reutiliza_lo_que_ya_esta_en_liquid(self):
        url = 'https://open.spotify.com/playlist/mezcla'
        temas = (('De Liquid', 'Ella'), ('Segunda', 'Tres'), ('Primera', 'Uno'))
        datos = [{'name': n, 'artists': [a], 'song_id': n[:3], 'list_name': 'Mi lista ñ'} for n, a in temas]
        embed = {'props': {'pageProps': {'state': {'data': {'entity': {'name': 'Mi lista ñ', 'trackList': [
            {'uri': f'spotify:track:{n[:3]}', 'title': n, 'subtitle': a, 'duration': 100000} for n, a in temas]}}}}}}
        ordenes = []

        def spotdl(cmd, **_):  # «save» escribe el archivo; «download» lee solo lo que falta
            Path(cmd[cmd.index('--save-file') + 1]).write_text(json.dumps(datos), encoding='utf-8')
            return mock.Mock()

        def bajar(cmd, **_):
            ordenes.append([c['name'] for c in json.loads(Path(cmd[4]).read_text(encoding='utf-8'))])
            return mock.Mock(stdout=[], wait=lambda: 0)

        self.assertEqual(self.pedir('POST', '/api/mirar', {'url': url})['estado'], 401)
        with mock.patch.object(s, 'mirar_spotify', lambda _: s.leer_embed(embed, 'playlist')):
            r = self.pedir('POST', '/api/mirar', {'url': url}, pase=self.pase)
        self.assertEqual((r['estado'], r['json']['nombre'], [c['titulo'] for c in r['json']['canciones']]),
                         (200, 'Mi lista ñ', ['De Liquid', 'Segunda', 'Primera']))
        cuerpo = {'clave': 'clave-de-prueba', 'url': url, 'mirada': r['json']['id'],
                  'reusar': {'0': 'pepper:una-cancion-abc123', '9': 'pepper:fuera', '1': 'no vale'}}
        t = s.trabajos[self.pedir('POST', '/api/importar', cuerpo)['json']['trabajo']]
        self.assertEqual(t['reusar'], {'0': 'pepper:una-cancion-abc123'})
        with mock.patch.object(s.subprocess, 'run', spotdl), mock.patch.object(s.subprocess, 'Popen', bajar):
            s.bajar_spotify(t)
        self.assertEqual(ordenes, [['Segunda', 'Primera']])
        self.assertEqual(next(p for p in s.leer_json(s.PENDIENTES, []) if p['id'] == t['id'])['reusar'], t['reusar'])
        s.cerrar_lista(t, s.rehacer_biblioteca(), [])
        lista = self.pedir('GET', '/api/listas', pase=self.pase)['json']['listas'][0]
        ids = {f['title']: f"laptop:{f['id']}" for f in s.rehacer_biblioteca()}
        self.assertEqual(lista['todas'], ['pepper:una-cancion-abc123', ids['Segunda'], ids['Primera']])
        # Todo estaba en Liquid: no se baja nada y la playlist sale igual
        t['reusar'] = {'0': 'pepper:a', '1': 'pepper:b', '2': 'pepper:c'}
        with mock.patch.object(s.subprocess, 'Popen', side_effect=AssertionError('no debe bajar nada')):
            s.bajar_spotify(t)
        for f in (s.ORDENES, s.LISTAS):
            f.unlink()

    def test_lo_real_no_se_borra(self):
        # Ninguna ruta borra ni sustituye, tampoco con el pase
        self.assertFalse({m for r in self.app.routes for m in (getattr(r, 'methods', None) or ())} & {'DELETE', 'PUT', 'PATCH'})
        ids = {f['id'] for f in self.pedir('GET', '/api/biblioteca', pase=self.pase)['json']}
        lista = self.pedir('GET', '/api/listas', pase=self.pase)['json']['listas'][0]['id']
        for ruta in (f'/api/listas/{lista}', '/api/biblioteca', '/musica/Mi lista ñ/B.m4a'):
            self.assertEqual(self.pedir('DELETE', ruta, pase=self.pase)['estado'], 405, ruta)
        self.assertEqual({f['id'] for f in self.pedir('GET', '/api/biblioteca', pase=self.pase)['json']}, ids)
        # Agregar otra vez una playlist que se acortó: suma y reordena, no quita
        s.guardar_orden('Crece', [{'titulo': 'A', 'liquid': 'pepper:a'}, {'titulo': 'B', 'liquid': 'pepper:b'}])
        s.guardar_orden('Crece', [{'titulo': 'C', 'liquid': 'pepper:c'}, {'titulo': 'B', 'liquid': 'pepper:b'}])
        self.assertEqual(s.ordenar([], s.leer_json(s.ORDENES, {})['Crece']), ['pepper:c', 'pepper:b', 'pepper:a'])
        s.ORDENES.unlink()

    def test_una_mirada_de_otro_enlace_no_vale(self):
        s.MIRADAS.mkdir(exist_ok=True)
        s.guardar_json(s.MIRADAS / f"{'a' * 32}.json", {'url': 'https://a.test/1', 'nombre': 'x', 'canciones': []})
        self.assertIsNone(s.leer_mirada('a' * 32, 'https://a.test/2'))
        self.assertIsNone(s.leer_mirada('../config', 'https://a.test/1'))

    def test_el_contador_avanza_cancion_a_cancion(self):
        # Un spotDL falso que no vacía su salida: el contador tiene que moverse antes de que termine
        falso = Path(TMP) / 'falso' / 'spotdl'
        falso.mkdir(parents=True)
        (falso / '__init__.py').write_text('')
        (falso / '__main__.py').write_text('import time\nprint("Found 3 songs in x")\nprint(\'Downloaded "ブリーズ": u\')\ntime.sleep(4)\n', encoding='utf-8')
        t = {'url': 'https://open.spotify.com/playlist/1', 'hechas': 0, 'total': 0}
        with mock.patch.dict(os.environ, {'PYTHONPATH': str(falso.parent)}):
            hilo = threading.Thread(target=s.bajar_spotify, args=(t,))
            hilo.start()
            time.sleep(2.5)
            a_medias = (hilo.is_alive(), t['hechas'], t['total'])
            hilo.join()
        self.assertEqual(a_medias, (True, 1, 3))

    def test_a_medio_escribir_no_entra(self):
        medio = s.MUSICA / 'Mi lista ñ' / 'medio.m4a'
        medio.write_bytes(b'\0' * 5000)
        self.assertNotIn('Mi lista ñ/medio.m4a', [f['src'] for f in s.rehacer_biblioteca()])
        medio.unlink()


if __name__ == '__main__':
    try:
        unittest.main(exit=False)
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
