// v128: centro de descargas — panel propio, cola en segundo plano, isla y mantener al día
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.use({ serviceWorkers: 'block' });
const trama = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), Buffer.alloc(413)]);
const mp3 = Buffer.concat(Array.from({ length: 120 }, () => trama));
const CANCIONES = JSON.parse(readFileSync(new URL('../musica/pepper.json', import.meta.url), 'utf8')).slice(0, 7);
const IDS = CANCIONES.map((t) => `pepper:${t.id}`);
const guardadas = (page) => page.evaluate(async () => (await (await caches.open('liquidbrush-audio')).keys()).length);

// El servidor de música espera a que se le deje pasar: así se ve la cola a medias
async function abrir(page, { cuantas = 6, retener = false, falla = false } = {}) {
  const servidor = { abierto: !retener, falla, pedidas: 0 };
  await page.addInitScript((ids) => {
    if (localStorage.getItem('liquidbrush:playlists')) return;
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    localStorage.setItem('liquidbrush:playlists', JSON.stringify([{ id: 'dl1', name: 'Para el avión', trackIds: ids, emoji: 'note', color: '#8a93a6', createdAt: Date.now() }]));
  }, IDS.slice(0, cuantas));
  await page.route(/lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|workers\.dev|fonts\./, (r) => r.abort());
  await page.route(/r2\.dev/, async (route) => {
    const headers = { 'Content-Type': 'audio/mpeg', 'Access-Control-Allow-Origin': '*', 'Content-Length': String(mp3.length) };
    if (route.request().method() === 'HEAD') return route.fulfill({ status: 200, headers, body: '' });
    servidor.pedidas++;
    while (!servidor.abierto) await new Promise((r) => setTimeout(r, 40));
    if (servidor.falla && decodeURI(route.request().url()).endsWith(CANCIONES[0].src)) return route.fulfill({ status: 404, headers, body: '' }).catch(() => {});
    return route.fulfill({ status: 200, headers, body: mp3 }).catch(() => {});
  });
  await page.goto('./');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await page.evaluate(() => document.querySelector('.tab[data-view="playlists"]').click());
  await page.locator('#playlistGrid .pl-card', { hasText: 'Para el avión' }).first().click();
  return servidor;
}
const panel = (page) => page.locator('#descargasDialog');

test('descargar abre el panel de Liquid, baja por detrás y la isla dice por cuál va', async ({ page }) => {
  let nativas = 0;
  page.on('dialog', (d) => { nativas++; d.dismiss(); });
  const servidor = await abrir(page, { retener: true });
  await page.locator('.playlist-download').click();
  await expect(panel(page)).toContainText('¿Descargar «Para el avión»?');
  await expect(panel(page)).toContainText('6 canciones');
  await panel(page).getByRole('button', { name: 'Descargar', exact: true }).click();
  await expect(panel(page)).not.toBeVisible();
  // Se puede seguir usando la app con la descarga en marcha
  const isla = page.locator('#descargaIsla');
  await expect(isla).toBeVisible();
  await expect(isla).toHaveAttribute('aria-label', /1 de 6/);
  await page.evaluate(() => document.querySelector('.tab[data-view="library"]').click());
  await expect(isla).toBeVisible();
  // La isla abre la cola
  await isla.click();
  await expect(panel(page).locator('.dl-lista .dl-fila')).toHaveCount(6);
  await expect(panel(page).locator('.dl-fila.is-bajando')).toHaveCount(3);
  servidor.abierto = true;
  await expect(page.locator('.toast').first()).toContainText('«Para el avión» lista para escuchar sin conexión');
  await expect(panel(page).locator('.dl-guardadas .dl-fila')).toHaveCount(6);
  await expect(isla).toBeHidden({ timeout: 8000 });
  expect(await guardadas(page)).toBe(6);
  expect(nativas).toBe(0);
});

