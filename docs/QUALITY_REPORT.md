# Calidad de la v141

## Pruebas

Suite completa en teléfono y escritorio emulados: 512 pasan, 70 se omiten y 10 fallan, con el procesador al 100 % por
otros programas. Repetidas por separado, con un arreglo en Materia:

- 9 pasan.
- `idiomas.spec.js:35` falla en los dos tamaños, y también en la v140: el género «Rock Clásico» sale sin traducir en inglés.

La suite no se ha repetido entera después de ese último arreglo.

## Tempo con canciones reales

14 canciones del catálogo. En 12 el tempo coincide con el que se esperaba, contando el doble o la mitad. En Billie Jean no
lo encuentra y usa la mezcla normal. En Mr. Vain da 132,9 y se esperaba 127. Los valores esperados eran de memoria, no de una fuente.

## Revisión de Codex

Encontró 10 fallos en la integración. Están arreglados. Dos tienen prueba propia: la velocidad que pasaba a otra canción
y la última canción de la cola, que se cortaba.

## Sin comprobar

- iPhone y Android de verdad: sonido con la pantalla bloqueada, batería y calor con Materia abierta.
- La mezcla con ritmo, escuchada con canciones reales. La medida es con audio sintético.
- Materia con lector de pantalla.
