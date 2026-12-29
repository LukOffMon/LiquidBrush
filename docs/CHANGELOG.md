# Cambios

Los cambios que nota quien escucha están en `novedades.json`, que es lo que enseña la app. Aquí va lo técnico.

## v141

- Nuevo `partitura.js`: análisis de cada canción en un Worker, con pruebas en `tests/partitura.spec.js`.
- Nuevo `materia.js`: modo a pantalla completa en WebGL 2. Botón en Sonando y tecla V.
- `app.js`: módulos `partituras`, `silueta` y `ritmo`. Las barras de Sonando, la gota y la onda de la letra leen la partitura.
- La mezcla DJ cuenta desde el final de la música, no del archivo.
- `sw.js` guarda las dos piezas nuevas para usarlas sin conexión.
- Pruebas en `tests/v141.spec.js`: la del DJ mide desde fuera el desfase entre los golpes de las dos canciones.
- Documentos de coordinación en `docs/`, `AGENTS.md` y `CLAUDE.md`.
