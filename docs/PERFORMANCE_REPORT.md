# Rendimiento de la v145

Pixel 7 emulado, procesador a un cuarto, 1,6 Mb/s y 150 ms de latencia, primera visita. Mediana de 5 cargas con servidor que comprime y de 3 sin él. No se ha medido en teléfonos de verdad.

| Servidor | Versión | Primera canción en la lista | LCP | CLS | Descargado hasta ahí |
|---|---|---|---|---|---|
| Comprime | v144 | 6,88 s | 0,88 s | 0,020 | 1103 KB |
| Comprime | v145 | 6,84 s | 0,88 s | 0,020 | 1046 KB |
| No comprime | v144 | 22,05 s | 2,39 s | 0,020 | 4033 KB |
| No comprime | v145 | 11,59 s | 2,37 s | 0,020 | 1960 KB |

La meta de bajar un 30 % solo se cumple donde el servidor no comprime. Si el hosting ya comprime los JSON, la v145 carga igual que la v144. No se comprobó qué hace el sitio publicado. Lo que queda por atacar es el peso de `app.min.js` y que la lista espera a todo el catálogo.

# Rendimiento de la v141

Medido en un PC con Ryzen 5 PRO 4650G y RTX 5050. No se ha medido en teléfonos de verdad.

| Qué | Resultado |
|---|---|
| Descarga de arranque (app, estilos y página, comprimidos) | 367,5 KB en la v140, 372,2 KB en la v141 |
| Materia y análisis, solo al usarlos | 10 KB comprimidos |
| Materia a 1440 × 900 | 61 cuadros por segundo a resolución completa |
| Materia a 824 × 1678 (teléfono emulado, misma gráfica) | 61 cuadros por segundo |
| Analizar una canción sintética de 4 minutos | 0,44 s de mediana (medido por Codex) |
| Analizar 14 canciones reales | De 0,4 a 2,1 s, con el equipo cargado |
| Guardar un análisis | Unos 21 KB |
| Desfase entre golpes en la mezcla DJ (120 y 124 bpm, sintético) | 5 ms como mucho mientras se oyen las dos |

No se comparó el tiempo de arranque con la v140: el equipo estaba ocupado con otros programas y la medida no valdría.
