/* =========================================================
   Liquid — service worker (modo offline)
   - La app (HTML, CSS, JS, logo) se guarda para abrir sin conexión.
   - La lista de canciones se sirve desde la red y, sin conexión,
     desde la última copia guardada.
   - Los MP3 descargados desde la app viven en AUDIO_CACHE y se
     reproducen desde ahí (con soporte de rangos para poder adelantar).
   ========================================================= */
const VERSION = 'v143';
const SHELL_CACHE = `liquidbrush-shell-${VERSION}`;
const DATA_CACHE = 'liquidbrush-data';
const AUDIO_CACHE = 'liquidbrush-audio';

const SHELL = [
  './',
  'index.html',
  'lab.html',
  'styles.min.css?v=144',
  'app.min.js?v=147',
  'favicon.png',
  'logo.png',
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png'
];

// Listas de canciones (~2 MB): se guardan aparte y sin bloquear. Antes iban en SHELL y, si una sola
// fallaba (red lenta, bucket caído), cache.addAll rechazaba entera y la actualización no se instalaba.
// Con plazo: una que se queda colgada tampoco puede frenar la instalación (se pedirá al usarla).
const DATA_FILES = [
  'tracks.json',
  'musica/pepper.json',
  'musica/salt.json',
  'musica/brush3.json',
  'musica/db4.json',
  'musica/db5.json',
  'musica/db6.json',
  'catalog.json',
  'comunidad.json',
  'saltos.json',
  // v124: Tu Año Líquido, para verlo también sin conexión
  'ano.min.js',
  'ano.min.css',
  'extras.min.js',
  // v141: Materia y el análisis de las canciones
  'partitura.min.js',
  'materia.min.js',
  // v107: idiomas
  'i18n/en.json',
  'i18n/pt.json'
];

// v89: se piden saltándose la caché HTTP del navegador (GitHub Pages la deja 10 min). Antes podía
// guardarse un index.html viejo que pedía un app.js?v= que ya no estaba guardado: sin conexión, la app
// se quedaba en blanco
const fresh = (file) => new Request(file, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL.map(fresh))
        .then(() => Promise.allSettled(DATA_FILES.map((file) => cache.add(new Request(file, { cache: 'reload', signal: AbortSignal.timeout?.(60000) }))))))
  );
  // No se activa sola: la app avisa «Hay una versión nueva» y la aplica al pulsar Actualizar
});

// v80: lista en memoria de los MP3 descargados. Así, una canción que NO está descargada no pasa por el
// service worker: el navegador la pide directamente (antes cada trozo del audio daba un rodeo por aquí,
// y en móviles con poca memoria eso hacía que la música se trabara o se cortara)
let audioKeys = null;
let audioKeysLoading = null;
// v89: si llega un aviso mientras se lee la lista, se vuelve a leer al acabar. Antes ese aviso se perdía:
// al descargar una playlist (muchos avisos seguidos) las últimas canciones no entraban en la lista y,
// sin conexión, el service worker las mandaba a la red y no sonaban
let audioKeysStale = false;
function loadAudioKeys() {
  if (audioKeysLoading) {
    audioKeysStale = true;
    return audioKeysLoading;
  }
  audioKeysStale = false;
  audioKeysLoading = caches.open(AUDIO_CACHE)
    .then((cache) => cache.keys())
    .then((keys) => { audioKeys = new Set(keys.map((key) => key.url)); })
    .catch(() => { audioKeys = null; })
    .finally(() => { audioKeysLoading = null; })
    .then(() => (audioKeysStale ? loadAudioKeys() : undefined));
  return audioKeysLoading;
}
loadAudioKeys();

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'AUDIO_CHANGED') {
    // La canción recién guardada (o quitada) cuenta al momento, sin esperar a releer la lista
    const { url, removed } = event.data;
    if (audioKeys && typeof url === 'string') {
      if (removed) audioKeys.delete(url);
      else audioKeys.add(url);
    }
    if (removed && audioBlob.url === url) audioBlob = { url: null, blob: null };
    event.waitUntil(loadAudioKeys());
  }
  // Los primeros segundos de las canciones que seguramente vas a poner
  if (event.data?.type === 'CALENTAR' && Array.isArray(event.data.canciones)) {
    event.waitUntil(Promise.allSettled(event.data.canciones.slice(0, 4).map(([url, salto]) => inicioDe(url, salto))));
  }
  if (event.data?.type === 'GET_VERSION') event.source?.postMessage({ type: 'VERSION', version: VERSION });
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('liquidbrush-shell-') && key !== SHELL_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// Una respuesta que llegó tras una redirección no se puede entregar a una navegación (Chrome/Android da
// error y la app no abre): se copia limpia
async function cleanResponse(response) {
  if (!response?.redirected) return response;
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers: response.headers });
}

