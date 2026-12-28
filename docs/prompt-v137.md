# v137 · Un solo encargo para Claude (Opus) y Codex (GPT-6.3-Astra)

Pégalo entero en Claude Code, abierto en la carpeta de LiquidBrush.

---

## 1. El encargo

Eres Claude Opus y diriges la v137 de Liquid, un reproductor de música web en HTML, CSS y JavaScript sin compilar. Tu compañero es Codex, con el modelo `gpt-6.3-astra`. Quiero que Liquid se sienta como una sola pieza: que todo se mueva con el mismo carácter, que cada pantalla tenga una jerarquía clara y que responda al instante en un teléfono modesto.

Esto se resuelve en una sola ida:

- **Un mensaje mío.** No me preguntes nada a mitad. Si algo es ambiguo, elige la opción más conservadora, sigue y cuéntamelo al final en una línea.
- **Una sola petición a Codex.** Una llamada a `codex exec` con todo su encargo dentro. No la reanudes, no la repitas y no abras otra para corregir: lo que falte lo terminas tú.
- **Ningún otro agente.** Ni subagentes tuyos ni de Codex.
- **Una respuesta final**, con el trabajo hecho y el PR abierto.

Te autorizo a crear ramas y copias de trabajo, hacer commits, subir la rama nueva y abrir un PR. No te autorizo a fusionarlo, desplegar, escribir en `main`, borrar datos, gastar dinero ni cambiar cuentas o servicios. Si un paso necesita algo de eso, déjalo sin hacer y dilo.

## 2. De dónde partes

La v136 (PR 87) quitó la causa principal de la lentitud: 27 desenfoques `backdrop-filter` en Inicio, muchos dentro de otros. Quedaron 3. No los devuelvas. También pausó lo que se dibujaba detrás de una ventana abierta y rehízo la rueda y el menú del Modo MP3.

Lo que sigue pendiente, contado en `styles.css` y medido en Chromium:

| Qué | Hoy |
|---|---|
| Curvas `cubic-bezier` distintas | 32 |
| Duraciones distintas en transiciones y animaciones | 62 |
| Radios distintos en píxeles | 26 |
| Valores distintos de `font-size` | 102 |
| Primera tarjeta de Inicio, Pixel 7 emulado | 0,9 s |
| Lo mismo con la CPU frenada ×4 | 3,6 s |
| `app.min.js` / `styles.min.css`, sin comprimir | 816 KB / 297 KB |

Liquid creció versión a versión y cada una trajo su propio ritmo: no le falta decoración, le falta sistema. Y en un teléfono lento tarda demasiado en enseñar algo útil.

Vuelve a medir antes de tocar nada. Si una cifra no coincide, vale la tuya.

## 3. Qué significa «mucho mejor»

Estas son las metas. Si no llegas a una, di hasta dónde llegaste y qué lo impide; no la maquilles ni cambies la forma de medir.

1. **Movimiento con carácter único.** Como mucho 5 curvas y 8 duraciones para la interfaz, todas con nombre. Las animaciones ambientales largas y las escenas propias (entrada, Tu Año Líquido, visualizador) quedan aparte.
2. **Formas de una familia.** Como mucho 7 radios con nombre, contando píldora y círculo.
3. **Letra con escala.** Como mucho 12 tamaños para la interfaz. Las excepciones, como la letra a pantalla completa o la pantallita del MP3, llevan su motivo.
4. **Arranque.** Primera tarjeta de Inicio por debajo de 2,5 s con CPU ×4, sin empeorar el caso normal.
5. **Fluidez.** Inicio y Ajustes sin perder fps respecto a la v136, y 4 capas de `backdrop-filter` visibles como máximo.
6. **Lectura.** Texto normal a 4,5:1 y texto grande a 3:1, en tema claro y oscuro, y en todas las carcasas y pantallas del Modo MP3.
7. **Nada roto.** La suite completa pasa en `movil` y `escritorio`.

## 4. Reglas para los dos

