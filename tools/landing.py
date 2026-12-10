"""Genera la página de bienvenida de Liquid en español, inglés y portugués.

    py tools/landing.py

Escribe hola/index.html (es), hola/en/index.html y hola/pt/index.html desde una sola plantilla.
Los estilos y la demo que suena están en hola/hola.css y hola/hola.js (compartidos).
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
    'letra': 'M4 5h16v2H4zm0 4h10v2H4zm0 4h16v2H4zm0 4h10v2H4z',
    'importar': 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z',
    'yt': 'M10 15.5v-7l6 3.5-6 3.5zM21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8z',
    'mundo': 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-2.9a15.7 15.7 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8zM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4zM4.3 14a8.2 8.2 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4zm.8 2h2.9c.3 1.3.8 2.5 1.4 3.6A8 8 0 0 1 5.1 16zM8 8H5.1a8 8 0 0 1 4.3-3.6C8.8 5.5 8.3 6.7 8 8zm4 12c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.5-1.1 2.8-1.9 4zm2.3-6H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4zm.3 5.6c.6-1.1 1.1-2.3 1.4-3.6h2.9a8 8 0 0 1-4.3 3.6zm1.7-5.6a16.5 16.5 0 0 0 0-4h3.4a8.2 8.2 0 0 1 0 4z',
    'carpeta': 'M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8z',
    'juntos': 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4zm8 0c-.3 0-.7 0-1.1.1 1.3.9 2.1 2.2 2.1 3.9v3h7v-3c0-2.7-5.3-4-8-4z',
    'check': 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
}


def svg(nombre, clase=''):
    c = f' class="{clase}"' if clase else ''
    return f'<svg{c} viewBox="0 0 24 24" aria-hidden="true"><path d="{ICONOS[nombre]}"/></svg>'


TEXTOS = {
    'es': {
        'titulo': 'Liquid: música gratis, con letras palabra por palabra y sin anuncios',
        'desc': 'Reproductor de música gratis en el navegador: letras palabra por palabra, trae tus playlists de cualquier sitio, escucha con amigos por enlace y sin conexión. Sin anuncios y sin cuenta obligatoria.',
        'saltar': 'Saltar al contenido',
        'nav': ['Qué trae', 'Gratis', 'Privacidad', 'Abrir Liquid'],
        'kicker': 'Reproductor de música · gratis',
        'h1': 'Música que se <em>derrite</em>.',
        'lead': 'Liquid es un reproductor en el navegador con letras palabra por palabra, tus playlists de cualquier sitio y salas para escuchar con amigos. Sin anuncios, sin cuenta obligatoria y sin plan de pago.',
        'cta': 'Abrir Liquid',
        'cta2': 'Probar la demo',
        'sellos': ['Gratis, todo', 'Sin anuncios', 'Sin cuenta', 'Sin conexión', 'Se instala como app'],
        'demo_tit': 'Se derrite',
        'demo_art': 'Liquid · demo',
        'demo_play': 'Escuchar la demo',
        'demo_pausa': 'Parar la demo',
        'demo_nota': 'Música y letra hechas para esta demo, tocadas en tu navegador sin descargar nada. Así se ven las letras de tus canciones en Liquid.',
        'letra': ['Deja que la música se derrita', 'tráela de cualquier lugar', 'gratis, sin anuncios, toda tuya', 'y que suene aquí'],
        'trae_h': 'Trae tu música de <em>cualquier sitio</em>.',
        'trae_intro': 'No empiezas de cero: lo que ya escuchas en otras apps entra en Liquid en un minuto, y lo que no está, se busca solo.',
        'cartas': [
            ('importar', 'Tus playlists, importadas', 'Sube un CSV de Exportify, un M3U o pega una lista. Liquid encuentra cada canción y te enseña cuáles faltan.', ''),
            ('yt', 'Enlaces de YouTube', 'Pega un enlace y suena con el reproductor oficial de YouTube, con su letra. Si prefieres no ver anuncios, déjalo fuera con un ajuste.', ''),
            ('mundo', 'Millones de canciones abiertas', 'Si algo no está, Liquid lo busca entre artistas independientes, directos y sellos libres, elige la mejor versión y la toca.', ''),
            ('letra', 'Letras palabra por palabra', 'Cada palabra se enciende cuando se canta. Y en el ordenador, la letra flota en una ventanita siempre encima.', ''),
            ('juntos', 'Escuchad juntos', 'Abre un Jam y comparte el enlace: tus amigos entran sin cuenta, oyen lo mismo, chatean y reaccionan.', ''),
            ('carpeta', 'Tus archivos', 'Elige o suelta tu carpeta de música: suena con todo lo de Liquid, también sin conexión, y no se sube nada.', ''),
        ],
        'gratis_h': 'Gratis. <em>Todo.</em>',
        'gratis_intro': 'No hay versión «Plus». Todo lo que ves está incluido para todo el mundo, siempre.',
        'gratis': ['Salas para escuchar juntos', 'Amigos y «escuchando ahora»', 'Tu perfil y tus hitos', 'Descargas sin conexión', 'Ecualizador', 'Transiciones de DJ', 'Letra flotante', 'Tus archivos', 'Fondo líquido', 'Temas', 'Estadísticas', 'Atajos de teclado', 'Español, inglés y portugués'],
        'capturas_alt': ['Inicio de Liquid en un teléfono', 'Canción sonando en Liquid en un teléfono', 'Liquid en el ordenador'],
        'priv_h': 'Lo tuyo es <em>tuyo</em>.',
        'priv_intro': 'Liquid no vive de tus datos. No hay anuncios que pagar, así que no hay nada que vender.',
        'checks': [
            ('Sin anuncios y sin rastreo', 'Ni anuncios de Liquid ni píxeles de terceros. Tu historial no se usa para nada más que tus mixes.'),
            ('La cuenta es opcional', 'Sin cuenta, todo se guarda solo en tu navegador. Con cuenta, lo tuyo pasa a todos tus dispositivos.'),
            ('Sesión privada', 'Escucha sin que nada cuente para tus mixes ni se comparta con tus amigos.'),
            ('Tú decides qué ven los demás', 'Cada parte de tu perfil tiene su ajuste: nadie, tus amigos o todo el mundo. «Escuchando ahora» empieza apagado.'),
        ],
        'priv_docs': ['Privacidad completa', 'Qué se guarda en tu dispositivo'],
        'faq_h': 'Preguntas',
        'faq': [
            ('¿De verdad es gratis?', 'Sí. No hay plan de pago ni funciones bloqueadas. Liquid no muestra anuncios.'),
            ('¿Tengo que crear una cuenta?', 'No. Abre Liquid y ya suena. La cuenta solo sirve para tener lo tuyo en varios dispositivos y para añadir amigos.'),
            ('¿Qué música hay?', 'Una colección propia, millones de canciones abiertas de artistas independientes, los enlaces de YouTube que pegues y las playlists que importes.'),
            ('¿Funciona en mi teléfono?', 'Sí: Android, iPhone, Windows, Mac y Linux, desde el navegador. Se instala como una app y lo que descargues suena sin conexión.'),
            ('¿Hay que instalar algo para escuchar con amigos?', 'No. Comparte el enlace del Jam y tus amigos entran desde su navegador, sin cuenta.'),
        ],
        'final_h': '¿Le das al <em>play</em>?',
        'final_cta': 'Abrir Liquid',
        'final_cta2': 'Leer la review completa',
        'pie': 'Liquid · hecho con cariño, sin anuncios.',
        'pie_links': ['Abrir Liquid', 'Liquid Lab', 'Review completa', 'Privacidad'],
        'idioma': 'Idioma',
    },
    'en': {
        'titulo': 'Liquid: free music, word-by-word lyrics and no ads',
        'desc': 'A free music player in your browser: word-by-word lyrics, bring your playlists from anywhere, listen with friends through a link, and offline. No ads and no account required.',
        'saltar': 'Skip to content',
        'nav': ['Features', 'Free', 'Privacy', 'Open Liquid'],
        'kicker': 'Music player · free',
        'h1': 'Music that <em>melts</em>.',
        'lead': 'Liquid is a music player in your browser with word-by-word lyrics, your playlists from anywhere and rooms to listen with friends. No ads, no account required and no paid plan.',
        'cta': 'Open Liquid',
        'cta2': 'Try the demo',
        'sellos': ['Free, all of it', 'No ads', 'No account', 'Works offline', 'Installs like an app'],
        'demo_tit': 'Melt',
        'demo_art': 'Liquid · demo',
        'demo_play': 'Play the demo',
        'demo_pausa': 'Stop the demo',
        'demo_nota': 'Music and lyrics made for this demo, played in your browser without downloading anything. This is how your songs’ lyrics look in Liquid.',
        'letra': ['Let the music melt away', 'bring it in from anywhere', 'free, no ads, and all your own', 'now hear it playing here'],
        'trae_h': 'Bring your music from <em>anywhere</em>.',
        'trae_intro': 'You don’t start from zero: what you already listen to in other apps comes into Liquid in a minute, and whatever is missing gets found for you.',
        'cartas': [
            ('importar', 'Your playlists, imported', 'Upload an Exportify CSV or an M3U, or paste a list. Liquid finds every song and shows you which ones are missing.', ''),
            ('yt', 'YouTube links', 'Paste a link and it plays with YouTube’s official player, lyrics included. If you’d rather not see ads, leave YouTube out with one setting.', ''),
            ('mundo', 'Millions of open songs', 'If something isn’t there, Liquid searches independent artists, live recordings and free labels, picks the best version and plays it.', ''),
            ('letra', 'Word-by-word lyrics', 'Every word lights up as it’s sung. On a computer, the lyrics float in a small window that stays on top.', ''),
            ('juntos', 'Listen together', 'Start a Jam and share the link: your friends join without an account, hear the same thing, chat and react.', ''),
            ('carpeta', 'Your files', 'Pick or drop your music folder: it plays with everything Liquid has, offline too, and nothing gets uploaded.', ''),
        ],
        'gratis_h': 'Free. <em>All of it.</em>',
        'gratis_intro': 'There’s no “Plus”. Everything you see is included for everyone, always.',
        'gratis': ['Rooms to listen together', 'Friends and “listening now”', 'Your profile and milestones', 'Offline downloads', 'Equalizer', 'DJ transitions', 'Floating lyrics', 'Your own files', 'Liquid background', 'Themes', 'Stats', 'Keyboard shortcuts', 'English, Spanish and Portuguese'],
        'capturas_alt': ['Liquid’s home screen on a phone', 'A song playing in Liquid on a phone', 'Liquid on a computer'],
        'priv_h': 'Yours stays <em>yours</em>.',
        'priv_intro': 'Liquid doesn’t live off your data. There are no ads to pay for, so there’s nothing to sell.',
        'checks': [
            ('No ads, no tracking', 'No Liquid ads and no third-party pixels. Your history is only used for your mixes.'),
            ('The account is optional', 'Without an account, everything stays in your browser. With one, your stuff follows you to every device.'),
            ('Private session', 'Listen without anything counting toward your mixes or being shared with friends.'),
            ('You decide what others see', 'Each part of your profile has its own setting: nobody, friends or everyone. “Listening now” starts off.'),
        ],
        'priv_docs': ['Full privacy policy', 'What is stored on your device'],
        'faq_h': 'Questions',
        'faq': [
            ('Is it really free?', 'Yes. There’s no paid plan and nothing is locked. Liquid shows no ads.'),
            ('Do I need an account?', 'No. Open Liquid and it plays. An account is only for having your stuff on several devices and adding friends.'),
            ('What music is there?', 'Liquid’s own collection, millions of open songs from independent artists, the YouTube links you paste and the playlists you import.'),
            ('Does it work on my phone?', 'Yes: Android, iPhone, Windows, Mac and Linux, in the browser. It installs like an app, and what you download plays offline.'),
            ('Do my friends need to install anything to listen together?', 'No. Share the Jam link and your friends join from their browser, without an account.'),
        ],
        'final_h': 'Ready to hit <em>play</em>?',
        'final_cta': 'Open Liquid',
        'final_cta2': 'Read the full review (Spanish)',
        'pie': 'Liquid · made with care, no ads.',
        'pie_links': ['Open Liquid', 'Liquid Lab', 'Full review', 'Privacy'],
        'idioma': 'Language',
    },
    'pt': {
        'titulo': 'Liquid: música grátis, letras palavra por palavra e sem anúncios',
        'desc': 'Um player de música grátis no navegador: letras palavra por palavra, traga suas playlists de qualquer lugar, ouça com amigos por link e sem internet. Sem anúncios e sem conta obrigatória.',
        'saltar': 'Pular para o conteúdo',
        'nav': ['Recursos', 'Grátis', 'Privacidade', 'Abrir o Liquid'],
        'kicker': 'Player de música · grátis',
        'h1': 'Música que <em>derrete</em>.',
        'lead': 'O Liquid é um player no navegador com letras palavra por palavra, suas playlists de qualquer lugar e salas para ouvir com amigos. Sem anúncios, sem conta obrigatória e sem plano pago.',
        'cta': 'Abrir o Liquid',
        'cta2': 'Ouvir a demo',
        'sellos': ['Grátis, tudo', 'Sem anúncios', 'Sem conta', 'Sem internet', 'Instala como app'],
        'demo_tit': 'Derrete',
        'demo_art': 'Liquid · demo',
        'demo_play': 'Ouvir a demo',
        'demo_pausa': 'Parar a demo',
        'demo_nota': 'Música e letra feitas para esta demo, tocadas no seu navegador sem baixar nada. É assim que as letras das suas músicas aparecem no Liquid.',
        'letra': ['Deixa a música derreter', 'traz de qualquer lugar', 'grátis, sem anúncios, toda sua', 'e ouve tocar aqui'],
        'trae_h': 'Traga sua música de <em>qualquer lugar</em>.',
        'trae_intro': 'Você não começa do zero: o que já ouve em outros apps entra no Liquid em um minuto, e o que não estiver lá é encontrado sozinho.',
        'cartas': [
            ('importar', 'Suas playlists, importadas', 'Envie um CSV do Exportify ou um M3U, ou cole uma lista. O Liquid encontra cada música e mostra quais faltam.', ''),
            ('yt', 'Links do YouTube', 'Cole um link e ele toca com o player oficial do YouTube, com letra. Se preferir não ver anúncios, deixe o YouTube de fora com um ajuste.', ''),
            ('mundo', 'Milhões de músicas abertas', 'Se algo não estiver lá, o Liquid procura entre artistas independentes, ao vivo e selos livres, escolhe a melhor versão e toca.', ''),
            ('letra', 'Letras palavra por palavra', 'Cada palavra acende quando é cantada. No computador, a letra flutua numa janelinha sempre por cima.', ''),
            ('juntos', 'Ouçam juntos', 'Abra um Jam e compartilhe o link: seus amigos entram sem conta, ouvem o mesmo, conversam e reagem.', ''),
            ('carpeta', 'Seus arquivos', 'Escolha ou solte sua pasta de música: ela toca com tudo do Liquid, também sem internet, e nada é enviado.', ''),
        ],
        'gratis_h': 'Grátis. <em>Tudo.</em>',
        'gratis_intro': 'Não existe versão “Plus”. Tudo o que você vê está incluído para todo mundo, sempre.',
        'gratis': ['Salas para ouvir juntos', 'Amigos e “ouvindo agora”', 'Seu perfil e conquistas', 'Downloads sem internet', 'Equalizador', 'Transições de DJ', 'Letra flutuante', 'Seus arquivos', 'Fundo líquido', 'Temas', 'Estatísticas', 'Atalhos de teclado', 'Português, inglês e espanhol'],
        'capturas_alt': ['Início do Liquid num celular', 'Música tocando no Liquid num celular', 'Liquid no computador'],
        'priv_h': 'O que é seu é <em>seu</em>.',
        'priv_intro': 'O Liquid não vive dos seus dados. Não há anúncios para pagar as contas, então não há nada para vender.',
        'checks': [
            ('Sem anúncios e sem rastreamento', 'Nem anúncios do Liquid nem pixels de terceiros. Seu histórico só serve para os seus mixes.'),
            ('A conta é opcional', 'Sem conta, tudo fica salvo só no seu navegador. Com conta, o que é seu vai para todos os seus dispositivos.'),
            ('Sessão privada', 'Ouça sem que nada conte para os seus mixes nem seja compartilhado com amigos.'),
            ('Você decide o que os outros veem', 'Cada parte do seu perfil tem seu ajuste: ninguém, amigos ou todo mundo. “Ouvindo agora” começa desligado.'),
        ],
        'priv_docs': ['Privacidade completa', 'O que fica salvo no seu dispositivo'],
        'faq_h': 'Perguntas',
        'faq': [
            ('É grátis mesmo?', 'Sim. Não existe plano pago nem recursos bloqueados. O Liquid não mostra anúncios.'),
            ('Preciso criar uma conta?', 'Não. Abra o Liquid e já toca. A conta só serve para ter suas coisas em vários dispositivos e adicionar amigos.'),
            ('Que músicas tem?', 'Uma coleção própria, milhões de músicas abertas de artistas independentes, os links do YouTube que você colar e as playlists que importar.'),
            ('Funciona no meu celular?', 'Sim: Android, iPhone, Windows, Mac e Linux, pelo navegador. Instala como app, e o que você baixar toca sem internet.'),
            ('Meus amigos precisam instalar algo para ouvir junto?', 'Não. Compartilhe o link do Jam e seus amigos entram pelo navegador, sem conta.'),
        ],
        'final_h': 'Bora dar <em>play</em>?',
        'final_cta': 'Abrir o Liquid',
        'final_cta2': 'Ler a review completa (em espanhol)',
        'pie': 'Liquid · feito com carinho, sem anúncios.',
        'pie_links': ['Abrir o Liquid', 'Liquid Lab', 'Review completa', 'Privacidade'],
        'idioma': 'Idioma',
    },
}


def e(s):
    return html.escape(s, quote=True)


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
    cartas = '\n'.join(
        f'''        <article class="carta{' pronto' if extra else ''}">
          <div class="ico">{svg(ico)}</div>
          <h3>{e(t)}{f' <span class="etiqueta">{e(extra)}</span>' if extra else ''}</h3>
          <p>{e(p)}</p>
        </article>''' for ico, t, p, extra in T['cartas'])
    checks = '\n'.join(f'          <li>{svg("check")}<div><b>{e(t)}</b><span>{e(p)}</span></div></li>' for t, p in T['checks'])
    faq = '\n'.join(f'        <details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in T['faq'])
    gratis = ''.join(f'<li>{e(x)}</li>' for x in T['gratis'])
    sellos = ''.join(f'<li>{e(x)}</li>' for x in T['sellos'])
    alt = T['capturas_alt']
    ld = json.dumps({
        '@context': 'https://schema.org', '@type': 'WebApplication', 'name': 'Liquid', 'url': BASE,
        'description': T['desc'], 'applicationCategory': 'MultimediaApplication',
        'operatingSystem': 'Web, Android, iOS, Windows, macOS, Linux', 'inLanguage': lang,
        'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'},
        'image': BASE + 'og-image.jpg',
    }, ensure_ascii=False)
    faq_ld = json.dumps({
        '@context': 'https://schema.org', '@type': 'FAQPage', 'inLanguage': lang,
        'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in T['faq']],
    }, ensure_ascii=False)
    letra = json.dumps(T['letra'], ensure_ascii=False).replace('</', '<\\/')
    return f'''<!DOCTYPE html>
<html lang="{lang}">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{e(T['titulo'])}</title>
  <meta name="description" content="{e(T['desc'])}">
  <meta name="theme-color" content="#0b0912">
  <meta name="color-scheme" content="dark">
  <link rel="canonical" href="{url}">
{alternos}
  <link rel="alternate" hreflang="x-default" href="{BASE}{RUTA['en']}">
  <link rel="icon" type="image/png" href="{raiz}favicon.png">
  <link rel="apple-touch-icon" href="{raiz}apple-touch-icon.png">
  <link rel="stylesheet" href="{hola}hola.css">
  <meta property="og:site_name" content="Liquid">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{e(T['titulo'])}">
  <meta property="og:description" content="{e(T['desc'])}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{BASE}og-image.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:locale" content="{LOCALE[lang]}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">{ld}</script>
  <script type="application/ld+json">{faq_ld}</script>
  <script src="{hola}hola.js" defer></script>
</head>
<body>
  <a class="skip" href="#contenido">{e(T['saltar'])}</a>
  <div class="liquido" aria-hidden="true"><i></i><i></i><i></i></div>
  <header class="top">
    <div class="wrap">
      <a class="marca" href="{raiz}{RUTA[lang]}"><img src="{raiz}icon-192.png" alt="" width="32" height="32"> Liquid</a>
      <nav aria-label="Liquid">
        <a class="opt" href="#trae">{e(nav[0])}</a>
        <a class="opt" href="#gratis">{e(nav[1])}</a>
        <a class="opt" href="#privacidad">{e(nav[2])}</a>
        <span class="idiomas" role="group" aria-label="{e(T['idioma'])}">{idiomas}</span>
      </nav>
    </div>
  </header>

  <main id="contenido">
    <section class="heroe" aria-labelledby="h1">
      <div class="wrap">
        <div>
          <span class="kicker">{e(T['kicker'])}</span>
          <h1 id="h1">{T['h1']}</h1>
          <p class="lead">{e(T['lead'])}</p>
          <div class="ctas">
            <a class="btn btn-chrome" href="{raiz}">{svg('play')} {e(T['cta'])}</a>
            <a class="btn" href="#demo">{e(T['cta2'])}</a>
          </div>
          <ul class="sellos">{sellos}</ul>
        </div>
        <div class="demo" id="demo" role="region" aria-label="{e(T['demo_tit'])} · {e(T['demo_art'])}">
          <div class="demo-cab">
            <div class="demo-portada" aria-hidden="true"></div>
            <div><div class="demo-tit">{e(T['demo_tit'])}</div><div class="demo-art">{e(T['demo_art'])}</div></div>
            <button type="button" class="demo-play" aria-label="{e(T['demo_play'])}" data-pausa="{e(T['demo_pausa'])}">{svg('play', 'i-play')}{svg('pausa', 'i-pausa')}</button>
          </div>
          <div class="letra" aria-live="off">{''.join(f'<div class="verso">{e(v)}</div>' for v in T['letra'])}</div>
          <div class="demo-barra" aria-hidden="true"><i></i></div>
          <p class="demo-nota">{e(T['demo_nota'])}</p>
          <script type="application/json" id="letra-datos">{letra}</script>
        </div>
      </div>
    </section>

    <section id="trae" aria-labelledby="h-trae">
      <div class="wrap">
        <h2 id="h-trae">{T['trae_h']}</h2>
        <p class="intro">{e(T['trae_intro'])}</p>
        <div class="rejilla">
{cartas}
        </div>
      </div>
    </section>

    <section id="gratis" class="gratis" aria-labelledby="h-gratis">
      <div class="wrap">
        <h2 id="h-gratis">{T['gratis_h']}</h2>
        <p class="intro">{e(T['gratis_intro'])}</p>
        <ul class="lista-gratis">{gratis}</ul>
      </div>
    </section>

    <section aria-label="Liquid">
      <div class="wrap capturas">
        <img src="{raiz}screenshots/movil-inicio.jpg" alt="{e(alt[0])}" width="780" height="1688" loading="lazy" decoding="async">
        <img src="{raiz}screenshots/movil-sonando.jpg" alt="{e(alt[1])}" width="780" height="1688" loading="lazy" decoding="async">
        <img src="{raiz}screenshots/escritorio.jpg" alt="{e(alt[2])}" width="1440" height="900" loading="lazy" decoding="async">
      </div>
    </section>

    <section id="privacidad" aria-labelledby="h-priv">
      <div class="wrap privada">
        <div>
          <h2 id="h-priv">{T['priv_h']}</h2>
          <p class="intro">{e(T['priv_intro'])}</p>
          <p><a href="https://github.com/LukOffMon/LiquidBrush/blob/main/docs/PRIVACY.md">{e(T['priv_docs'][0])}</a> · <a href="https://github.com/LukOffMon/LiquidBrush/blob/main/docs/STORAGE.md">{e(T['priv_docs'][1])}</a></p>
        </div>
        <ul class="checks">
{checks}
        </ul>
      </div>
    </section>

    <section id="preguntas" aria-labelledby="h-faq">
      <div class="wrap">
        <h2 id="h-faq">{e(T['faq_h'])}</h2>
{faq}
      </div>
    </section>

    <section class="final" aria-labelledby="h-final">
      <div class="wrap">
        <h2 id="h-final">{T['final_h']}</h2>
        <div class="ctas">
          <a class="btn btn-chrome" href="{raiz}">{svg('play')} {e(T['final_cta'])}</a>
          <a class="btn" href="{raiz}review.html">{e(T['final_cta2'])}</a>
        </div>
      </div>
    </section>
  </main>

  <footer>
    <div class="wrap">
      <span>{e(T['pie'])}</span>
      <nav aria-label="Liquid">
        <a href="{raiz}">{e(T['pie_links'][0])}</a>
        <a href="{raiz}lab.html">{e(T['pie_links'][1])}</a>
        <a href="{raiz}review.html">{e(T['pie_links'][2])}</a>
        <a href="https://github.com/LukOffMon/LiquidBrush/blob/main/docs/PRIVACY.md">{e(T['pie_links'][3])}</a>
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
