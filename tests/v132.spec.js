// v132: modo MP3 (mantener pulsado, opciones de cada canción, menú nuevo), búsqueda por parecido, primera visita y gota.
import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
const wav = Buffer.alloc(44 + 200 * 4000, 128);
wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(4000, 24); wav.writeUInt32LE(4000, 28);
wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);

async function abrir(page, ajustes = {}) {
  await page.addInitScript((a) => {
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    if (!localStorage.getItem('liquidbrush:settings')) localStorage.setItem('liquidbrush:settings', JSON.stringify(a));
  }, ajustes);
  await page.route(/lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|fonts\.|workers\.dev/, (r) => r.abort());
  await page.route(/r2\.dev/, (r) => {
    const [, desde = 0, hasta] = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '') || [];
    const fin = hasta ? Number(hasta) : wav.length - 1;
    return r.fulfill({ status: 206, contentType: 'audio/wav', body: wav.subarray(Number(desde), fin + 1), headers: { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${desde}-${fin}/${wav.length}` } });
  });
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  return errores;
}
async function abrirMp3(page, info) {
  const errores = await abrir(page, { ultra: true });
  await page.locator('#trackList .track-main').first().click();
  if (info.project.name === 'movil') await page.evaluate(() => document.querySelector('.player-track, #playerTrack')?.click());
  await expect(page.locator('#mp3Lcd')).toBeVisible();
  await expect.poll(() => segundo(page)).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  return errores;
}
const segundo = (page) => page.evaluate(() => [...document.querySelectorAll('audio')].find((a) => !a.paused)?.currentTime || 0);
const sonando = (page) => page.evaluate(() => window.liquidEstado.currentTrack?.id);
const cabeza = (page) => page.locator('.mp3-menu-cabeza b');
const fila = (page, texto) => page.locator('.mp3-menu-fila', { hasText: texto }).first();
async function mantener(page, donde, ms) {
  const c = await donde.boundingBox();
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
  await page.waitForTimeout(120);
}

test('MP3: mantener siguiente avanza sin cambiar de canción; un toque sí la cambia', async ({ page }, info) => {
  const errores = await abrirMp3(page, info);
  const id = await sonando(page);
  const antes = await segundo(page);
  await mantener(page, page.locator('.mp3-tecla.es-next'), 1300);
  expect(await sonando(page)).toBe(id);
  const luego = await segundo(page);
  expect(luego - antes).toBeGreaterThan(6);
  await mantener(page, page.locator('.mp3-tecla.es-prev'), 1100);
  expect(await sonando(page)).toBe(id);
  expect(await segundo(page)).toBeLessThan(luego);
  await page.locator('.mp3-tecla.es-next').click();
  await expect.poll(() => sonando(page)).not.toBe(id);
  expect(errores).toEqual([]);
});

test('MP3: mantener el centro da las opciones de la que suena, y Menú mantenido lo cierra', async ({ page }, info) => {
  const errores = await abrirMp3(page, info);
  const id = await sonando(page);
  const esFavorita = () => page.evaluate((i) => window.liquidEstado.favorites.has(i), id);
  await mantener(page, page.locator('.mp3-tecla.es-centro'), 700);
  await expect(fila(page, 'Guardar en Favoritas')).toBeVisible();
  // Mantener no es también pulsar: no se guardó sola
  expect(await esFavorita()).toBe(false);
  await expect(fila(page, 'Poner a continuación')).toHaveCount(0);
  await fila(page, 'Guardar en Favoritas').click();
  await expect(page.locator('.mp3-menu')).toBeHidden();
  expect(await esFavorita()).toBe(true);
  await page.locator('.mp3-tecla.es-menu').click();
  await fila(page, 'Estilos').click();
  await expect(cabeza(page)).toHaveText('Estilos');
  await mantener(page, page.locator('.mp3-tecla.es-menu'), 700);
  await expect(page.locator('.mp3-menu')).toBeHidden();
  expect(errores).toEqual([]);
});

test('MP3: mantener una canción de una lista la pone a continuación sin cortar la que suena', async ({ page }, info) => {
  const errores = await abrirMp3(page, info);
  const id = await sonando(page);
  await page.locator('.mp3-tecla.es-menu').click();
  await fila(page, 'Estilos').click();
  await page.locator('.mp3-menu-fila').first().click();
  const nombre = await page.locator('.mp3-menu-fila b').nth(2).textContent();
  await mantener(page, page.locator('.mp3-menu-fila').nth(2), 700);
  await expect(cabeza(page)).toHaveText(nombre);
  await fila(page, 'Poner a continuación').click();
  expect(await sonando(page)).toBe(id);
  const siguiente = await page.evaluate(() => { const e = window.liquidEstado; return e.tracks.find((t) => t.id === e.queue[e.queueIndex + 1]).title; });
  expect(siguiente).toContain(nombre);
  expect(errores).toEqual([]);
});

test('MP3: Modos cambia el aleatorio y repetir y lo dice en su fila', async ({ page }, info) => {
  const errores = await abrirMp3(page, info);
  await page.locator('.mp3-tecla.es-menu').click();
  await page.locator('.mp3-menu').press('End');
  await fila(page, 'Modos').click();
  await expect(fila(page, 'Repetir')).toContainText('No');
  await fila(page, 'Repetir').click();
  await expect(fila(page, 'Repetir')).toContainText('Toda la lista');
  await fila(page, 'Aleatorio').click();
  await expect(fila(page, 'Aleatorio')).toContainText('Sí');
  expect(await page.evaluate(() => [window.liquidEstado.shuffle, window.liquidEstado.repeat])).toEqual([true, 'all']);
  expect(errores).toEqual([]);
});

test('MP3: un aviso con botón no tapa la pantallita', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Solo teléfono');
  await abrirMp3(page, info);
  const alto = await page.evaluate(() => {
    const t = document.querySelector('#toast');
    t.classList.add('has-action', 'is-visible');
    t.replaceChildren('Hito conseguido: En la nube (tu música guardada en tu cuenta). Sigue así, vas muy bien.', Object.assign(document.createElement('button'), { className: 'toast-action', textContent: 'Ver hitos' }));
    return t.offsetHeight;
  });
  expect(alto).toBeLessThanOrEqual(56);
});

test('buscar: «jose jose» da primero a José José', async ({ page }) => {
  const errores = await abrir(page);
  if (await page.locator('.nav-btn[data-nav="search"]').isVisible()) await page.locator('.nav-btn[data-nav="search"]').click();
  await page.fill('#searchInput', 'jose jose');
  await expect(page.locator('#trackList .track-artist').first()).toContainText('José José');
  expect(errores).toEqual([]);
});

test('primera visita: las listas se piden una sola vez, y en la segunda no se adelantan', async ({ page }) => {
  const pedidas = [];
  page.on('request', (r) => { if (/catalog\.json|comunidad\.json|musica\/\w+\.json/.test(r.url())) pedidas.push(new URL(r.url()).pathname); });
  await abrir(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('liquidbrush:library-idb')), { timeout: 15000 }).toBe('1');
  expect(pedidas.length).toBe(8);
  expect(new Set(pedidas).size).toBe(8);
  expect(await page.evaluate(() => Object.keys(window.precarga))).toEqual([]);
  await page.reload();
  expect(await page.evaluate(() => window.precarga)).toBeUndefined();
});

test('la gota no tapa los botones de las canciones', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Solo teléfono');
  await abrir(page);
  await expect(page.locator('.gota-toque')).toBeAttached();
  const g = await page.locator('.gota-toque').boundingBox();
  const b = await page.locator('#trackList .track [data-action="add"]').first().boundingBox();
  // v140: descansa entera en la cabecera, sin pisar la cuenta ni la lista
  const cuenta = await page.locator('#cuentaBtn').boundingBox();
  expect(g.x + g.width).toBeLessThanOrEqual(cuenta.x);
  expect(g.y).toBeGreaterThanOrEqual(0);
  expect(g.y + g.height).toBeLessThan(b.y);
});
