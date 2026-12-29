# Arquitectura

Sitio estático en GitHub Pages. No hay framework ni empaquetador: `tools/minify.mjs` solo reduce cada archivo.

| Archivo | Qué es | Cuándo se carga |
|---|---|---|
| `index.html`, `app.js`, `styles.css` | La app | Siempre |
| `partitura.js` | Análisis de canciones (Worker) | Con la primera canción sin analizar |
| `materia.js` | Materia | Al abrirla |
| `ano.js`, `extras.js` | Tu Año Líquido, editor y juego | Al usarlos |
| `sw.js` | Sin conexión y actualizaciones | Tras la primera visita |
| `cuentas/` | Cuentas y sincronización (Cloudflare Workers) | Aparte |
| `tv/`, `hola/` | Pantalla para teles y página de presentación | Aparte |
| `musica/`, `catalog.json` | El catálogo. Los audios están en Cloudflare R2 | Al arrancar |

## Cómo se unen las piezas de la v141

```
audio ── copia o descarga ──> partitura.js (Worker) ──> partituras (app.js) ──> IndexedDB
                                                            │
        currentTime del reproductor ────────────────────────┤
                                                            ├─> Materia
                                                            ├─> barras de Sonando, gota, onda
                                                            ├─> silueta
                                                            └─> ritmo (mezcla DJ)
```

La flecha va en un solo sentido. Solo `ritmo` mueve un reproductor, y únicamente el que está entrando en una mezcla.

## Seguridad

La política de contenido no permite scripts de fuera ni código en línea sin su huella. Los Workers se cargan del mismo sitio.