// v89: cuánto se espera a la red antes de abrir con lo guardado. Con «poca cobertura» (hay señal pero no
// datos) la red no falla: se queda colgada un minuto o más, y la app tardaba una eternidad en abrir
const NAV_TIMEOUT_MS = 3500;
const DATA_TIMEOUT_MS = 6000;
const isDataFile = (url) => /\.json$/i.test(url.pathname);

// Las páginas se guardan sin la parte «?...»: un enlace compartido (?cancion=...) ya no deja su propia
// copia vieja de la página, que después se abría sin conexión con un app.js que ya no existía
function navKey(request) {
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  return url.href;
}

async function fromCache(request, cache) {
  const navigate = request.mode === 'navigate';
  const cached = navigate
    ? await cache.match(navKey(request)) || await cache.match(request, { ignoreSearch: true })
    : await cache.match(request);
  if (cached) return cached;
  if (navigate) {
    const shell = await caches.match('index.html', { ignoreSearch: true }) || await caches.match('./');
    if (shell) return shell;
  }
  // Otra versión del mismo archivo (app.js?v=...) es mejor que nada
  return caches.match(request, { ignoreSearch: true });
}

// Red primero; si falla, tarda demasiado o no hay conexión, la copia guardada
async function networkFirst(request, cacheName, bypassHttpCache = false) {
  const cache = await caches.open(cacheName);
  const navigate = request.mode === 'navigate';
  // Los archivos de la app se piden siempre frescos (GitHub Pages los deja 10 min en caché)
  const network = fetch(bypassHttpCache ? new Request(request.url, { cache: 'no-cache', credentials: 'same-origin' }) : request)
    .then((response) => {
      if (response.ok) cache.put(navigate ? navKey(request) : request, response.clone()).catch(() => {});
      return response;
    });
  network.catch(() => {});
  const clean = (response) => (navigate ? cleanResponse(response) : response);
  // Sin conexión: directo a lo guardado, sin esperar a que la red falle
  if (self.navigator.onLine === false) {
    const cached = await fromCache(request, cache);
    if (cached) return clean(cached);
    return network;
  }
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(resolve, isDataFile(new URL(request.url)) ? DATA_TIMEOUT_MS : NAV_TIMEOUT_MS); })
    .then(() => fromCache(request, cache));
  try {
    // Lo primero que llegue: la red, o la copia guardada si la red se hace esperar
    const winner = await Promise.race([network, slow.then((cached) => cached || network)]);
    return clean(winner);
  } catch (error) {
    const cached = await fromCache(request, cache);
    if (cached) return clean(cached);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const SCOPE_PATH = new URL('./', self.location.href).pathname;
const DATA_PATHS = new Set(DATA_FILES.map((file) => new URL(file, self.location.href).pathname));
function isShell(url, request) {
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE_PATH)) return false;
  const path = url.pathname.slice(SCOPE_PATH.length);
  if (request.mode === 'navigate') return path === '' || path === 'index.html' || path === 'lab.html';
  // v120: con los .min, que son los que carga la página desde la v98. Sin ellos, tras publicar se juntaban la
  // página guardada (vieja) y el código de la red (nuevo), y la app no arrancaba
  return /^(app|styles)(\.min)?\.(js|css)$/.test(path) && url.searchParams.has('v');
}

