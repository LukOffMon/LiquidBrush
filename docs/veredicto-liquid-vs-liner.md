# Veredicto: Liquid frente a Liner (v110, diciembre 2026)

Esta es la tabla final del plan (`plan-liquid-vs-liner.md`, sección 3). Cada fila dice qué tiene Liner y qué tiene Liquid. Cada afirmación sobre Liquid apunta a su prueba: un test de Playwright que se ejecuta en cada cambio, o el archivo donde está hecho.

**El objetivo era que no hubiera ni una sola razón para elegir Liner.** Todavía no se ha cumplido del todo, y abajo se explica por qué.

Leyenda: **Gana** = Liquid hace más o lo hace mejor · **Empate** = lo mismo · **Pierde** = Liner tiene algo que Liquid no · **Fuera** = decidido no hacerlo.

| # | Capacidad | Liner | Liquid | Resultado | Evidencia |
|---|---|---|---|---|---|
| 1 | Catálogo | Una fuente enorme, frágil | Colección propia (R2) + ATK, siempre activo: millones de canciones abiertas (Audius, Jamendo, Internet Archive, hearthis, Openverse) + enlaces de YouTube con su reproductor oficial | **Pierde (por poco)** | `tests/app.spec.js` («ATK en Inicio, Lab y Stats»), `tests/youtube.spec.js`. Desde v110 Buscar ya pregunta a YouTube por nombre: con la clave oficial (Worker 1.7.0, sin desplegar) o, mientras no la haya, por MusicBrainz, que solo conoce el vídeo de algunas canciones. Pasa a **Gana** al poner la clave y desplegar |
| 2 | Letras por palabra | Según el proveedor | LRC mejorado (marcas por palabra) cuando existe; si no, reparto por sílabas; puntos en los instrumentales | **Empate** | `tests/lyrics.spec.js`. Falta alinear con el audio el catálogo propio y un editor comunitario |
| 3 | Renderer de letras | Canvas a 60 fps | DOM: karaoke, letra grande, modo coche, letra flotante, accesible con lector de pantalla | **Empate** | `tests/app.spec.js` («Sonando: … letra grande y modo coche»). Sin traducción ni romanización de letras |
| 4 | Importar | URL de 5 servicios | CSV de Exportify, M3U, TXT o pegar; emparejado con «Remaster» y «feat.», ATK para las que faltan, revisión antes de crear | **Pierde (por poco)** | `tests/import.spec.js`. Falta **pegar la URL de una playlist pública** sin exportarla antes (necesita un proxy en el Worker) |
| 5 | Compartir | Enlace que pide instalar la app | El enlace suena al instante en el navegador; páginas `s/` con miniatura | **Gana** | `tools/` (páginas `s/`), `tests/app.spec.js` |
| 6 | Salas | Hasta 50; crear una cuesta Plus | Jam gratis, por enlace, sin cuenta, en el móvil, con chat y reacciones; sincronizado a menos de 0,1 s | **Gana** | `tests/jam.spec.js`, `tests/salas.spec.js`. La sincronía fina necesita el **Worker 1.5.0** desplegado |
| 7 | Archivos locales | Sí, en el ordenador | Elegir canciones o una carpeta, o soltarlas en la ventana; etiquetas y portada de MP3, M4A, FLAC y Ogg; suenan sin conexión, en Android, iPhone y ordenador. Liquid guarda una copia en el navegador (ocupa espacio; el original no se toca) | **Gana** | `tests/archivos.spec.js` |
| 8 | Servidor propio | No | No | **Fuera** | Decisión del dueño: Liquid no usa PCs como servidor |
| 9 | Visuales | WebGL | Fondo líquido WebGL2 con los colores de la portada, plan B en CSS, quieto con «Reducir movimiento» | **Gana** | `tests/visual.spec.js` |
| 10 | Miniplayer | Ventana aparte | Letra flotante con Document PiP: palabra por palabra, siempre encima, con controles | **Gana** | `tests/visual.spec.js` |
| 11 | Amigos y perfil | Perfil completo, con Plus | Gratis: @alias, «escuchando ahora» en vivo, perfil con privacidad por módulo, hitos | **Gana** | `tests/amigos.spec.js`, `cuentas/test/amigos.e2e.mjs`. Necesita el **Worker 1.6.0** desplegado |
| 12 | Discord | Rich Presence | ListenBrainz (abierto) | **Pierde** | Falta el Jam como Discord Activity y Last.fm. Las dos cosas necesitan que el dueño cree claves o registre la app |
| 13 | Inicio | Ola + Daily Mix | Daylist que cambia con el día, selección rápida, mixes por artista, joyas olvidadas, recetas del Lab | **Gana** | `tests/app.spec.js` («Inicio trae daylist, selección rápida y mixes») |
| 14 | Ecualizador, volumen, DJ | Ecualizador | Ecualizador con perfiles, volumen normalizado, transiciones de DJ, voz de DJ | **Gana** | `tests/app.spec.js` («v82: ecualizador…», «con DJ») |
| 15 | Atajos | Sí | Grabador: cambia cualquier atajo; si la tecla está ocupada, se intercambian; teclas reservadas protegidas; MediaSession | **Gana** | `tests/plataforma.spec.js` |
| 16 | Idiomas | 11 | 3 (es, en, pt). La música no se traduce; añadir uno es un archivo de texto | **Pierde** | `tests/idiomas.spec.js`, `tools/i18n.py` |
| 17 | Diagnóstico | Sí | «¿Por qué no suena?»: dice primero la causa (conexión, volumen, servidor de música caído) y la relaciona con la canción que suena | **Gana** | `tests/plataforma.spec.js` |
| 18 | Sin conexión | Caché | Descargas gratis (también en iPhone), «Proteger mis datos» (`storage.persist`), la app se abre sin red | **Gana** | `tests/offline.spec.js`, `tests/app.spec.js` («v74: descargas») |
| 19 | Privacidad | Documentos | Documentos públicos (PRIVACY, STORAGE) enlazados en Ajustes y en la bienvenida; sin anuncios ni rastreo; sesión privada | **Empate+** | `docs/PRIVACY.md`, `docs/STORAGE.md` |
| 20 | Precio | Plus a 4 $ | Gratis, todo | **Gana** | No hay ningún muro de pago en el código |
| 21 | Móvil | No | PWA instalable en Android e iPhone, gestos, sin desplazamiento lateral a 320 px | **Gana** | Proyecto `movil` de Playwright; `tests/app.spec.js` («sin desplazamiento lateral a 320 y 360 px») |
| 22 | Página de bienvenida | tryliner.tech | `hola/` en es, en y pt; una demo que suena con letra palabra por palabra; sin dependencias externas | **Gana** | `hola/`, `tools/landing.py`, `tests/hola.spec.js` |

## Recuento

- **Gana:** 15 (5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 20, 21, 22 y la 19 por poco).
- **Empate:** 2 (2 y 3).
- **Pierde:** 4 (1 y 4 por poco; 12 y 16).
- **Fuera:** 1 (8).

## Qué falta para que no quede ninguna razón

| Fila | Qué falta | Quién |
|---|---|---|
| 1 | Buscar en YouTube por nombre (ya construido en v110) | El dueño: clave de YouTube Data API v3 (gratis), `wrangler secret put YT_CLAVE` y desplegar el Worker 1.7.0 |
| 4 | Importar pegando la URL de una playlist pública | Proxy en el Worker; desplegar con permiso |
| 12 | Discord Activity y Last.fm | El dueño: registrar la app en Discord; clave y secreto de Last.fm |
| 16 | Más idiomas | Traducir `i18n/xx.txt`; mejor con hablantes nativos |
| 6 y 11 | Que funcionen en producción | El dueño: desplegar el Worker 1.6.0 (con la migración 0003) |

Con F5 hecho (v109), lo que queda depende sobre todo del dueño: con sus claves y el proxy desplegado, Liquid gana o empata en todas las filas salvo la 16 (idiomas). La 16 es trabajo de traducción, no de código.
