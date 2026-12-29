import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

async function abrir(page, ruta, ajustes = {}) {
  await page.addInitScript((a) => {
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    localStorage.setItem('liquidbrush:settings', JSON.stringify(a));
  }, ajustes);
  await page.route(/r2\.dev|lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|workers\.dev/, (r) => r.abort());
  await page.goto(ruta);
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
}

test('PC: las pestañas caben enteras, también en el modo MP3', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'en el teléfono se deslizan');
  for (const ultra of [false, true]) {
    await abrir(page, './?view=library', { ultra });
    const sobra = await page.locator('.tabs').evaluate((t) => t.scrollWidth - t.clientWidth);
    expect(sobra, ultra ? 'modo MP3' : 'normal').toBeLessThanOrEqual(0);
  }
});

test('en las portadas de Inicio, la etiqueta no pisa el botón de reproducir', async ({ page }) => {
  await abrir(page, './');
  await page.locator('.home-card').first().waitFor();
  const choques = await page.locator('.home-card-art').evaluateAll((l) => l.filter((art) => {
    const [a, b] = ['.home-card-label', '.home-card-play'].map((s) => art.querySelector(s)?.getBoundingClientRect());
    return a && b && a.width && b.width && a.right > b.left;
  }).length);
  expect(choques).toBe(0);
});

test('la gota no se queda parada encima de un botón', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'en el teléfono va por el borde');
  await abrir(page, './?view=library');
  await page.locator('.gota').waitFor();
  // Le quitan el sitio: se pone un botón justo debajo de ella y tiene que apartarse
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const r = document.querySelector('.gota').getBoundingClientRect();
    const b = Object.assign(document.createElement('button'), { id: 'debajo', className: 'icon-btn' });
    b.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:1`;
    document.body.append(b);
  });
  const encima = () => page.evaluate(() => {
    const [a, b] = ['.gota', '#debajo'].map((s) => document.querySelector(s).getBoundingClientRect());
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  });
  await expect.poll(encima, { timeout: 20000 }).toBe(false);
});

test('el menisco: al soltar la barra sale una cola hacia el lado del que vienes, y no con menos movimiento', async ({ page }) => {
  await abrir(page, './?view=library');
  const mover = () => page.evaluate(() => {
    const barra = document.getElementById('progress');
    const audio = document.querySelector('audio');
    Object.defineProperty(audio, 'duration', { configurable: true, value: 200 });
    barra.max = 200;
    barra.value = 120;
    barra.dispatchEvent(new Event('input', { bubbles: true }));
    barra.dispatchEvent(new Event('change', { bubbles: true }));
    const a = document.querySelector('.menisco').getAnimations()[0];
    return a ? a.effect.getKeyframes()[0].transform : null;
  });
  await page.locator('#trackList .track-main').first().click();
  expect(await mover()).toMatch(/scaleX\(-\d/);
  await abrir(page, './?view=library', { motion: false });
  await page.locator('#trackList .track-main').first().click();
  expect(await mover()).toBeNull();
});