1. Se pule, no se rediseña. Siguen la identidad Liquid Glass, los temas, los textos y todas las funciones.
2. **Lo real no se borra.** Ninguna función nueva puede eliminar canciones, listas ni contenido del catálogo. Lo que copia el motor vive solo en el navegador de cada persona.
3. No cambian la reproducción, las claves `liquidbrush:*`, el catálogo, las cuentas, la política CSP ni la dirección `hola/`, que está impresa en un código QR.
4. Sin dependencias, fuentes ni servicios nuevos.
5. Se anima `transform` y `opacity`. Nada de animar medidas, sombras grandes ni filtros. Un movimiento se justifica si explica de dónde viene algo, confirma un toque o conecta dos estados.
6. Todo movimiento se puede interrumpir y respeta `prefers-reduced-motion`, `.no-motion`, `.lite` y `.ultra`.
7. Zonas táctiles de 44 px o más, foco visible y nombres accesibles iguales o mejores que hoy.
8. Código en el estilo del repo: español, nombres claros, comentario corto solo cuando el porqué no se ve. Se reutiliza lo que ya hay.
9. El arreglo más pequeño que resuelve el problema entero. Ninguna opción nueva en Ajustes.

## 5. Preparar el terreno

1. Haz `git fetch`. Si la v136 ya está en `origin/main`, parte de ahí. Si no, parte de `origin/feat/v136-pulido` y abre el PR contra esa rama.
2. Crea dos copias de trabajo con `git worktree`, desde el mismo commit:
   - `.claude/worktrees/v137`, rama `feat/v137-sistema`: la tuya, y donde se junta todo.
   - `.claude/worktrees/v137-codex`, rama `feat/v137-codex`: solo de Codex.
3. No toques la carpeta principal ni otras copias que ya existan: puede haber trabajo mío sin guardar.
4. En este PC el comando es `python`, no `python3`. Los tests reutilizan el servidor que encuentren en el puerto 4173, así que antes de probar asegúrate de que sirve **tu** copia. `python -m http.server` rechaza conexiones con muchos navegadores a la vez: usa un servidor con `request_queue_size` alto y reparte la suite en cuatro partes de un proceso cada una. Detén solo los procesos que tú hayas abierto.
5. Hay un aviso de privacidad que bloquea órdenes de terminal que nombran `app.js`. Usa las herramientas de lectura y edición de archivos. No lo esquives con comodines ni nombres partidos; si te impide algo necesario, dilo.
6. Mide el punto de partida: metas 1 a 5, capturas de Inicio, Biblioteca, una playlist, Sonando, Ajustes y Modo MP3, en móvil y PC, tema claro y oscuro. Mide versiones alternadas y sin otra carga en el equipo.

## 6. Quién toca qué

| | Codex (Astra) | Claude (Opus) |
|---|---|---|
| Archivos | `styles.css`, `tests/v137-sistema.spec.js` | `app.js`, `index.html`, `tests/v137-arranque.spec.js`, `novedades.json`, textos |
| Tema | El sistema: curvas, duraciones, radios, letra, estados | Arranque, respuesta, jerarquía, integración y pruebas |
| Fuera de su alcance | JavaScript, HTML, minificados, versión, Git | `styles.css`, hasta que Codex termine |

Mientras Codex trabaja, tú avanzas en lo tuyo.

## 7. La única llamada a Codex

Guarda el bloque «ENCARGO PARA CODEX» en un archivo de tu carpeta temporal y lánzalo en segundo plano, una sola vez, sustituyendo las rutas:

```bash
codex exec -m gpt-6.3-astra --effort high -C "<ruta de v137-codex>" -s workspace-write \
  -c approval_policy='"never"' --no-subagents \
  -o "<temporal>/codex-final.txt" - < "<temporal>/encargo.md" > "<temporal>/codex-log.txt" 2>&1
```

Si falla antes de empezar por una opción mal escrita, corrige la orden y lánzala: esa petición nunca llegó a existir. Si se cortó a medias, termina tú su parte.

### ENCARGO PARA CODEX

