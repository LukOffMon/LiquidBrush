"""Genera la página de bienvenida de Liquid en español, inglés y portugués.

    py tools/landing.py

Escribe hola/index.html (es), hola/en/index.html y hola/pt/index.html desde una sola plantilla.
Los estilos están en hola/hola.css; la demo que suena y los selectores, en hola/hola.js; el metal, en hola/metal.js.
Las capturas de hola/img las hace tools/promo/capturas.mjs.
Para añadir un idioma: copia un bloque de TEXTOS, tradúcelo y añádelo a IDIOMAS.
"""
import html
import io
import json
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://lukoffmon.github.io/LiquidBrush/'
IDIOMAS = ['es', 'en', 'pt']
RUTA = {'es': 'hola/', 'en': 'hola/en/', 'pt': 'hola/pt/'}
NOMBRE = {'es': 'Español', 'en': 'English', 'pt': 'Português'}
LOCALE = {'es': 'es_ES', 'en': 'en_US', 'pt': 'pt_BR'}

ICONOS = {
    'play': 'M8 5.14v13.72a1 1 0 0 0 1.52.85l10.79-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z',
    'pausa': 'M6 5h4v14H6zm8 0h4v14h-4z',
    'check': 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
}
REPO = 'https://github.com/LukOffMon/LiquidBrush'


def svg(nombre, clase=''):
    c = f' class="{clase}"' if clase else ''
    return f'<svg{c} viewBox="0 0 24 24" aria-hidden="true"><path d="{ICONOS[nombre]}"/></svg>'


