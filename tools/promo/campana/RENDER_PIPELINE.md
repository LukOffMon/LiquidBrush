# Render, de cero al archivo final

Todo se lanza desde `tools/promo/campana`, en Git Bash. Cada paso deja archivos que usa el siguiente.

| Paso | Comando | Deja |
| --- | --- | --- |
| 1 Dependencias | `cd remotion && npm install` · `pip install -r requirements.txt` | |
| 2 Música | `python scripts/audio_map.py <video-de-referencia.mp4>` | `remotion/public/musica.wav`, `AUDIO_MAP.json` |
| 3 Interfaz | `CANAL=msedge node scripts/capturas.mjs` (con la app servida en local) | `remotion/public/ui/` |
| 4 Letras | `python scripts/letras.py` | `blender/letras/*.npz` |
| 5 CGI | `bash scripts/render_cgi.sh P01 P02 …` | `remotion/public/cgi/PXX/` |
| 6 Exportar | `bash scripts/master.sh` | `salida/LIQUID_*` |
| 7 Control | `python scripts/qa.py salida/LIQUID_FINAL_60S.mp4` | tabla PASA/FALLA |

- **El CGI es reanudable**: se salta los cuadros que existen. Si cambias un plano, borra antes su carpeta.
- **Pruebas rápidas**: `E=25 M=6 bash scripts/prueba.sh <carpeta> P05:1,30,60`. Un cuadro del montaje: `cd remotion && node ver.mjs <carpeta> 300,520`.
- **Editar**: `cd remotion && npm run studio`. Escenas de Blender: `blender/escenas/PXX.blend`, que se regeneran con `blender -b --factory-startup -P blender/planos.py -- PXX --guardar`.
- **Tiempo de CGI** en la máquina usada (RTX 5050 de 8 GB): de 3 a 20 s por cuadro, con tres procesos a la vez. Tres llenan la GPU; no lances más.
- Algunas tomas de interfaz (Inicio, tele, modo MP3, Jam, Tu Año) son las del tráiler anterior, en `../salida/trailer/`. Se generan con `../tomas-trailer.mjs`.

## Herramientas, versiones con las que se hizo
| Herramienta | Versión | Uso |
| --- | --- | --- |
| Blender, Cycles OptiX | Blender 5.2.3 LTS | los 12 planos 3D |
| FFmpeg | 9.0.2-full_build-www.gyan.dev | extraer música, exportar |
| Node | v26.8.1 | Remotion, Playwright |
| Remotion / React / Three | 4.0.552 / 19.3.1 / 0.188.0 | montaje, tipografía |
| Python | 3.12.10 | análisis de audio, letras, control |
| Codex CLI | codex-cli 0.180.0 | shader de dendritas, `qa.py`, revisión |

**No usadas**: ImageMagick (no se pudo instalar con winget; Pillow cubre lo que hacía falta).
Instaladas y sin uso en el anuncio: GSAP, R3F y OpenColorIO. Las animaciones salen de las curvas de `tema.ts` y el color, de Cycles.
