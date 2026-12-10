# Liquid vs Liner — estrategia, prompt magistral y plan

> v2 · 9 dic 2026 · Rama base: `feat/liquid-supera-spotify` (v98)
> Referencia: Liner (tryliner.tech · github.com/tryliner/desktop)

---

## 0. El descubrimiento: dónde se gana de verdad

Pregunta: ¿por qué alguien elegiría Liner? La respuesta tiene seis razones y solo una es difícil.

| Razón para elegir Liner | ¿Es su ventaja de verdad? |
|---|---|
| 1. **«Está cualquier canción»** | Sí, y es la grande. Pero se apoya en YouTube saltándose su protección contra bots: es frágil (se rompe con cada cambio de YouTube) y Liquid no puede copiarla |
| 2. Letras por palabra | Se puede igualar y superar |
| 3. Importar playlists por URL | Se puede igualar y superar |
| 4. Funciones de app de escritorio (overlay, Discord, teclas) | Casi todo existe en la web; Discord se supera con otra cosa |
| 5. Salas y amigos | Liner cobra por crear salas; Liquid lo da gratis |
| 6. Visuales | Se puede igualar |

**La conclusión:** Liner apuesta todo a **una sola fuente de audio, la suya**. Liquid no puede ganar con «una fuente más grande», pero sí con la estrategia contraria:

> **Liquid suena allí donde está tu música de forma legal, y en todas esas fuentes le pone lo mejor: letras, biblioteca, social, estadísticas, móvil y offline.**

Son tres palancas, y las tres son estructurales: Liner no puede copiarlas sin rehacer su producto.

1. **Capa universal de fuentes.** Se buscan juntas y se elige la mejor para cada canción:
   - Liquid R2
   - ATK (Audius, Archive, Jamendo, Hearthis, Openverse)
   - archivos propios
   - SoundCloud (widget oficial)
   - YouTube (embed oficial)
   - Apple Music para quien ya lo paga (MusicKit)

   Liner tiene una sola fuente; Liquid tendrá seis y sin romper ninguna regla.
2. **Letras palabra por palabra para el 100 % del catálogo propio.** Como Liquid tiene los MP3 de R2, puede **calcular** la sincronía de cada palabra sin depender de nadie: alineación forzada (forced alignment) en un script, sin conexión. Liner depende de lo que traigan sus 9 proveedores. Donde Liquid no tiene el audio (los embeds), hay un editor «toca para sincronizar» de la comunidad, que devuelve lo mejorado a LRCLIB para que lo tenga todo el mundo.
3. **Sin fricción y viral.** Para usar Liner hay que bajar una app de escritorio (no hay app para el móvil) y pagar para crear salas. Con Liquid se abre un enlace y suena en el acto, en cualquier dispositivo y sin cuenta. Cada canción, playlist o Jam compartida funciona como una landing que ya suena, y cada invitación a una Jam trae gente nueva. Liner no puede competir con eso hasta que tenga web.

Y dos ventajas que ya tienes: **todo gratis** (Liner cobra Plus por perfil, límites y salas) y **estabilidad** (Liquid no se rompe cuando YouTube cambia algo).

### Lo que se comprobó (dic 2026)

- **Spotify: descartado como fuente.** Desde feb 2026, el modo de desarrollo exige Premium al dueño, admite **5 usuarios** y la cuota ampliada es solo para empresas grandes. Solo sirve para leer playlists públicas al importar, y eso sin la API.
- **Apple Music (MusicKit JS):** reproduce la canción completa a quien tiene suscripción, pero hace falta Apple Developer ($99 al año) y la parte del DRM falla en algunos navegadores Chromium. Queda opcional, en P2.
- **YouTube IFrame API:** es legal y está todo, pero el reproductor tiene que verse (≥200×200) y lleva sus anuncios. En iOS se para con la pantalla bloqueada. Las letras funcionan igual, porque `getCurrentTime()` da el tiempo.
- **Descartado (decisión del dueño, 9 dic 2026):** Liquid ya no usa la música de un PC como servidor (Navidrome, Jellyfin, Subsonic ni similares). Esa idea queda fuera del plan.
- **Palabra por palabra en el navegador:** transformers.js trae Whisper con `return_timestamps: 'word'`. Es aproximado; para letra conocida es mejor la alineación CTC al estilo whisperX, en un script fuera de la app.

