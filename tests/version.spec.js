// v120: al publicar, la página guardada (vieja) se juntaba con el código de la red (nuevo) y la app no arrancaba
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    } catch { /* sin almacenamiento */ }
  });
});

test('con una página guardada de antes de la v119, la app arranca igual', async ({ page }) => {
  await page.route((url) => url.pathname === '/', async (route) => {
    const r = await route.fetch();
    const html = (await r.text())
      .replace(/<select id="pantallaSelect"[\s\S]*?<\/select>/, '')
      .replace(/<(span|div) id="mp3Lcd(Modos|Hora|Verso|Sigue)"[^>]*><\/\1>/g, '');
    await route.fulfill({ response: r, body: html });
  });
  await page.addInitScript(() => localStorage.setItem('liquidbrush:settings', '{"ultra":true}'));
  await page.goto('./');
  await expect(page.locator('#pantallaSelect')).toHaveCount(0);
  await expect(page.locator('#mp3LcdHora')).toHaveCount(0);
  await expect(page.locator('#libCount')).not.toHaveText('0', { timeout: 15000 });
});

test('la página guardada usa el código guardado con ella, no el de la red', async ({ page }) => {
  await page.goto('./');
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, { timeout: 15000 });
  await page.evaluate(async () => {
    const clave = (await caches.keys()).find((k) => k.includes('shell'));
    const cache = await caches.open(clave);
    const { src } = document.querySelector('script[src*=".min.js?v="]');
    await cache.put(src, new Response('window.copiaGuardada = true;', { headers: { 'content-type': 'text/javascript' } }));
  });
  await page.reload();
  expect(await page.evaluate(() => window.copiaGuardada)).toBe(true);
});
