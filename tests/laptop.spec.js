// v117: tu laptop. La música que baja la laptop entra sola en Liquid con sus datos, su portada y su playlist, y se
// puede descargar para oírla sin conexión aunque cambie el pase. La laptop es falsa (page.route).
import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), 'archivos');
const MP3 = fs.readFileSync(path.join(DIR, 'rio.mp3'));
const URL_LAPTOP = 'https://laptop.prueba.test:8443';
const fila = (n) => ({ id: `c${n}`, title: `Laptop ${n}`, artist: `Artista ${n}`, album: `Disco ${n}`, genero: 'City Pop', anio: '1979',
  duration: '3:00', portada: true, src: `Mi Spotify/Tema ${n}.m4a` });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

async function abrir(page, { n = 2, trabajos = [], listas = true } = {}) {
  const mundo = { n, trabajos, nombre: 'Mi Spotify', posts: [] };
  await page.addInitScript((url) => {
    try {
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
      if (!localStorage.getItem('liquidbrush:laptop')) localStorage.setItem('liquidbrush:laptop', JSON.stringify({ url, pase: 'pase-uno' }));
    } catch { /* sin almacenamiento */ }
  }, URL_LAPTOP);
  await page.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|fonts\.(googleapis|gstatic)\.com|r2\.dev/, (r) => r.abort());
  await page.route(`${URL_LAPTOP}/**`, (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    const json = (cuerpo, status = 200) => route.fulfill({ status, json: cuerpo, headers: CORS });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const filas = Array.from({ length: mundo.n }, (_, i) => fila(i + 1));
    if (pathname === '/api/biblioteca') return json(filas);
    if (pathname === '/api/listas') return listas ? json({ listas: [{ id: 'l1', nombre: mundo.nombre, canciones: filas.map((f) => f.id) }] }) : json({ detail: 'Not Found' }, 404);
    if (pathname === '/api/trabajos') return json({ trabajos: mundo.trabajos });
    if (pathname === '/api/importar') { mundo.posts.push(req.postDataJSON()); return json({ trabajo: 't1', pase: 'pase-dos' }); }
    if (pathname.startsWith('/musica/')) return route.fulfill({ body: MP3, contentType: 'audio/mp4', headers: CORS });
    return route.fulfill({ status: 404, headers: CORS });
  });
  await page.goto('./');
  await expect.poll(() => listasDe(page), { timeout: 15000 }).toHaveLength(listas ? 1 : 0);
  return mundo;
}
const listasDe = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('liquidbrush:playlists') || '[]')).filter((p) => p.id.startsWith('laptop-')));

test('la playlist entra sola y respeta lo que cambias tú', async ({ page }) => {
  const mundo = await abrir(page);
  expect((await listasDe(page))[0]).toMatchObject({ id: 'laptop-l1', name: 'Mi Spotify', trackIds: ['laptop:c1', 'laptop:c2'] });
  // Quitas una y la laptop baja otra: solo entra la nueva
  await page.evaluate(() => {
    const l = JSON.parse(localStorage.getItem('liquidbrush:playlists'));
    l.find((p) => p.id === 'laptop-l1').trackIds = ['laptop:c2'];
    localStorage.setItem('liquidbrush:playlists', JSON.stringify(l));
  });
  mundo.n = 3;
  mundo.nombre = 'Otro nombre';
  await page.reload();
  await expect.poll(async () => (await listasDe(page))[0]).toMatchObject({ name: 'Otro nombre', trackIds: ['laptop:c2', 'laptop:c3'] });
  // La borras: no reaparece
  await page.evaluate(() => localStorage.setItem('liquidbrush:playlists', '[]'));
  mundo.n = 4;
  await page.reload();
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('liquidbrush:laptop-filas') || '[]')).length === 4);
  await page.waitForTimeout(800);
  expect(await listasDe(page)).toHaveLength(0);
});

test('las canciones aparecen mientras se descarga la playlist, sin recargar', async ({ page }) => {
  const trabajo = { id: 't1', url: 'https://open.spotify.com/playlist/1', nombre: '', estado: 'descargando', hechas: 1, total: 20, nuevas: 0, inicio: 1, listas: [] };
  const mundo = await abrir(page, { n: 1, trabajos: [trabajo] });
  await page.evaluate(() => { window.sinRecargar = true; });
  mundo.n = 12;
  trabajo.hechas = 12;
  await expect.poll(async () => (await listasDe(page))[0].trackIds.length, { timeout: 15000 }).toBe(12);
  expect(await page.evaluate(() => window.sinRecargar)).toBe(true);
});