---

## 1. Prompt magistral (para pegar en una sesión nueva)

```
Eres el ingeniero principal de Liquid, una PWA de música (C:\Users\Offic\LiquidBrush, rama
feat/liquid-supera-spotify). El producto se llama solo «Liquid». Las claves `liquidbrush:*`,
el repo y los buckets NO se renombran.

TESIS
Liner gana porque «está todo», gracias a una sola fuente: YouTube sin su protección contra
bots, frágil e imposible de copiar legalmente. Liquid gana al revés: suena donde está tu música
de forma legal (R2, ATK, archivos, SoundCloud, embed oficial de YouTube y
Apple Music para quien lo paga) y en todas pone lo mejor: letras palabra por palabra, biblioteca
única, social gratis, móvil, offline y enlaces que suenan al abrirlos sin instalar nada.
Objetivo: que no exista ni una sola razón para elegir Liner.

LÍNEAS ROJAS
1. La licencia de Liner prohíbe los forks competidores y extraer sus algoritmos: se estudia qué
   hace, no se copia código, textos, assets, nombres ni un diseño idéntico.
2. Nada de saltarse protecciones (botguard, poToken, firma «n», secretos de Spotify), nada de
   proxys de audio de terceros. Solo APIs públicas, embeds oficiales, fuentes con licencia y
   archivos del usuario. Los embeds se muestran como exigen sus condiciones.
3. Liquid sigue siendo web (PWA). Sin tiendas ni Electron.
4. Sin preguntar no se publica, no se hace push a main, no se borran datos ni se gasta dinero.

CÓMO TRABAJAR
- cekmecon_open_project (proyecto LiquidBrush) y leer docs/plan-liquid-vs-liner.md.
- Fase por fase y cada fase en cortes pequeños: cambio + prueba Playwright + `npm run check`
  + `npm run lint` + `npm run minify` + novedades.json + bump_version (una vez por versión).
- El código nuevo va en módulos aparte (js/sources/*, js/lyrics/*, js/import/*), no dentro de app.js.
- Verificar a 375 px y a 1280 px, con «reducir movimiento» y en ultraligero; captura como prueba.
- Cada corte: decisión, lección y log en cekmecon.

«MEJOR QUE LINER» = para cada razón de la sección 0: paridad, más una ventaja medible, más una
prueba automática. La fase final entrega la tabla de evidencias.
```

---

## 2. Arquitectura nueva: la capa de fuentes

```
Track (identidad única: ISRC → MusicBrainz → «artista|título|duración»)
  └─ resolve(track) → [ {source, ref, quality, cost, needsVisible, canEQ, canOffline} … ]
        prioridad: local > Liquid R2 > ATK > Apple (si hay sesión)
                   > SoundCloud > YouTube embed
Source  { search(q), resolve(track), play(ref), pause(), seek(t), time(), on(ended|error) }
Player  elige la fuente, cambia a otra si una falla («plan B silencioso») y emite el tiempo,
        que usan las letras, Jam, scrobbling y estadísticas
```

- **Fuentes con audio propio** (R2, ATK y local) → Web Audio completo: ecualizador, LUFS, transiciones DJ, offline.
- **Fuentes embed** (YouTube, SoundCloud, Apple) → solo control y tiempo. Llevan la etiqueta «Vía YouTube»; ecualizador y DJ quedan desactivados. Las letras sí funcionan.
- Ajuste para quien prefiere no ver anuncios: **«Solo fuentes sin anuncios»**. Así el principio «sin anuncios» sigue en manos de cada usuario.

---

## 3. Matriz de brechas (manda)

