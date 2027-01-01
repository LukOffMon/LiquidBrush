"""Idiomas de Liquid (v107).

La app se escribe en español. Las traducciones se aplican al pintar (app.js, módulo i18n): cada texto,
aria-label, title o placeholder que aparece se busca aquí. Así no hay que tocar cada línea de la app.

  py tools/i18n.py extraer     → i18n/fuente.txt: un texto por línea, sacado de index.html y app.js.
                                   «= texto»   se traduce entero.
                                   «~ texto»   es una plantilla: {1}, {2}… son las partes que cambian.
                                 Las traducciones que ya había se conservan (ver «construir»).
  py tools/i18n.py construir   → i18n/en.json y i18n/pt.json, a partir de i18n/fuente.txt y de
                                   i18n/en.txt / i18n/pt.txt (la traducción de cada línea, en el mismo orden).
                                 Comprueba que cuadren y que las plantillas usen solo {1}…{n}.
  py tools/i18n.py faltan en   → las líneas sin traducir (para añadirlas a en.txt).
"""
import io
import os
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
RAIZ = Path(__file__).resolve().parent.parent
DIR = RAIZ / 'i18n'
IDIOMAS = ['en', 'pt']
UNIDADES = ['canción', 'canciones', 'día', 'días', 'hora', 'horas', 'minuto', 'minutos', 'semana', 'semanas', 'mes', 'meses',
            'año', 'años', 'artista', 'artistas', 'emisora', 'emisoras', 'vez', 'veces', 'favorita', 'favoritas',
            'descargada', 'descargadas', 'nueva', 'nuevas', 'resultado', 'resultados', 'persona', 'personas', 'amigo', 'amigos',
            'hito', 'hitos', 'escuchando ahora', 'pendientes', 'segundos',
            'reproducción', 'reproducciones', 'estilo', 'estilos',
            'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
# Plantillas cortas que el extractor deja fuera (su parte fija es muy corta)
EXTRA_PATRONES = ['Tu {1} {2}', 'Con {1} y {2}', 'Géneros: {1}']
LETRAS = r'A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡'


def leer(p):
    return io.open(p, encoding='utf-8').read()


def es_texto(t):
    """¿Parece un texto para personas (y no código, una clave o una URL)?"""
    t = t.strip()
    if len(t) < 2 or len(t) > 600 or '\n' in t:
        return False
    if not re.search(f'[{LETRAS}]{{2}}', t):
        return False
    if re.search(r'https?:|www\.|\.(js|css|json|html|png|jpe?g|webp|mp3|svg)\b|=>|[{}<>|\\]|;\S|\);|\$\{|^#|^\.|^\[|\(\)|&&', t):
        return False
    if re.match(r'(cubic-bezier|scale|translate[XY]?|rotate)\(|\((hover|pointer|min-|max-|prefers-)', t):  # CSS en JavaScript
        return False
    if re.fullmatch(r'[a-z0-9_.:/-]+', t):  # claves, rutas, ids
        return False
    if re.fullmatch(r'[A-Z][a-z]+[A-Z]\w*', t) or re.fullmatch(r'[A-Z0-9_]+', t):  # KeyL, CamelCase, CONSTANTES
        return False
    if re.fullmatch(r'[\w-]+(\s+[\w-]+)*', t) and t == t.lower() and ' ' not in t:  # una palabra en minúsculas: casi siempre una clave
        return False
    if re.fullmatch(r'[a-z]+[A-Z]\w*', t):  # ids en camelCase
        return False
    if re.search(r'[=@]|^[),.:]|[(,]$|\),\S|rgba?\(|\d+px|^-|^\d+(\.\d+)?\s*(s|ms|%)?$', t):  # CSS, atributos, trozos de código, correos
        return False
    if re.fullmatch(r'[a-z0-9 _-]+', t) and ('-' in t or '_' in t):  # clases CSS
        return False
    return True


class Html(HTMLParser):
    def __init__(self):
        super().__init__()
        self.out = []
        self.saltar = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'svg', 'symbol', 'head'):
            self.saltar += 1
        if self.saltar:
            return
        for k, v in attrs:
            if k in ('aria-label', 'title', 'placeholder', 'alt') and v and es_texto(v):
                self.out.append(v.strip())

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'svg', 'symbol', 'head'):
            self.saltar = max(0, self.saltar - 1)

    def handle_data(self, d):
        if self.saltar:
            return
        t = ' '.join(d.split())
        if es_texto(t):
            self.out.append(t)