async function shellFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = request.mode === 'navigate' ? await cache.match(navKey(request)) : await cache.match(request);
  if (cached) return request.mode === 'navigate' ? cleanResponse(cached) : cached;
  return networkFirst(request, SHELL_CACHE, true);
}

async function dataFirst(event, request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (!cached) return networkFirst(request, SHELL_CACHE, true);
  // Sin conexión no se intenta nada
  if (self.navigator.onLine !== false) {
    event.waitUntil(fetch(new Request(request.url, { cache: 'no-cache', credentials: 'same-origin' }))
      .then((response) => (response.ok ? cache.put(request.url, response) : undefined))
      .catch(() => {}));
  }
  return cached;
}

// La caché de portadas, fondos y fuentes no crece sin fin: se quitan las más antiguas
const DATA_CACHE_LIMIT = 600;
let trimming = null;
function trimCache(cache) {
  if (trimming) return trimming;
  trimming = cache.keys()
    .then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - DATA_CACHE_LIMIT)).map((key) => cache.delete(key))))
    .catch(() => {})
    .finally(() => { trimming = null; });
  return trimming;
}

// Copia guardada al instante y se actualiza en segundo plano
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const refresh = fetch(request)
    .then((response) => {
      if (response.ok || response.type === 'opaque') {
        cache.put(request, response.clone()).then(() => { if (!cached) trimCache(cache); });
      }
      return response;
    })
    .catch(() => cached);
  return cached || refresh;
}

// v90: el archivo de la canción que suena se lee del almacenamiento UNA vez y se reutiliza. Antes cada
// trozo que pedía el reproductor (iPhone pide muchos) volvía a leer el MP3 entero (8–10 MB) a memoria:
// sin conexión la canción tardaba muchísimo en cargar y el navegador acababa cerrando la página
let audioBlob = { url: null, blob: null };
function blobFor(url, cached) {
  if (audioBlob.url !== url) {
    const blob = cached.blob();
    audioBlob = { url, blob };
    blob.catch(() => { if (audioBlob.blob === blob) audioBlob = { url: null, blob: null }; });
  }
  return audioBlob.blob;
}

const ASSET_REFRESH_MS = 7 * 86400000;
async function cacheFirstAsset(event, request) {
  const cache = await caches.open(DATA_CACHE);
  const cached = await cache.match(request);
  if (!cached) {
    // v128: la misma imagen guardada en JPG por una versión anterior vale igual (y sin conexión es la única)
    const vieja = /\.webp$/.test(request.url) && await cache.match(request.url.replace(/\.webp$/, '.jpg'));
    return vieja || staleWhileRevalidate(request, DATA_CACHE);
  }
  // Una copia opaca (CSS de Google Fonts) no deja leer su fecha: se queda la guardada
  const savedAt = cached.type === 'opaque' ? Date.now() : Date.parse(cached.headers.get('date') || '') || 0;
  if (Date.now() - savedAt > ASSET_REFRESH_MS && self.navigator.onLine !== false) {
    event.waitUntil(fetch(request)
      .then((response) => (response.ok || response.type === 'opaque' ? cache.put(request, response) : undefined))
      .catch(() => {}));
  }
  return cached;
}

// El reproductor pide el audio por trozos (Range); se recortan del archivo guardado
async function serveAudio(request, cached) {
  const range = request.headers.get('range');
  // Copia opaca (servidor sin CORS): no se puede recortar, se entrega entera
  if (!range || cached.type === 'opaque') return cached;
  const blob = await blobFor(request.url, cached);
  const size = blob.size;
  const match = /bytes=(\d*)-(\d*)/.exec(range);
  let start = 0;
  let end = size - 1;
  if (match) {
    if (match[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(Number(match[2]), size - 1);
    } else if (match[2]) {
      start = Math.max(0, size - Number(match[2]));
    }
  }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': cached.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes'
    }
  });
}

/* v122: empezar antes. Casi todos los MP3 llevan dentro su portada (medio mega de media) ANTES del sonido y el
   navegador tenía que bajarla entera para tocar la primera nota. La app pide «canción.mp3?lq=N» (N = lo que ocupa, de
   saltos.json) y aquí se le entrega el archivo como si empezara en el sonido. Va en trozos cortos, para no depender de
   que el service worker siga despierto toda la canción. Los primeros segundos se pueden preparar antes («CALENTAR»):
   al tocar esa canción suena casi al instante. Sin service worker, el servidor ignora «?lq=» y suena como siempre. */
