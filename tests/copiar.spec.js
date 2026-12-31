// v111: Copiar playlist. Liquid pide la copia al motor (playlist-mp3), va trayendo cada canción a «Tus archivos»
// con sus datos y arma la playlist en orden; sigue tras recargar, pasa a otro dispositivo con un código y
// reconoce solo los paquetes .zip con liquid.json. El motor es falso (page.route): se prueba la lógica de Liquid.
import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), 'archivos');
const MP3 = fs.readFileSync(path.join(DIR, 'rio.mp3'));
const MOTOR = 'https://motor.prueba.test';
const CLAVE = 'clave-de-prueba-1234567890';
const ID = 'a'.repeat(32);
const TOKEN = 'tok-descarga';

const cancion = (n, seq, extra = {}) => ({
  n, seq, id: `c${n}`.padEnd(20, '0'), titulo: `Tema ${n}`, artista: `Artista ${n}`, album: `Disco ${n}`, genero: 'Synthpop',
  anio: '2021', pista: n, segundos: 3, bytes: MP3.length, ext: 'mp3', mime: 'audio/mpeg', ...extra
});

const preparar = async (page, { motor = true } = {}) => {
  // Nunca el motor de verdad: motor.json lleva su dirección (cada prueba pone el suyo encima)
  await page.context().route('**/motor.json', (route) => route.fulfill({ json: { url: '' } }));
  await page.addInitScript(({ url, clave, motor }) => {
    try {
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
      if (motor && !sessionStorage.getItem('motor-puesto')) {
        localStorage.setItem('liquidbrush:motor', JSON.stringify({ url, clave }));
        sessionStorage.setItem('motor-puesto', '1');
      }
    } catch { /* sin almacenamiento */ }
  }, { url: MOTOR, clave: CLAVE, motor });
  await page.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org|fonts\.(googleapis|gstatic)\.com|r2\.dev/, (route) => route.abort());
};

