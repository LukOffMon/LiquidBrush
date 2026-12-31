# Privacidad en Liquid

Liquid es gratis y no tiene anuncios ni analítica. No hay píxeles, ni rastreadores, ni perfiles para vender. Esta página explica qué sale de tu dispositivo, a dónde va y por qué. Qué se guarda dentro del dispositivo está en [STORAGE.md](STORAGE.md).

## Sin cuenta

Sin cuenta, todo lo tuyo se queda en tu dispositivo: favoritas, playlists, historial, estadísticas, ajustes y descargas. Liquid solo habla con internet para:

| Para qué | Con quién | Qué se manda |
|---|---|---|
| La música de la biblioteca | Cloudflare R2 (`pub-….r2.dev`) | La petición del archivo de audio |
| Liquid ATK (buscar fuera) | Audius, Jamendo, hearthis.at, Internet Archive, Openverse | Lo que buscas, o el artista y el título de una canción |
| YouTube (respaldo) | `youtube-nocookie.com` (el reproductor oficial) | Lo que pide el reproductor de YouTube. Lo apagas con «Solo fuentes sin anuncios» |
| Letras | LRCLIB | El título, el artista y la duración de la canción |
| Radio en directo | radio-browser.info | El país o la búsqueda |
| Tipografías | Google Fonts | La petición de la fuente |

## Con cuenta (opcional)

La cuenta vive en un servidor propio de Liquid (un Worker de Cloudflare). Guarda:

- **Tu correo**, para entrar y recuperar la cuenta. Nunca se enseña a nadie.
- **Tu contraseña, nunca tal cual.** Se estira en tu dispositivo y el servidor guarda un hash con sal y pimienta. Al crearla, Liquid comprueba si aparece en filtraciones conocidas con «Have I Been Pwned». Solo viajan los 5 primeros caracteres de un hash (k-anonimato): nadie ve la contraseña.
- **Las passkeys**, si las usas. Solo la clave pública: la privada nunca sale de tu dispositivo.
- **Tus datos de música**, para que te sigan a otros dispositivos: favoritas, playlists, historial y ajustes. Se guardan en un almacenamiento privado (R2) al que solo se llega con tu sesión.
- **Las sesiones y los dispositivos** («Android · Chrome»), para que puedas cerrarlos desde Ajustes.
- **La actividad de la cuenta** (entradas, cambios de contraseña…), 90 días, por seguridad.
- **Cloudflare Turnstile** comprueba que no eres un robot al crear la cuenta o pedir canciones, sin captchas de imágenes.

## Social (opcional)

- **Playlists colaborativas y Blends**: los miembros ven tu nombre visible, nunca tu correo.
- **Amigos**: eliges un @nombre. Lo que ven los demás lo decides tú, parte por parte (nadie, amigos o todos):
  - «Escuchando ahora» empieza **apagado**. Al apagarlo, lo último que sonó se borra en el momento.
  - «Tu gusto» y «Hitos» los calcula tu dispositivo y los publica él mismo. El servidor no lee tu historial.
  - Con la **sesión privada** encendida no se comparte nada.
  - Tu **banner** y tu **estado** los ve quien pueda abrir tu perfil. La foto se recorta en tu dispositivo antes de subirla, y al quitarla se borra del servidor.
  - **Buzón**: el servidor guarda la canción, el mensaje y la reacción hasta 60 días, o hasta que se quiten. Los apodos y los amigos fijados se quedan en tu dispositivo.
- **Connect y Jam**: las salas solo guardan lo que suena en este momento y lo último que sonó. El chat del Jam vive en la memoria de la sala y desaparece al terminar. **Conectar a la tele** con un código o un QR usa una sala parecida, sin cuenta: quien tenga el código puede manejar esa tele hasta 12 horas, o hasta que toques «Código nuevo» en ella.
- **ListenBrainz**: si pones tu token, Liquid manda a ListenBrainz lo que escuchas, directamente desde tu dispositivo. El token se queda en tu dispositivo. Se desconecta en Ajustes.

## Tus derechos

- **Borrar en el dispositivo:** «Cerrar sesión» con «Borrar también lo guardado en este dispositivo», o borrar los datos del sitio en el navegador.
- **Cerrar sesiones:** en «Tu cuenta › Dispositivos conectados», uno a uno o todos a la vez.
- **Borrar la cuenta:** en «Tu cuenta › Tus datos», con tu contraseña. Se cierran todas tus sesiones y la cuenta se borra a los 7 días; volver a entrar antes lo cancela. Si no ves el botón, pídelo por correo y se borra a mano. Se van tu perfil, tus amistades, tus datos de música y tus sesiones. Si eras la dueña de una playlist colaborativa, se borra para todos.
- **Una copia de tus datos:** playlists y favoritas se descargan en «Tu cuenta › Tus datos». La copia completa, con el historial, se pide por correo.

## Contacto

Escribe al buzón de Liquid desde «Pedir una canción» o a la dirección de la página del proyecto.