TEXTOS = {'es': {'titulo': 'Liquid: música gratis, con letras palabra por palabra y código abierto',
        'desc': 'Reproductor de música gratis y de código abierto en tu navegador: letras palabra por palabra, tus playlists de cualquier sitio, amigos con quienes '
                'escuchar y música sin conexión. Sin anuncios y sin cuenta obligatoria.',
        'nav': ['Qué es', 'Cómo funciona', 'Código', 'Abrir Liquid'],
        'h1': 'Música que se derrite.',
        'lead': 'Liquid es un reproductor de música que vive en tu navegador. Letras que se encienden palabra por palabra, tus playlists de cualquier sitio y amigos con '
                'quienes escuchar. Gratis y de código abierto.',
        'cta2': 'Ver el código',
        'metal': 'Liquid, escrito en metal fundido',
        'que_h': 'Un reproductor completo en una pestaña.',
        'que_p': 'Abres el enlace y ya suena. No instalas nada ni creas una cuenta. La primera vez, Liquid pregunta si estás en un teléfono o en una computadora y se '
                 'acomoda.',
        'alt_pc': 'Inicio de Liquid en una computadora, con una canción sonando',
        'alt_movil': 'Inicio de Liquid en un teléfono',
        'pasos_h': 'Cómo funciona',
        'pasos': [('Abre el enlace', 'Funciona en Android, iPhone, Windows, Mac y Linux. Si te gusta, lo instalas como una app.'),
                  ('Trae tu música', 'Importa tus playlists, pega un enlace o elige tu carpeta. Lo que falta, Liquid lo busca entre millones de canciones abiertas.'),
                  ('Escucha donde sea', 'Descarga lo que quieras para oírlo sin conexión. Con una cuenta, que es opcional, lo tuyo te sigue a todos tus dispositivos.')],
        'esc_h': 'Cuatro maneras de ver lo que suena.',
        'esc_p': 'La letra ocupa toda la pantalla. Tú eliges qué la acompaña y con qué tipografía se escribe.',
        'esc': [('carrusel', 'Portadas', 'Las de tu cola, una detrás de otra.'),
                ('onda', 'Onda', 'La canción entera, dibujada.'),
                ('reloj', 'Reloj', 'El tiempo, en grande.'),
                ('letra', 'Solo letra', 'Nada más que las palabras.')],
        'esc_alt': 'La letra a pantalla completa en Liquid, estilo «{}»',
        'letra_h': 'Dale al play y canta.',
        'mp3_h': 'También cabe en el bolsillo.',
        'mp3_p': 'El modo MP3 convierte Liquid en un reproductor de los de antes: una pantallita, una rueda y tu música. Quita los efectos, así que también va ligero en '
                 'teléfonos modestos.',
        'mp3_col': 'Color de la pantalla',
        'mp3': [('ambar', 'Ámbar'), ('verde', 'Verde'), ('azul', 'Azul'), ('papel', 'Papel'), ('rojo', 'Rojo')],
        'mp3_alt': 'Liquid en modo MP3, pantalla «{}»',
        'ami_h': 'Escuchar juntos, aunque estén lejos.',
        'ami': [('Abre un Jam', 'Comparte el enlace y tus amigos entran sin cuenta: oyen lo mismo a la vez, chatean y reaccionan.'),
                ('Mira qué suena', 'Con cuenta puedes agregar amigos, ver qué escuchan ahora y cuánto coinciden sus gustos.'),
                ('Decide qué enseñas', 'Cada parte de tu perfil tiene su ajuste: nadie, tus amigos o todo el mundo.')],
        'ami_alt': 'Perfil y amigos en Liquid',
        'trae_h': 'Y todo esto también viene.',
        'trae': [('Playlists importadas', 'Desde un CSV de Exportify, un M3U o una lista pegada. Te dice cuáles faltan.'),
                 ('Enlaces de YouTube', 'Suenan en el reproductor oficial de YouTube, con su letra. Se pueden apagar con un ajuste.'),
                 ('Tus archivos', 'Suelta tu carpeta de música y suena junto a lo demás. No se sube nada.'),
                 ('Sin conexión', 'Lo que descargas suena en el avión, en el metro y en el pueblo.'),
                 ('Transiciones de DJ', 'Una canción entra mientras la otra se va, al ritmo.'),
                 ('Radio', 'Emisoras de todo el mundo, en directo.'),
                 ('Letra flotante', 'En la computadora, una ventanita con la letra siempre encima.'),
                 ('Tu año en música', 'Un resumen con tus canciones cada diciembre, hecho en tu dispositivo.')],
        'niv_h': 'Lo que borras, lo borras solo para ti.',
        'niv_p': 'La música de Liquid vive en tres niveles, y ninguno pisa a otro.',
        'niv': [('Real', 'Lo que Liquid comparte con todo el mundo. Se puede agregar más, pero nadie puede borrarlo: esa opción no existe.'),
                ('Individual', 'Lo que copias con un enlace. Vive en tu navegador y solo lo tienes tú.'),
                ('Personal', 'Lo que ocultas o quitas. Cambia tu Liquid y el de nadie más.')],
        'cod_h': 'Hecho a la vista de todos.',
        'cod_p': 'Liquid es open source, con licencia MIT: puedes leerlo, cambiarlo y montar el tuyo. Está escrito en HTML, CSS y JavaScript, sin frameworks. Con tres '
                 'líneas lo tienes en tu computadora.',
        'cod_n': 'La licencia cubre el código. La música, las letras y las portadas son de sus autores.',
        'cod_a': 'Abrir el repositorio en GitHub',
        'cod_l': 'Leer la licencia',
        'cod_t': 'Comandos para probar Liquid en tu computadora',
        'priv_h': 'Lo tuyo es tuyo.',
        'faq_h': 'Preguntas',
        'final_h': 'Ya puede sonar.',
        'pie': 'Liquid, software libre con licencia MIT.',
        'pie_links': ['Abrir Liquid', 'Código', 'Liquid Lab', 'Privacidad'],
        'saltar': 'Saltar al contenido',
        'cta': 'Abrir Liquid',
        'demo_tit': 'Se derrite',
        'demo_art': 'Liquid · demo',
        'demo_play': 'Escuchar la demo',
        'demo_pausa': 'Parar la demo',
        'demo_nota': 'Música y letra hechas para esta demo, tocadas en tu navegador sin descargar nada. Así se ven las letras de tus canciones en Liquid.',
        'letra': ['Deja que la música se derrita', 'tráela de cualquier lugar', 'gratis, sin anuncios, toda tuya', 'y que suene aquí'],
        'priv_intro': 'Liquid no vive de tus datos. No hay anuncios que pagar, así que no hay nada que vender.',
        'checks': [('Sin anuncios y sin rastreo', 'Ni anuncios de Liquid ni píxeles de terceros. Tu historial no se usa para nada más que tus mixes.'),
                   ('La cuenta es opcional', 'Sin cuenta, todo se guarda solo en tu navegador. Con cuenta, lo tuyo pasa a todos tus dispositivos.'),
                   ('Sesión privada', 'Escucha sin que nada cuente para tus mixes ni se comparta con tus amigos.'),
                   ('Tú decides qué ven los demás', 'Cada parte de tu perfil tiene su ajuste: nadie, tus amigos o todo el mundo. «Escuchando ahora» empieza apagado.')],
        'priv_docs': ['Privacidad completa', 'Qué se guarda en tu dispositivo'],
        'idioma': 'Idioma',
        'faq': [('¿De verdad es gratis?', 'Sí. No hay plan de pago ni funciones bloqueadas. Liquid no muestra anuncios.'),
                ('¿Tengo que crear una cuenta?', 'No. Abre Liquid y ya suena. La cuenta solo sirve para tener lo tuyo en varios dispositivos y para añadir amigos.'),
                ('¿Qué música hay?',
                 'Una colección propia, millones de canciones abiertas de artistas independientes, los enlaces de YouTube que pegues y las playlists que importes.'),
                ('¿Funciona en mi teléfono?',
                 'Sí: Android, iPhone, Windows, Mac y Linux, desde el navegador. Se instala como una app y lo que descargues suena sin conexión.'),
                ('¿Hay que instalar algo para escuchar con amigos?', 'No. Comparte el enlace del Jam y tus amigos entran desde su navegador, sin cuenta.'),
                ('¿Es open source?',
                 'Sí. El código tiene licencia MIT y está en GitHub: puedes usarlo, cambiarlo y compartirlo. La música y las portadas no entran en esa licencia; son de '
                 'sus autores.')]},
 'en': {'titulo': 'Liquid: free, open source music player with word-by-word lyrics',
        'desc': 'A free, open source music player in your browser: word-by-word lyrics, your playlists from anywhere, friends to listen with, and music offline. No ads '
                'and no account required.',
        'nav': ['What it is', 'How it works', 'Code', 'Open Liquid'],
        'h1': 'Music that melts.',
        'lead': 'Liquid is a music player that lives in your browser. Lyrics that light up word by word, your playlists from anywhere and friends to listen with. Free '
                'and open source.',
        'cta2': 'See the code',
        'metal': 'Liquid, written in molten metal',
        'que_h': 'A whole music player in one tab.',
        'que_p': 'Open the link and it plays. Nothing to install and no account to create. The first time, Liquid asks whether you’re on a phone or a computer and '
                 'adapts.',
        'alt_pc': 'Liquid’s home on a computer, with a song playing',
        'alt_movil': 'Liquid’s home on a phone',
        'pasos_h': 'How it works',
        'pasos': [('Open the link', 'It runs on Android, iPhone, Windows, Mac and Linux. If you like it, install it like an app.'),
                  ('Bring your music', 'Import your playlists, paste a link or pick your folder. Whatever is missing, Liquid looks for among millions of open songs.'),
                  ('Listen anywhere', 'Download what you want for offline. With an account, which is optional, your stuff follows you to every device.')],
        'esc_h': 'Four ways to see what’s playing.',
        'esc_p': 'The lyrics take the whole screen. You choose what goes with them and the typeface they’re set in.',
        'esc': [('carrusel', 'Covers', 'The ones in your queue, one behind another.'),
                ('onda', 'Wave', 'The whole song, drawn.'),
                ('reloj', 'Clock', 'Time, writ large.'),
                ('letra', 'Lyrics only', 'Nothing but the words.')],
        'esc_alt': 'Full-screen lyrics in Liquid, “{}” style',
        'letra_h': 'Press play and sing.',
        'mp3_h': 'It fits in your pocket too.',
        'mp3_p': 'MP3 mode turns Liquid into a player like the ones we used to carry: a small screen, a wheel and your music. It drops the effects, so it also runs '
                 'light on modest phones.',
        'mp3_col': 'Screen color',
        'mp3': [('ambar', 'Amber'), ('verde', 'Green'), ('azul', 'Blue'), ('papel', 'Paper'), ('rojo', 'Red')],
        'mp3_alt': 'Liquid in MP3 mode, “{}” screen',
        'ami_h': 'Listen together, even far apart.',
        'ami': [('Start a Jam', 'Share the link and your friends join without an account: they hear the same thing at the same time, chat and react.'),
                ('See what’s playing', 'With an account you can add friends, see what they’re listening to and how much your taste matches.'),
                ('Choose what you show', 'Every part of your profile has its own setting: nobody, friends or everyone.')],
        'ami_alt': 'Profile and friends in Liquid',
        'trae_h': 'All of this comes with it.',
        'trae': [('Imported playlists', 'From an Exportify CSV, an M3U or a pasted list. It tells you which songs are missing.'),
                 ('YouTube links', 'They play in YouTube’s official player, lyrics included. One setting turns them off.'),
                 ('Your files', 'Drop your music folder and it plays alongside everything else. Nothing gets uploaded.'),
                 ('Offline', 'What you download plays on the plane, on the subway and out of town.'),
                 ('DJ transitions', 'One song comes in while the other leaves, on the beat.'),
                 ('Radio', 'Live stations from all over the world.'),
                 ('Floating lyrics', 'On a computer, a small lyrics window that stays on top.'),
                 ('Your year in music', 'A recap of your songs every December, made on your device.')],
        'niv_h': 'What you delete, you delete only for you.',
        'niv_p': 'Music in Liquid lives on three levels, and none of them steps on another.',
        'niv': [('Real', 'What Liquid shares with everyone. More can be added, but nobody can delete it: that option doesn’t exist.'),
                ('Individual', 'What you copy with a link. It lives in your browser and only you have it.'),
                ('Personal', 'What you hide or remove. It changes your Liquid and nobody else’s.')],
        'cod_h': 'Built in plain sight.',
        'cod_p': 'Liquid is open source under the MIT license: read it, change it, run your own. It’s written in HTML, CSS and JavaScript, with no frameworks. Three '
                 'lines and it’s on your computer.',
        'cod_n': 'The license covers the code. Music, lyrics and artwork belong to their authors.',
        'cod_a': 'Open the repository on GitHub',
        'cod_l': 'Read the license',
        'cod_t': 'Commands to try Liquid on your computer',
        'priv_h': 'Yours stays yours.',
        'faq_h': 'Questions',
        'final_h': 'It’s ready to play.',
        'pie': 'Liquid, free software under the MIT license.',
        'pie_links': ['Open Liquid', 'Code', 'Liquid Lab', 'Privacy'],
        'saltar': 'Skip to content',
        'cta': 'Open Liquid',
        'demo_tit': 'Melt',
        'demo_art': 'Liquid · demo',
        'demo_play': 'Play the demo',
        'demo_pausa': 'Stop the demo',
        'demo_nota': 'Music and lyrics made for this demo, played in your browser without downloading anything. This is how your songs’ lyrics look in Liquid.',
        'letra': ['Let the music melt away', 'bring it in from anywhere', 'free, no ads, and all your own', 'now hear it playing here'],
        'priv_intro': 'Liquid doesn’t live off your data. There are no ads to pay for, so there’s nothing to sell.',
        'checks': [('No ads, no tracking', 'No Liquid ads and no third-party pixels. Your history is only used for your mixes.'),
                   ('The account is optional', 'Without an account, everything stays in your browser. With one, your stuff follows you to every device.'),
                   ('Private session', 'Listen without anything counting toward your mixes or being shared with friends.'),
                   ('You decide what others see', 'Each part of your profile has its own setting: nobody, friends or everyone. “Listening now” starts off.')],
        'priv_docs': ['Full privacy policy', 'What is stored on your device'],
        'idioma': 'Language',
        'faq': [('Is it really free?', 'Yes. There’s no paid plan and nothing is locked. Liquid shows no ads.'),
                ('Do I need an account?', 'No. Open Liquid and it plays. An account is only for having your stuff on several devices and adding friends.'),
                ('What music is there?',
                 'Liquid’s own collection, millions of open songs from independent artists, the YouTube links you paste and the playlists you import.'),
                ('Does it work on my phone?',
                 'Yes: Android, iPhone, Windows, Mac and Linux, in the browser. It installs like an app, and what you download plays offline.'),
                ('Do my friends need to install anything to listen together?', 'No. Share the Jam link and your friends join from their browser, without an account.'),
                ('Is it open source?',
                 'Yes. The code is under the MIT license on GitHub: use it, change it, share it. Music and artwork aren’t part of that license; they belong to their '
                 'authors.')]},
 'pt': {'titulo': 'Liquid: música grátis, letras palavra por palavra e código aberto',
        'desc': 'Um player de música grátis e de código aberto no navegador: letras palavra por palavra, suas playlists de qualquer lugar, amigos para ouvir junto e '
                'música sem internet. Sem anúncios e sem conta obrigatória.',
        'nav': ['O que é', 'Como funciona', 'Código', 'Abrir o Liquid'],
        'h1': 'Música que derrete.',
        'lead': 'O Liquid é um player de música que vive no seu navegador. Letras que acendem palavra por palavra, suas playlists de qualquer lugar e amigos para ouvir '
                'junto. Grátis e de código aberto.',
        'cta2': 'Ver o código',
        'metal': 'Liquid, escrito em metal derretido',
        'que_h': 'Um player completo em uma aba.',
        'que_p': 'Você abre o link e já toca. Não instala nada nem cria conta. Na primeira vez, o Liquid pergunta se você está no celular ou no computador e se ajusta.',
        'alt_pc': 'Início do Liquid em um computador, com uma música tocando',
        'alt_movil': 'Início do Liquid em um celular',
        'pasos_h': 'Como funciona',
        'pasos': [('Abra o link', 'Funciona em Android, iPhone, Windows, Mac e Linux. Se gostar, instale como um app.'),
                  ('Traga sua música', 'Importe suas playlists, cole um link ou escolha sua pasta. O que faltar, o Liquid procura entre milhões de músicas abertas.'),
                  ('Ouça onde quiser', 'Baixe o que quiser para ouvir sem internet. Com uma conta, que é opcional, o que é seu acompanha você em todos os aparelhos.')],
        'esc_h': 'Quatro jeitos de ver o que toca.',
        'esc_p': 'A letra ocupa a tela inteira. Você escolhe o que a acompanha e com que tipografia ela aparece.',
        'esc': [('carrusel', 'Capas', 'As da sua fila, uma atrás da outra.'),
                ('onda', 'Onda', 'A música inteira, desenhada.'),
                ('reloj', 'Relógio', 'O tempo, em tamanho grande.'),
                ('letra', 'Só a letra', 'Nada além das palavras.')],
        'esc_alt': 'A letra em tela cheia no Liquid, estilo «{}»',
        'letra_h': 'Dê o play e cante.',
        'mp3_h': 'Também cabe no bolso.',
        'mp3_p': 'O modo MP3 transforma o Liquid em um player como os de antigamente: uma telinha, uma roda e a sua música. Sem os efeitos, também roda leve em '
                 'celulares modestos.',
        'mp3_col': 'Cor da tela',
        'mp3': [('ambar', 'Âmbar'), ('verde', 'Verde'), ('azul', 'Azul'), ('papel', 'Papel'), ('rojo', 'Vermelho')],
        'mp3_alt': 'Liquid no modo MP3, tela «{}»',
        'ami_h': 'Ouvir junto, mesmo de longe.',
        'ami': [('Abra um Jam', 'Compartilhe o link e seus amigos entram sem conta: ouvem o mesmo ao mesmo tempo, conversam e reagem.'),
                ('Veja o que está tocando', 'Com uma conta você adiciona amigos, vê o que estão ouvindo e quanto o gosto de vocês combina.'),
                ('Decida o que mostrar', 'Cada parte do seu perfil tem seu ajuste: ninguém, seus amigos ou todo mundo.')],
        'ami_alt': 'Perfil e amigos no Liquid',
        'trae_h': 'E tudo isto vem junto.',
        'trae': [('Playlists importadas', 'De um CSV do Exportify, um M3U ou uma lista colada. Ele diz quais faltam.'),
                 ('Links do YouTube', 'Tocam no player oficial do YouTube, com letra. Um ajuste desliga.'),
                 ('Seus arquivos', 'Solte sua pasta de música e ela toca junto com o resto. Nada é enviado.'),
                 ('Sem internet', 'O que você baixa toca no avião, no metrô e no interior.'),
                 ('Transições de DJ', 'Uma música entra enquanto a outra sai, no ritmo.'),
                 ('Rádio', 'Estações do mundo inteiro, ao vivo.'),
                 ('Letra flutuante', 'No computador, uma janelinha com a letra sempre por cima.'),
                 ('Seu ano em música', 'Um resumo das suas músicas todo dezembro, feito no seu aparelho.')],
        'niv_h': 'O que você apaga, apaga só para você.',
        'niv_p': 'A música do Liquid vive em três níveis, e nenhum passa por cima do outro.',
        'niv': [('Real', 'O que o Liquid compartilha com todo mundo. Dá para adicionar mais, mas ninguém pode apagar: essa opção não existe.'),
                ('Individual', 'O que você copia com um link. Vive no seu navegador e só você tem.'),
                ('Pessoal', 'O que você oculta ou remove. Muda o seu Liquid e o de mais ninguém.')],
        'cod_h': 'Feito à vista de todos.',
        'cod_p': 'O Liquid é open source, com licença MIT: leia, mude e monte o seu. É escrito em HTML, CSS e JavaScript, sem frameworks. Com três linhas ele roda no '
                 'seu computador.',
        'cod_n': 'A licença cobre o código. As músicas, as letras e as capas são de seus autores.',
        'cod_a': 'Abrir o repositório no GitHub',
        'cod_l': 'Ler a licença',
        'cod_t': 'Comandos para testar o Liquid no seu computador',
        'priv_h': 'O que é seu é seu.',
        'faq_h': 'Perguntas',
        'final_h': 'Já pode tocar.',
        'pie': 'Liquid, software livre com licença MIT.',
        'pie_links': ['Abrir o Liquid', 'Código', 'Liquid Lab', 'Privacidade'],
        'saltar': 'Pular para o conteúdo',
        'cta': 'Abrir o Liquid',
        'demo_tit': 'Derrete',
        'demo_art': 'Liquid · demo',
        'demo_play': 'Ouvir a demo',
        'demo_pausa': 'Parar a demo',
        'demo_nota': 'Música e letra feitas para esta demo, tocadas no seu navegador sem baixar nada. É assim que as letras das suas músicas aparecem no Liquid.',
        'letra': ['Deixa a música derreter', 'traz de qualquer lugar', 'grátis, sem anúncios, toda sua', 'e ouve tocar aqui'],
        'priv_intro': 'O Liquid não vive dos seus dados. Não há anúncios para pagar as contas, então não há nada para vender.',
        'checks': [('Sem anúncios e sem rastreamento', 'Nem anúncios do Liquid nem pixels de terceiros. Seu histórico só serve para os seus mixes.'),
                   ('A conta é opcional', 'Sem conta, tudo fica salvo só no seu navegador. Com conta, o que é seu vai para todos os seus dispositivos.'),
                   ('Sessão privada', 'Ouça sem que nada conte para os seus mixes nem seja compartilhado com amigos.'),
                   ('Você decide o que os outros veem', 'Cada parte do seu perfil tem seu ajuste: ninguém, amigos ou todo mundo. “Ouvindo agora” começa desligado.')],
        'priv_docs': ['Privacidade completa', 'O que fica salvo no seu dispositivo'],
        'idioma': 'Idioma',
        'faq': [('É grátis mesmo?', 'Sim. Não existe plano pago nem recursos bloqueados. O Liquid não mostra anúncios.'),
                ('Preciso criar uma conta?', 'Não. Abra o Liquid e já toca. A conta só serve para ter suas coisas em vários dispositivos e adicionar amigos.'),
                ('Que músicas tem?',
                 'Uma coleção própria, milhões de músicas abertas de artistas independentes, os links do YouTube que você colar e as playlists que importar.'),
                ('Funciona no meu celular?', 'Sim: Android, iPhone, Windows, Mac e Linux, pelo navegador. Instala como app, e o que você baixar toca sem internet.'),
                ('Meus amigos precisam instalar algo para ouvir junto?', 'Não. Compartilhe o link do Jam e seus amigos entram pelo navegador, sem conta.'),
                ('É open source?',
                 'Sim. O código tem licença MIT e está no GitHub: use, mude e compartilhe. As músicas e as capas não entram nessa licença; são de seus autores.')]}}