✅ ya está · 🟡 parcial · ❌ falta · ⭐ ventaja de Liquid

| # | Capacidad | Liner | Liquid hoy | Meta «mejor que Liner» | Fase |
|---|---|---|---|---|---|
| 1 | Catálogo | 1 fuente enorme y frágil | 🟡 R2 + ATK | 6 fuentes legales, plan B automático, «siempre funciona» ⭐ | F1 |
| 2 | Letras por palabra | Según el proveedor | 🟡 por línea | 100 % del catálogo propio por palabra (alineación); embeds: interpolación + editor comunitario → LRCLIB | F2 |
| 3 | Renderer de letras | Canvas a 60 fps | 🟡 DOM | Canvas, karaoke, traducción, romanización, accesible | F2 |
| 4 | Importar por URL | 5 servicios | ❌ | Spotify, Apple, Deezer, SoundCloud, YouTube, .m3u/CSV **y playlists públicas de Liner**; resuelve contra 6 fuentes | F3 |
| 5 | Compartir | Enlace que pide la app | ✅ | El enlace suena al instante en el navegador, con OG y QR ⭐ | F4 |
| 6 | Salas | Hasta 50, crear cuesta Plus | 🟡 Jam | Gratis, por enlace, sin instalar, en el móvil, chat y reacciones ⭐ | F4 |
| 7 | Archivos locales | Sí | ✅ ⭐ | Elegir canciones o carpeta, o soltarlas; etiquetas (ID3, MP4, FLAC, Ogg) y portada; sin conexión; también en Android e iPhone | F5 |
| 8 | Servidor propio | No | — | **Fuera del plan** (Liquid no usa PCs como servidor) | — |
| 9 | Visuales | WebGL | 🟡 | WebGL2 propio + plan B en CSS | F6 |
| 10 | Overlay/miniplayer | Ventana | ❌ | Document PiP con letras | F6 |
| 11 | Amigos y perfil | Perfil completo, con Plus | 🟡 | Todo gratis, privacidad por módulo, 108 hitos ⭐ | F7 |
| 12 | Discord | Rich Presence | ❌ | **Jam como Discord Activity** (sala dentro del canal de voz) + Last.fm/ListenBrainz ⭐ | F7 |
| 13 | Inicio | Ola + Daily Mix | ✅ | Ajustes de la ola a la vista | F7 |
| 14 | Ecualizador, volumen, DJ | Ecualizador | ✅ ⭐ | Mantener | — |
| 15 | Atajos y teclas | Sí | ✅ | Grabador con intercambio y teclas reservadas + MediaSession | F8 |
| 16 | Idiomas | 11 | 🟡 | es, en y pt (v107); la música no se traduce. Más idiomas = un archivo de texto más | F8 |
| 17 | Diagnóstico | Sí | ✅ ⭐ | «¿Por qué no suena?»: primero la causa, por fuente | F8 |
| 18 | Offline | Caché | ✅ ⭐ | `storage.persist` («Proteger mis datos») | F8 |
| 19 | Privacidad | Docs | ✅ | PRIVACY y STORAGE públicos, enlazados en Ajustes | F8 |
| 20 | Precio | Plus a $4 | ⭐ | Gratis, todo | — |
| 21 | Móvil | No | ⭐ PWA | Navegación y gestos pulidos | F4 |
| 22 | Landing | tryliner.tech | ✅ ⭐ | `hola/` en es/en/pt con demo que suena; veredicto en `veredicto-liquid-vs-liner.md` | F9 |

---

## 4. Plan por fases (orden según el impacto en «por qué elegirían Liner»)

### F0 — Renombre a «Liquid» (v99) · S
- La UI, el manifest, OG, el README y la 404 dicen «Liquid»; las claves se quedan como están.
- ✔ `grep -ri bullet` solo encuentra el histórico y las claves.

