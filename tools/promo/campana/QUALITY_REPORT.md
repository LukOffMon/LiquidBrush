# Informe de calidad

Archivo revisado: `salida/LIQUID_FINAL_60S.mp4`, exportado el 29-12-2026.

## Puntuación
Notas de Codex sobre el corte anterior al final, con 40 fotogramas y el código. No vio el vídeo en movimiento ni oyó la música: movimiento y montaje son estimaciones suyas. Después se aplicaron cinco de sus seis correcciones y **no se volvió a puntuar**.

| Área | Nota | Reparo principal |
| --- | --- | --- |
| Dirección artística | 9,0 | |
| Originalidad | 8,2 | El cromo líquido es tendencia conocida |
| Diseño gráfico | 8,1 | Composiciones apretadas (corregido en 05, 09 y 10) |
| Tipografía | 7,5 | Espaciado muy cerrado; superposiciones (corregidas en parte) |
| CGI | 8,7 | Reflejos muy densos en alguna escultura |
| Movimiento | 8,0 | La entrada vertical con máscara se repite |
| Montaje musical | 8,4 | Poca irregularidad entre compases |
| Fidelidad al producto | 8,6 | Algunas funciones apenas se explican |
| Impacto publicitario | 7,3 | Llamada a la acción débil (corregida) |
| Acabado técnico | 8,0 | Tangencias y contraste (corregidos) |

**Media: 8,2** (Codex dio 8,1 de nota global).

## Qué se corrigió y qué no
- Teléfonos que tapaban titulares, texto negro sobre la tele negra, portadas aisladas sobre negro, borde del render visible en «Liquid».
- La dirección entra antes y se añadió «Ábrelo gratis en tu navegador».
- Contraste de «palabra por palabra» y carteles, cuyo texto llega ya con el corte.
- **No aplicado:** rotular «reproductor web» desde el segundo 1,5. Rompe la revelación («Esto es una canción… derritiéndose… Liquid… un reproductor de música»). Coste asumido: la categoría se nombra a los 13 s.

## Control técnico (`scripts/qa.py`)
| Prueba | Estado | Medición |
|---|---|---|
| video codec_name | PASA | h264 |
| video pix_fmt | PASA | yuv420p |
| video color_primaries | PASA | bt709 |
| video color_transfer | PASA | bt709 |
| video color_space | PASA | bt709 |
| Duración video | PASA | 60.000000 s |
| audio codec_name | PASA | aac |
| audio sample_rate | PASA | 48000 |
| Duración audio | PASA | 60.000000 s |
| Resolución | PASA | 1080x1920 |
| FPS constantes | PASA | 30/1, 0 intervalos y 0 duraciones irregulares |
| AAC kb/s | PASA | 327.547 |
| Faststart | PASA | moov=32, mdat=66501 |
| Cuadros | PASA | 1800 |
| Negro máximo | PASA | 0.067 s (2 cuadros) |
| Congelado máximo | PASA | 0.200 s (6 cuadros) |
| Corte 119 | PASA | 119 (+0), D=0.299 |
| Corte 238 | PASA | 238 (+0), D=0.410 |
| Corte 357 | PASA | 357 (+0), D=0.451 |
| Corte 476 | INFO | transición, sin corte duro |
| Corte 595 | PASA | 595 (+0), D=0.691 |
| Corte 714 | PASA | 714 (+0), D=0.867 |
| Corte 833 | PASA | 833 (+0), D=1.000 |
| Corte 952 | PASA | 952 (+0), D=0.509 |
| Corte 1071 | PASA | 1071 (+0), D=0.975 |
| Corte 1190 | PASA | 1190 (+0), D=0.861 |
| Corte 1309 | PASA | 1310 (+1), D=0.685 |
| Corte 1428 | PASA | 1429 (+1), D=0.643 |
| Corte 1666 | PASA | 1666 (+0), D=0.694 |
| LUFS | INFO | -10.3 |
| dBTP | INFO | -0.6 |
| Desfase < 10 ms | PASA | +0.000 ms |
| Correlación > 0.98 | PASA | 0.999876 |

## Límites conocidos
- La revisión visual se hizo con fotogramas (uno de cada ocho en todo el vídeo, y diferencias cuadro a cuadro). La sincronía se midió, no se escuchó.
- 30 FPS: a 60 había que renderizar el doble de cuadros 3D.
- La canción sale de un vídeo de terceros. Faltan los derechos para usarla en publicidad.
- El plano 05 muestra el aviso «Tu Año Líquido 2026, solo hasta el 15 de enero» y el 11 es de temporada: después de esa fecha conviene cambiar los dos.
- Los datos de la app en pantalla (canciones, artistas, amigos, emisoras) son de demostración.