test('agregar manda el nombre elegido y no acepta la dirección de la laptop', async ({ page }) => {
  const mundo = await abrir(page);
  await page.evaluate(() => {
    window.liquidLaptop.pintar();
    window.liquidLaptop.clave = async () => 'clave-de-prueba';
    document.getElementById('laptopEnlace').value = 'https://laptop.prueba.test:8443';
    return window.liquidLaptop.agregar();
  });
  expect(mundo.posts).toHaveLength(0);
  await page.evaluate(() => {
    document.getElementById('laptopEnlace').value = 'https://open.spotify.com/playlist/1';
    document.getElementById('laptopNombre').value = ' Para manejar ';
    return window.liquidLaptop.agregar();
  });
  expect(mundo.posts).toEqual([{ url: 'https://open.spotify.com/playlist/1', clave: 'clave-de-prueba', nombre: 'Para manejar' }]);
});

test('lo descargado sigue disponible aunque cambie el pase', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.evaluate(async (url) => {
    const cache = await caches.open('liquidbrush-audio');
    await cache.put(`${url}/musica/Mi%20Spotify/Tema%201.m4a`, new Response(new Uint8Array(20000), { headers: { 'Content-Type': 'audio/mp4' } }));
    localStorage.setItem('liquidbrush:laptop', JSON.stringify({ url, pase: 'pase-dos' }));
    localStorage.setItem('liquidbrush:favorites', JSON.stringify(['laptop:c1', 'laptop:c2']));
  }, URL_LAPTOP);
  await page.reload();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('liquidbrush:laptop-filas') || '[]')[0]?.src.endsWith('pase-dos'));
  await page.evaluate(() => document.querySelector('.tab[data-view="favorites"]').click());
  await expect(page.locator('#trackList .track.is-downloaded[data-id="laptop:c1"]')).toHaveCount(1, { timeout: 15000 });
  await expect(page.locator('#trackList .track.is-downloaded[data-id="laptop:c2"]')).toHaveCount(0);
});

test('un servidor anterior, sin playlists, sigue funcionando', async ({ page }) => {
  await abrir(page, { listas: false });
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('liquidbrush:laptop-filas') || '[]')).length === 2);
});

test('ofrece lo que ya está en Liquid y baja solo lo que falta', async ({ page }) => {
  const mundo = await abrir(page);
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  const url = 'https://open.spotify.com/playlist/mezcla';
  const base = await page.evaluate(() => {
    const seg = (d) => String(d || '').split(':').reduce((n, x) => n * 60 + Number(x), 0);
    const t = window.liquidEstado.tracks.find((x) => !x.id.startsWith('laptop:') && x.artist && /^[\w ]{6,}$/.test(x.title) && seg(x.duration) > 60);
    return { id: t.id, titulo: t.title, artista: t.artist, segundos: seg(t.duration) };
  });
  await page.route(`${URL_LAPTOP}/api/mirar`, (route) => (route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: CORS })
    : route.fulfill({ headers: CORS, json: { id: 'a'.repeat(32), nombre: 'Mezcla', canciones: [
      { n: 0, titulo: base.titulo, artista: base.artista, album: '', segundos: base.segundos },
      { n: 1, titulo: 'Zxqv Inexistente', artista: 'Nadie Qwx', album: '', segundos: 200 }] } })));
  await page.evaluate((u) => { document.getElementById('laptopEnlace').value = u; window.liquidLaptop.agregar(); }, url);
  await page.locator('.laptop-oferta .btn-primary', { hasText: 'bajar 1' }).click();
  await page.locator('#laptopClave input[type="password"]').fill('clave');
  await page.locator('#laptopClave button[type="submit"]').click();
  await expect.poll(() => mundo.posts).toEqual([{ url, clave: 'clave', nombre: '', mirada: 'a'.repeat(32), reusar: { 0: base.id } }]);
});

test('la dirección viaja en la cuenta, sin contraseña ni pase', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(() => {
    const sube = window.liquidLaptop.paraCuenta();
    window.liquidLaptop.guardar(null);
    localStorage.removeItem('liquidbrush:laptop-cuenta');
    window.liquidLaptop.desdeCuenta(sube);
    return { sube, puesta: document.getElementById('laptopUrl').value };
  });
  expect(r.sube).toHaveLength(2);
  expect(r.sube[1]).toBe(URL_LAPTOP);
  expect(JSON.stringify(r.sube)).not.toContain('pase');
  expect(r.puesta).toBe(URL_LAPTOP);
  await expect(page.locator('.toast', { hasText: 'Tu laptop está en tu cuenta' })).toBeVisible();
});