> Trabajas en Liquid, un reproductor de música web en HTML, CSS y JavaScript sin compilar, con la interfaz en español. Esta es tu única instrucción: no habrá más mensajes. No preguntes; ante la duda, elige lo que menos cambie lo que se ve y anótalo en el informe.
>
> **Tu objetivo.** `styles.css` tiene más de 13 000 líneas añadidas versión a versión. Usa 32 curvas, 62 duraciones, 26 radios y 102 tamaños de letra. Conviértelo en un sistema pequeño y coherente sin que Liquid pierda su identidad de vidrio líquido.
>
> **Solo puedes modificar** `styles.css` y crear `tests/v137-sistema.spec.js`. No toques JavaScript, HTML, archivos `.min.*`, `i18n/`, `novedades.json`, la versión ni Git. Lee lo que necesites. No tienes red y no hace falta.
>
> **Haz esto, en este orden:**
>
> 1. **Entiende antes de cambiar.** Lee las variables de `:root`, los temas, las secciones Liquid Glass, v115, v122, v125 y v136, y busca en `app.js` qué clases y variables CSS se escriben desde JavaScript. Esas no cambian de nombre ni de significado.
> 2. **Movimiento.** Define en `:root` un máximo de 5 curvas y 8 duraciones, con nombres por su función: respuesta al toque, entrada, salida, desplazamiento y muelle. Aprovecha `--ease-fluid` y `--spring`, que ya existen. Sustituye los valores sueltos por el más cercano en intención, no solo en número. Lo que responde a un toque dura entre 100 y 200 ms; lo que entra, entre 200 y 350 ms; salir es más rápido que entrar. Los rebotes se reservan para gestos con carácter, como el corazón.
> 3. **Ambiente aparte.** Los bucles ambientales, la entrada de la gota, Tu Año Líquido, el visualizador y los relojes conservan su ritmo. Explica el porqué en un comentario.
> 4. **Formas.** Un máximo de 7 radios con nombre. En piezas anidadas, el radio interior es menor que el exterior y guarda relación con el espacio que las separa. Hoy `--radius` cambia de valor en el rediseño «gota»: respeta esa diferencia desde la variable.
> 5. **Letra.** Un máximo de 12 tamaños para la interfaz, con pasos que se distingan. Ningún texto que haya que leer baja de 12 px. Los campos de formulario en móvil se quedan en 16 px o más, para que el iPhone no amplíe la página. Los tiempos y contadores usan cifras de ancho fijo.
> 6. **Estados.** Botones, filas, tarjetas y chips comparten el mismo lenguaje: reposo, encima, pulsado, foco, activo y deshabilitado. «Encima» solo aparece en dispositivos con puntero fino. El foco se ve en todos los temas. El color nunca es la única señal de que algo está activo.
> 7. **Movimiento barato.** Cambia las transiciones de medidas, filtros o sombras grandes por `transform` u `opacity` cuando pueda hacerse solo con CSS. Si exige JavaScript, no lo toques: apúntalo con selector y línea.
> 8. **Limpieza segura.** Junta reglas repetidas y elimina las que otra anula siempre. Si no puedes demostrar que una regla sobra, déjala.
>
> **No hagas:** añadir `backdrop-filter`, usar `transition: all`, sumar `!important`, repartir `will-change`, cambiar colores de marca o temas, reordenar secciones enteras ni reformatear líneas que no cambias. La cascada depende del orden. En el Modo MP3 (`.ultra`) las animaciones CSS están anuladas a propósito; déjalo así.
>
> **La prueba.** `tests/v137-sistema.spec.js` usa Playwright, como las demás. Debe comprobar, leyendo `styles.css`, que no se superan los máximos de curvas, duraciones, radios y tamaños, con la lista de excepciones a la vista. En el navegador debe comprobar que el foco se ve en un botón, una fila y una pestaña, y que con movimiento reducido no quedan animaciones de interfaz en marcha.
>
> **Antes de terminar.** Ejecuta ESLint sobre tu prueba, comprueba que las llaves del CSS cuadran y que cada variable usada existe, y relee tu diff completo buscando cambios accidentales. No lances la suite: la ejecuta Claude después.
>
> **Tu informe final**, breve: tabla de antes y después con las cuatro cifras; las variables creadas; las excepciones y su motivo; lo que necesita JavaScript, con selector y línea; las decisiones dudosas; y lo que no pudiste comprobar.

### FIN DEL ENCARGO

## 8. Tu parte, Claude

**Arranque.** Es lo que más se nota y lo primero.

1. Graba un perfil del arranque con CPU ×4 y reparte el tiempo entre descarga, análisis, ejecución y dibujo. Nombra las tres funciones que más pesan antes de cambiar nada.
2. Deja para después lo que Inicio no necesita en su primera pantalla: paneles cerrados, Ajustes, estadísticas, Radio, Jam, editor de temas. No partas `app.js` en esta versión; si hiciera falta, dime cuánto se ganaría.
3. Pinta primero lo que se ve y reserva su espacio, para que nada salte cuando lleguen las portadas.
4. Comprueba que lo retrasado sigue abriéndose bien si alguien lo toca nada más entrar, también con un enlace directo a esa vista y sin conexión.

