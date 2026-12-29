# Liquid: guía para quien trabaje aquí

Reproductor de música web en HTML, CSS y JavaScript sin compilar. Código, comentarios y textos en español.

## Reglas que no se negocian

- La música no se corta. Ningún efecto puede tocar el audio que suena: se lee `currentTime` y nada más.
- El catálogo real no se borra. Borrar afecta solo a lo personal (favoritas, playlists, descargas).
- No se publica, no se fusiona en `main` y no se borran datos sin permiso expreso del dueño.
- La dirección `hola/` está impresa en un QR: no se mueve.
- Nada de secretos en el repositorio: es público.
- En material de promoción, solo música inventada.

## Dónde está cada cosa

Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Lo que se edita son los originales (`app.js`, `styles.css`,
`materia.js`, `partitura.js`…); los `.min` los genera una herramienta.

## Comandos

```
npm ci                                   # una vez
npx playwright install chromium          # una vez
python -m http.server 4173               # servidor local
node tools/minify.mjs                    # regenera los .min (la página carga estos)
npx eslint .
python tools/check_site.py
npx playwright test                      # la suite completa
npx playwright test tests/v141.spec.js   # solo lo de la v141
python tools/i18n.py extraer | faltan en | construir
python tools/bump_version.py             # antes de publicar: versión, CSP y .min
```

## Al cambiar algo

1. Un cambio de aspecto se mira en teléfono y en escritorio, con capturas.
2. Usa los tokens de `:root` (duraciones `--t-*`, radios `--r-*`, letra `--l-*`). `tests/v137-sistema.spec.js` lo vigila.
3. Todo lo que se mueve respeta `.no-motion`, `prefers-reduced-motion` y el modo MP3 (`.ultra`).
4. Lógica nueva, prueba nueva.
5. Si se nota al usarlo, va en `novedades.json` en palabras de quien escucha música.
