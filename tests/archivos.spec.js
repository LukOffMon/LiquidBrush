// v109 (F5): tus archivos. Canciones del propio dispositivo (elegidas, en carpeta o soltadas) entran en Liquid
// con sus etiquetas y portada, suenan desde el dispositivo (también sin conexión), aparecen al buscar y se
// pueden quitar. Los archivos de prueba son tonos de 3 s generados con ffmpeg (tests/archivos/).
import { test, expect } from '@playwright/test';
import { pulsar } from './ayuda.js';
import path from 'node:path';
import fs from 'node:fs';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), 'archivos');
const ARCHIVOS = fs.readdirSync(DIR).map((f) => path.join(DIR, f));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    } catch { /* sin almacenamiento */ }
  });
  await page.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org|fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
});

const fila = (page, titulo) => page.locator('#trackList .track', { has: page.locator('.track-title', { hasText: titulo }) });

async function anadir(page) {
  await page.goto('./?view=library');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  await pulsar(page, '[data-action="mis-archivos"]');
  await expect(page.locator('#archivosDialog')).toBeVisible();
  await page.locator('#archivosInput').setInputFiles(ARCHIVOS);
  await expect(page.locator('.toast').last()).toContainText('añadidas', { timeout: 20000 });
}

test('elegir canciones: entran con sus etiquetas, portada y duración, y se ven en «Tus archivos»', async ({ page }) => {
  const aac = await page.evaluate(() => document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '');
  await anadir(page);
  const esperadas = aac ? 5 : 4;
  // El de texto no cuenta; si este navegador no reproduce AAC, el M4A se avisa en vez de guardarse
  await expect(page.locator('.toast').last()).toContainText(`${esperadas} canciones añadidas`);
  if (!aac) await expect(page.locator('.toast').last()).toContainText('1 no se puede reproducir');
  await expect(page.locator('.archivos-total')).toContainText(`${esperadas} canciones`);
  await page.locator('[data-action="archivos-ver"]').click();
  await expect(page.locator('#archivosDialog')).toBeHidden();
  await expect(page.locator('.chip[data-value="files"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#trackList .track')).toHaveCount(esperadas);

  // ID3 (MP3) con «ñ» y tildes, portada incrustada y duración
  const rio = fila(page, 'Río de Prueba');
  await expect(rio.locator('.track-artist')).toContainText('Banda Ñandú');
  await expect(rio).toContainText('0:03');
  await expect(rio.locator('img').first()).toHaveAttribute('src', /^blob:/);
  // FLAC (Vorbis comments) y Opus (OpusTags)
  await expect(fila(page, 'Granito').locator('.track-artist')).toContainText('Los Cantos');
  await expect(fila(page, 'Niebla Fina').locator('.track-artist')).toContainText('Eco Norte');
  // MP4/M4A con el «moov» al final del archivo
  if (aac) await expect(fila(page, 'Mareas').locator('.track-artist')).toContainText('Lía Costa');
  // Sin etiquetas: del nombre «07 - Autor Suelto - Canción sin etiquetas.wav»
  await expect(fila(page, 'Canción sin etiquetas').locator('.track-artist')).toContainText('Autor Suelto');

  // Suena desde el propio dispositivo (blob:) y avanza
  await rio.locator('.track-main').click();
  await expect.poll(() => page.evaluate(() => {
    const a = [...document.querySelectorAll('audio')].find((x) => /^blob:/.test(x.getAttribute('src') || '') && !x.paused);
    return a ? a.currentTime : 0;
  }), { timeout: 10000 }).toBeGreaterThan(0.5);
  await expect(page.locator('#miniTitle')).toHaveText('Río de Prueba');
});

test('sin conexión: siguen ahí, aparecen al buscar y suenan', async ({ page, context }) => {
  await anadir(page);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, { timeout: 15000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#libCount')).not.toHaveText('0', { timeout: 10000 });
  await page.locator('#searchInput').fill('granito');
  await expect(fila(page, 'Granito')).toBeVisible({ timeout: 10000 });
  await fila(page, 'Granito').locator('.track-main').click();
  await expect.poll(() => page.evaluate(() => {
    const a = [...document.querySelectorAll('audio')].find((x) => /^blob:/.test(x.getAttribute('src') || '') && !x.paused);
    return a ? a.currentTime : 0;
  }), { timeout: 10000 }).toBeGreaterThan(0.5);
  await context.setOffline(false);
});

test('se quitan una a una o todas, y lo repetido no se duplica', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await anadir(page);
  // Otra vez lo mismo: no se duplica
  await page.locator('#archivosInput').setInputFiles(ARCHIVOS.filter((f) => /rio\.mp3$/.test(f)));
  await expect(page.locator('.toast').last()).toContainText('1 ya estaba');
  await page.locator('[data-action="archivos-ver"]').click();
  const antes = await page.locator('#trackList .track').count();
  // Una: desde su menú +
  await fila(page, 'Granito').locator('[data-action="add"]').click();
  await expect(page.locator('#addDownload')).toContainText('Quitar de tus archivos');
  await page.locator('#addDownload').click();
  await expect(page.locator('.toast').last()).toContainText('Quitada «Granito»');
  await expect(page.locator('#trackList .track')).toHaveCount(antes - 1);
  expect(await page.evaluate(async () => (await (await caches.open('liquidbrush-archivos')).keys()).filter((r) => !r.url.includes('/portada/')).length)).toBe(antes - 1);
  // Todas
  await pulsar(page, '[data-action="mis-archivos"]');
  await page.locator('[data-action="archivos-quitar"]').click();
  await expect(page.locator('.toast').last()).toContainText('se quitaron');
  expect(await page.evaluate(async () => (await (await caches.open('liquidbrush-archivos')).keys()).length)).toBe(0);
  await expect(page.locator('.chip[data-value="files"]')).toHaveCount(0);
});

test('soltar canciones en la ventana las añade', async ({ page }) => {
  await page.goto('./?view=library');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  const b64 = fs.readFileSync(path.join(DIR, 'rio.mp3')).toString('base64');
  await page.evaluate((datos) => {
    const bytes = Uint8Array.from(atob(datos), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'rio.mp3', { type: 'audio/mpeg' }));
    document.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true }));
    document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, b64);
  await expect(page.locator('.toast').last()).toContainText('Añadida «Río de Prueba»', { timeout: 15000 });
  await expect(page.locator('.soltar-capa')).toBeHidden();
});

test('si se pierde la lista rápida, se rehace desde las copias guardadas', async ({ page }) => {
  await anadir(page);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('liquidbrush', 1);
    req.onsuccess = () => {
      const tx = req.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').delete('mis-archivos');
      tx.oncomplete = () => { req.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  }));
  await page.goto('./?view=library');
  await expect(page.locator('.chip[data-value="files"]')).toBeVisible({ timeout: 10000 });
  await page.locator('.chip[data-value="files"]').click();
  await expect(fila(page, 'Río de Prueba')).toBeVisible();
  await expect(fila(page, 'Río de Prueba').locator('.track-artist')).toContainText('Banda Ñandú');
});