def escanear(js):
    """Recorre app.js como lo haría un analizador sencillo: cadenas '…' y "…", plantillas `…${…}…` (también
    anidadas), comentarios y expresiones regulares. Devuelve las cadenas y las plantillas (con \\x00 por cada ${…})."""
    cadenas, plantillas_ = [], []
    n = len(js)
    REGEX_ANTES = set('(,=:[!&|?{};+-*%<>~^')

    def codigo(i, fin_llave):
        """Código normal desde i; con fin_llave, termina en la } que cierra un ${. Devuelve el índice final."""
        prof = 0
        previo = ''
        while i < n:
            c = js[i]
            if c in ' \t\r\n':
                i += 1
                continue
            if js.startswith('//', i):
                j = js.find('\n', i)
                i = n if j < 0 else j
                continue
            if js.startswith('/*', i):
                j = js.find('*/', i + 2)
                i = n if j < 0 else j + 2
                continue
            if c in '\'"':
                j = i + 1
                buf = []
                while j < n and js[j] != c and js[j] != '\n':
                    if js[j] == '\\':
                        buf.append(js[j:j + 2])
                        j += 2
                        continue
                    buf.append(js[j])
                    j += 1
                cadenas.append(''.join(buf).replace("\\'", "'").replace('\\"', '"'))
                i = j + 1
                previo = 'a'
                continue
            if c == '`':
                i = plantilla(i + 1)
                previo = 'a'
                continue
            if c == '/' and (previo == '' or previo in REGEX_ANTES):
                j = i + 1
                clase = False
                while j < n and js[j] != '\n':
                    if js[j] == '\\':
                        j += 2
                        continue
                    if js[j] == '[':
                        clase = True
                    elif js[j] == ']':
                        clase = False
                    elif js[j] == '/' and not clase:
                        break
                    j += 1
                i = j + 1
                while i < n and js[i].isalpha():
                    i += 1
                previo = 'a'
                continue
            if c == '{':
                prof += 1
            elif c == '}':
                if fin_llave and prof == 0:
                    return i + 1
                prof -= 1
            previo = c if not (c.isalnum() or c in '_$') else 'a'
            if c == ')' or c == ']':
                previo = 'a'
            i += 1
        return i

    def plantilla(i):
        buf = []
        while i < n and js[i] != '`':
            if js[i] == '\\':
                buf.append(js[i:i + 2])
                i += 2
                continue
            if js.startswith('${', i):
                i = codigo(i + 2, True)
                buf.append('\x00')
                continue
            buf.append(js[i])
            i += 1
        plantillas_.append(''.join(buf))
        return i + 1

    codigo(0, False)
    return cadenas, plantillas_


def con_huecos(t):
    k = [0]

    def hueco(_):
        k[0] += 1
        return f'{{{k[0]}}}'
    return re.sub('\x00', hueco, t)


def plantillas(lista):
    """Plantillas de una línea con algún ${…}: el texto fijo con {1}, {2}…"""
    out = []
    for crudo in lista:
        if '\x00' not in crudo or '\n' in crudo or '<' in crudo:
            continue
        texto = con_huecos(crudo).strip()
        sin = re.sub(r'\{\d+\}', '', texto)
        if es_texto(re.sub(r'\{\d+\}', 'x', texto)) and re.search(f'[{LETRAS}]{{3}}', sin):
            fijo = sin.strip(' ·,.:;()«»-')
            if len(fijo) >= 4:
                out.append(texto)
    return out


def textos_de_html_en_js(lista):
    """Los textos de las plantillas con HTML (`<h3>…</h3>`), multilínea incluidas. Cada ${…} pasa a ser {n}."""
    out = []
    for plano in lista:
        if '<' not in plano or not re.search(r'</?[a-z]', plano):
            continue
        h = Html()
        h.feed(re.sub(r'<[^>]*\x00[^>]*>', ' ', plano))
        for t in h.out:
            if '\x00' in t:
                t = con_huecos(t).strip()
                if re.fullmatch(r'(\{\d+\}\s*)+', t):
                    continue
                # Un icono delante (${ico(…)} texto): el texto va en su propio nodo
                solo = re.fullmatch(r'\{1\}\s+([^{}]+)', t)
                out.append(('=', solo.group(1).strip()) if solo else ('~', t))
            else:
                out.append(('=', t))
    return out


