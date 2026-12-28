// v128: Amigos (banner, buzón, escuchar con, apodos, fijados, mezcla) y modo MP3 (juego, casete, vúmetro, buscar).
// El servidor de cuentas va simulado aquí; el de verdad se prueba en cuentas/test/banner.e2e.mjs.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.use({ serviceWorkers: 'block' });
const CANCIONES = JSON.parse(readFileSync(new URL('../musica/pepper.json', import.meta.url), 'utf8')).slice(0, 12);
const cancion = (i) => ({ i: `pepper:${CANCIONES[i].id}`, ti: CANCIONES[i].title, ar: CANCIONES[i].artist, c: '' });
const foto = readFileSync(new URL('../covers/songs/song-10.jpg', import.meta.url));

function silencio(segundos = 200, rate = 4000) {
  const data = Buffer.alloc(segundos * rate, 128);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate, 28);
  h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
const wav = silencio();

async function abrir(page, { ajustes = {}, version = '1.10.0', servidor = {} } = {}) {
  const s = {
    yo: { alias: 'yo_mismo', nombre: 'Yo', avatar: 'foto:12', relacion: 'yo', banner: null, estado: '' },
    amigos: [
      { alias: 'ana', nombre: 'Ana', avatar: 'foto:09', estado: 'En bucle', escuchando: { ...cancion(3), s: true, p: 40, hace: 5 } },
      { alias: 'beto', nombre: 'Beto', avatar: null, estado: '', escuchando: null }
    ],
    buzon: [{ id: 'a'.repeat(22), alias: 'ana', nombre: 'Ana', avatar: 'foto:09', cancion: cancion(5), nota: 'Te va a encantar', reaccion: '', visto: false, hace: 600 }],
    pedidos: [], ...servidor
  };
  await page.addInitScript(({ ajustes, version }) => {
    if (sessionStorage.getItem('listo')) return;
    sessionStorage.setItem('listo', '1');
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    localStorage.setItem('liquidbrush:settings', JSON.stringify(ajustes));
    localStorage.setItem('liquidbrush:cuentas-version', JSON.stringify({ v: version, t: Date.now() }));
    localStorage.setItem('liquidbrush:cuenta', JSON.stringify({ pase: 'x', renovacion: 'y', caducaPase: Date.now() / 1000 + 9e5, perfil: { nombre: 'Yo', correo: 'yo@ejemplo.test', avatar: 'foto:12' }, ultimaSync: Date.now() }));
  }, { ajustes, version });
  await page.route(/lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|fonts\./, (r) => r.abort());
  await page.route(/r2\.dev/, (r) => {
    // Por tramos, como R2: sin esto el navegador no deja saltar a un segundo
    const [, desde = 0, hasta] = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '') || [];
    const fin = hasta ? Number(hasta) : wav.length - 1;
    return r.fulfill({ status: 206, contentType: 'audio/wav', body: wav.subarray(Number(desde), fin + 1), headers: { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${desde}-${fin}/${wav.length}` } });
  });
  await page.route(/workers\.dev/, async (route) => {
    const req = route.request();
    const ruta = new URL(req.url()).pathname;
    const m = req.method();
    const cab = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    const json = (d) => route.fulfill({ status: 200, headers: cab, json: { ok: true, ...d } });
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cab });
    if (m !== 'GET') s.pedidos.push({ m, ruta, cuerpo: /json/.test(req.headers()['content-type'] || '') ? req.postDataJSON() : req.postDataBuffer()?.length });
    if (ruta === '/') return json({ version });
    if (ruta === '/social/yo') {
      if (m === 'PUT' && 'estado' in (req.postDataJSON() || {})) s.yo.estado = req.postDataJSON().estado;
      return json({ perfil: s.yo, privacidad: { escuchando: 'amigos', gusto: 'amigos', hitos: 'amigos' } });
    }
    if (ruta === '/social/amigos') return json({ amigos: s.amigos, recibidas: [], enviadas: [], buzon: s.buzon.filter((b) => !b.visto).length });
    if (ruta === '/social/buzon' && m === 'GET') { const r = json({ recibidas: s.buzon.map((b) => ({ ...b })), enviadas: [] }); s.buzon.forEach((b) => { b.visto = true; }); return r; }
    if (/^\/social\/banner\/foto$/.test(ruta)) { s.yo.banner = { f: 'f'.repeat(12) }; return json({ banner: s.yo.banner }); }
    if (ruta === '/social/banner' && m === 'DELETE') { s.yo.banner = null; return json({ banner: null }); }
    if (/\/social\/banner\/.+\/foto\//.test(ruta)) return route.fulfill({ status: 200, headers: cab, contentType: 'image/jpeg', body: foto });
    if (/\/social\/perfil\//.test(ruta)) {
      const a = s.amigos.find((x) => ruta.endsWith(x.alias));
      return json({ perfil: { ...a, relacion: 'amigos', hitos: 12, banner: null, gusto: { a: [...new Set([0, 1, 2, 3].map((i) => CANCIONES[i].artist))], t: [0, 1, 2, 3].map(cancion), m: 500 } } });
    }
    return json({ id: 'b'.repeat(22) });
  });
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  s.errores = errores;
  return s;
}
const caja = (page) => page.locator('#amigosBox');
const abrirAmigos = async (page) => {
  await page.locator('#amigosBtn, .amigos-arriba').locator('visible=true').first().click({ timeout: 15000 });
  await expect(caja(page).locator('.amigo-item').first()).toBeVisible();
};
const titulo = (page) => page.evaluate(() => window.liquidEstado.currentTrack?.id);

test('buzón: llega con aviso, se reacciona y se manda una canción desde su menú', async ({ page }) => {
  const s = await abrir(page);
  await abrirAmigos(page);
  await expect(caja(page).locator('.buzon-n')).toHaveText('1');
  await caja(page).locator('[data-action="amigos-buzon"]').click();
  await expect(caja(page).locator('.buzon-nota')).toHaveText('Te va a encantar');
  await caja(page).locator('[data-r="🔥"]').click();
  await expect(caja(page).locator('[data-r="🔥"]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => s.pedidos.find((p) => /buzon\/a+/.test(p.ruta))?.cuerpo).toEqual({ reaccion: '🔥' });
  await caja(page).locator('[data-action="buzon-escuchar"]').click();
  await expect.poll(() => titulo(page)).toBe(cancion(5).i);
  // Mandar desde el menú de cualquier canción
  await page.evaluate(() => document.querySelector('.tab[data-view="library"]').click());
  await page.locator('#trackList .track [data-action="add"]').first().click();
  await page.locator('#addFriend').click();
  const hoja = page.locator('.mandar-sheet');
  await expect(hoja.getByRole('button', { name: 'Mandar la canción' })).toBeDisabled();
  await hoja.locator('.mandar-amigo', { hasText: 'Beto' }).click();
  await hoja.locator('input').fill('Oye esto');
  await hoja.getByRole('button', { name: 'Mandar la canción' }).click();
  await expect(hoja).toHaveCount(0);
  const enviada = s.pedidos.find((p) => p.m === 'POST' && p.ruta === '/social/buzon').cuerpo;
  expect(enviada).toMatchObject({ alias: 'beto', nota: 'Oye esto' });
  expect(enviada.cancion.ti).toBeTruthy();
  expect(s.errores).toEqual([]);
});

test('escuchar con: suena lo suyo por el mismo segundo, sigue sus cambios y para al elegir otra', async ({ page }) => {
  await page.clock.install();
  const s = await abrir(page);
  await page.clock.fastForward(4000);
  await abrirAmigos(page);
  await caja(page).locator('[data-action="amigo-con"]').click();
  await expect.poll(() => titulo(page)).toBe(cancion(3).i);
  await expect.poll(() => page.evaluate(() => { const a = [...document.querySelectorAll('audio')].find((x) => !x.paused); return a ? a.currentTime : 0; })).toBeGreaterThan(40);
  s.amigos[0].escuchando = { ...cancion(7), s: true, p: 2, hace: 1 };
  await page.clock.fastForward(13000);
  await expect.poll(() => titulo(page)).toBe(cancion(7).i);
  // Elegir otra cosa es dejar de seguir
  await page.locator('#trackList .track-main').nth(6).click();
  const mia = await titulo(page);
  s.amigos[0].escuchando = { ...cancion(8), s: true, p: 2, hace: 1 };
  await page.clock.fastForward(26000);
  expect(await titulo(page)).toBe(mia);
  expect(s.errores).toEqual([]);
});

test('perfil de un amigo: apodo, fijar, mezcla de los dos y confirmar antes de quitarlo', async ({ page }) => {
  const s = await abrir(page);
  await abrirAmigos(page);
  await caja(page).locator('.amigo-main', { hasText: 'Beto' }).click();
  await caja(page).locator('[data-action="amigo-apodo"]').click();
  await page.locator('.pregunta-campo').fill('Primo');
  await page.locator('.pregunta-si').click();
  await expect(caja(page).locator('.amigos-perfil-nombre')).toHaveText('Primo');
  await caja(page).locator('[data-action="amigo-fijar"]').click();
  await expect(caja(page).locator('[data-action="amigo-fijar"]')).toHaveAttribute('aria-pressed', 'true');
  await caja(page).locator('[data-action="amigo-quitar"]').click();
  await expect(page.locator('.hoja-pregunta')).toContainText('¿Dejar de ser amigos');
  await page.locator('.hoja-pregunta .btn', { hasText: 'Cancelar' }).click();
  expect(s.pedidos.some((p) => p.m === 'DELETE')).toBe(false);
  await caja(page).locator('[data-action="amigos-volver"]').click();
  await expect(caja(page).locator('.amigo-name').filter({ hasText: /Primo|Ana/ }).first()).toHaveText('Primo');
  await caja(page).locator('.amigo-main', { hasText: 'Primo' }).click();
  await caja(page).locator('[data-action="amigo-mezcla"]').click();
  await expect(page.locator('.pl-hero-name')).toHaveText('Primo y tú');
  const lista = await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:playlists')).at(-1).trackIds);
  expect(lista.length).toBeGreaterThan(3);
  expect(new Set(lista).size).toBe(lista.length);
  expect(s.errores).toEqual([]);
});

test('banner: una foto se recorta y se ve en el perfil; se puede quitar; estado', async ({ page }) => {
  const s = await abrir(page);
  await abrirAmigos(page);
  await caja(page).locator('[data-action="amigos-banner"]').click();
  await page.locator('.banner-elegir input').setInputFiles('covers/songs/song-12.jpg');
  await expect(page.locator('.banner-previa')).toBeVisible();
  await expect(page.locator('.banner-mando').first()).toBeVisible();
  await page.locator('.banner-sheet').getByRole('button', { name: 'Guardar el banner' }).click();
  await expect(caja(page).locator('.perfil-banner img')).toBeVisible();
  const subida = s.pedidos.find((p) => p.ruta === '/social/banner/foto');
  expect(subida.cuerpo).toBeGreaterThan(2000);
  expect(subida.cuerpo).toBeLessThan(400000);
  await caja(page).locator('[data-action="amigos-banner"]').click();
  await page.locator('.banner-sheet').getByRole('button', { name: 'Quitar tu banner' }).click();
  await expect(caja(page).locator('.perfil-banner')).toHaveCount(0);
  await caja(page).locator('[data-action="amigos-ajustes"]').click();
  await caja(page).locator('[name="estado"]').fill('De gira');
  await caja(page).locator('form.amigos-estado [type="submit"]').click();
  await expect.poll(() => s.yo.estado).toBe('De gira');
  expect(s.errores).toEqual([]);
});

test('banner: un video no vale, solo fotos', async ({ page }) => {
  const s = await abrir(page);
  await abrirAmigos(page);
  await caja(page).locator('[data-action="amigos-banner"]').click();
  const hoja = page.locator('.banner-sheet');
  await expect(hoja.locator('input[type="file"]')).toHaveAttribute('accept', 'image/*');
  await hoja.locator('input[type="file"]').setInputFiles({ name: 'mio.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(2000) });
  await expect(hoja.locator('.banner-estado')).toHaveText('El banner es solo con foto. Elige una imagen.');
  await expect(hoja.getByRole('button', { name: 'Guardar el banner' })).toBeDisabled();
  expect(s.pedidos.some((p) => /banner/.test(p.ruta))).toBe(false);
  expect(s.errores).toEqual([]);
});

test('mandar a un amigo en el teléfono: la hoja queda sobre el teclado y un roce no la cierra', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Solo teléfono');
  // El teclado de iOS y Android no cambia el tamaño de la página, solo el de lo que se ve
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight, width: window.innerWidth, scale: 1, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0 });
    Object.defineProperty(window, 'visualViewport', { value: vv });
    window.teclado = (alto) => { vv.height = window.innerHeight - alto; vv.dispatchEvent(new Event('resize')); };
  });
  const s = await abrir(page);
  await abrirAmigos(page);
  await page.evaluate(() => document.querySelector('#amigosDialog').close());
  await page.locator('#trackList .track [data-action="add"]').first().click();
  await page.locator('#addFriend').click();
  const hoja = page.locator('.mandar-sheet');
  await hoja.locator('.mandar-amigo').first().click();
  await hoja.locator('input').fill('Oye esto');
  const alto = page.viewportSize().height;
  await page.evaluate(() => window.teclado(340));
  const borde = async () => { const c = await hoja.boundingBox(); return Math.round(c.y + c.height); };
  await expect.poll(borde).toBe(alto - 340);
  expect((await hoja.boundingBox()).y).toBeGreaterThanOrEqual(0);
  await expect(hoja.getByRole('button', { name: 'Mandar la canción' })).toBeInViewport();
  const cdp = await page.context().newCDPSession(page);
  const arrastrar = async (y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y }] });
    for (const d of [40, 120, 220]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: y + d }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
  };
  await arrastrar((await hoja.locator('.sheet-title').boundingBox()).y + 5);
  await expect(hoja.locator('input')).toHaveValue('Oye esto');
  // Sin teclado vuelve abajo y se sigue pudiendo cerrar arrastrando
  await page.evaluate(() => window.teclado(0));
  await expect.poll(borde).toBe(alto);
  await arrastrar((await hoja.locator('.sheet-title').boundingBox()).y + 5);
  await expect(hoja).toHaveCount(0);
  expect(s.errores).toEqual([]);
});

test('con el servidor de antes, lo nuevo no se enseña y lo demás sigue', async ({ page }) => {
  const s = await abrir(page, { version: '1.9.0' });
  await abrirAmigos(page);
  await expect(caja(page).locator('[data-action="amigos-buzon"], [data-action="amigos-banner"]')).toHaveCount(0);
  await expect(caja(page).locator('[data-action="amigo-con"]')).toBeVisible();
  expect(s.errores).toEqual([]);
});

test('MP3: la rueda no se mueve cuando la letra pasa de una línea a dos', async ({ page }, info) => {
  const s = await abrir(page, { ajustes: { ultra: true, mp3: { vu: true } } });
  await page.locator('#trackList .track-main').first().click();
  if (info.project.name === 'movil') await page.evaluate(() => document.querySelector('.player-track, #playerTrack')?.click());
  await expect(page.locator('#mp3Lcd')).toBeVisible();
  await page.waitForTimeout(700);
  const con = async (text, gap = false) => {
    await page.evaluate((l) => { Object.defineProperty(window.liquidEstado, 'lyrics', { configurable: true, get: () => ({ synced: true, lines: [l] }), set: () => {} }); }, { time: 0, text, gap });
    await expect(page.locator('#mp3LcdVerso')).toHaveText(gap ? '' : text);
    return (await page.locator('.mp3-rueda').boundingBox()).y;
  };
  const una = await con('Hola');
  expect(await con('Una línea de letra muy larga que no cabe de ninguna manera en un solo renglón de la pantallita del aparato')).toBe(una);
  expect(await con('', true)).toBe(una);
  expect(s.errores).toEqual([]);
});

test('MP3: Ladrillos con la rueda, buscar en el menú, casete y vúmetro', async ({ page }, info) => {
  const s = await abrir(page, { ajustes: { ultra: true, mp3: { barra: 'cinta', vu: true } } });
  await page.locator('#trackList .track-main').first().click();
  if (info.project.name === 'movil') await page.evaluate(() => document.querySelector('.player-track, #playerTrack')?.click());
  const lcd = page.locator('#mp3Lcd');
  await expect(lcd).toBeVisible();
  await expect(page.locator('#mp3LcdVu span')).toHaveCount(2);
  await expect(page.locator('#mp3LcdVu')).toContainText('▮');
  await expect.poll(() => page.evaluate(() => document.querySelector('.mp3-lcd-bar').style.getPropertyValue('--giro'))).not.toBe('');
  // Buscar
  const elegir = async (texto) => { await page.locator('.mp3-menu-fila', { hasText: texto }).first().click(); };
  await page.locator('.mp3-tecla.es-menu').click();
  await elegir('Buscar');
  await page.locator('.pregunta-campo').fill(CANCIONES[4].artist);
  await page.locator('.pregunta-si').click();
  await expect(page.locator('.mp3-menu-cabeza b')).toHaveText(`«${CANCIONES[4].artist}»`);
  await expect(page.locator('.mp3-menu-fila').first()).toBeVisible();
  await page.locator('.mp3-tecla.es-menu').click();
  // Ladrillos: está al final del menú
  await page.locator('.mp3-menu').press('End');
  await page.locator('.mp3-menu').press('ArrowUp');
  await page.locator('.mp3-menu').press('ArrowUp');
  await elegir('Ladrillos');
  const juego = page.locator('.mp3-juego');
  await expect(juego).toBeVisible();
  await page.locator('.mp3-tecla.es-centro').click();
  await page.locator('.mp3-rueda').dispatchEvent('wheel', { deltaY: 100 });
  await page.waitForTimeout(600);
  await expect(juego).toBeVisible();
  // «Menú» sale del juego y la música no se cortó
  await page.locator('.mp3-tecla.es-menu').click();
  await expect(juego).toHaveCount(0);
  expect(await page.evaluate(() => document.body.classList.contains('is-playing'))).toBe(true);
  expect(s.errores).toEqual([]);
});
