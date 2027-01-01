# Cambios

Los cambios que nota quien escucha están en `novedades.json`, que es lo que enseña la app. Aquí va lo técnico.

## v145

Diseñada y escrita por Codex (GPT-6.3-Astra) a partir de `docs/prompt-v145.md`. El porqué de cada cambio está en `docs/VISION-v145.md`.

- `app.js`: `pulsoMusical` es la única lectura de la canción para el fondo, la gota, las barras y Materia. Sin partitura ni analizador respira despacio, sin inventar un ritmo.
- `recoger` es el gesto de la gota al reproducir, cambiar de canción, abrir Sonando, guardar una favorita y entrar en la letra. Se interrumpe desde la postura visible.
- La letra y el mini-reproductor se manejan con teclado, y el foco vuelve a su origen al cerrar Sonando.
- El deslizamiento para cambiar de canción también vale sobre el título.
- `npm run minify` genera además las copias `.json.gz` del catálogo y de las seis listas, y `minify:check` avisa si quedan viejas. Hay que repetirlo cada vez que cambie una lista.
- Materia ya no se queda en una imagen fija: con menos movimiento en el sistema respira despacio, y el ajuste «Animaciones» no la detiene.
- Pruebas en `tests/v145.spec.js` y `tests/v141.spec.js`.

## v144

- La nota `liquidbrush:volver` se lee y se borra al arrancar. Antes podía sobrevivir a una carga cortada y cambiar la vista de una visita posterior.
- Menos margen en las pestañas del modo MP3: con las letras de Linux sobraban 13 px a 1440.
- La prueba de la cola ya no depende de que el audio cargue.

## v143

Auditoría del 30-dic-2026. El estado de cada punto está en `docs/AUDITORIA-2026-12-30.md`.

- Canciones: la clave incluye la versión; plazos al cargar listas; el respaldo lleva los datos de las canciones de fuera.
- Lab es una vista de la app (`?view=lab`). `lab.html` sigue publicada.
- El diseño, la cuenta y el tutorial ya no se abren solos en la primera visita.
- `cuentas/` 1.12.0: `DELETE /yo` programa el borrado a 7 días con la contraseña. El botón solo sale cuando ese Worker está desplegado.
- Nuevos: `tests/auditoria.spec.js`, `cuentas/test/borrar.e2e.mjs`, `tools/medir.mjs` y un trabajo informativo de WebKit y Firefox en CI.

## v142

- Menos margen en las pestañas de PC: a 1600 y 1920 px sobraban hasta 28 px y la fila se deslizaba.
- En Inicio, el nombre de una lista bajo «Mix diario» se marca con `translate="no"`, como en el resto de la app.
- La prueba del menisco ya no depende de los núcleos del equipo.

## v141

- Nuevo `partitura.js`: análisis de cada canción en un Worker, con pruebas en `tests/partitura.spec.js`.
- Nuevo `materia.js`: modo a pantalla completa en WebGL 2. Botón en Sonando y tecla V.
- `app.js`: módulos `partituras`, `silueta` y `ritmo`. Las barras de Sonando, la gota y la onda de la letra leen la partitura.
- La mezcla DJ cuenta desde el final de la música, no del archivo.
- `sw.js` guarda las dos piezas nuevas para usarlas sin conexión.
- Pruebas en `tests/v141.spec.js`: la del DJ mide desde fuera el desfase entre los golpes de las dos canciones.
- Documentos de coordinación en `docs/`, `AGENTS.md` y `CLAUDE.md`.
