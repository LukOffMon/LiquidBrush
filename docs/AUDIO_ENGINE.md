# Motor de audio

## Lo que suena

Dos reproductores normales, dos que pasan por el ecualizador y uno embebido. La mezcla cruza el volumen entre dos de
ellos. No se pasa la música por Web Audio salvo con el ecualizador encendido: en iPhone eso la corta con la pantalla
bloqueada.

## La partitura

`partitura.js` analiza la canción entera una vez, en un Worker, y devuelve:

| Campo | Qué es |
|---|---|
| `bandas` | Graves, medios, agudos y energía, 20 veces por segundo |
| `golpes` | Los segundos en que cae el bombo |
| `bpm`, `fase`, `confianza` | El pulso. `bpm` 0 si no está claro |
| `secciones` | Dónde cambia de parte |
| `forma` | La silueta en 400 puntos |
| `inicio`, `fin` | Dónde empieza y acaba la música, sin silencios |

El módulo `partituras` de `app.js` la pide, la guarda en IndexedDB (las 400 últimas) y la presta. El audio sale, por este
orden, de la descarga, de la copia en memoria o de la red. De la red solo con conexión sin límite, o si se abre Materia y
no hay ahorro de datos. En iPhone nunca se baja la canción solo para analizarla.

## Mezcla DJ con ritmo

Módulo `ritmo` de `app.js`. Se usa si las dos canciones tienen un pulso con confianza de 0,35 o más y sus tempos difieren
un 6 % como mucho, contando el doble y la mitad.

1. La que entra se estira hasta el tempo de la que sale, sin cambiar de tono.
2. Mientras casi no se oye (el primer cuarto de la mezcla), salta sobre el golpe más cercano. Mide lo que tardó el salto y corrige con otro.
3. Durante la mezcla corrige con cambios de velocidad de un 2 % como mucho.
4. Al acabar vuelve a su velocidad en 6 segundos.

Si algo no encaja se usa la mezcla de siempre. No se aplica en iPhone, en una Jam ni con mezclas de menos de 3 segundos.
La mezcla empieza contando desde el final de la música, no desde el final del archivo.

## Límites conocidos

- No sabe cuál es el primer golpe del compás: cuadra golpes, no frases.
- Las canciones de más de 12 minutos no se analizan, por memoria. En iPhone, 6 minutos.
