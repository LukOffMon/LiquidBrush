import { test, expect } from '@playwright/test';
import { pulsar } from './ayuda.js';

test.use({ serviceWorkers: 'block', locale: 'es-ES' });

async function abrir(page, ruta = './') {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.addInitScript(() => ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true')));
  await page.route(/r2\.dev|lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|workers\.dev/, (r) => r.abort());
  await page.goto(ruta);
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  return errores;
}

async function elegir(page, cual, texto) {
  const punta = page.locator(`.camino-extremo[data-cual="${cual}"]`);
  if (await punta.getAttribute('aria-expanded') !== 'true') await punta.click();
  await page.locator('.camino-buscador input').fill(texto);
  const opcion = page.locator('.camino-opcion', { hasText: texto }).first();
  await opcion.click();
}

test('Camino: une dos canciones lejanas sin repetir, y se reproduce y se guarda en orden', async ({ page }) => {
  const errores = await abrir(page);
  await page.locator('.camino-card').click();
  const hoja = page.locator('.camino-sheet[open]');
  await expect(hoja).toBeVisible();
  await elegir(page, 'a', 'José José');
  await elegir(page, 'b', 'Metallica');
  const pasos = hoja.locator('.camino-paso');
  await expect(pasos).toHaveCount(12);
  await expect(pasos.first()).toContainText('José José');
  await expect(pasos.first()).toContainText('Sales de aquí');
  await expect(pasos.last()).toContainText('Metallica');
  // Entre un bolero y el metal hay estilos de por medio: no es un salto
  expect(await hoja.locator('.es-cambio').count()).toBeGreaterThan(4);
  const titulos = await pasos.locator('b').allTextContents();
  expect(new Set(titulos).size).toBe(titulos.length);

  await hoja.locator('.chip', { hasText: '20' }).click();
  await expect(pasos).toHaveCount(20);
  await hoja.locator('.chip', { hasText: '8' }).click();
  await expect(pasos).toHaveCount(8);
  const ocho = await pasos.locator('b').allTextContents();

  await hoja.locator('[data-action="guardar"]').click();
  await expect(hoja).toHaveCount(0);
  const guardada = await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:playlists')).at(-1));
  expect(guardada.name).toContain('Camino:');
  expect(guardada.trackIds).toHaveLength(8);

  // Al volver sigue la misma ruta, y se reproduce entera desde el principio
  await page.locator('.camino-card').click();
  await expect(pasos).toHaveCount(8);
  await page.locator('.camino-sheet [data-action="poner"]').click();
  await expect(page.locator('#miniTitle')).toContainText(ocho[0]);
  expect(errores).toEqual([]);
});

test('Camino desde el menú de una canción sale de esa canción', async ({ page }) => {
  await abrir(page, './?view=library');
  const fila = page.locator('.track').nth(3);
  const nombre = (await fila.locator('.track-title').first().textContent()).trim().split(/\s{2,}/)[0];
  await fila.locator('[data-action="add"], .add-btn').first().click();
  await page.locator('#addCamino').click();
  const punta = page.locator('.camino-extremo[data-cual="a"] .camino-texto b');
  await expect(punta).toBeVisible();
  expect(nombre).toContain(await punta.textContent());
  await expect(page.locator('.camino-opcion')).toHaveCount(6);
});

test('el temporizador se lee: la opción puesta contrasta y ningún texto se sale', async ({ page }) => {
  await abrir(page);
  await page.locator('#sleepBtn').evaluate((b) => b.click());
  await expect(page.locator('#sleepOptions .is-active')).toBeVisible();
  const salidos = await page.locator('#sleepOptions .btn').evaluateAll((l) => l.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
  expect(salidos).toEqual([]);
  const [activo, normal] = await page.evaluate(() => ['.is-active', ':not(.is-active)'].map((s) => getComputedStyle(document.querySelector(`#sleepOptions .btn${s}`)).backgroundColor));
  expect(activo).not.toBe(normal);
});

test('una playlist enseña lo principal y guarda el resto en «⋯»', async ({ page }) => {
  await abrir(page, './?view=playlists');
  await page.locator('[data-action="open-playlist"]:visible').first().click();
  await expect(page.locator('.pl-detail .acc-mas')).toBeVisible();
  await expect(page.locator('.pl-detail [data-action="export-m3u"]')).toBeHidden();
  expect(await page.locator('.pl-actions > button:visible').count()).toBeLessThanOrEqual(8);
  await pulsar(page, '.pl-detail [data-action="hide-playlist"]');
  await expect(page.locator('.hoja-mas[open]')).toHaveCount(0);
});
