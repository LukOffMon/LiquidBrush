# LIQUID · dos anuncios cortos

| | Depredador | Grito |
|---|---|---|
| Composición | `Caza` · 1.320 cuadros · 44 s | `Grito` · 588 cuadros · 19,6 s |
| Música | 95 BPM, con una segunda vuelta del estribillo | 125 BPM |
| Idea | Tu música es la fiera. La tienen enjaulada. Suéltala. | Eres hielo. El sonido es fuego. Derrítete. |

## Rehacer
1. `python scripts/pistas.py <vídeo canción 1> <vídeo canción 2>`: pistas y mapas de golpes.
2. `blender -b --factory-startup -P blender/caza.py -- OJO` y `-- FAUCES`.
3. Con el sitio servido: `SITIO=… CANAL=msedge node scripts/capturas_caza.mjs`. Las secuencias de `ui2/` salen de `../salida/trailer/` (uno de cada dos cuadros) y `ui2/letra4`, de `ui/letra4`.
4. `bash scripts/master_corto.sh [caza|grito]`, `python scripts/qa_corto.py` y `python scripts/destellos.py <vídeo>`.

Los cortes caen en golpes de `MAPA_CAZA.json` y `MAPA_GRITO.json`; están escritos como cuadros en `remotion/src/corto/`.
Pantallas: la app real con canciones, artistas y amigos de demostración. Los temas de color están hechos con los ajustes del Taller de temas.
La música, los vídeos y las capturas no se suben al repositorio. Las canciones son de terceros: hace falta licencia para publicidad.