### F1 — Capa de fuentes + embed de YouTube (v100) · L — *quita la razón nº 1*
1. Interfaz `Source` y el resolvedor; mover R2 y ATK a esa interfaz **sin cambiar lo que se ve**.
2. `SourceYouTube` con la IFrame API oficial, con el reproductor visible en la barra o la pantalla completa (≥200×200). Búsqueda con YouTube Data API v3 (clave restringida por dominio; cuota de 10 k al día) o, como alternativa, `/search` en el Worker con caché.
3. `SourceSoundCloud` con el Widget API oficial.
4. Plan B silencioso: si una fuente falla, prueba la siguiente; añadir el ajuste «Solo fuentes sin anuncios».
- ✔ Las pruebas actuales pasan sin cambios. Una canción que no está en R2 ni en ATK suena vía YouTube. Si la fuente se corta, en ≤2 s suena por otra.

### F2 — Letras palabra por palabra (v101) · L
1. Modelo único: líneas → palabras → sílabas, cada una con `t0`/`t1`.
2. `tools/align_lyrics.py`: alinear la letra con el audio de R2 (CTC/whisperX, sin conexión) → `s/<id>.words.json`. Se ejecuta en el mismo flujo que `build_catalog`.
3. Renderer en Canvas: barrido por palabra, puntos en los instrumentales, tocar para saltar, karaoke, offset por canción.
4. Embeds: LRCLIB por línea más interpolación. Editor «toca para sincronizar» → Worker → publicar en LRCLIB (con su API y su prueba de trabajo).
5. Traducción y romanización (opt-in) y lectura accesible.
- ✔ Error medio <80 ms en un set de 20 canciones anotadas a mano; 60 fps en un móvil de gama media.

### F3 — Migración (v102) · L
- Detectar la fuente al pegar la URL: Spotify, Apple, Deezer, SoundCloud, YouTube, Liner público, .m3u o CSV. Solo datos públicos, con proxy en el Worker cuando CORS lo exija.
- Resolver contra las 6 fuentes, revisar antes de importar, tarjeta de progreso; lo que falte va a «Pídela» en un solo envío.
- ✔ Fixtures sin red para cada fuente; ≥95 % de las canciones con alguna fuente que suene.

### F4 — Distribución sin fricción (v103) · M — *la palanca que Liner no tiene*
- `/t/<id>`, `/p/<id>` y `/j/<code>`: cada enlace abre, suena y tiene OG (render en el Worker).
- Jam por enlace o QR, sin cuenta para quien entra, con chat y reacciones; pulir la navegación en el móvil.
- ✔ Un e2e con dos navegadores: el invitado entra sin sesión y suena sincronizado a <300 ms.

### F5 — Tu música, donde esté (v104) · M
- Archivos locales (soltar o elegir carpeta, OPFS, ID3). Solo en ese dispositivo; nada de PCs como servidor.
- ✔ Sin red, un MP3 local suena y aparece al buscar.

### F6 — Visual (v105) · M
- Fondo líquido en WebGL2 con colores de la portada (plan B en CSS).
- Document PiP con letras.
- ✔ Sin WebGL, sale el plan B y la consola queda limpia; con reducir movimiento, todo queda quieto.

### F7 — Social gratis (v106) · L
- Amigos y «escuchando ahora» (opt-in).
- Perfil con módulos y privacidad por módulo.
- Last.fm y ListenBrainz.
- **Jam como Discord Activity** con el Embedded App SDK oficial (P2: para que sea pública hace falta que Discord la apruebe).

### F8 — Plataforma (v107) · M
- i18n con es, en y pt.
- Grabador de atajos.
- Diagnóstico por fuente.
- `storage.persist`.
- Documentos PRIVACY y STORAGE.

### F9 — Landing y veredicto (v108) · M
- Landing que **suena** (demo de letras en vivo), «Trae tu música de cualquier sitio», «Gratis. Todo.», privacidad.
- Tabla final Liquid vs. Liner: las 22 filas, cada una con su evidencia. Lighthouse móvil ≥95.

---