// Un motor falso con una copia de 3 canciones: la 2 llega primero, luego la 1; la 3 no se puede bajar
async function motorFalso(page, { pasos = 2, claveBuena = CLAVE } = {}) {
  const log = { estados: 0, canciones: [], posts: [], auth: new Set() };
  await page.route(`${MOTOR}/api/liquid/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const ruta = url.pathname.replace('/api/liquid', '');
    const auth = req.headers().authorization || '';
    log.auth.add(auth);
    if (ruta === '/salud') return route.fulfill({ json: { ok: true, version: '1.0.0', ytdlp: '2026.08.19', autorizado: auth === `Bearer ${claveBuena}`, clave: true, spotify: true, espacio: true } });
    if (auth !== `Bearer ${claveBuena}` && !url.searchParams.get('t')) return route.fulfill({ status: 401, json: { error: 'Falta la clave del motor o no es correcta.', tipo: 'clave' } });
    if (ruta === '/trabajos' && req.method() === 'POST') {
      log.posts.push(req.postDataJSON());
      return route.fulfill({ status: 201, json: { id: ID, estado: 'leyendo' } });
    }
    if (ruta === `/trabajos/${ID}` && req.method() === 'GET') {
      log.estados++;
      const desde = Number(url.searchParams.get('desde') || 0);
      const listo = log.estados >= pasos;
      const todas = listo ? [cancion(2, 1), cancion(1, 2)] : [cancion(2, 1)];
      return route.fulfill({ json: {
        id: ID, estado: listo ? 'listo' : 'bajando', formato: 'mp3', total: 3, listas: todas.length, faltan: listo ? 1 : 0, seq: todas.length,
        playlist: { nombre: 'Mi Copia', creador: 'Luka', fuentes: ['https://www.youtube.com/playlist?list=PL1'] }, actual: listo ? null : 'Artista 1 - Tema 1',
        aviso: null, error: null, descarga: TOKEN, orden: [1, 2, 3], caduca: new Date(Date.now() + 72 * 3600e3).toISOString(),
        canciones: todas.filter((c) => c.seq > desde), mas: false,
        fallidas: listo ? [{ n: 3, artista: 'Artista 3', titulo: 'Tema 3', motivo: 'El video es privado.' }] : [],
        partes: listo ? [{ n: 1, canciones: 2, bytes: MP3.length * 2, nombre: 'Mi Copia.zip' }] : []
      } });
    }
    const m = /^\/trabajos\/[0-9a-f]{32}\/cancion\/(\d+)$/.exec(ruta);
    if (m) {
      log.canciones.push(Number(m[1]));
      return route.fulfill({ status: 200, body: MP3, headers: { 'content-type': 'audio/mpeg' } });
    }
    if (ruta === `/trabajos/${ID}/reintentar`) return route.fulfill({ json: { ok: true } });
    if (req.method() === 'DELETE') return route.fulfill({ json: { ok: true } });
    return route.fulfill({ status: 404, json: { error: 'No existe.', tipo: 'caducado' } });
  });
  return log;
}

const abrirCopiar = async (page) => {
  await page.goto('./');
  await expect(page.locator('#libCount')).not.toHaveText('0', { timeout: 20000 });
  if (await page.locator('#bottomNav').isVisible()) await page.locator('.nav-btn[data-nav="library"]').click();
  await page.locator('.tab[data-view="copiar"]').click();
  await expect(page.locator('#copiarPanel')).toBeVisible();
};

test('copia una playlist: las canciones entran con sus datos y la playlist queda en el orden original', async ({ page }) => {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await preparar(page);
  const log = await motorFalso(page);
  await abrirCopiar(page);
  await page.locator('[data-copiar-campo="texto"]').fill('https://www.youtube.com/playlist?list=PL1');
  await page.locator('.agregar-plegable summary', { hasText: 'Opciones' }).click();
  await page.locator('[data-copiar-campo="nombre"]').fill('Mi Copia');

  await page.locator('[data-copiar="empezar"]').click();

  const tarjeta = page.locator('.copiar-card');
  await expect(tarjeta).toContainText('Lista: 2 canciones en este dispositivo · 1 no se pudo bajar', { timeout: 20000 });
  expect(log.posts[0]).toEqual({ texto: 'https://www.youtube.com/playlist?list=PL1', nombre: 'Mi Copia', formato: 'm4a', desde: 0, tanda: 100, revisar: true });
  expect([...log.auth]).toContain(`Bearer ${CLAVE}`);
  expect(log.canciones.sort()).toEqual([1, 2]);
  await expect(page.locator('.toast').last()).toContainText('Listo: 2 canciones en «Mi Copia» (1 no se pudieron bajar)');
  // Lo que faltó, con su motivo
  await tarjeta.locator('.copiar-fallidas summary').click();
  await expect(tarjeta.locator('.copiar-fallidas li')).toHaveText('Artista 3 – Tema 3 · El video es privado.');
  await expect(tarjeta.locator('[data-copiar="zips"]')).toContainText('ZIP');

  // La playlist: orden de la lista original (1, 2), aunque llegaron al revés, con los datos del motor
  await tarjeta.locator('[data-copiar="abrir"]').click();
  await expect(page.locator('#trackList .track')).toHaveCount(2);
  await expect(page.locator('#trackList .track .track-title')).toHaveText(['Tema 1', 'Tema 2']);
  await expect(page.locator('#trackList .track').first().locator('.track-artist')).toContainText('Artista 1');
  const datos = await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:playlists') || '[]').find((p) => p.id.startsWith('copia-')));
  expect(datos.name).toBe('Mi Copia');
  expect(datos.trackIds).toEqual(['file:pkc1000000000000000000', 'file:pkc2000000000000000000']);

  // Suena desde el dispositivo
  await page.locator('#trackList .track').first().locator('.track-main').click();
  await expect.poll(() => page.evaluate(() => {
    const a = [...document.querySelectorAll('audio')].find((x) => /^blob:/.test(x.getAttribute('src') || '') && !x.paused);
    return a ? a.currentTime : 0;
  }), { timeout: 10000 }).toBeGreaterThan(0.3);
  await expect(page.locator('#miniTitle')).toHaveText('Tema 1');
  expect(errores).toEqual([]);
});

test('si se cierra Liquid a medias, sigue solo al volver y no repite canciones', async ({ page }) => {
  await preparar(page);
  const log = await motorFalso(page, { pasos: 4 });
  await abrirCopiar(page);
  await page.locator('[data-copiar-campo="texto"]').fill('Artista 1 - Tema 1');
  await page.locator('[data-copiar="empezar"]').click();
  await expect(page.locator('.copiar-card')).toContainText('1 de 3 en este dispositivo', { timeout: 15000 });
  await page.reload();
  // Sin abrir la pestaña: la copia sigue sola
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:copias') || '[]')[0]?.terminada), { timeout: 30000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('liquidbrush:copias'))[0].ids).length), { timeout: 15000 }).toBe(2);
  expect(log.canciones.filter((n) => n === 2)).toHaveLength(1);
});

test('clave mala, motor caído y sin motor: se explica qué pasa', async ({ page }) => {
  await preparar(page, { motor: false });
  await motorFalso(page, { claveBuena: 'otra-clave-distinta-123456' });
  await abrirCopiar(page);
  // Sin motor conocido: lo dice, y el botón se puede pulsar igual (vuelve a buscarlo)
  await expect(page.locator('.copiar-conexion')).toHaveAttribute('data-estado', 'sin');
  await expect(page.locator('[data-copiar="empezar"]')).toBeEnabled();
  await page.locator('.copiar-motor summary').click();
  await page.locator('[data-copiar-campo="url"]').fill(`${MOTOR}/`);
  await page.locator('[data-copiar-campo="clave"]').fill(CLAVE);
  await page.locator('[data-copiar="probar"]').click();
  await expect(page.locator('.copiar-salud')).toHaveText('Conectado, pero la clave no es correcta.');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:motor')).url)).toBe(MOTOR);
  await page.locator('[data-copiar-campo="texto"]').fill('Artista - Tema');
  await page.locator('[data-copiar="empezar"]').click();
  await expect(page.locator('.toast').last()).toContainText('La clave del motor no es correcta');
  // Motor apagado
  await page.unroute(`${MOTOR}/api/liquid/**`);
  await page.route(`${MOTOR}/api/liquid/**`, (route) => route.abort('connectionrefused'));
  await page.locator('[data-copiar="probar"]').click();
  await expect(page.locator('.copiar-salud')).toContainText('No se pudo conectar');
  await expect(page.locator('.copiar-salud')).toHaveClass(/is-error/);
});

test.describe('sin clave', () => {
// Sin service worker: motor.json tiene que pasar por el motor falso
test.use({ serviceWorkers: 'block' });

test('sin clave: encuentra el motor solo, cada dispositivo es distinto y no toca lo real', async ({ page }) => {
  await preparar(page, { motor: false });
  await page.route('**/motor.json', (route) => route.fulfill({ json: { url: MOTOR } }));
  // Un motor abierto: acepta la contraseña al azar de este dispositivo
  const token = `libre-${'b'.repeat(32)}`;
  await page.addInitScript((t) => localStorage.setItem('liquidbrush:motor-dispositivo', JSON.stringify(t)), token);
  const log = await motorFalso(page, { pasos: 1, claveBuena: token });
  await abrirCopiar(page);
  await expect(page.locator('.copiar-conexion')).toHaveAttribute('data-estado', 'ok');
  await page.locator('[data-copiar-campo="texto"]').fill('Artista 1 - Tema 1');
  await page.locator('[data-copiar="empezar"]').click();
  await expect(page.locator('.copiar-card')).toContainText('Lista: 2 canciones en este dispositivo', { timeout: 20000 });
  expect([...log.auth].filter(Boolean)).toEqual([`Bearer ${token}`]);
  // La música queda en este dispositivo, no en la laptop
  expect(await page.evaluate(() => localStorage.getItem('liquidbrush:motor'))).toBeNull();
});

