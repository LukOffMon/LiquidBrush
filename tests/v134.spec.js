// v134: la sesión no se cierra sola, la sincronización no pierde nada y la versión se ve en Ajustes
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';

const API = 'https://liquid-cuentas.liquidbulletofficial.workers.dev';
const VERSION = /const VERSION = '(v\d+)'/.exec(readFileSync('sw.js', 'utf8'))[1];
const enSeg = (s) => Math.floor(Date.now() / 1000) + s;
const sesionCon = (renovacion, caducaPase) => ({ pase: `pase-${renovacion}`, renovacion, caducaPase, caducaSesion: enSeg(9e5), perfil: { correo: 'yo@ejemplo.test', nombre: 'Yo' }, ultimaSync: 0 });

// Servidor de cuentas de mentira: un token de renovación vigente, como el de verdad, y los archivos en memoria
function servidor(vigente) {
  const s = { vigente, n: 0, renovaciones: 0, archivos: {}, lento: 0 };
  s.atender = async (route) => {
    const req = route.request();
    const ruta = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'ETag' };
    const json = (status, cuerpo, h = {}) => route.fulfill({ status, json: cuerpo, headers: { ...cors, ...h } });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (ruta === '/') return json(200, { ok: true, version: '1.11.1' });
    if (ruta === '/renovar') {
      s.renovaciones++;
      if (req.postDataJSON().renovacion !== s.vigente) return json(401, { ok: false, error: 'sesion_caducada' });
      s.vigente = `r${++s.n}`;
      return json(200, { ok: true, sesion: { pase: `pase-${s.vigente}`, renovacion: s.vigente, caducaPase: enSeg(900), caducaSesion: enSeg(9e5) } });
    }
    if (!ruta.startsWith('/datos')) return json(404, { ok: false, error: 'no_encontrado' });
    if (req.method() === 'GET') {
      const a = s.archivos[ruta];
      return a ? route.fulfill({ status: 200, body: gzipSync(JSON.stringify(a)), headers: { ...cors, 'content-type': 'application/gzip', etag: '"1"' } }) : json(200, { ok: true, vacio: true });
    }
    s.archivos[ruta] = JSON.parse(gunzipSync(req.postDataBuffer()).toString());
    if (s.lento) await new Promise((r) => { setTimeout(r, s.lento); });
    return json(200, { ok: true }, { ETag: '"1"' });
  };
  return s;
}

async function preparar(context, srv, guardado = {}) {
  await context.addInitScript((datos) => {
    if (localStorage.getItem('liquidbrush:tour')) return;
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    Object.entries(datos).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
  }, guardado);
  await context.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|r2\.dev/, (r) => r.abort());
  if (srv) await context.route(`${API}/**`, srv.atender);
}
const lista = (page) => page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
const guardada = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:cuenta') || 'null'));

