# Qué guarda Liquid en tu dispositivo

Todo lo de esta lista vive en tu navegador, para el sitio de Liquid. Nadie más lo lee. Lo que sale del dispositivo está en [PRIVACY.md](PRIVACY.md).

## Protección contra el borrado

Cuando falta espacio, el navegador puede borrar los datos de los sitios. Liquid le pide que no lo haga (`navigator.storage.persist()`):

- en Chrome y Edge, en cuanto tienes algo que guardar (favoritas, playlists o historial) y al descargar música. Ahí se concede sin preguntar, según cuánto usas la app;
- en Firefox, solo cuando tocas «Proteger mis datos» en Ajustes › Descargas y espacio, porque allí sale una pregunta.

Ajustes › Descargas y espacio dice cuánto ocupa la app y si tus datos están protegidos.

## localStorage (claves `liquidbrush:*`)

Todas empiezan por `liquidbrush:` (el nombre viejo de la app; se mantiene para no perder los datos de nadie).

| Qué | Claves |
|---|---|
| Tu música | `favorites`, `playlists`, `hidden-playlists`, `trash`, `pins`, `follows`, `added`, `disliked`, `known`, `atk-tracks` |
| Historial y estadísticas | `listen`, `plays`, `skips`, `heard`, `recent`, `searches`, `hitos`, `contexts` |
| Reproducción | `resume`, `resume-queue`, `resume-autoplay`, `shuffle`, `repeat`, `volume`, `muted`, `dj`, `djfade`, `radio`, `sonoridad`, `lyrics-offsets` |
| Ajustes y aspecto | `settings` (incluye los atajos de teclado y el idioma), `theme`, `temas`, `tema-css`, `view`, `sort` |
| Cuenta | `cuenta` (sesión: pase de 15 min y token de renovación), `cuenta-correo`, `sync-meta`, `cuentas-version` |
| Social | `social-privacidad`, `perfil-pendiente`, `invitacion`, `jam`, `jam-nombre` |
| ListenBrainz | `listenbrainz` (tu token, solo aquí), `listenbrainz-cola` (escuchas sin mandar) |
| Descargas | `dl-pending`, `cors` |
| Avisos ya vistos | `tour`, `install`, `inapp-visto`, `cuenta-ofrecida`, `resumen-aviso`, `dl-ios-tip` |
| Diagnóstico | `errors` (los últimos fallos de reproducción, para «¿Por qué no suena?»; no se mandan a ningún sitio) |

## IndexedDB (`liquidbrush`, almacén `kv`)

Lo grande que no cabe bien en localStorage: el catálogo de la biblioteca (`library-idb`) y el historial largo de escucha.

## Cache Storage

| Caché | Qué |
|---|---|
| `liquidbrush-shell-vNNN` | La app (HTML, JS, CSS, iconos) para abrir sin conexión. Se cambia con cada versión |
| `liquidbrush-audio` | Las canciones descargadas |
| `liquidbrush-data` | Respuestas de Liquid ATK y de las letras, con fecha de caducidad |

## Cómo borrarlo

- Las descargas: Ajustes › Descargas y espacio › Borrar descargas.
- Todo: «Cerrar sesión» con «Borrar también lo guardado en este dispositivo», o borrar los datos del sitio desde el navegador.