test('pausar, adelantar una, quitar otra y seguir', async ({ page }) => {
  const servidor = await abrir(page, { retener: true });
  await page.locator('.playlist-download').click();
  await panel(page).locator('[data-dl="empezar"]').click();
  await page.locator('#descargaIsla').click();
  await panel(page).getByRole('button', { name: 'Pausar' }).click();
  await expect(panel(page).locator('.dl-ritmo')).toHaveText('En pausa');
  await expect(panel(page).locator('.dl-fila.is-bajando')).toHaveCount(0);
  const ultima = await panel(page).locator('.dl-fila').last().getAttribute('data-id');
  await panel(page).locator('.dl-fila').last().locator('[data-dl="primero"]').click();
  await expect(panel(page).locator('.dl-fila').first()).toHaveAttribute('data-id', ultima);
  await panel(page).locator('.dl-fila').nth(1).locator('[data-dl="quitar"]').click();
  await expect(panel(page).locator('.dl-lista .dl-fila')).toHaveCount(5);
  // La pausa se recuerda al volver a abrir
  servidor.abierto = true;
  await panel(page).getByRole('button', { name: 'Seguir' }).click();
  await expect.poll(() => guardadas(page)).toBe(5);
});

test('las que fallan se quedan apuntadas y se reintentan', async ({ page }) => {
  const servidor = await abrir(page, { cuantas: 3, falla: true });
  await page.locator('.playlist-download').click();
  await panel(page).locator('[data-dl="empezar"]').click();
  await expect(page.locator('.toast').first()).toContainText('no se pudo descargar');
  expect(await guardadas(page)).toBe(2);
  servidor.falla = false;
  await page.locator('.toast button', { hasText: 'Reintentar' }).first().click();
  await expect.poll(() => guardadas(page)).toBe(3);
});

test('mantener al día: lo que se añade a la playlist se baja solo', async ({ page }) => {
  await abrir(page, { cuantas: 2 });
  await page.locator('.playlist-download').click();
  await panel(page).locator('.setting', { hasText: 'Mantener al día' }).click();
  await panel(page).locator('[data-dl="empezar"]').click();
  await expect.poll(() => guardadas(page)).toBe(2);
  await page.evaluate((id) => {
    const l = JSON.parse(localStorage.getItem('liquidbrush:playlists'));
    l[0].trackIds.push(id);
    localStorage.setItem('liquidbrush:playlists', JSON.stringify(l));
  }, IDS[2]);
  await page.reload();
  await expect.poll(() => guardadas(page), { timeout: 20000 }).toBe(3);
});

test('cancelar todo pregunta con Liquid y deja lo que ya bajó', async ({ page }) => {
  await abrir(page, { retener: true });
  await page.locator('.playlist-download').click();
  await panel(page).locator('[data-dl="empezar"]').click();
  await page.locator('#descargaIsla').click();
  await panel(page).locator('[data-dl="cancelar-todo"]').click();
  await page.locator('.pregunta-si').click();
  await expect(page.locator('.dl-nada')).toBeVisible();
  await expect(page.locator('#descargaIsla')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:dl-pending') || '[]'))).toEqual([]);
});

test('en el teléfono las hojas se cierran arrastrándolas hacia abajo', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'movil', 'Con el dedo');
  await abrir(page);
  await page.evaluate(() => document.querySelector('.tab[data-view="library"]').click());
  await page.locator('#trackList .track [data-action="add"]').first().click();
  await expect(page.locator('#addDialog')).toBeVisible();
  await page.waitForTimeout(500);
  const caja = await page.locator('.cancion-cab').boundingBox();
  const cdp = await context.newCDPSession(page);
  const toque = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 120, y }] });
  // Un tirón corto y lento no la cierra
  await toque('touchStart', caja.y + 10);
  for (const d of [12, 20, 30, 34]) { await toque('touchMove', caja.y + 10 + d); await page.waitForTimeout(60); }
  await page.waitForTimeout(120);
  await toque('touchMove', caja.y + 45);
  await toque('touchEnd');
  await expect(page.locator('#addDialog')).toBeVisible();
  await toque('touchStart', caja.y + 10);
  for (const d of [12, 60, 130, 220, 300]) await toque('touchMove', caja.y + 10 + d);
  await toque('touchEnd');
  await expect(page.locator('#addDialog')).not.toBeVisible();
});