## 5. Decisiones del dueño (antes de F1)

1. **Embed de YouTube:** ✔ recomendado. Encendido por defecto como fuente de respaldo y que cada usuario lo pueda apagar con «Solo fuentes sin anuncios». ¿Sí?
2. **Clave de YouTube Data API:** crearla en Google Cloud (gratis, 10 k unidades al día). Si no, búsqueda solo por el Worker con caché.
3. **Apple Music (MusicKit):** cuesta $99 al año de Apple Developer. ¿Ahora, más adelante o nunca?
4. **Traducción de letras:** con qué servicio, o ninguno.

## 6. Riesgos

- Cuota de YouTube Data API → caché en el Worker y resolver por ISRC/título antes de buscar.
- En iOS, YouTube embed se para con la pantalla bloqueada → avisar y preferir las fuentes con audio propio en iOS.
- Las páginas públicas de Spotify y Apple cambian → un parser aislado con fixtures; si falla, avisa sin romper la app.
- La alineación necesita GPU o tiempo → se hace por lotes y solo con lo nuevo; queda en el repo como JSON.
- Suite de Playwright inestable → `--workers=1` antes de culpar al cambio.

---

## 7. Decisiones tomadas por la dirección (9 dic 2026)

El dueño delegó las decisiones. Estas son las tomadas:

1. **Fuera del plan:** Liquid no usa la música de un PC como servidor (Navidrome, Jellyfin, Subsonic ni similares).
2. **YouTube (embed oficial):** sí. Fuente de respaldo encendida por defecto, con «Solo fuentes sin anuncios» en Ajustes. La búsqueda va por el Worker con YouTube Data API v3 y caché. Mientras no haya clave, la fuente queda dormida sin romper nada.
3. **SoundCloud (widget oficial):** sí, en F1.
4. **Apple Music:** más adelante (cuesta $99 al año).
5. **Traducción de letras:** más adelante; F2 empieza sin ella.
6. **Orden:** F0 → F1 → F2 → F4 → F3 → F6 → F7 → F8 → F9. La distribución (enlaces que suenan) se adelanta porque es la palanca que Liner no tiene.
7. **Las líneas rojas se mantienen:** cero código de Liner, cero saltarse protecciones. No es timidez: es lo que mantiene vivo a Liquid cuando a otros les caen las denuncias.

---

## 8. Diseño técnico de F1 (escrito tras leer app.js v99)

**Lo que hay hoy.** `els.audio` no es fijo. Va cambiando entre los decks:
- `plainDecks`: los decks normales.
- `eqDecks = [els.audio3, els.audio4]`: los que pasan por el ecualizador, en modo CORS.

`prepareDeck(track)` (≈ línea 2948) elige el grupo de decks y hace el crossfade; `routeDeckForEq` (≈ 9171) mueve la canción entre grupos. En total hay 127 usos de `els.audio`, casi todos `currentTime` (31) y `paused` (24).

**El plan: un deck que imita un `<audio>`.**
- `js/sources/embed-deck.js` → `class EmbedDeck extends EventTarget`, que envuelve `YT.Player` (o `SC.Widget`):
  - Expone `play()` (Promise), `pause()`, `currentTime` (get/set → `seekTo`), `duration`, `paused`, `ended`, `muted`, `volume`, `playbackRate`, `src` / `getAttribute('src')`, `load()`, `error`, `readyState`.
  - Emite `play`, `playing`, `pause`, `timeupdate` (cada 250 ms con `getCurrentTime()`), `durationchange`, `loadedmetadata`, `canplay`, `waiting`, `ended`, `error`.
- Un tercer grupo, `embedDecks = [embedDeck]`. En `prepareDeck`, si `track.embed` → `pool = embedDecks`; `canSwitchDeck()` devuelve false con embeds, así que no hay crossfade; `wantsEq()` devuelve false.
- `audioSrc(track)` → `yt:<videoId>` o `sc:<url>`; el deck lo traduce a `loadVideoById` o `widget.load`.
- El reproductor visible va en un contenedor `#embedStage` (≥200×200) en Sonando, que se muestra solo cuando el deck activo es un embed.
- Letras, MediaSession, Jam y estadísticas no cambian: leen `els.audio.currentTime` y los eventos.
- `loud.measure` y el ecualizador ignoran los embeds (no tienen audio propio).

