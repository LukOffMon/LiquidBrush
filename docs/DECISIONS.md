# Decisiones

**Analizar aparte en vez de escuchar en vivo.** Un analizador en vivo obliga a pasar la música por Web Audio, y en iPhone
eso la corta con la pantalla bloqueada. Analizar aparte permite además conocer el futuro: la forma entera, las partes y el
final. Coste: la primera vez se decodifica la canción y a veces se descarga otra copia.

**Un sombreador propio en vez de Three.js.** Es un solo objeto en pantalla. La librería pesaría más de diez veces lo que
pesa `materia.min.js` (13 KB sin comprimir).

**No migrar a un framework.** La app funciona, está probada y arranca rápido. Migrarla sería meses sin nada nuevo para quien
escucha.

**Mercurio y no Vidrio ni Tinta.** Ver [ART_DIRECTION.md](ART_DIRECTION.md).

**Estirar un 6 % como mucho.** Es el margen habitual al mezclar a mano. Más allá se nota en las voces.

**No cortar la canción para mezclar en una frase.** Un DJ lo haría. Aquí la gente quiere oír su canción entera.

**La silueta estira el contraste.** Casi toda la música actual suena fuerte de principio a fin: en 14 canciones del
catálogo, el nivel medio estaba en torno al 85 % del máximo. Sin estirar sale una barra lisa.
