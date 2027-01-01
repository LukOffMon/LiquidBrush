/* global document */
// Abre la app de verdad (con un servidor local: SITIO=http://127.0.0.1:4173/) con un catálogo de demostración: canciones inventadas, portadas propias (portadas/)
// y la música del video. Lo usan capturas.mjs y video.mjs; nada de esto se publica dentro de Liquid.
import fs from 'node:fs';
const aqui = (r) => new URL(r, import.meta.url);
export const SITIO = process.env.SITIO || 'http://127.0.0.1:4173/';
const CANCIONES = [
  ['Se derrite', 'Nube Magenta', 10], ['Mercurio', 'Vera Tejado', 5], ['Lluvia cromada', 'Los Domos', 3], ['Marea de lunes', 'Kilo Farola', 12], ['Fósforo', 'Ana Tranvía', 1], ['Ámbar', 'Domingo Eléctrico', 2],
  ['Satélite de sal', 'Nube Magenta', 13], ['Eco de vidrio', 'Tercer Balcón', 4], ['Rosa neón', 'Vera Tejado', 8], ['Musgo', 'Los Domos', 15], ['Placa solar', 'Kilo Farola', 9], ['Medianoche blanda', 'Ana Tranvía', 16],
  ['Grana', 'Tercer Balcón', 7], ['Pulso lento', 'Domingo Eléctrico', 14], ['Clorofila', 'Marta Oleaje', 6], ['Plomo y miel', 'Marta Oleaje', 11],
];
const LISTAS = [['metal-blando', 'Metal blando', 'Sintetizadores que gotean.', 10, 0], ['noche-de-cromo', 'Noche de cromo', 'Para manejar sin prisa.', 5, 3], ['agua-tibia', 'Agua tibia', 'Domingo por la mañana.', 6, 6], ['cobre', 'Cobre', 'Guitarras y calor.', 2, 9], ['azul-profundo', 'Azul profundo', 'Bajos hondos.', 3, 12], ['ultravioleta', 'Ultravioleta', 'Luces apagadas.', 16, 2], ['grana', 'Grana', 'Todo a tope.', 7, 5], ['cuarzo', 'Cuarzo', 'Casi en silencio.', 13, 8]];
const ID = (i) => `demo-${i + 1}`;
const LETRAS = { es: ['Deja que la música se derrita', 'que gotee por la pared', 'tráela de cualquier lugar', 'y ponla a sonar aquí', 'Sin anuncios en la puerta', 'sin permiso que pedir', 'la noche se vuelve de cromo', 'y no se quiere ir', 'Sube el volumen del agua', 'que nos oigan al pasar', 'todo lo que era de metal', 'aprende a respirar'],
en: ['Let the music melt away', 'let it drip along the wall', 'bring it in from anywhere', 'and play it down the hall', 'No more ads across the doorway', 'no permission to be asked', 'all the night is turning chrome now', 'and it wants to make it last', 'Turn the volume of the water', 'let them hear us passing by', 'everything that once was metal', 'learns to breathe and learns to fly'],
pt: ['Deixa a música derreter', 'deixa escorrer pela parede', 'traz de qualquer lugar', 'e põe pra tocar aqui', 'Sem anúncios nesta porta', 'sem licença pra pedir', 'a noite vai virando cromo', 'e não quer mais partir', 'Sobe o volume da água', 'que nos ouçam ao passar', 'tudo o que era de metal', 'aprende a respirar'] };
const lrc = (LETRA) => { // un verso cada compás (2 s), desde el 0:02
  const s = []; for (let k = 0; k < 104; k++) { const t = 2 + k * 2; s.push(`[${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}.00] ${LETRA[k % LETRA.length]}`); } return s.join('\n');
};
const libre = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, content-type', 'access-control-allow-methods': '*' };

