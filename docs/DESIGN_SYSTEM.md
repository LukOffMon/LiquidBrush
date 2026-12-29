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