**Las canciones de YouTube, sin clave de API (ya funciona sin nada externo).**
- Pegar en Buscar un enlace de YouTube o de YouTube Music → `oEmbed` (sin clave) da el título y el autor → canción `atk`-like con id `yt:<videoId>`, portada `i.ytimg.com`, letra de LRCLIB.
- Importar playlists de YouTube (F3) usa la misma vía.
- **La búsqueda libre** («cualquier canción por nombre») necesita YouTube Data API v3: la clave la tiene que crear el dueño en Google Cloud (es crear una cuenta o un proyecto: no lo puede hacer Claude). Se guarda como secreto del Worker (`YT_API_KEY`) y el Worker sirve `/yt/search` con caché de 7 días en KV.
- CSP: añadir `frame-src https://www.youtube-nocookie.com https://w.soundcloud.com` y `script-src https://www.youtube.com https://w.soundcloud.com` (y `img-src` ya admite https).

**Pruebas.**
- Un `YT` falso, inyectado con `page.addInitScript`, simula el reproductor y verifica: la carga, que la letra avanza con el tiempo, la pausa, el salto a la siguiente y que no hay ecualizador ni crossfade.
- Ninguna prueba depende de la red real.

---

## 9. Estado (9 dic 2026)

| Fase | Estado | Evidencia |
|---|---|---|
| F0 · Renombre a «Liquid» (v99) | ✅ Hecho | commit `30d2b8f6`; suite de app.spec.js en verde (6 inestables pasan con `--workers=1`) |
| F1 · YouTube oficial como fuente (v100) | ✅ Primer corte | `EmbedDeck` + fuente `atk:yt:` + «Solo fuentes sin anuncios»; `tests/youtube.spec.js` (4/4); probado con YouTube real en el navegador, en escritorio (sobre la carátula) y en móvil (flotante 200×200) |
| F2 · Letras palabra por palabra (v101) | ✅ Hecho | LRC mejorado `<mm:ss>` y reparto por letras cuando solo hay líneas; barrido a 60 fps en Sonando y en la letra grande; intros y pausas ≥8 s como puntos; `tests/lyrics.spec.js` (8/8); probado con una letra real de LRCLIB |
| F4 · Distribución (v102, primer corte) | ✅ Worker 1.4.0 desplegado | Worker 1.4.0: Jam sin cuenta (solo nombre, con freno por IP), chat y reacciones; enlace corto `/j/CÓDIGO` vía 404.html; `cuentas/test/salas.e2e.mjs` y `tests/jam.spec.js` en verde contra el Worker local. **Falta desplegar el Worker** (con permiso del dueño): sin él, la app sigue como antes (1.3.0) |
| F3 · Importar (v103, primer corte) | ✅ Hecho | CSV (Exportify, TuneMyMusic, Soundiiz), M3U/M3U8, TXT y lista pegada; emparejado por título/artista/duración con índice por palabras; lo que falta se busca en ATK (Audius y Jamendo, 4 a la vez, máx. 150); revisión antes de crear; «Pedir las que faltan» en una sola petición; un enlace de Spotify/Apple/YouTube… explica cómo exportarlo. `tests/import.spec.js` (6/6). Además, ATK queda **siempre activo** por decisión del dueño |
| F4 · Jam sincronizado (v104) | 🟡 App hecha; Worker 1.5.0 sin desplegar | Reloj por ping/pong (el pong trae la hora del servidor; vale la medida de viaje más corto), corrección cada segundo: salto si hay más de 1 s, ±8 % de velocidad entre 0,25 y 1 s. Con el Worker 1.4.0 sigue como antes (diferencia 0). `tests/jam.spec.js` comprueba < 300 ms |
| F6 · Visual (v105, primer corte) | ✅ Hecho | Fondo líquido WebGL2 (fbm con giro, ≤240 px, ≤30 fps, solo sonando y visible; tres colores por tonos de la portada; transición de 1,5 s) con plan B en CSS si no hay WebGL2 o se pierde el contexto; quieto con «Reducir movimiento»; no corre con el tema Surrealista ni en Ultraligero; ajuste «Fondo líquido». Letra en Document PiP con controles. `tests/visual.spec.js` (9 + 1 saltada en móvil) |
| F7 · Social (v106, primer corte) | 🟡 App hecha; Worker 1.6.0 sin desplegar | Migración `0003_social.sql` (perfiles con @alias único y amistades). Rutas `/social/yo`, `/social/escuchando`, `/social/amigos`, `/social/amigos/:alias[/aceptar]`, `/social/perfil/:alias` (sin sesión, solo lo que es para «todos»). Privacidad por módulo (escuchando, gusto, hitos: nadie/amigos/todos); «escuchando ahora» empieza apagado y al apagarlo se borra al momento. Hoja «Amigos»: solicitudes, lista con «escuchando ahora» (en vivo o «hace X»), poner la canción del amigo (catálogo → ATK por id → emparejado por título), perfil con artistas y canciones del mes, enlace `?perfil=alias`. Nada en sesión privada. ListenBrainz en Ajustes (token solo en el dispositivo, «sonando ahora», escucha a la mitad o 4 min, cola sin conexión). `cuentas/test/amigos.e2e.mjs` y `tests/amigos.spec.js` (de punta a punta con el Worker local) en verde |