def e(s):
    return html.escape(s, quote=True)


def chorreo(semilla=3, ancho=1440, alto=170):
    '''El borde que gotea entre dos secciones: trazos redondeados de largos distintos.'''
    largos = [58, 22, 96, 40, 12, 132, 64, 26, 78, 18, 110, 46, 14, 70, 30, 150, 54, 20, 88, 36]
    n = len(largos)
    paso = ancho / n
    d = [f'M0 0H{ancho}V8']
    x = ancho
    for i in range(n):
        g = largos[(i * semilla + semilla) % n] * alto / 240
        r = paso * 0.27
        # Gota que cuelga (ancho 2r) y luego el valle hasta la siguiente
        d.append(f'V{8 + r * 1.2 + g:.0f}a{r:.1f} {r:.1f} 0 0 1 {-2 * r:.1f} 0V{8 + r * 1.2:.0f}')
        v = paso - 2 * r
        x -= paso
        d.append(f'a{v / 2:.1f} {v / 2:.1f} 0 0 0 {-v:.1f} 0')
    return f'<svg class="chorreo" viewBox="0 0 {ancho} {alto}" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="{"".join(d)}V0z"/></svg>'


def pagina(lang):
    T = TEXTOS[lang]
    # Prefijo hasta la raíz de la app y hasta hola/
    raiz = '../' if lang == 'es' else '../../'
    hola = '' if lang == 'es' else '../'
    url = BASE + RUTA[lang]
    alternos = '\n'.join(f'  <link rel="alternate" hreflang="{l}" href="{BASE}{RUTA[l]}">' for l in IDIOMAS)
    idiomas = ''.join(
        f'<a href="{raiz}{RUTA[l]}" hreflang="{l}" lang="{l}"' + (' aria-current="page"' if l == lang else '') + f'>{l.upper()}<span class="sr"> {NOMBRE[l]}</span></a>'
        for l in IDIOMAS)
    nav = T['nav']

    def foto(nombre, alt, w=640, h=1385, extra=' loading="lazy"'):
        return f'<img src="{hola}img/{nombre}.webp" alt="{e(alt)}" width="{w}" height="{h}" decoding="async"{extra}>'

    pasos = '\n'.join(f'          <li><h3>{e(t)}</h3><p>{e(p)}</p></li>' for t, p in T['pasos'])
    estilos = '\n'.join(
        f'            <button type="button" role="radio" aria-checked="{"true" if i == 0 else "false"}" data-foto="{hola}img/{k}-{lang}.webp" data-alt="{e(T["esc_alt"].format(t))}"><b>{e(t)}</b><span>{e(p)}</span></button>'
        for i, (k, t, p) in enumerate(T['esc']))
    colores = ''.join(
        f'<button type="button" role="radio" aria-checked="{"true" if i == 0 else "false"}" data-color="{k}" data-foto="{hola}img/mp3-{k}.webp" data-alt="{e(T["mp3_alt"].format(t))}"><i aria-hidden="true"></i>{e(t)}</button>'
        for i, (k, t) in enumerate(T['mp3']))
    pares = lambda filas: '\n'.join(f'          <div><dt>{e(t)}</dt><dd>{e(p)}</dd></div>' for t, p in filas)
    checks = '\n'.join(f'          <li>{svg("check")}<div><b>{e(t)}</b><span>{e(p)}</span></div></li>' for t, p in T['checks'])
    faq = '\n'.join(f'          <details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in T['faq'])
    ld = json.dumps({
        '@context': 'https://schema.org', '@type': 'WebApplication', 'name': 'Liquid', 'url': BASE,
        'description': T['desc'], 'applicationCategory': 'MultimediaApplication',
        'operatingSystem': 'Web, Android, iOS, Windows, macOS, Linux', 'inLanguage': lang, 'isAccessibleForFree': True,
        'license': REPO + '/blob/main/LICENSE', 'sameAs': REPO,
        'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'},
        'image': BASE + 'hola/og.jpg',
    }, ensure_ascii=False)
    faq_ld = json.dumps({
        '@context': 'https://schema.org', '@type': 'FAQPage', 'inLanguage': lang,
        'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in T['faq']],
    }, ensure_ascii=False)
    letra = json.dumps(T['letra'], ensure_ascii=False).replace('</', '<\\/')
    fuentes = 'https://fonts.googleapis.com/css2?family=Onest:wght@400;500;700&amp;family=Unbounded:wght@500;700&amp;display=swap'
    return f'''<!DOCTYPE html>
<html lang="{lang}">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{e(T['titulo'])}</title>
  <meta name="description" content="{e(T['desc'])}">
  <meta name="theme-color" content="#000000">
  <meta name="color-scheme" content="dark">
  <link rel="canonical" href="{url}">
{alternos}
  <link rel="alternate" hreflang="x-default" href="{BASE}{RUTA['en']}">
  <link rel="icon" type="image/png" href="{raiz}favicon.png">
  <link rel="apple-touch-icon" href="{raiz}apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="{fuentes}">
  <link rel="stylesheet" href="{hola}hola.css">
  <meta property="og:site_name" content="Liquid">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{e(T['titulo'])}">
  <meta property="og:description" content="{e(T['desc'])}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{BASE}hola/og.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:locale" content="{LOCALE[lang]}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">{ld}</script>
  <script type="application/ld+json">{faq_ld}</script>
  <script src="{hola}metal.js" defer></script>
  <script src="{hola}hola.js" defer></script>
</head>
<body>
  <a class="skip" href="#contenido">{e(T['saltar'])}</a>
  <header class="top">
    <a class="marca" href="{raiz}{RUTA[lang]}"><img src="{raiz}icon-192.png" alt="" width="36" height="36"> Liquid</a>
    <nav aria-label="Liquid">
      <a class="opt" href="#que-es">{e(nav[0])}</a>
      <a class="opt" href="#como">{e(nav[1])}</a>
      <a class="opt" href="#codigo">{e(nav[2])}</a>
      <span class="idiomas" role="group" aria-label="{e(T['idioma'])}">{idiomas}</span>
      <a class="btn btn-chico" href="{raiz}">{e(nav[3])}</a>
    </nav>
  </header>

  <main id="contenido">
    <section class="heroe" aria-labelledby="h1">
      <div class="metal" data-campo="{hola}liquid.bin">
        <canvas role="img" aria-label="{e(T['metal'])}"></canvas>
        <img src="{hola}metal.webp" alt="" width="1600" height="760" hidden>
        <noscript><img src="{hola}metal.webp" alt="" width="1600" height="760"></noscript>
      </div>
      <div class="ancho heroe-pie">
        <h1 id="h1">{e(T['h1'])}</h1>
        <div>
          <p class="lead">{e(T['lead'])}</p>
          <div class="ctas">
            <a class="btn btn-lleno" href="{raiz}">{svg('play')}{e(T['cta'])}</a>
            <a class="btn" href="{REPO}">{e(T['cta2'])}</a>
          </div>
        </div>
      </div>
    </section>

    <section id="que-es" class="plata" aria-labelledby="h-que">
      {chorreo(3)}
      <div class="ancho">
        <div class="cabeza">
          <h2 id="h-que">{e(T['que_h'])}</h2>
          <p>{e(T['que_p'])}</p>
        </div>
        <div class="equipo">
          {foto(f'pc-{lang}', T['alt_pc'], 1920, 1200)}
          {foto(f'inicio-{lang}', T['alt_movil'])}
        </div>
        <h2 id="como" class="menor">{e(T['pasos_h'])}</h2>
        <ol class="pasos">
{pasos}
        </ol>
      </div>
    </section>

    <section id="escenario" class="violeta" aria-labelledby="h-esc">
      <div class="ancho dos" data-galeria>
        <div class="telefono">{foto(f'carrusel-{lang}', T['esc_alt'].format(T['esc'][0][1]))}</div>
        <div>
          <h2 id="h-esc">{e(T['esc_h'])}</h2>
          <p>{e(T['esc_p'])}</p>
          <div class="estilos" role="radiogroup" aria-labelledby="h-esc">
{estilos}
          </div>
        </div>
      </div>
    </section>

    <section id="demo" class="demo" aria-labelledby="h-demo">
      <div class="ancho">
        <div class="demo-cab">
          <button type="button" class="demo-play" aria-label="{e(T['demo_play'])}" data-pausa="{e(T['demo_pausa'])}">{svg('play', 'i-play')}{svg('pausa', 'i-pausa')}</button>
          <h2 id="h-demo">{e(T['letra_h'])}</h2>
        </div>
        <div class="letra" aria-live="off">{''.join(f'<div class="verso">{e(v)}</div>' for v in T['letra'])}</div>
        <div class="demo-barra" aria-hidden="true"><i></i></div>
        <p class="demo-nota">{e(T['demo_nota'])}</p>
        <script type="application/json" id="letra-datos">{letra}</script>
      </div>
    </section>

    <section id="mp3" class="mp3" data-color="ambar" aria-labelledby="h-mp3">
      <div class="ancho dos al-reves" data-galeria>
        <div>
          <h2 id="h-mp3">{e(T['mp3_h'])}</h2>
          <p>{e(T['mp3_p'])}</p>
          <div class="colores" role="radiogroup" aria-label="{e(T['mp3_col'])}">{colores}</div>
        </div>
        <div class="telefono">{foto('mp3-ambar', T['mp3_alt'].format(T['mp3'][0][1]))}</div>
      </div>
    </section>

    <section id="amigos" class="lila" aria-labelledby="h-ami">
      <div class="ancho dos">
        <div class="telefono">{foto(f'amigos-{lang}', T['ami_alt'])}</div>
        <div>
          <h2 id="h-ami">{e(T['ami_h'])}</h2>
          <dl class="puntos">
{pares(T['ami'])}
          </dl>
        </div>
      </div>
    </section>

    <section id="trae" class="plata" aria-labelledby="h-trae">
      <div class="ancho">
        <h2 id="h-trae">{e(T['trae_h'])}</h2>
        <dl class="indice">
{pares(T['trae'])}
        </dl>
      </div>
    </section>

    <section id="niveles" class="niveles" aria-labelledby="h-niv">
      {chorreo(7)}
      <div class="ancho">
        <div class="cabeza">
          <h2 id="h-niv">{e(T['niv_h'])}</h2>
          <p>{e(T['niv_p'])}</p>
        </div>
        <dl class="capas">
{pares(T['niv'])}
        </dl>
      </div>
    </section>

    <section id="codigo" class="codigo" aria-labelledby="h-cod">
      <div class="ancho dos">
        <div>
          <h2 id="h-cod">{e(T['cod_h'])}</h2>
          <p>{e(T['cod_p'])}</p>
          <div class="ctas">
            <a class="btn btn-lleno" href="{REPO}">{e(T['cod_a'])}</a>
            <a class="btn" href="{REPO}/blob/main/LICENSE">{e(T['cod_l'])}</a>
          </div>
          <p class="nota">{e(T['cod_n'])}</p>
        </div>
        <pre tabindex="0" aria-label="{e(T['cod_t'])}"><code>git clone {REPO}
cd LiquidBrush
python -m http.server 8000</code></pre>
      </div>
    </section>

    <section id="privacidad" class="plata" aria-labelledby="h-priv">
      <div class="ancho dos arriba">
        <div>
          <h2 id="h-priv">{e(T['priv_h'])}</h2>
          <p>{e(T['priv_intro'])}</p>
          <ul class="checks">
{checks}
          </ul>
          <p class="docs"><a href="{REPO}/blob/main/docs/PRIVACY.md">{e(T['priv_docs'][0])}</a> <a href="{REPO}/blob/main/docs/STORAGE.md">{e(T['priv_docs'][1])}</a></p>
        </div>
        <div>
          <h2 id="h-faq">{e(T['faq_h'])}</h2>
{faq}
        </div>
      </div>
    </section>

    <section class="final" aria-labelledby="h-final">
      {chorreo(9)}
      <div class="ancho">
        <h2 id="h-final">{e(T['final_h'])}</h2>
        <a class="btn btn-lleno btn-grande" href="{raiz}">{svg('play')}{e(T['cta'])}</a>
      </div>
    </section>
  </main>

  <footer>
    <div class="ancho">
      <span>{e(T['pie'])}</span>
      <nav aria-label="{e(T['pie_links'][0])}">
        <a href="{raiz}">{e(T['pie_links'][0])}</a>
        <a href="{REPO}">{e(T['pie_links'][1])}</a>
        <a href="{raiz}lab.html">{e(T['pie_links'][2])}</a>
        <a href="{REPO}/blob/main/docs/PRIVACY.md">{e(T['pie_links'][3])}</a>
      </nav>
    </div>
  </footer>
</body>
</html>
'''


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    for lang in IDIOMAS:
        ruta = os.path.join(RAIZ, RUTA[lang], 'index.html')
        os.makedirs(os.path.dirname(ruta), exist_ok=True)
        with io.open(ruta, 'w', encoding='utf-8', newline='\n') as f:
            f.write(pagina(lang))
        print(f'✓ {RUTA[lang]}index.html')


if __name__ == '__main__':
    main()