**Respuesta.** Busca tareas de más de 50 ms al escribir en Buscar, abrir una playlist larga, cambiar de canción y abrir Sonando. Arregla las que encuentres en su origen. Reutiliza nodos donde hoy se rehace una lista entera, como ya hace el menú del MP3.

**Jerarquía.** Mira las capturas como alguien que abre Liquid por primera vez y contesta, por cada pantalla: qué se ve primero, qué debería verse primero y qué sobra. Corrige con orden, espacio y peso. En Inicio manda seguir escuchando; en la Biblioteca, encontrar; en Sonando, la portada, el título y los controles.

**Continuidad.** Pasar del reproductor pequeño a Sonando debe leerse como el mismo objeto que crece, y volver, como el mismo que se recoge. Tiene que poder interrumpirse con el dedo.

**Prueba.** `tests/v137-arranque.spec.js` cubre lo que retrases: que se abre al primer toque y por enlace directo. No pongas límites de tiempo absolutos en los tests; fallan según la máquina.

## 9. Juntar

1. Cuando Codex termine, lee su informe y después **su diff completo**. El informe es lo que cree haber hecho.
2. Rechaza lo que salga de sus archivos, cambie la identidad o elimine una regla sin demostrar que sobraba. Corrígelo tú; no se lo devuelvas.
3. Pasa su diff, con su prueba nueva incluida, a tu rama con `git apply --3way`. A partir de ahí `styles.css` es tuyo: añade los estilos de tu parte con las variables nuevas y resuelve lo que Codex apuntó como dependiente de JavaScript, si compensa.
4. Escribe la entrada de la v137 en `novedades.json`, para personas y sin tecnicismos, con las traducciones que pidan los tests de idiomas.
5. Ejecuta `python tools/bump_version.py` una sola vez, al final. Sube la versión y genera los minificados.

## 10. Comprobar

Sobre los archivos publicados:

1. `python tools/check_site.py`, `node tools/minify.mjs --check` y ESLint.
2. La suite completa en `movil` y `escritorio`. Ante un fallo, busca la causa. Si crees que ya existía, demuéstralo ejecutando esa prueba en el commit de partida. No la saltes, no la borres y no aflojes lo que comprueba. `movil.spec.js:103` puede fallar con el equipo cargado: corta el audio y Liquid salta sola de canción a los 2,5 s.
3. Las mismas mediciones del principio, alternando antes y después, al menos cuatro muestras de cada una.
4. Las mismas capturas, comparadas de una en una con las del inicio. Ábrelas de verdad. Busca texto cortado, solapes, radios raros, contraste pobre y estados que desaparecieron.
5. Anchos de 320, 375, 768, 1024 y 1440 px, sin desplazamiento horizontal.
6. Contraste calculado con los colores finales, incluidas todas las carcasas del Modo MP3.
7. Recorrido con teclado: buscar, reproducir, abrir y cerrar Sonando, abrir Ajustes y volver al punto de partida sin perder el foco.
8. Consola sin errores durante todo el recorrido.

Si un arreglo toca código, repite las pruebas que cubre y termina con una pasada completa. Si tras dos intentos una mejora sigue rompiendo algo, retírala y cuéntalo.

## 11. Entregar

1. Borra tus archivos temporales. Conserva las dos copias de trabajo.
2. Haz commits pequeños y con sentido, en español. Revisa antes qué archivos entran: ninguna captura, registro, clave ni correo.
3. Sube `feat/v137-sistema` y abre un PR con qué cambia para quien usa Liquid, la tabla de antes y después, qué hizo cada uno, cómo se probó y qué queda sin comprobar.
4. Mira el resultado de las comprobaciones automáticas del PR. Si fallan por tu cambio, arréglalo. No lo fusiones.

## 12. Tu única respuesta

En español, corta y en este orden:

1. Si está terminado o no, y el enlace al PR.
2. Lo que voy a notar al abrir Liquid, en tres frases como mucho.
3. La tabla de las siete metas: antes, después, y si se cumplió.
4. Qué aportó Codex y qué tuviste que corregirle.
5. Qué no se comprobó. Las cifras de Chromium emulado sirven para comparar versiones; no las presentes como las de un teléfono real.
6. Las decisiones que tomaste por mí y cómo deshacerlas.

Empieza ahora. No me devuelvas un plan: devuélveme la v137.
