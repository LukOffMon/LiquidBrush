# Campaña Liquid, 60 s

Dirección creativa, guion, CGI, montaje y supervisión. Codex hace módulos de ingeniería cerrados y revisa (ver `AGENTS.md`).

- Orden de trabajo y comandos: `RENDER_PIPELINE.md`. Guion plano a plano: `SHOT_LIST.json`. Sistema visual: `DESIGN_SYSTEM.md`.
- Todo corte sale de `pulso(n)` (`remotion/src/tema.ts`), nunca de un número de cuadro escrito a mano.
- La interfaz que sale es siempre la app real capturada con Playwright. Canciones, artistas, amigos y emisoras son del catálogo de demostración (`../app.mjs`): no se usan artistas reales.
- Solo se afirma lo que dice la web oficial (`hola/`): gratis, sin anuncios, sin instalar, código abierto, letra palabra por palabra, Jam, tele, MP3, radio, playlists importadas, descargas, Buzón y Tu Año Líquido.
- La canción es de un vídeo de terceros: ni la pista ni los vídeos se suben al repositorio (`.gitignore`).
- Cambiar un plano de Blender obliga a borrar su carpeta de `remotion/public/cgi/`: el render se salta los cuadros que ya existen.
