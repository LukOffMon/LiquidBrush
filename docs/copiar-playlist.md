# Agregar música desde un enlace (v111; hasta la v134 se llamaba «Copiar»)

La pestaña **Copiar** (junto a Lab; en el móvil, el último botón de abajo) pasa una playlist de YouTube o de Spotify a este dispositivo. Las canciones entran en «Tus archivos» con sus datos, y la playlist se arma sola en el orden original.

## Copiar y «Tu laptop» no son lo mismo

| | Copiar | Ajustes → Tu laptop |
|---|---|---|
| Quién puede | Cualquiera, sin clave | Solo quien tiene la contraseña |
| Dónde queda la música | Solo en el dispositivo que la pidió | En la laptop: sale en todos los dispositivos |
| Hace falta la laptop | Para copiar, sí. Para escuchar, no | Sí, encendida |

Las playlists copiadas (`copia-…`) no viajan con la cuenta: lo que copias en un dispositivo no aparece en los demás (v125).

## Cómo encuentra el motor (v125)

Liquid lo busca solo, en este orden: la dirección escrita en Agregar música → «Motor (avanzado)», la de [`motor.json`](../motor.json) (`{ "url": "https://<laptop>.ts.net" }`, la misma para todo el mundo), la última que respondió y la laptop de «Tu laptop» de esa cuenta. Sin clave, manda una contraseña al azar propia de cada dispositivo: el motor la usa para que cada uno vea solo sus copias.

Para eso el motor tiene que estar abierto (`MOTOR_ABIERTO=1`, lo normal al instalarlo en Windows). Abierto quiere decir que cualquiera que conozca la dirección puede pedir copias; `MOTOR_MAX_LIBRES` pone el tope de copias a la vez sin clave (6) y `MOTOR_ABIERTO=0` lo cierra.

## Cómo funciona

```
Liquid (móvil o PC) ──► motor (playlist-mp3, en tu servidor) ──► YouTube (yt-dlp) + Deezer (datos)
        ▲                         │
        └──── canción a canción ◄─┘   y, si lo pides, paquetes .zip de hasta 100 canciones
```

1. **Pides la copia.** Pega uno o varios enlaces (uno por línea) o canciones como «Artista – Título». Elige el formato y pulsa Copiar.
2. **El motor lee la lista.** Sirven playlists de YouTube y de Spotify. Sin las claves de Spotify en el motor, solo entran las primeras 100 canciones de cada lista.
3. **Busca los datos de cada canción.** Los saca de Deezer (gratis y sin clave): álbum, género, año, número de pista, ISRC y portada de 1000 px. Los escribe dentro del archivo, junto con un `LIQUID_ID` propio.
4. **Busca el audio en YouTube.** Puntúa los resultados para quedarse con la versión oficial de la duración correcta, y descarta las versiones en vivo y nightcore. Si nada se parece, la canción se marca como no encontrada: es mejor que falte a que entre otra.
5. **Liquid las va trayendo**, de dos en dos y con reintentos. Las guarda en «Tus archivos» con el id `file:pk<id>` y las añade a la playlist `copia-<id>`, así que nunca se duplican, ni al repetir la copia ni al abrir el mismo paquete dos veces.

## Formatos

| Formato | Para qué | Notas |
|---|---|---|
| **M4A** (recomendado) | Todo, sobre todo teléfonos | Es el AAC original de YouTube, copiado sin recodificar. Es lo más rápido y suena igual que en YouTube |
| Opus | Algo más de calidad | No suena en iPhones con iOS antiguo |
| MP3 320 | Coche, altavoces, aparatos viejos | Se recodifica, así que tarda más |
| FLAC | Archivar | Sin pérdidas, pero sale del audio de YouTube: **no suena mejor que M4A** y ocupa unas 5 veces más |

## Qué pasa si…

| Escenario | Qué hace Liquid |
|---|---|
| Cierras Liquid o recargas a medias | La copia sigue sola al volver, sin repetir canciones |
| Se corta internet | «Sin conexión con el motor: sigo cuando vuelva» |
| El motor se reinicia | Reanuda los trabajos sin terminar, que se guardan en disco |
| Una canción no está, es privada o dura más de 20 min | Se lista en «No se pudieron bajar» con su motivo. Se puede reintentar |
| El dispositivo se queda sin espacio | La copia queda en pausa; al liberar espacio, pulsas «Reanudar» |
| Motor apagado o que aún pide clave | Lo explica en Agregar música, y vuelve a buscarlo al pulsar el botón |
| El servidor está lleno o ya hay 2 copias en marcha | Aviso, y puedes probar más tarde |
| Pasan 72 h | El motor borra la copia. Lo que ya está en el dispositivo se queda |
| Lista muy grande | Se descarga canción a canción. Además hay paquetes .zip (hasta 100 canciones / 250 MB cada uno) si marcas «Guardar también los archivos» |
| Un .zip que no es de Liquid | «No es un paquete de Liquid» |
| Un .zip dañado | Cada canción lleva su CRC32: las dañadas no entran y se avisa |

## Otro dispositivo

En la tarjeta de la copia, **A otro dispositivo** genera un código `LQ1.…`. Lo pegas en el otro dispositivo, en Agregar música → «Otro dispositivo», y trae las mismas canciones. Si usas un motor con clave, el código la incluye: compártelo solo con gente de confianza. Mientras la copia no caduque, también puedes abrir allí un paquete .zip.

## El paquete (`liquid.json`)

Cada .zip lleva una carpeta con los audios, una lista `.txt` legible y un `liquid.json`:

```json
{ "formato": "liquid-paquete", "version": 1, "trabajo": "<id>", "audio": "m4a",
  "playlist": { "nombre": "…", "creador": "…", "total": 120 },
  "parte": { "n": 1, "de": 2, "canciones": 100 },
  "canciones": [ { "n": 1, "id": "…", "titulo": "…", "artista": "…", "album": "…", "genero": "…",
                   "anio": "…", "segundos": 214, "archivo": "…/001 - Artista - Título.m4a", "crc32": "…" } ],
  "faltan": [ { "n": 7, "artista": "…", "titulo": "…", "motivo": "…" } ] }
```

Liquid reconoce el paquete por `formato` y `version`. Si un paquete de una versión más nueva trae campos que esta versión no entiende, entra lo que sí entiende.

## El motor

Vive en el repo `CuauhtemocUca`, en `playlist-mp3/`: `liquid_motor.py`, `windows/` (laptop o PC con Windows) y `oracle/` (servidor gratis), además del `Dockerfile` y `docker-compose.yml`. Hay tres formas de encenderlo:

- **En una laptop con Windows** (lo más sencillo, gratis y sin tarjeta). En PowerShell: `irm https://raw.githubusercontent.com/LukOffMon/CuauhtemocUca/main/playlist-mp3/windows/instalar.ps1 | iex`. Instala todo, deja el acceso directo «Motor de Liquid» y lo publica con Tailscale Funnel en `https://<laptop>.ts.net`. Solo copia mientras la laptop está encendida.
- **En Oracle Cloud Always Free**: `oracle/README.md` (o `oracle/crear-maquina.ps1` desde Windows).
- **En cualquier servidor con Docker**: la sección «Motor de Liquid» de su README.

Después, pon su dirección en `motor.json` (para todos) o en Agregar música → «Motor (avanzado)» (solo en ese dispositivo).

Pruebas: `tests/copiar.spec.js` (Liquid, con un motor falso) y `playlist-mp3/tests/test_motor.py` (motor, con yt-dlp y Deezer falsos).