const KB = 1024;
// Chrome suena con unos 60 KB; Edge en Windows (usa el decodificador del sistema) no empieza hasta tener unos 2,5 MB:
// a él se le piden varios trozos a la vez, que llegan antes que uno solo
const INICIO = /Windows.*Edg\//.test(navigator.userAgent) ? [128 * KB, 900 * KB, 900 * KB, 900 * KB] : [128 * KB, 384 * KB];
const TROZO_BYTES = 1536 * KB;
const inicios = new Map();
// El archivo cambió desde que se midió (p. ej. se le quitó la portada): se entrega entero
const sinSalto = new Set();

async function pedirTrozo(url, desde, hasta) {
  const r = await fetch(url, { headers: { Range: `bytes=${desde}-${hasta}` }, mode: 'cors' });
  const m = /bytes (\d+)-(\d+)\/(\d+)/.exec(r.headers.get('content-range') || '');
  if (r.status !== 206 || !m) throw Object.assign(new Error('sin trozos'), { respuesta: r });
  return { r, fin: Number(m[2]), total: Number(m[3]) };
}

// Pide a la vez los primeros trozos contando desde «base»
function pedirInicio(url, base) {
  let a = 0;
  return INICIO.map((largo) => {
    const desde = a;
    a += largo;
    const llega = pedirTrozo(url, base + desde, base + desde + largo - 1)
      .then(async (t) => ({ datos: new Uint8Array(await t.r.arrayBuffer()), total: t.total - base }));
    llega.catch(() => {});
    return { desde, hasta: a - 1, llega };
  });
}

function inicioDe(url, salto) {
  const guardado = inicios.get(url);
  if (guardado) { inicios.delete(url); inicios.set(url, guardado); return guardado; }
  const tarea = (async () => {
    let base = sinSalto.has(url) ? 0 : salto;
    let trozos = pedirInicio(url, base);
    let primero = await trozos[0].llega;
    // Un MP3 empieza con once bits a uno; si no, el salto ya no vale
    if (base && !(primero.datos[0] === 0xff && (primero.datos[1] & 0xe0) === 0xe0)) {
      sinSalto.add(url);
      base = 0;
      trozos = pedirInicio(url, 0);
      primero = await trozos[0].llega;
    }
    return { trozos, base, total: primero.total };
  })();
  inicios.set(url, tarea);
  tarea.catch(() => inicios.delete(url));
  if (inicios.size > 6) inicios.delete(inicios.keys().next().value);
  return tarea;
}

async function servirSinPortada(request, url, salto) {
  // Sin «Range» (una descarga, un análisis) va el archivo tal cual
  const rango = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!rango) return fetch(url, { mode: 'cors' });
  const desde = Number(rango[1]);
  const pedido = rango[2] ? Number(rango[2]) : Infinity;
  const responder = (cuerpo, hasta, total) => new Response(cuerpo, { status: 206, headers: {
    'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': String(hasta - desde + 1), 'Content-Range': `bytes ${desde}-${hasta}/${total}`
  } });
  try {
    // Todo sale del mismo punto de partida: el que se comprobó con el primer trozo
    const { trozos, base, total } = await inicioDe(url, salto);
    if (desde >= total) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    const listo = trozos.find((t) => desde >= t.desde && desde <= t.hasta);
    const parte = listo && await listo.llega.catch(() => null);
    if (parte) {
      const hasta = Math.min(pedido, listo.desde + parte.datos.length - 1);
      return responder(parte.datos.slice(desde - listo.desde, hasta - listo.desde + 1), hasta, total);
    }
    const t = await pedirTrozo(url, base + desde, base + Math.min(pedido, desde + TROZO_BYTES - 1, total - 1));
    return responder(t.r.body, t.fin - base, total);
  } catch (error) {
    if (error.respuesta) return error.respuesta;
    throw error;
  }
}