def extraer():
    html = Html()
    html.feed(leer(RAIZ / 'index.html'))
    html.feed(leer(RAIZ / 'lab.html'))
    js = leer(RAIZ / 'app.js') + '\n' + leer(RAIZ / 'extras.js') + '\n' + leer(RAIZ / 'materia.js')
    literales, crudas = escanear(js)
    # Una plantilla sin huecos es una cadena más
    literales += [c for c in crudas if '\x00' not in c and '<' not in c]
    # Las notas también se muestran dentro de la app.
    notas = json.loads(leer(RAIZ / 'novedades.json'))['releases']
    for nota in notas:
        if int(nota['version'].lstrip('v').split('.')[0]) >= 145:
            literales.extend([nota['title'], nota['date'], *nota['items']])
    exactos = []
    for t in html.out + literales:
        t = ' '.join(t.split())
        if es_texto(t) and t not in exactos:
            exactos.append(t)
    patrones = []
    for tipo, t in textos_de_html_en_js(crudas):
        t = ' '.join(t.split())
        if tipo == '=' and es_texto(t) and t not in exactos:
            exactos.append(t)
        elif tipo == '~' and t not in patrones and es_texto(re.sub(r'\{\d+\}', 'x', t)):
            patrones.append(t)
    # Palabras que acompañan a un número («12 canciones»): se traducen dentro de los huecos
    for t in UNIDADES:
        if t not in exactos:
            exactos.append(t)
    for t in EXTRA_PATRONES + plantillas(crudas):
        t = ' '.join(t.split())
        if t not in patrones and t not in exactos:
            patrones.append(t)
    lineas = [f'= {t}' for t in exactos] + [f'~ {t}' for t in patrones]
    DIR.mkdir(exist_ok=True)
    # Las traducciones que ya había siguen a su texto aunque cambie el orden
    viejas = {}
    if (DIR / 'fuente.txt').exists():
        antes = fuente()
        for lang in IDIOMAS:
            p = DIR / f'{lang}.txt'
            tr = [l.rstrip('\n') for l in io.open(p, encoding='utf-8')] if p.exists() else []
            viejas[lang] = {antes[n]: tr[n] for n in range(min(len(antes), len(tr))) if tr[n].strip()}
    io.open(DIR / 'fuente.txt', 'w', encoding='utf-8', newline='\n').write('\n'.join(lineas) + '\n')
    for lang, mapa in viejas.items():
        io.open(DIR / f'{lang}.txt', 'w', encoding='utf-8', newline='\n').write('\n'.join(mapa.get(l, '') for l in lineas) + '\n')
    print(f'{len(exactos)} textos y {len(patrones)} plantillas → i18n/fuente.txt')


def fuente():
    return [l.rstrip('\n') for l in io.open(DIR / 'fuente.txt', encoding='utf-8') if l.strip()]


def construir():
    src = fuente()
    for lang in IDIOMAS:
        p = DIR / f'{lang}.txt'
        if not p.exists():
            print(f'· {lang}: falta i18n/{lang}.txt')
            continue
        tr = [l.rstrip('\n') for l in io.open(p, encoding='utf-8')]
        while tr and not tr[-1].strip():
            tr.pop()
        exacto, patrones, errores = {}, [], []
        for n, linea in enumerate(src):
            if n >= len(tr) or not tr[n].strip():
                continue
            tipo, es = linea[0], linea[2:]
            t = tr[n].strip()
            if t.startswith(('= ', '~ ')):
                t = t[2:]
            if tipo == '~':
                huecos = len(re.findall(r'\{\d+\}', es))
                usados = {int(x) for x in re.findall(r'\{(\d+)\}', t)}
                if any(u < 1 or u > huecos for u in usados):
                    errores.append(f'línea {n + 1}: {t!r} usa huecos que no existen (hay {huecos})')
                    continue
                patrones.append([es, t])
            elif t != es:
                exacto[es] = t
        if errores:
            print(f'✕ {lang}:\n  ' + '\n  '.join(errores))
            sys.exit(1)
        # Palabras que van tras un número («12 canciones»): se traducen aunque el resto no se conozca
        unidades = {u: exacto[u] for u in UNIDADES if u in exacto}
        io.open(DIR / f'{lang}.json', 'w', encoding='utf-8', newline='\n').write(
            json.dumps({'exacto': exacto, 'patrones': patrones, 'unidades': unidades}, ensure_ascii=False, separators=(',', ':')))
        hechas = sum(1 for n in range(len(src)) if n < len(tr) and tr[n].strip())
        print(f'✓ {lang}: {hechas} de {len(src)} líneas ({round(100 * hechas / max(1, len(src)))} %) → i18n/{lang}.json')


def faltan(lang):
    src = fuente()
    p = DIR / f'{lang}.txt'
    tr = [l.rstrip('\n') for l in io.open(p, encoding='utf-8')] if p.exists() else []
    for n, linea in enumerate(src):
        if n >= len(tr) or not tr[n].strip():
            print(f'{n + 1}\t{linea}')


if __name__ == '__main__':
    orden = sys.argv[1] if len(sys.argv) > 1 else ''
    if orden == 'extraer':
        extraer()
    elif orden == 'construir':
        construir()
    elif orden == 'faltan':
        faltan(sys.argv[2] if len(sys.argv) > 2 else 'en')
    else:
        print(__doc__)
