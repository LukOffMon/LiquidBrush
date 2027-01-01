# v145 — Escuchar con los ojos, ver con los oídos

Prompt maestro para Codex (GPT-6.3-Astra, esfuerzo medio). Codex diseña, construye y prueba; Claude solo revisa el resultado.

## Qué busca quien creó Liquid

Liquid es gratis porque todo el mundo merece buena música, sin jaulas. El oído se hizo para gozar la vida, no para pagar por algo con lo que nacemos. Peor que vivir una vida que no es tuya es vivirla sin buena música, y Liquid existe para corregir ese error.

- **Vivir la música en cada sentido posible.** Que los ojos y los oídos sientan placer cada segundo, que todo fluya y el cuerpo se derrita.
- **Bilateral.** Se escucha con los ojos y se ve con los oídos. Que ambos lados se confundan de lo buenos que son.
- **Con los ojos cerrados sigue siendo Liquid.** La experiencia no puede depender solo de la pantalla.
- **No algo extremo**, sino algo que entre por completo en el alma de cada persona. Hay canciones que fluyen con nosotros como ninguna otra: la interfaz debe hacerle sitio a eso.
- **Único.** Nada que pudiera confundirse con otra app de música.

## La pregunta que debes responder primero

¿Qué es este arte que tanta gente ha buscado? ¿Cuál es la interfaz perfecta para la música? Escribe tu respuesta en `docs/VISION-v145.md`, en una página como máximo: una tesis, tres principios que sirvan para decir que no, y la lista de cambios elegidos con el porqué de cada uno. Debe ser concreta: si un principio no cambia ningún píxel, ningún milisegundo ni ningún sonido, sobra.

Punto de partida para discutir, no para obedecer: la interfaz perfecta es la que se comporta como la canción. No la decora. Respira cuando respira, calla cuando calla, y desaparece cuando la persona ya está dentro.

## Antes de tocar nada

1. Lee en `docs/`: `PRODUCT_VISION.md`, `ART_DIRECTION.md`, `DESIGN_SYSTEM.md`, `MOTION_SYSTEM.md`, `GRAPHICS_ENGINE.md`, `AUDIO_ENGINE.md`, `PERFORMANCE_REPORT.md`, `DECISIONS.md` y `AUDITORIA-2026-12-30.md`. Respeta las decisiones tomadas o explica por qué una debe cambiar.
2. Abre la app y mírala en teléfono (390×844) y computadora (1440×900): inicio, reproductor, letras, biblioteca, búsqueda y cola. Guarda capturas de antes en `test-results/v145/antes/`.
3. Mide la carga en frío y en caliente con CPU y red limitadas: primer pintado, LCP, CLS, tiempo hasta poder tocar una canción, bytes transferidos y tareas largas. Anota los números.

## Lo que hay que construir

Profundidad antes que cantidad: pocas ideas llevadas hasta el final. Busca primero lo que ya existe y mejóralo; no dupliques motores.

### 1. Velocidad: que se sienta instantánea
- `app.min.js` pesa unos 835 KB y `styles.min.css` unos 306 KB. Encuentra qué bloquea el arranque y quítalo del camino: carga diferida de lo que no se ve, trabajo repartido, CSS y JS muertos fuera (solo con prueba de que están muertos).
- Meta: bajar al menos 30 % el tiempo hasta poder tocar una canción en un teléfono modesto, con CLS menor de 0.05. Si no se logra, di cuánto se logró y qué lo impide.
- Nada de pantallas de carga que escondan lentitud.

### 2. Un solo pulso
- Una única señal musical (energía, graves, brillo, golpe, silencio) alimenta toda la interfaz mediante unas pocas variables compartidas, con ataque rápido y caída lenta. Si ya existe, unifícala.
- El color nace de la portada y viaja de una canción a otra sin cortes. El texto siempre se lee (WCAG AA).
- El silencio también se diseña: pausas, finales y comienzos tienen su propio gesto.

### 3. Animaciones simples pero únicas
- Define un gesto propio de Liquid, líquido y reconocible, y úsalo con criterio en los momentos importantes: tocar reproducir, cambiar de canción, abrir el reproductor, marcar una favorita y entrar en las letras.
- Se interrumpen sin saltos, responden en menos de 100 ms y solo animan `transform` y `opacity`, salvo el lienzo que ya exista.
- Lo cotidiano es rápido y discreto. Si una animación molesta a la décima vez, está mal.

### 4. Con los ojos cerrados
- Mejora lo que se siente sin mirar: controles grandes y por gestos en el reproductor, vibración sutil donde el dispositivo la permita, y continuidad entre canciones.
- No alteres la mezcla original ni subas el volumen sin permiso. Todo efecto sobre el sonido es opcional y empieza apagado.
- Funciona igual de bien con lector de pantalla y teclado.

### 5. Pulir lo que ya existe
- Recorre las funciones principales y arregla lo áspero: estados vacíos, errores, foco, alineaciones, textos cortados, toques pequeños y saltos de diseño.
- Quita ruido visual. Restar cuenta como mejorar.

## Límites que no se cruzan

- **Lo real no se borra.** No crees ninguna forma de borrar música o playlists reales. Borrar u ocultar solo afecta a lo personal.
- **El motor de Copiar playlists va aparte.** Lo copiado vive solo en el navegador; nunca va al catálogo ni a la cuenta.
- No muevas ni rompas `hola/`, porque un QR publicado apunta ahí. Tampoco `?resumen=2026`.
- No pierdas datos guardados: `localStorage`, IndexedDB, cuentas y respaldos siguen funcionando.
- Sin dependencias nuevas de ejecución, sin rastreadores, sin anuncios, sin pagos.
- Respeta `prefers-reduced-motion` y los modos ligeros. Nada destella más de tres veces por segundo.
- El movimiento se detiene con la pestaña oculta o la música en pausa; cuida batería y calor.
- Español, inglés y portugués completos. Textos cortos y humanos.
- No toques archivos fuera de esta carpeta. No hagas commit ni push, no publiques, no abras PR ni despliegues.

## Cómo trabajar

- Trabaja con autonomía hasta terminar. No preguntes: decide, y anota la decisión en la visión.
- Avanza por partes que funcionen solas y pasa las pruebas relacionadas después de cada una.
- Edita las fuentes (`app.js`, `styles.css`, …) y regenera los minificados con `npm run minify`.
- Añade pruebas para la lógica nueva. No debilites ni borres pruebas para que pasen.
- Cierra como v145 con `npm run bump` (lee antes `tools/bump_version.py`), `novedades.json` y `docs/CHANGELOG.md`.

## Terminado significa

- `npm run lint`, `npm run check`, `npm run minify:check` y las pruebas de Playwright pasan. Si algo falla, di qué y si ya fallaba antes.
- Hay capturas de después en `test-results/v145/despues/`, las miraste y corregiste lo que no estaba a la altura.
- Los números de antes y después están en `docs/PERFORMANCE_REPORT.md`, medidos igual.
- Tu mensaje final tiene 25 líneas como máximo: qué cambió, números de antes y después, pruebas, y lo que quedó pendiente o sin verificar.
