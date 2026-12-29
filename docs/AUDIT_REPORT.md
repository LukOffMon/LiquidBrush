# Auditoría de la v140

Hecha con la v140 en local, en teléfono (Pixel 7 emulado) y escritorio (1440 × 900). Las auditorías anteriores están en
[AUDITORIA.md](AUDITORIA.md) y [auditoria-300-mejoras.md](auditoria-300-mejoras.md).

## Lo que ya era bueno y se conserva

Reproducción resistente (cortes de red, iPhone bloqueado, sin conexión), catálogo, letras, cuentas, modo MP3, la gota y un
sistema de tokens vigilado por pruebas. Sin errores de consola en las pantallas revisadas.

## Lo que fallaba respecto a la visión

| Hallazgo | Estado |
|---|---|
| Las barras de Sonando eran ondas y números al azar si el ecualizador estaba apagado | Resuelto |
| La gota y los medidores del modo MP3 seguían un pulso fijo de unos 120 bpm | Resuelto |
| La onda de la letra grande era un dibujo sacado del nombre de la canción | Resuelto cuando se conoce la canción |
| La mezcla DJ solo cruzaba volúmenes | Resuelto para tempos parecidos |
| La mezcla contaba desde el final del archivo: con silencio al final, se mezclaba silencio | Resuelto |
| No había una pantalla inmersiva propia de Liquid | Resuelto: Materia |
| En el teléfono, el aviso «Hito conseguido» tapa la portada de Sonando | Pendiente |
| El código principal es un solo archivo de unas 30.000 líneas | Se mantiene: lo nuevo va en archivos aparte |
