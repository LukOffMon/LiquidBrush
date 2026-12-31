import { test, expect } from '@playwright/test';

/* v137: lo que ahora espera a que Inicio esté pintado tiene que seguir abriéndose al primer toque y desde un enlace.
   Sin límites de tiempo a propósito: la velocidad se mide a mano, no en un servidor compartido. */
test.use({ serviceWorkers: 'block' });

async function abrir(page, ruta = './') {
  await page.addInitScript(() => ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true')));
  await page.route(/r2\.dev|lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|workers\.dev/, (r) => r.abort());
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto(ruta);
  return errores;
}

test('Ajustes trae el panel del Modo MP3 al primer toque, y una sola vez', async ({ page }) => {
  const errores = await abrir(page);
  await page.locator('#settingsBtn').click();
  await expect(page.locator('#settingsDialog')).toBeVisible();
  await expect(page.locator('.mp3-ajustes')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(4500); // el montaje en segundo plano no lo repite
  await expect(page.locator('.mp3-ajustes')).toHaveCount(1);
  expect(errores).toEqual([]);
});

test('primera visita desde un enlace: abre la vista pedida, no Inicio', async ({ page }) => {
  const errores = await abrir(page, './?view=playlists');
  await expect(page.locator('.pl-card:not(.pl-card-new)').first()).toBeVisible();
  await expect(page.locator('.tab.is-active')).toHaveAttribute('data-view', 'playlists');
  // La segunda tanda de datos (lo nuevo, las firmas) no debe devolverlo a Inicio
  await expect.poll(() => page.evaluate(() => localStorage.getItem('liquidbrush:library-idb')), { timeout: 15000 }).toBe('1');
  await expect(page.locator('.tab.is-active')).toHaveAttribute('data-view', 'playlists');
  expect(errores).toEqual([]);
});

test('primera visita desde el enlace de una playlist y de una canción', async ({ page }) => {
  const errores = await abrir(page, './?view=playlists');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  const cancion = await page.evaluate(() => { const t = window.liquidEstado.tracks[40]; return { id: t.id, titulo: t.title }; });
  const playlist = await page.locator('.pl-card:not(.pl-card-new)').first().getAttribute('data-key');
  for (const [ruta, comprobar] of [
    [`./?p=${encodeURIComponent(playlist.split(':').pop())}`, () => expect.poll(() => page.evaluate(() => document.body.dataset.vista)).toBe('playlist')],
    [`./?t=${encodeURIComponent(cancion.id)}`, () => expect(page.locator('#playerTitle, .mini-title').first()).toContainText(cancion.titulo.slice(0, 12))]
  ]) {
    await page.evaluate(async () => { localStorage.clear(); for (const b of await indexedDB.databases()) indexedDB.deleteDatabase(b.name); });
    await page.goto(ruta);
    await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
    await comprobar();
  }
  expect(errores).toEqual([]);
});

test('primera visita: Inicio enseña sus tarjetas y las portadas saltadas se cargan después, una sola vez', async ({ page }) => {
  const pedidas = [];
  page.on('request', (r) => { if (/saltos\.json/.test(r.url())) pedidas.push(r.url()); });
  await abrir(page);
  await expect(page.locator('.home-tile, .home-card').first()).toBeVisible();
  await expect.poll(() => pedidas.length, { timeout: 15000 }).toBe(1);
});