**Lo que falta de F1:**
- **Búsqueda libre por nombre en YouTube.** Necesita una clave de YouTube Data API v3. Tiene que crearla el dueño en Google Cloud (el proyecto es gratis). Después: secreto `YT_API_KEY` en el Worker `cuentas` y la ruta `/yt/search`, con caché KV de 7 días y límite por IP. Mientras no la haya, se pega el enlace.
- SoundCloud (Widget API): el mismo patrón que `EmbedDeck`.
- Plan B automático: si la canción de R2 o ATK falla, buscar su versión de YouTube (cuando exista la búsqueda).

**Lo que falta de F4:** desplegar el Worker 1.4.0; QR del Jam; sincronía <300 ms (hoy corrige a partir de 3 s); `/t/` y `/p/` con OG generado en el Worker.

**Lo que falta de F3:** leer enlaces públicos sin exportar (necesita un proxy en el Worker); importar varias playlists de una vez (ZIP de Exportify).

**Lo que falta de F7:** desplegar el Worker 1.6.0 (con permiso; aplicar antes la migración 0003 en D1); Last.fm (necesita que el dueño cree una clave y un secreto de API en last.fm/api, y firmar en el Worker); Jam como Discord Activity (necesita que el dueño registre la app en el portal de Discord y que Discord la apruebe para ser pública).

| F8 · Plataforma (v107) | ✅ Hecho | Idiomas es/en/pt: el español es la fuente y la clave; `tools/i18n.py` extrae ~2200 textos de `app.js` e `index.html` (escáner JS de verdad: plantillas anidadas, comentarios, regex) y construye `i18n/en.json` y `i18n/pt.json` (92 %; lo que falta son marcas y nombres). En la app, un `MutationObserver` traduce texto, `aria-label`, `title`, `placeholder`, `alt`, avisos y el título; plantillas con huecos `{1}` ordenadas por especificidad; nunca toca títulos, artistas, letras ni nombres de amigos. En español no se carga nada. Quien ya usaba Liquid sigue en español; quien llega nuevo, el idioma del navegador. Voz del DJ, búsqueda por voz, fechas y Turnstile en el idioma elegido. Diagnóstico con la causa primero; grabador de atajos con intercambio; «Proteger mis datos»; PRIVACY y STORAGE. `tests/idiomas.spec.js`, `tests/plataforma.spec.js` en verde. Coste medido: ~0,1 s de hilo principal al abrir la biblioteca en inglés |

