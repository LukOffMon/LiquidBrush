# Instrucciones para Codex (ingeniería audiovisual)

Campaña de 60 s de Liquid. Claude dirige arte, guion y montaje; Codex programa módulos cerrados y revisa.

- Proyecto Remotion en `remotion/` (Remotion 4.0.552, React 19, three 0.188, TypeScript). 1080×1920, 30 FPS, 1800 cuadros.
- **Todo tiene que ser determinista por cuadro**: nada de `Date`, `Math.random`, `requestAnimationFrame` ni estado acumulado entre cuadros. Los cuadros se dibujan en paralelo y sin orden.
- Colores, tipografía y curvas: `DESIGN_SYSTEM.md`. Tiempos: `AUDIO_MAP.json` y `SHOT_LIST.json`.
- Toca solo los archivos que pida la tarea. No instales nada, no hagas commits y no salgas de `tools/promo/campana`.
- Comentarios en español, cortos, y solo para el porqué. Sin dependencias nuevas.
- Comprueba con `npx tsc --noEmit` desde `remotion/`.
