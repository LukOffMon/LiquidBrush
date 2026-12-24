// v119: selección múltiple, escenario de la letra, diseño elegido y enlace de perfil
import { test, expect } from '@playwright/test';

async function abrir(page, ajustes = {}) {
  await page.addInitScript((a) => {
    try {
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
      if (!localStorage.getItem('liquidbrush:settings')) localStorage.setItem('liquidbrush:settings', JSON.stringify(a));
    } catch { /* sin almacenamiento */ }
  }, ajustes);
  await page.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|fonts\.(googleapis|gstatic)\.com|r2\.dev/, (r) => r.abort());
  await page.goto('./');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
}
const biblioteca = async (page) => {
  await page.evaluate(() => document.querySelector('.tab[data-view="all"], .tab[data-view="library"], .tab[data-view="tracks"]').click());
  await expect(page.locator('#trackList .track').nth(6)).toBeAttached();
};
const cancion = (page, n) => page.locator('#trackList .track .track-main').nth(n);

test('seleccionar varias: teclado y dedo, a la cola y a favoritas', async ({ page }) => {
  await abrir(page);
  await biblioteca(page);
  await cancion(page, 1).click({ modifiers: ['Control'] });
  await cancion(page, 4).click({ modifiers: ['Shift'] });
  await expect(page.locator('.sel-cuenta')).toHaveText('4 canciones');
  await cancion(page, 2).click(); // con la selección abierta, un toque marca o quita
  await expect(page.locator('.sel-cuenta')).toHaveText('3 canciones');
  const ids = await page.locator('#trackList .track.is-elegida').evaluateAll((l) => l.map((x) => x.dataset.id));
  await page.locator('[data-sel="favoritas"]').click();
  await expect(page.locator('.sel-barra')).toBeHidden();
  expect(await page.evaluate((l) => l.every((id) => window.liquidEstado.favorites.has(id)), ids)).toBe(true);
  // Desde el botón de la lista, y Esc la cierra
  await page.locator('#listInfo button', { hasText: 'Seleccionar' }).click();
  await cancion(page, 0).click();
  await expect(page.locator('.sel-cuenta')).toHaveText('1 canción');
  await page.keyboard.press('Escape');
  await expect(page.locator('.sel-barra')).toBeHidden();
  await expect(page.locator('.track.is-elegida')).toHaveCount(0);
});

test('poner la selección hace una cola solo con esas canciones', async ({ page }) => {
  await abrir(page);
  await biblioteca(page);
  await cancion(page, 0).click({ modifiers: ['Control'] });
  await cancion(page, 3).click({ modifiers: ['Control'] });
  const ids = await page.locator('#trackList .track.is-elegida').evaluateAll((l) => l.map((x) => x.dataset.id));
  await page.locator('[data-sel="poner"]').click();
  await expect.poll(() => page.evaluate(() => [...window.liquidEstado.queue].sort())).toEqual([...ids].sort());
});

test('el escenario enseña la cola y cambia de canción con un toque', async ({ page }) => {
  await abrir(page);
  await biblioteca(page);
  await cancion(page, 1).click();
  await page.waitForFunction(() => window.liquidEstado.currentTrack);
  await page.evaluate(() => document.querySelector('.plus-karaoke').click());
  const d = page.locator('dialog.karaoke[open]');
  await expect(d.locator('.esc-carta.is-actual')).toHaveCount(1);
  const antes = await page.evaluate(() => window.liquidEstado.queueIndex);
  await d.locator('.esc-carta.is-actual + .esc-carta').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.liquidEstado.queueIndex)).toBe(antes + 1);
  await d.locator('.esc-vista').click();
  await d.locator('.esc-estilo[data-escenario="letra"]').click();
  await expect(d.locator('.esc-cartas')).toBeHidden();
  await expect(d.locator('.karaoke-line').first()).toBeAttached();
});

test('diseño de teléfono elegido a mano', async ({ page }) => {
  await abrir(page, { pantalla: 'movil' });
  const r = await page.evaluate(() => {
    const nav = document.querySelector('.nav-btn[data-nav="search"]');
    return { nav: nav.getBoundingClientRect().height > 0, desborda: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  expect(r.nav).toBe(true);
  expect(r.desborda).toBeLessThanOrEqual(1);
});

test('el enlace de perfil llega a la app y no se repite al recargar', async ({ page }) => {
  await abrir(page);
  await page.goto('./s/perfil.html#perfil=ana_01');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await expect.poll(() => page.evaluate(() => location.hash + location.search)).toBe('');
});