test('un motor caído no bloquea nada: el estado lo explica y copiar vuelve a intentarlo', async ({ page }) => {
  await preparar(page, { motor: false });
  await page.route('**/motor.json', (route) => route.fulfill({ json: { url: MOTOR } }));
  await page.route(`${MOTOR}/**`, (route) => route.abort('connectionrefused'));
  await abrirCopiar(page);
  await expect(page.locator('.copiar-conexion')).toHaveAttribute('data-estado', 'apagado');
  await page.locator('[data-copiar-campo="texto"]').fill('Artista 1 - Tema 1');
  await page.locator('[data-copiar="empezar"]').click();
  await expect(page.locator('.toast').last()).toContainText('El motor está apagado');
});
});

test('sin conexión con el motor a medias: espera y sigue cuando vuelve', async ({ page }) => {
  await preparar(page);
  await motorFalso(page, { pasos: 3 });
  await abrirCopiar(page);
  await page.locator('[data-copiar-campo="texto"]').fill('Artista 1 - Tema 1');
  await page.locator('[data-copiar="empezar"]').click();
  await expect(page.locator('.copiar-card')).toContainText('1 de 3', { timeout: 15000 });
  await page.unroute(`${MOTOR}/api/liquid/**`);
  await page.route(`${MOTOR}/api/liquid/**`, (route) => route.abort('internetdisconnected'));
  await expect(page.locator('.copiar-card')).toContainText('Sin conexión con el motor: sigo cuando vuelva', { timeout: 15000 });
  await page.unroute(`${MOTOR}/api/liquid/**`);
  await motorFalso(page, { pasos: 1 });
  await expect(page.locator('.copiar-card')).toContainText('Lista: 2 canciones', { timeout: 30000 });
});

