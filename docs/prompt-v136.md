# v136 · Prompt de mejora: Liquid más bonito y más fluido

Lo usan dos agentes a la vez, cada uno en su copia del repo. «750 % mejor» no se puede medir; esto sí.

## Punto de partida (v135, Chromium sin GPU, 1440×900)

| Qué | Medido |
|---|---|
| Inicio quieto, modo normal | 13 fps, con 24 capas `backdrop-filter` a la vista |
| Lo mismo sin `backdrop-filter` | 61 fps |
| Quitar animaciones, sombras, filtros o fondo líquido por separado | 13–16 fps: no son la causa |
| Modo MP3 quieto | 60 fps |
| Modo MP3, recorrer el menú (CPU ×4) | 152 ms/s recalculando estilo: rehace todas las filas en cada paso |

A la vista:

- El panel de la Biblioteca en PC es una losa gris: el brillo blanco tapa el color del tema y de la portada.
- En el Modo MP3 la rueda es un disco plano, no se nota qué tecla pulsas y el menú cambia de nivel de golpe.
- La canción que suena, en las listas del Modo MP3, es un bloque de color saturado que pesa más que todo lo demás.

## Reglas para los dos

1. Pulir, no rediseñar: se conservan la identidad Liquid Glass, los temas, los textos y todas las funciones.
2. No tocar la reproducción, las claves `liquidbrush:*`, el catálogo, las cuentas ni nada que borre contenido.
3. Sin dependencias nuevas. Seguir el estilo del código que ya hay (español, comentarios cortos con el porqué).
4. Animar solo `transform` y `opacity`. Cada movimiento explica algo y se puede interrumpir.
5. Respetar `prefers-reduced-motion`, `.no-motion`, `.lite` y `.ultra`. Texto ≥ 4,5:1 en claro y oscuro.
6. No editar los `.min.*`, `i18n/`, `novedades.json` ni la versión: los genera quien integra.
7. No dar por hecho lo que no se haya comprobado: decir qué se probó y qué no.

## Parte de Codex: el Modo MP3

Archivos: en `app.js`, solo `mp3Menu`, `montarMandos`/`alDia` y `mp3Lcd.bailar`; en `styles.css`, solo reglas del Modo MP3; prueba nueva `tests/v136-mp3.spec.js`.

1. **Menú ligero.** Si la ventana de filas no cambia, `mover()` solo actualiza la selección (`aria-selected`, `aria-activedescendant`, contador). Si se desplaza, reutiliza los nodos. Mismo HTML y mismos `id` que hoy.
2. **Niveles con dirección.** Entrar desliza la lista desde la derecha y volver desde la izquierda, 140 ms, con `element.animate` (el CSS de `.ultra` anula las animaciones). Un nivel nuevo cancela el anterior. Sin movimiento si la persona lo pidió.
3. **Rueda con cuerpo.** Relieve sobrio con gradientes y sombras interiores a partir de las variables `--teclas`, `--caja` y `--caja-borde`. La tecla pulsada se hunde; al girar, una marca de luz sigue al dedo y desaparece al soltar. Vale para todas las carcasas y para los mandos «teclas».
4. **Pantallita con profundidad.** Sombra interior y filo de cristal, sin bajar el contraste de la letra.
5. **La que suena, en calma.** En las listas del Modo MP3, fondo teñido suave y título en color de acento, no un bloque saturado.
6. **Vúmetro sin basura.** `bailar()` cambia el texto de dos `span` fijos, no los crea 12 veces por segundo.

Hecho cuando: pasan `tests/movil.spec.js`, `tests/v128.spec.js`, `tests/v132.spec.js` y la prueba nueva; girar 20 pasos dentro de la misma ventana no crea filas; ESLint limpio.

## Parte de Claude: el resto de Liquid y la integración

1. **Un solo cristal por sitio.** El desenfoque real queda en lo fijo que tapa contenido (barra superior, reproductor, ventanas y avisos). Paneles y botones pasan a vidrio pintado. Meta: ≤ 4 capas a la vista y ≥ 50 fps en la misma medición.
2. **Panel con color.** Fuera la losa gris: superficie más honda, brillo menor y el tono de la portada, con texto legible.
3. **Lo tapado descansa.** Con una ventana abierta, la gota, el visualizador y el fondo líquido no se redibujan.
4. **Cambio de portada más ligero.** Sin desenfoque animado y más corto.
5. **Integrar.** Revisar el diff de Codex línea a línea, juntar, versión v136, novedades, traducciones y minificados.
6. **Probar.** Repetir la medición, capturas en PC y móvil, y la suite completa.

## Resultado (archivos publicados, v135 y v136 alternadas, 4 muestras)

| Qué | v135 | v136 |
|---|---|---|
| Inicio quieto | 12–13 fps | 42–62 fps |
| Ajustes abierto | 6–7 fps | 61–62 fps |
| Capas `backdrop-filter` en Inicio | 27 | 3 |

Es Chromium sin GPU: vale para comparar versiones, no dice los fps de un equipo con tarjeta gráfica.
Las 27 cuentan todo lo pintado en la página; las 24 del principio, solo lo que estaba a la vista.
Contraste de las teclas y de la canción que suena en el Modo MP3, calculado en 300 combinaciones: 4,83:1 como mínimo.
Se descartó suavizar la barra de progreso: en una canción de 4 minutos cada aviso la mueve 0,35 px.
