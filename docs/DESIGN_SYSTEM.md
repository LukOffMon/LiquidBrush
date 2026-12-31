# Sistema de diseño

La fuente es `:root` en `styles.css`. Este documento dice cómo usarlo, no repite los valores.

| Token | Para qué | Cuántos |
|---|---|---|
| `--l-1` … `--l-11` | Tamaños de letra | 11 |
| `--r-xs` … `--r-pill` | Radios | 5 |
| `--t-*` | Duraciones | 8 |
| `--ease-*`, `--spring` | Curvas | 5 |
| `--dyn`, `--accent` | Color de la portada y del tema | — |

`tests/v137-sistema.spec.js` falla si aparecen valores sueltos.

## Criterio

- Un botón pequeño es su icono, sin círculo. El círculo queda para ▶.
- Una pista es una frase, no una caja.
- Lo que se toca mide al menos 44 px.
- El verso de Materia y sus titulares usan tamaños propios que dependen de la ventana: son cartel, no interfaz.
- Dentro de Materia el acento es blanco. El color lo pone la portada.

## Estados de cada componente

Todo componente nuevo cubre los que le tocan. Se reutiliza la clase que ya existe antes de crear otra.

| Componente | Clase | Estados que debe tener |
| --- | --- | --- |
| Botón principal, secundario, fantasma | `.btn-primary`, `.btn`, `.btn-ghost` | normal, encima, foco, pulsado, deshabilitado, ocupado |
| Pestaña y barra de abajo | `.tab`, `.nav-btn` | normal, foco, activa (`aria-selected` o `aria-current`) |
| Filtro | `.chip` | normal, foco, activo, con número |
| Fila de canción | `.track` | normal, foco, sonando, sin conexión, no disponible |
| Artista | `.artist-photo`, `.artist-initials` | foto propia o iniciales; nunca una ilustración prestada |
| Campo y selector | `.setting`, `.cuenta-campo` | normal, foco, error con texto, deshabilitado |
| Ventana | `dialog.sheet` | entra el foco, se cierra con Escape, vuelve al botón que la abrió |
| Aviso | `.toast` | mensaje, con acción (deshacer, reintentar) |
| Lista vacía | estado vacío de cada vista | qué falta y un botón para resolverlo; sin controles que no hacen nada |

El color nunca es la única señal. Un aviso de éxito sale después de comprobar que se guardó.