test('un código pasa la copia a otro dispositivo, con el motor y la clave', async ({ page, browser }) => {
  await preparar(page);
  await motorFalso(page, { pasos: 1 });
  await abrirCopiar(page);
  await page.locator('[data-copiar-campo="texto"]').fill('Artista 1 - Tema 1');
  await page.locator('[data-copiar="empezar"]').click();
  await expect(page.locator('.copiar-card')).toContainText('Lista: 2 canciones', { timeout: 20000 });
  const codigo = await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('liquidbrush:copias'))[0];
    const m = JSON.parse(localStorage.getItem('liquidbrush:motor'));
    return `LQ1.${btoa(JSON.stringify({ u: m.url, k: m.clave, t: c.id, n: 'Mi Copia' })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  });
  // Otro dispositivo, sin nada configurado
  const otro = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-ES' });
  const p2 = await otro.newPage();
  await preparar(p2, { motor: false });
  const log2 = await motorFalso(p2, { pasos: 1 });
  await abrirCopiar(p2);
  await p2.locator('[data-modo-agregar="codigo"]').click();
  await p2.locator('[data-copiar-campo="codigo"]').fill(`Mira: ${codigo}`);
  await p2.locator('[data-copiar="recibir"]').click();
  await expect(p2.locator('.copiar-card')).toContainText('Lista: 2 canciones', { timeout: 20000 });
  expect([...log2.auth]).toContain(`Bearer ${CLAVE}`);
  await expect.poll(() => p2.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:motor')).url)).toBe(MOTOR);
  // Un código que no es de Liquid
  await p2.locator('[data-copiar-campo="codigo"]').fill('hola');
  await p2.locator('[data-copiar="recibir"]').click();
  await expect(p2.locator('.toast').last()).toContainText('Ese código no es de Liquid');
  await otro.close();
});

// ZIP sin comprimir, como los del motor
function zip(archivos) {
  const locales = [];
  const central = [];
  let off = 0;
  for (const [nombre, datos] of archivos) {
    const n = Buffer.from(nombre, 'utf8');
    const crc = zlib.crc32(datos);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(0, 8);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(datos.length, 18); h.writeUInt32LE(datos.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(datos.length, 20); c.writeUInt32LE(datos.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    locales.push(h, n, datos);
    central.push(c, n);
    off += 30 + n.length + datos.length;
  }
  const cd = Buffer.concat(central);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(archivos.length, 8); fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(off, 16);
  return Buffer.concat([...locales, cd, fin]);
}

const manifiesto = (canciones, extra = {}) => Buffer.from(JSON.stringify({
  formato: 'liquid-paquete', version: 1, motor: 'playlist-mp3/1.0.0', trabajo: 'b'.repeat(32), audio: 'mp3',
  playlist: { nombre: 'Del Paquete', total: 3 }, parte: { n: 1, de: 1, canciones: canciones.length },
  canciones, faltan: [{ n: 3, artista: 'X', titulo: 'Y', motivo: 'Privado' }], ...extra
}));

test('un paquete .zip de Liquid se reconoce solo: comprueba cada canción y arma su playlist', async ({ page }) => {
  await preparar(page);
  await abrirCopiar(page);
  const c1 = { ...cancion(1, 1), id: 'p1'.padEnd(20, '0'), archivo: 'Del Paquete 001-002/001 - Artista 1 - Tema 1.mp3', crc32: zlib.crc32(MP3).toString(16).padStart(8, '0') };
  const c2 = { ...cancion(2, 2), id: 'p2'.padEnd(20, '0'), archivo: 'Del Paquete 001-002/002 - Artista 2 - Tema 2.mp3', crc32: '00000000' };
  const archivo = zip([[c1.archivo, MP3], [c2.archivo, MP3], ['liquid.json', manifiesto([c1, c2])], ['Del Paquete.txt', Buffer.from('lista')]]);
  await page.locator('#copiarZip').setInputFiles({ name: 'Del Paquete.zip', mimeType: 'application/zip', buffer: archivo });
  // La 2 tiene un CRC que no cuadra: no entra (dañada)
  await expect(page.locator('.toast').last()).toContainText('1 canción de «Del Paquete» añadidas. 1 venía dañada.', { timeout: 20000 });
  const pl = await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:playlists') || '[]').find((p) => p.id === `copia-${'b'.repeat(12)}`));
  expect(pl.trackIds).toEqual(['file:pkp1000000000000000000']);
  await page.keyboard.press('Escape');
  await expect(page.locator('.copiar-card')).toContainText('Del Paquete');
  // Otra vez el mismo paquete: nada se duplica
  await page.locator('#copiarZip').setInputFiles({ name: 'Del Paquete.zip', mimeType: 'application/zip', buffer: archivo });
  await expect(page.locator('.toast').last()).toContainText('1 ya estaba', { timeout: 20000 });
  // Un ZIP cualquiera no se toma por un paquete
  await page.locator('#copiarZip').setInputFiles({ name: 'otro.zip', mimeType: 'application/zip', buffer: zip([['hola.txt', Buffer.from('hola')]]) });
  await expect(page.locator('.toast').last()).toContainText('no es un paquete de Liquid');
  // Un paquete de una versión futura que esta no entiende
  await page.locator('#copiarZip').setInputFiles({ name: 'raro.zip', mimeType: 'application/zip', buffer: zip([['liquid.json', Buffer.from('{"formato":"otro"}')]]) });
  await expect(page.locator('.toast').last()).toContainText('versión de Liquid más nueva o está dañado');
});

// v112: una lista larga se copia por tandas; al terminar una, Liquid pide sola la siguiente donde se quedó
test('las listas largas se copian por tandas y siguen solas hasta el final', async ({ page }) => {
  await preparar(page);
  const posts = [];
  const TOTAL = 5;
  const POR = 2;
  const idDe = (desde) => String.fromCharCode(98 + desde / POR).repeat(32);
  await page.route(`${MOTOR}/api/liquid/**`, async (route) => {
    const req = route.request();
    const ruta = new URL(req.url()).pathname.replace('/api/liquid', '');
    if (ruta === '/salud') return route.fulfill({ json: { ok: true, version: '1.1.0', autorizado: true, clave: true, spotify: true, espacio: true, tandas: true } });
    if (ruta === '/trabajos' && req.method() === 'POST') {
      const b = req.postDataJSON();
      posts.push(b);
      return route.fulfill({ status: 201, json: { id: idDe(b.desde), estado: 'leyendo' } });
    }
    const t = /^\/trabajos\/([0-9a-f]{32})$/.exec(ruta);
    if (t) {
      const desde = (t[1].charCodeAt(0) - 98) * POR;
      const ns = Array.from({ length: Math.min(POR, TOTAL - desde) }, (_, i) => desde + i + 1);
      const sig = desde + POR < TOTAL ? desde + POR : null;
      return route.fulfill({ json: {
        id: t[1], estado: 'listo', formato: 'mp3', total: ns.length, listas: ns.length, faltan: 0, seq: ns.length, desde, lista_total: TOTAL, siguiente: sig,
        playlist: { nombre: 'Larga' }, canciones: ns.map((n, i) => cancion(n, i + 1)), mas: false, fallidas: [], partes: [], orden: ns, descarga: TOKEN
      } });
    }
    if (/\/cancion\/\d+$/.test(ruta)) return route.fulfill({ status: 200, body: MP3, headers: { 'content-type': 'audio/mpeg' } });
    return route.fulfill({ status: 404, json: { error: 'No existe.' } });
  });
  await abrirCopiar(page);
  await page.locator('[data-copiar-campo="texto"]').fill('https://www.youtube.com/playlist?list=PLlarga');
  await page.locator('[data-copiar="empezar"]').click();
  const tarjeta = page.locator('.copiar-card');
  await expect(tarjeta).toContainText('Lista: 5 canciones en este dispositivo', { timeout: 30000 });
  expect(posts.map((p) => p.desde)).toEqual([0, 2, 4]);
  await expect(page.locator('.copiar-card')).toHaveCount(1);
  await tarjeta.locator('[data-copiar="abrir"]').click();
  await expect(page.locator('#trackList .track .track-title')).toHaveText(['Tema 1', 'Tema 2', 'Tema 3', 'Tema 4', 'Tema 5']);
});

// v112: lo que ya está en Liquid no se vuelve a bajar: entra a la playlist desde la biblioteca
test('las canciones que ya tienes no se bajan: rellenan la playlist desde tu biblioteca', async ({ page }) => {
  await preparar(page);
  const saltadas = [];
  const pedidas = [];
  await page.route(`${MOTOR}/api/liquid/**`, async (route) => {
    const req = route.request();
    const ruta = new URL(req.url()).pathname.replace('/api/liquid', '');
    if (ruta === '/salud') return route.fulfill({ json: { ok: true, version: '1.1.0', autorizado: true, clave: true, spotify: true, espacio: true, tandas: true, revisar: true } });
    if (ruta === '/trabajos' && req.method() === 'POST') return route.fulfill({ status: 201, json: { id: ID, estado: 'leyendo' } });
    if (ruta === `/trabajos/${ID}/saltar`) { saltadas.push(...req.postDataJSON().ns); return route.fulfill({ json: { ok: true, ya_tenia: saltadas.length } }); }
    if (ruta === `/trabajos/${ID}`) {
      const base = { id: ID, formato: 'mp3', total: 2, faltan: 0, desde: 0, lista_total: 2, siguiente: null, playlist: { nombre: 'Mezcla' }, orden: [1, 2], descarga: TOKEN, fallidas: [], partes: [], mas: false };
      if (!saltadas.length) {
        return route.fulfill({ json: { ...base, estado: 'revisando', listas: 0, seq: 0, canciones: [],
          lista: [{ n: 1, artista: 'Queen', titulo: 'Bohemian Rhapsody', segundos: 0 }, { n: 2, artista: 'Artista 2', titulo: 'Tema 2', segundos: 3 }] } });
      }
      return route.fulfill({ json: { ...base, estado: 'listo', listas: 1, seq: 1, ya_tenia: 1, lista: [], canciones: [cancion(2, 1)] } });
    }
    const m = /\/cancion\/(\d+)$/.exec(ruta);
    if (m) { pedidas.push(Number(m[1])); return route.fulfill({ status: 200, body: MP3, headers: { 'content-type': 'audio/mpeg' } }); }
    return route.fulfill({ status: 404, json: { error: 'No existe.' } });
  });
  await abrirCopiar(page);
  await page.locator('[data-copiar-campo="texto"]').fill('https://www.youtube.com/playlist?list=PLmezcla');
  await page.locator('[data-copiar="empezar"]').click();
  const tarjeta = page.locator('.copiar-card');
  await expect(tarjeta).toContainText('(1 ya las tenías)', { timeout: 30000 });
  expect(saltadas).toEqual([1]);
  expect(pedidas).toEqual([2]);
  await tarjeta.locator('[data-copiar="abrir"]').click();
  await expect(page.locator('#trackList .track .track-title')).toHaveText([/Bohemian Rhapsody/, 'Tema 2']);
});

// v135: «Agregar música»
test('Agregar música: tres caminos, dice qué reconoció y dónde se guarda', async ({ page }) => {
  await preparar(page);
  await motorFalso(page);
  await abrirCopiar(page);
  await expect(page.locator('#viewHead')).toContainText('Agregar música');
  await expect(page.locator('.agregar-como')).toHaveAttribute('open', '');
  await expect(page.locator('.agregar-como')).toContainText('Se queda solo en este navegador');
  await expect(page.locator('.copiar-conexion')).toContainText('Listo para agregar música');
  await expect(page.locator('[data-copiar="reconectar"]')).toBeHidden();

  // Lo pegado se reconoce al momento
  const texto = page.locator('[data-copiar-campo="texto"]');
  const dicho = page.locator('.agregar-detectado');
  await texto.fill('https://www.youtube.com/playlist?list=PL1\nhttps://open.spotify.com/playlist/abc\nQueen – Bohemian Rhapsody\nABBA – Waterloo');
  await expect(dicho).toHaveText('1 enlace de YouTube · 1 enlace de Spotify · 2 canciones escritas');
  await texto.fill('https://ejemplo.test/lista');
  await expect(dicho).toContainText('no es de YouTube ni de Spotify');

  // Cada camino enseña lo suyo, y lo escrito no se pierde al ir y volver
  await page.locator('[data-modo-agregar="codigo"]').click();
  await expect(page.locator('[data-copiar-campo="codigo"]')).toBeVisible();
  await expect(texto).toBeHidden();
  await page.locator('[data-modo-agregar="archivos"]').click();
  await page.locator('[data-copiar="archivos"]').click();
  await expect(page.locator('#archivosDialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('[data-modo-agregar="enlace"]').click();
  await expect(texto).toHaveValue('https://ejemplo.test/lista');

  // En un móvil estrecho nada se sale
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('Agregar música: mientras escribes, las canciones que entran no te quitan el cursor', async ({ page }) => {
  await preparar(page);
  await motorFalso(page, { pasos: 3 });
  await abrirCopiar(page);
  const texto = page.locator('[data-copiar-campo="texto"]');
  await texto.fill('Artista 1 - Tema 1');
  await page.locator('[data-copiar="empezar"]').click();
  await expect(page.locator('.copiar-card')).toBeVisible();
  await expect(texto).toHaveValue('');
  await texto.fill('Otra lista');
  await expect(page.locator('.copiar-card')).toContainText('Lista: 2 canciones', { timeout: 20000 });
  await expect(texto).toBeFocused();
  await expect(texto).toHaveValue('Otra lista');
});
