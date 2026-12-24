# Tu laptop: servidor de música personal de Liquid

La laptop, encendida 24/7, guarda tu música y la sirve a Liquid. Pegas un enlace (una playlist o una canción de YouTube, YouTube Music, SoundCloud, Spotify…), escribes tu contraseña y la laptop la descarga en `.m4a`. Las canciones aparecen en tu Biblioteca y suenan, o se descargan, desde la laptop.

**Es solo para ti.** Todo pide contraseña:

- Para **agregar música**, Liquid te la pide cada vez.
- Para **escuchar**, Liquid guarda un pase en tu dispositivo la primera vez que te conectas (dura 1 año). Tus otros dispositivos lo reciben con tu cuenta de Liquid y suenan sin escribir la contraseña. Si cambias la contraseña, todos los pases dejan de valer.

Nadie más puede escuchar ni descargar.

## Qué hay aquí

| Archivo | Para qué |
| --- | --- |
| `servidor.py` | El servidor (FastAPI) y las descargas (yt-dlp; spotDL para Spotify). |
| `instalar.ps1` | Lo deja todo listo en Windows: Python, ffmpeg, dependencias, contraseña, arranque al encender, que no se duerma y Tailscale Funnel. |
| `arrancar.ps1` | Lo lanza la tarea `LiquidServidor` al encender. Pone al día yt-dlp y, si el servidor se cae, lo vuelve a arrancar. |
| `requirements.txt` | Las dependencias de Python. |
| `test_servidor.py` | Pruebas del servidor, sin red y sin tocar tus datos. |

**Tus datos no están en el repositorio.** Viven en la laptop, en `%USERPROFILE%\LiquidMusica`:

- `musica/`: tus canciones, una carpeta por playlist. Puedes copiar tus propios archivos ahí.
- `biblioteca.json`: la lista que lee Liquid. Se rehace sola.
- `config.json`: la huella de tu contraseña (scrypt, nunca el texto) y el secreto de los pases.
- `listas.json`: el nombre que le pusiste a cada playlist.
- `ordenes.json`: el orden de cada playlist y qué canciones pone Liquid.
- `miradas/`: las playlists leídas antes de descargar. Se borran a los 2 días.
- `pendientes.json`: los enlaces sin terminar. Si la laptop se reinicia, siguen solos.
- `servidor.log`: lo que va pasando.

## Instalar (una vez)

Abre PowerShell **como administrador** en la carpeta del repositorio:

```powershell
powershell -ExecutionPolicy Bypass -File servidor\instalar.ps1
```

1. Te pide la contraseña, sin mostrarla. Solo se guarda su huella.
2. Abre Tailscale para que inicies sesión (cuenta gratuita). La primera vez puede darte un enlace para activar **Funnel**; ábrelo y actívalo.
3. Al final te muestra la dirección, algo como `https://tu-laptop.tail1234.ts.net`.

En Liquid, ve a **Ajustes → Más → Tu laptop**, pega esa dirección, toca **Conectar** y escribe la contraseña.

**En tus otros dispositivos:** entra con tu cuenta de Liquid. La música aparece sola, sin contraseña. En la cuenta viajan la dirección y el pase de escucha, que no sirve para agregar música; la contraseña nunca se guarda. Quien entre en tu cuenta también podrá escuchar.

## Usarlo

- **Agregar música:** en Ajustes → Más → Tu laptop, pega el enlace, toca **Agregar** y escribe la contraseña. Liquid te avisa al terminar («Listo: 12 canciones nuevas»).
- **Playlists:** cada una aparece sola en Playlists, con su nombre original o el que escribas al agregarla. Lo que cambies en Liquid se respeta.
- **Datos:** título, artistas, álbum, año y portada salen del propio archivo. Las canciones aparecen mientras se descargan.
- **Sin conexión:** descárgalas en el teléfono como cualquier otra playlist de Liquid.
- **Lo que ya está en Liquid:** antes de bajar, la laptop lee la playlist y Liquid te ofrece las canciones que ya tiene. La playlist sale completa y en su orden, y la laptop baja solo las que faltan. De una lista de Spotify de más de 100 canciones, solo se comparan las 100 primeras.
- **Canciones repetidas:** lo ya descargado no se vuelve a bajar.
- **Spotify:** no deja descargar su audio. spotDL busca cada canción en YouTube Music y la baja de ahí.
- **Laptop apagada:** sus canciones siguen en tu Biblioteca y sonarán cuando vuelva.

## Mantenimiento

```powershell
# Cambiar la contraseña (la escribes en uno y tus demás dispositivos se conectan con tu cuenta)
servidor\.venv\Scripts\python servidor\servidor.py --clave

# Ver si está en marcha
Invoke-RestMethod http://127.0.0.1:8787/api/hola

# Actualizarlo a la última versión de Liquid (espera a que acaben las descargas)
git pull; Stop-ScheduledTask LiquidServidor; Start-ScheduledTask LiquidServidor

# Reiniciarlo
Stop-ScheduledTask LiquidServidor; Start-ScheduledTask LiquidServidor
```

## Seguridad

- Escucha solo en `127.0.0.1:8787`. Desde fuera se entra únicamente por Tailscale Funnel (https), sin abrir puertos del router y sin mostrar tu IP.
- Tras 5 contraseñas mal en 10 minutos, se bloquea 10 minutos.
- Solo sirve archivos de audio de `musica/`; no se puede leer nada fuera de esa carpeta.
- CORS solo para el sitio de Liquid (`LIQUID_ORIGENES` para añadir otros).

## Publicar una playlist para todos

`tools/comunidad.py` publica la **lista** de canciones de una playlist de la laptop en `comunidad.json`, y sale en Liquid
como «Playlist de la comunidad». No publica el audio ni la dirección de la laptop: cada persona la oye con lo que ya
tiene en Liquid y puede buscar lo que le falte.

```
python tools/comunidad.py                                  # qué playlists hay
python tools/comunidad.py publicar "Nombre" --como "Otro"  # publicarla o ponerla al día
```

**Lo real no se borra.** Ni el servidor ni esta herramienta tienen forma de quitar música o playlists: la contraseña solo
sirve para agregar. Volver a agregar o publicar una playlist le suma lo nuevo y conserva lo que ya tenía. Lo que alguien
quita en Liquid se quita solo de su propio Liquid.

Después, commit y push.
