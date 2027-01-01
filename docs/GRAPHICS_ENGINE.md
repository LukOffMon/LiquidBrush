# Motor gráfico

`materia.js`, WebGL 2, sin dependencias. Se descarga la primera vez que se abre Materia.

- **Motor**: un sombreador que busca la superficie del metal rayo a rayo. Recibe la portada (256 × 256) y su color vivo.
- **Cuerpo**: convierte la partitura en movimiento. No dibuja, así que se prueba sin gráfica.
- **abrir(app)**: la ventana. Todo lo que necesita se lo presta `app.js`; no lee nada por su cuenta.

## Calidad adaptable

Mide la mediana de 45 cuadros. Si pasa de 21 ms, dibuja con menos puntos (hasta el 22 %). Solo los recupera tras un buen
rato sobrado, para que no se note el vaivén. Sin tarjeta gráfica empieza ya en el 30 %.

## Cuándo no dibuja

- En pausa y asentado, o con la pestaña escondida: se para del todo.
- Sin WebGL 2: se abre la letra grande.
- Si el sistema retira la memoria gráfica: se cierra con un aviso y la música sigue.
- Con menos movimiento en el sistema: el metal respira despacio, sin golpes ni giros bruscos. El ajuste «Animaciones» de Liquid no le afecta. La letra, la barra y los mandos siguen.
- En el modo MP3: se abre la letra grande.

## La silueta

La barra de progreso no usa WebGL ni canvas. Es una máscara SVG que se crea una vez por canción; al avanzar solo cambia
la variable `--fill`.

## Laboratorio

`tools/laboratorio/index.html` compara direcciones con una canción sintética: `?d=mercurio|vidrio|tinta&s=segundo`.
