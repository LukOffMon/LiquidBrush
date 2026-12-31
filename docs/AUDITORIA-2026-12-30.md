# Auditoría del 30-dic-2026: estado

Base: `f805917b` (v142). Rama: `fix/auditoria-lote-1`, que sale como v143. Las pruebas están en `tests/auditoria.spec.js`, una o más por LB salvo donde se dice.

## Corregido

| LB | Cambio | Qué queda |
| --- | --- | --- |
| 01 | La clave de canción incluye la versión («Remix», «Sped up», «with…»). «feat.» y «Remaster» siguen sin separar | Probadas 3 de las 5 variantes. Nada guardado usa la clave: no hay migración |
| 02 | Si el navegador no puede guardar la favorita, lo dice y ofrece exportar | Las emisoras favoritas siguen igual |
| 03 | El respaldo lleva los datos de las canciones externas, se recuperan todas y la playlist dice cuántas no están disponibles | Sin probar con proveedores reales |
| 04 | Plazo de 30 s por lista y 8 s para la laptop; la lista caída sale de la última copia | Sin probar con una laptop real. Las listas aún esperan a la más lenta |
| 05 | Plazo de 60 s para lo opcional al instalar el service worker | Sin prueba propia |
| 06 | Nombre para cada icono y color | Falta oírlo con VoiceOver y NVDA |
| 07 | Interruptor en «Atajos de teclado» que apaga letras, números y símbolos | |
| 08 | «Saltar al contenido» de Lab va a su título | |
| 09 | Lab (`lab.html`) se traduce a inglés y portugués | Portugués sin prueba |
| 10 | La mezcla sin guardar, la vista y Ajustes vuelven tras cambiar idioma o diseño. Con música sonando, la recarga espera a que la persona la pida | Sigue siendo una recarga. Sin prueba con música sonando |
| 11 | Lab es una vista del reproductor: entrar no cambia de página. `lab.html` sigue existiendo | Falta oírlo con audio en un teléfono real |
| 12 | «Mis playlists» sale antes que comunidad y base | |
| 13 | Favoritas vacía no muestra reproducir, aleatorio ni añadir | |
| 14 | La ayuda de fuentes dice dónde puede haber música de fuera | Solo texto |
| 15 | Portada, ajustes, ayuda y `review.html` dicen que Liquid no pone anuncios propios y que YouTube puede | `hola/` conserva el verso «gratis, sin anuncios, toda tuya» de su animación |
| 16 | `review.html` separa cálculo en el dispositivo, cuenta y lo que se comparte | Solo texto |
| 17 | «Borrar mi cuenta» pide la contraseña y borra a los 7 días; volver a entrar lo cancela. Descarga de playlists y favoritas | El botón sale cuando se despliegue el Worker 1.12.0. Cambiar el correo y la copia completa siguen a mano. La ventana de la app no tiene prueba; el servidor sí (`cuentas/test/borrar.e2e.mjs`) |
| 18 | «Seguir a…» traducido | No se ha recorrido toda la app en inglés |
| 19 | Tope de 10 MB y resumen antes de importar | Sin importación por lotes |
| 20 | Botones Subir y Bajar en la cola, con el foco en la canción | |
| 22 | `review.html` al día en YouTube; la nota se presenta como propia | La nota sigue sin método publicado |
| 23 | La primera visita entra directa: ni diseño, ni cuenta, ni tutorial. La cuenta se recuerda al volver con playlists propias | Sin prueba con personas |
| 24 | Teléfono: cinco destinos. «Agregar» pasa a las pestañas de Biblioteca | En PC siguen las nueve pestañas |
| 25 | Con canciones encontradas, las playlists quedan en su filtro. En PC se quita la cabecera de Biblioteca al buscar | No se distingue coincidencia exacta de parecida |
| 26 | La gota no pasea de fábrica | Quien ya usaba Liquid conserva lo que tenía |
| 27 | Artista sin foto propia: iniciales y color fijo | Las portadas de playlists no cambian |
| 28 | Los dos tamaños de letra más pequeños suben a 13 y 13,5 px | |
| 29 | Paneles menos transparentes | No se adoptó la paleta propuesta |
| 31 | Unidades en la duración, artista con sugerencias, deshacer al quitar y aviso si no hay historial | Sin prueba propia |
| 32 | Lo que va en directo se llama «Emisoras»; «Radio» queda para la mezcla de un artista. Sin la promesa «sin cortes» | |
| 36 | El informe de errores lleva la versión y los archivos cargados | |
| 39 | «No verificado» pasa a «Autor sin confirmar», que dice qué falta por confirmar | Sin campos nuevos por canción |
| 40 | Tabla de componentes y estados en `docs/DESIGN_SYSTEM.md` | |

## A medias

- **21 (navegadores):** proyectos `webkit` y `firefox` con `NAVEGADORES=1` y un trabajo informativo en CI. Falta un iPhone real.
- **30 (teléfono):** menos destinos y objetivos de 24 px. Falta probar 320 a 768 px, texto grande y teclado en aparatos reales.
- **33 (guardado):** se cubren favorita, playlist y respaldo. No hay un estado común para todas las operaciones.
- **35 (medidas):** `node tools/medir.mjs` mide siempre igual. Sus números son de un equipo, no de usuarios.
- **37 (accesibilidad):** una prueba exige nombre y 24 px en Biblioteca, Playlists, Favoritas y Lab. Falta medir contraste y usar un lector de pantalla.

## Sin hacer

- **34:** partir `app.js` por módulos. Es un cambio grande y arriesgado que va en su propio trabajo.
- **38:** resumen antes de importar música de fuera. El de los respaldos sí está (19).
- La revisión cruzada con Astra: no hay conexión con ese agente.

Para deshacer: revertir los commits de la rama. Los respaldos nuevos se pueden importar en versiones anteriores (ignoran `externas`).