export async function abrir(navegador, { vp, ajustes = {}, sesion = false, ruta = '', listo = '.home-card', idioma = 'es', antes = null }) { // antes(p): rutas propias de una toma, que mandan sobre las de aquí
  const LETRA = LETRAS[idioma];
  const c = await navegador.newContext({ locale: { es: 'es-MX', en: 'en-US', pt: 'pt-BR' }[idioma], timezoneId: 'America/Mexico_City', serviceWorkers: 'block', ...vp });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERROR EN LA APP', e.message));
  const filas = CANCIONES.map(([title, artist], i) => ({ id: ID(i), title, artist, album: '', duration: ['3:34', '2:58', '4:06', '3:21'][i % 4], src: `demo/${i + 1}.mp3` }));
  const todos = filas.map((f) => `pepper:${f.id}`);
  const generos = ['Synth pop', 'Dream pop y shoegaze', 'Electrónica', 'Indie'];
  await p.route(/^https?:\/\/(?!127\.0\.0\.1|localhost|fonts\.)/, (r) => r.abort());
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.continue());
  await p.route(/\/musica\/\w+\.json/, (r) => r.fulfill({ json: r.request().url().includes('pepper') ? filas : [] }));
  await p.route(/\/catalog\.json/, (r) => r.fulfill({ json: {
    version: 1, aliases: {}, genres: Object.fromEntries(todos.map((id, i) => [id, LISTAS[i % 8][1]])),
    generos: { lista: generos, canciones: Object.fromEntries(todos.map((id, i) => [id, String(i % 4)])) },
    playlists: LISTAS.map(([id, name, description, n, d]) => ({ id, name, description, cover: { type: 'image', src: `covers/songs/demo-${n}.jpg` }, trackIds: [...todos.slice(d), ...todos.slice(0, d)].slice(0, 12) })),
    songCoverFiles: CANCIONES.map((_, i) => `covers/songs/demo-${i + 1}.jpg`), songCovers: Object.fromEntries(todos.map((id, i) => [id, CANCIONES[i][2] - 1])),
  } }));
  await p.route(/\/(comunidad|saltos)\.json/, (r) => r.fulfill({ json: r.request().url().includes('saltos') ? {} : { version: 1, playlists: [] } }));
  await p.route(/covers\/songs\/demo-(\d+)/, (r) => { const n = r.request().url().match(/demo-(\d+)/)[1]; r.fulfill({ body: fs.readFileSync(aqui(`portadas/${n.padStart(2, '0')}.jpg`)), contentType: 'image/jpeg', headers: libre }); });
  await p.route(/r2\.dev\//, (r) => {
    const mp3 = fs.readFileSync(aqui('demo.mp3'));
    const m = (r.request().headers().range || '').match(/bytes=(\d+)-(\d*)/);
    if (!m) return r.fulfill({ body: mp3, contentType: 'audio/mpeg', headers: { ...libre, 'accept-ranges': 'bytes' } });
    const a = Number(m[1]); const b = m[2] ? Math.min(Number(m[2]), mp3.length - 1) : mp3.length - 1;
    return r.fulfill({ status: 206, body: mp3.subarray(a, b + 1), contentType: 'audio/mpeg', headers: { ...libre, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${mp3.length}` } });
  });
  await p.route(/lrclib\.net/, (r) => { const j = { id: 1, syncedLyrics: lrc(LETRA), plainLyrics: LETRA.join('\n'), duration: 214, trackName: 'Se derrite', artistName: 'Nube Magenta' }; r.fulfill({ json: r.request().url().includes('search') ? [j] : j, headers: libre }); });
  const T = CANCIONES.map(([ti, ar, n], i) => ({ i: todos[i], ti, ar, c: `${SITIO}covers/songs/demo-${n}.jpg` }));
  const amigo = (alias, nombre, color, k, s) => ({ alias, nombre, avatar: `inicial:${color}`, escuchando: { ...T[k], s, ...(s ? {} : { hace: 900 }) }, relacion: 'amigos', gusto: { a: ['Nube Magenta', 'Vera Tejado', 'Los Domos', 'Marta Oleaje'], t: T.slice(0, 8), h: 7, m: 3420 }, hitos: 7 });
  const amigos = [amigo('irene', 'Irene', '#ff9ad5', 1, true), amigo('teo', 'Teo', '#7ad9ff', 2, true), amigo('maia', 'Maia', '#ffd166', 5, true), amigo('bruno', 'Bruno', '#9be7a5', 8, false)];
  await p.route(/liquid-cuentas\./, (r) => {
    const u = new URL(r.request().url()).pathname;
    const j = u === '/' ? { ok: true, version: '1.9.0' } : u === '/social/yo' ? { ok: true, perfil: { alias: 'sam', nombre: 'Sam', avatar: 'inicial:#b9a0ff' }, privacidad: { escuchando: 'amigos', gusto: 'amigos' } } : u === '/social/amigos' ? { ok: true, amigos, recibidas: [], enviadas: [] } : u.startsWith('/social/perfil') ? { ok: true, perfil: amigos[0] } : { ok: false, error: 'x' };
    r.fulfill({ json: j, headers: libre });
  });
  await p.addInitScript(([s, ids, aj]) => {
    const g = (k, v) => localStorage.setItem(`liquidbrush:${k}`, typeof v === 'string' ? v : JSON.stringify(v));
    ['tour', 'pantalla-preguntada', 'cuenta-ofrecida'].forEach((k) => g(k, 'true'));
    g('settings', aj);
    g('favorites', ids.slice(0, 9));
    const d = new Date().toLocaleDateString('sv');
    g('listen', { [d]: { s: Object.fromEntries(ids.map((i, n) => [i, 900 - n * 30])), p: {}, g: {}, h: [] } });
    if (s) { g('cuenta', { pase: 'a', renovacion: 'r', caducaPase: Date.now() / 1000 + 9e5, perfil: { nombre: 'Sam', correo: 'sam@ejemplo.test', avatar: 'inicial:#b9a0ff', creado: 1750000000 } }); g('cuentas-version', { v: '1.9.0', t: Date.now() }); }
  }, [sesion, todos, { idioma, ...ajustes }]);
  if (antes) await antes(p, { T, amigos, libre });
  await p.goto(SITIO + ruta);
  await p.locator(listo).first().waitFor({ timeout: 20000 });
  return { c, p };
}
export const poner = async (p, n = 0, segundo = 0) => { // en Biblioteca
  await p.locator('#trackList .track .track-main').nth(n).click();
  await p.waitForFunction(() => [...document.querySelectorAll('audio')].some((a) => a.currentTime > 0.1), null, { timeout: 15000 });
  if (segundo) await p.evaluate((s) => { [...document.querySelectorAll('audio')].find((a) => !a.paused).currentTime = s; }, segundo);
};
export const MOVIL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
export const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