// Las canciones de tu laptop llevan el pase (?k=…), que cambia: se guardan y se buscan sin él (cacheKey en app.js)
const esLaptop = (url) => url.origin !== self.location.origin && url.pathname.startsWith('/musica/') && url.searchParams.has('k');
const claveAudio = (url) => (esLaptop(url) ? url.origin + url.pathname : url.href);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // v109: tus archivos viven solo en este dispositivo (la app los toca como blob:). Si algo pide su dirección,
  // se entrega la copia guardada; nunca se pregunta a la red (no existen ahí)
  if (url.origin === self.location.origin && url.pathname.startsWith(`${new URL('./', self.location.href).pathname}mis-archivos/`)) {
    event.respondWith(caches.open('liquidbrush-archivos')
      .then((cache) => cache.match(request.url))
      .then((res) => res || new Response('', { status: 404 })));
    return;
  }

  // Emisoras en directo y streams de Liquid ATK (audio de otros sitios que no es un MP3): no pasan por aquí.
  // Nunca se descargan, y un directo sin fin no debe depender de que el service worker siga despierto
  const isMp3 = /\.mp3$/i.test(url.pathname);
  const ownAudio = url.origin === self.location.origin || /\.r2\.dev$/i.test(url.hostname) || esLaptop(url);
  if (request.destination === 'audio' && !isMp3 && !ownAudio) return;

  const salto = Number(url.searchParams.get('lq'));
  if (salto > 0 && isMp3 && /\.r2\.dev$/i.test(url.hostname)) {
    url.searchParams.delete('lq');
    event.respondWith(servirSinPortada(request, url.href, salto));
    return;
  }

  if (request.destination === 'audio' || isMp3) {
    // No está descargada: directa a la red, sin rodeo
    if (audioKeys && !audioKeys.has(claveAudio(url))) return;
    // v82: iOS apaga el service worker a menudo y al despertar no recuerda qué está descargado. Antes, en
    // ese rato, TODO el audio pasaba por aquí a trozos (Safari se atascaba o se quedaba en silencio).
    // Con conexión va directo a la red; sin conexión se busca la copia guardada.
    if (!audioKeys) {
      loadAudioKeys();
      if (self.navigator.onLine !== false) return;
    }
    event.respondWith(
      caches.open(AUDIO_CACHE)
        .then((cache) => cache.match(claveAudio(url)))
        .then((cached) => (cached ? serveAudio(request, cached) : fetch(request)))
    );
    return;
  }

  // Portadas, fondos, iconos y tipografías no cambian: se sirven de la caché al instante.
  // v90: y ya no se vuelven a pedir en cada apertura (eran 100+ peticiones con datos móviles); se renuevan
  // como mucho una vez por semana
  if ((url.origin === self.location.origin && /\/covers\/|\.(png|jpg|webp|svg)$/.test(url.pathname))
    || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirstAsset(event, request));
    return;
  }

  // v90: la app (página y app.js/styles.css con su ?v=) se abre al instante desde lo guardado. Antes se
  // esperaba a la red para cada archivo (hasta 3,5 s cada uno): con datos móviles abrir tardaba muchísimo.
  // Las versiones nuevas llegan igual: sw.js se pide siempre a la red y avisa «Hay una versión nueva»
  if (isShell(url, request)) {
    event.respondWith(shellFirst(request));
    return;
  }

  // v90: las listas de canciones, al instante desde lo guardado; se renuevan por detrás para la próxima vez
  if (url.origin === self.location.origin && DATA_PATHS.has(url.pathname)) {
    event.respondWith(dataFirst(event, request));
    return;
  }

  // v134: la app pregunta qué versión hay publicada (sw.js?t=…, ./?t=…): siempre a la red y sin guardarla
  if (url.origin === self.location.origin && request.cache === 'no-store' && /\/(sw\.js|index\.html|)$/.test(url.pathname)) return;

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(request, SHELL_CACHE, true));
    return;
  }

  if (request.destination === 'image') {
    event.respondWith(staleWhileRevalidate(request, DATA_CACHE));
  }
});