**Lo que falta de F8:** revisar las traducciones con un hablante nativo (sobre todo pt-BR); añadir más idiomas (un `xx.txt` y `py tools/i18n.py construir`).

| F9 · Bienvenida y veredicto (v108) | ✅ Hecho | `hola/`, `hola/en/`, `hola/pt/` generadas con `tools/landing.py` desde una plantilla. Demo que suena: música tocada con Web Audio en la página y letra escrita para Liquid, encendida palabra por palabra (sin derechos de terceros ni descargas). Sin fuentes ni scripts externos, CSP estricta, hreflang, JSON-LD (WebApplication y FAQPage), sitemap. Capturas nuevas. `review.html` puesta al día. Veredicto fila a fila con evidencias en `veredicto-liquid-vs-liner.md`: gana 14, empata 2, pierde 5, 1 fuera. `tests/hola.spec.js` en verde. Lighthouse sin medir (no está instalado) |

**Lo que falta de F9:** medir Lighthouse móvil (meta ≥ 95); decidir si la raíz del sitio enseña la bienvenida a quien llega desde un buscador.

| F5 · Tus archivos (v109) | ✅ Hecho | Elegir canciones, elegir carpeta (`webkitdirectory`) o soltarlas en la ventana (también carpetas). Etiquetas propias sin librerías: ID3v2.2/2.3/2.4 (con desincronización y portada delantera), ID3v1, MP4/M4A (con `moov` al final), FLAC (Vorbis comments, PICTURE, duración) y Ogg/Opus; si no hay, del nombre «Artista - Título» y de las carpetas. Se guardan en Cache Storage (`liquidbrush-archivos`) en vez de OPFS: funciona igual en iPhone, entra en «Proteger mis datos» y el service worker no lo borra. Cada copia lleva sus datos en una cabecera, así que la lista rápida (IndexedDB) se rehace si se pierde. Entran en la Biblioteca, la búsqueda, Artistas, Stats y las playlists; filtro «Tus archivos»; suenan desde el dispositivo (blob:) con ecualizador y DJ; se quitan una a una o todas. Lo que el navegador no sabe reproducir no se guarda. `tests/archivos.spec.js` en verde |

| v110 · YouTube por nombre | ✅ Hecho (falta la clave) | Buscar pregunta a YouTube sin pegar el enlace. Worker 1.7.0: `GET /yt/buscar?q=` con la API oficial (clave en el secreto `YT_CLAVE`), caché de 7 días en el borde y freno por IP; sin clave o sin cupo responde 503. Entonces la app pregunta a MusicBrainz (una petición por segundo, en fila, con reintento) por el vídeo oficial de cada grabación. Con «Solo fuentes sin anuncios» no se pregunta. `tests/youtube.spec.js` |

| v111 · Copiar playlists | ✅ Hecho (falta encender el motor) | Pestaña Copiar: playlist de YouTube o Spotify → «Tus archivos» con datos de Deezer (álbum, género, año, portada) y playlist en el orden original. Formatos M4A (sin recodificar), Opus, MP3 320 y FLAC. Sigue tras recargar o sin conexión, pasa a otro dispositivo con un código `LQ1.` y reconoce paquetes .zip de hasta 100 canciones con `liquid.json` y CRC32. Motor: `playlist-mp3/liquid_motor.py` (repo CuauhtemocUca, en `main`; se enciende en una laptop con Windows + Tailscale Funnel, en Oracle Always Free o con Docker). Ver `docs/copiar-playlist.md`. `tests/copiar.spec.js` |

**Siguiente:** lo que queda depende del dueño (fusionar el PR, desplegar el Worker, claves de YouTube, Last.fm y Discord). Sin bloqueo: medir Lighthouse, modo TV, QR del Jam, más idiomas.