test.describe('sesión y sincronización', () => {
  test.use({ serviceWorkers: 'block' });

  test('dos pestañas: la que tiene el token viejo usa el nuevo y nadie pierde la sesión', async ({ page, context }) => {
    const srv = servidor('r0');
    await preparar(context, srv, { 'liquidbrush:cuenta': sesionCon('r0', enSeg(30)) });
    await page.goto('./');
    await lista(page);
    const otra = await context.newPage();
    await otra.goto('./');
    await lista(otra);
    await expect.poll(async () => (await guardada(page))?.ultimaSync, { timeout: 15000 }).toBeGreaterThan(0);
    await page.waitForTimeout(4000);
    expect(srv.renovaciones).toBe(1);
    expect((await guardada(otra)).renovacion).toBe(srv.vigente);
    await expect(page.locator('#cuentaBtn')).toHaveClass(/is-sesion/);
    await expect(otra.locator('#cuentaBtn')).toHaveClass(/is-sesion/);
  });

  test('un fallo de red al renovar no cierra la sesión', async ({ page, context }) => {
    const srv = servidor('r0');
    await preparar(context, srv, { 'liquidbrush:cuenta': sesionCon('r0', enSeg(-10)) });
    await context.route(`${API}/renovar`, (r) => r.abort());
    await page.goto('./');
    await lista(page);
    await expect(page.locator('#cuentaBtn')).toHaveAttribute('data-estado', 'error', { timeout: 15000 });
    expect((await guardada(page)).renovacion).toBe('r0');
  });

  test('una favorita se sube sola, y la que se marca mientras se sube no se pierde', async ({ page, context }) => {
    const srv = servidor('r0');
    await preparar(context, srv, { 'liquidbrush:cuenta': sesionCon('r0', enSeg(9e4)) });
    await page.goto('./');
    await lista(page);
    await expect.poll(async () => (await guardada(page))?.ultimaSync, { timeout: 15000 }).toBeGreaterThan(0);
    await page.evaluate(() => document.querySelector('.tab[data-view="all"], .tab[data-view="library"], .tab[data-view="tracks"]').click());
    const fav = page.locator('#trackList .track .fav-btn');
    srv.lento = 2500;
    await fav.nth(0).dispatchEvent('click');
    await expect.poll(() => Object.keys(srv.archivos['/datos']?.f || {}).length, { timeout: 15000 }).toBe(1);
    await fav.nth(1).dispatchEvent('click'); // la subida sigue en marcha
    await expect.poll(() => Object.keys(srv.archivos['/datos'].f).length, { timeout: 20000 }).toBe(2);
    expect(await page.evaluate(() => window.liquidEstado.favorites.size)).toBe(2);
  });

  test('un dispositivo que no conoce una canción no la quita de la cuenta', async ({ page, context }) => {
    const srv = servidor('r0');
    // «pffffff» es una canción más nueva que la lista de este dispositivo
    srv.archivos['/datos'] = { v: 1, t: 1, f: { pffffff: 1000 }, pl: [{ i: 'mia', n: 'Mía', e: 'ic:disc', c: '#fff', f: '', k: ['pffffff'], t: 3000000, cr: 1 }] };
    await preparar(context, srv, { 'liquidbrush:cuenta': sesionCon('r0', enSeg(9e4)) });
    await page.goto('./');
    await lista(page);
    const sincronizada = async (desde) => expect.poll(async () => (await guardada(page))?.ultimaSync, { timeout: 15000 }).toBeGreaterThan(desde);
    await sincronizada(0);
    // Otra vuelta, ya con todo aplicado aquí: antes subía la playlist vacía
    const primera = (await guardada(page)).ultimaSync;
    await page.waitForTimeout(1100);
    await page.reload();
    await lista(page);
    await sincronizada(primera);
    expect(srv.archivos['/datos'].f.pffffff).toBeGreaterThan(0);
    expect(srv.archivos['/datos'].pl[0].k).toEqual(['pffffff']);
  });
});

test.describe('versión', () => {
  const abrirVersion = async (page) => {
    await page.locator('#settingsBtn').click();
    await page.locator('[data-ajuste="version"]').click();
  };

  test('Ajustes dice la versión y que está al día', async ({ page, context }) => {
    await preparar(context);
    await page.goto('./');
    await lista(page);
    await expect(page.locator('[data-ajuste="version"] .aj-estado')).toContainText(VERSION);
    await abrirVersion(page);
    await expect(page.locator('#versionActual')).toHaveText(VERSION);
    await page.locator('#versionBuscar').click();
    await expect(page.locator('#versionEstado')).toHaveText('Tienes la última versión.');
    await expect(page.locator('#versionAplicar')).toBeHidden();
  });

  test('si el service worker no se instala, el botón de actualizar sale igual y trae la página nueva', async ({ page, context }) => {
    await preparar(context);
    await page.goto('./');
    await lista(page);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, { timeout: 20000 });
    await context.route(/\/sw\.js\?t=/, (r) => r.fulfill({ contentType: 'text/javascript', body: "const VERSION = 'v9999';" }));
    await abrirVersion(page);
    await page.locator('#versionBuscar').click();
    await expect(page.locator('#versionEstado')).toHaveText('Hay una versión nueva: v9999');
    await expect(page.locator('#updateBanner')).toBeVisible();
    // La página guardada es la vieja: actualizar la cambia por la de la web
    await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys()).find((k) => k.includes('shell')));
      for (const q of await cache.keys()) if (/\/(index\.html)?$/.test(new URL(q.url).pathname)) await cache.put(q, new Response('<p id="vieja">vieja</p>', { headers: { 'content-type': 'text/html' } }));
    });
    await page.locator('#versionAplicar').click();
    await page.waitForLoadState('load');
    await lista(page);
    await expect(page.locator('#vieja')).toHaveCount(0);
  });
});
