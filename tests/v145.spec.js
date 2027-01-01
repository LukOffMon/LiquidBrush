// v145 · Carga, respuesta de la partitura y controles sin puntería.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (r) => r.abort());
});

async function abrir(page) {
  await page.goto('./?view=library');
  await expect(page.locator('#trackList .track').first()).toBeVisible();
}

test('si una copia comprimida está dañada solo se recupera su original', async ({ page }) => {
  const originales = [];
  page.on('request', (r) => {
    const ruta = new URL(r.url()).pathname;
    if (/\/(musica\/\w+|catalog)\.json$/.test(ruta)) originales.push(ruta);
  });
  await page.route('**/salt.json.gz', (r) => r.fulfill({ body: 'incompleto' }));
  await abrir(page);
  expect(originales).toEqual(['/musica/salt.json']);
  const salt = JSON.parse(readFileSync('musica/salt.json', 'utf8'));
  expect(await page.evaluate(() => window.liquidEstado.tracks.filter((t) => t.id.startsWith('salt:')).length)).toBe(salt.length);
});

test('sin descompresión se conservan las canciones y la cola', async ({ page }) => {
  await page.addInitScript(() => { window.DecompressionStream = undefined; });
  await abrir(page);
  expect(await page.evaluate(() => window.liquidEstado.tracks.length)).toBeGreaterThan(4000);
  await page.keyboard.press('q');
  await expect(page.locator('#queueList .queue-play').first()).toBeVisible();
  const quitar = page.locator('#queueList .queue-remove').first();
  await page.locator('#queueDialog').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  for (const lado of ['height', 'width']) expect((await quitar.boundingBox())[lado]).toBeGreaterThanOrEqual(44);
});

test('teclado en Sonando y en la letra, con regreso al origen', async ({ page, isMobile }) => {
  await abrir(page);
  const mini = page.locator('.player-track');
  await mini.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(isMobile ? '#npClose' : '#npContext')).toBeFocused();
  if (isMobile) {
    await page.keyboard.press('Escape');
    await expect(mini).toBeFocused();
    await page.keyboard.press('l');
    await expect(page.locator('#lyricsPanel summary')).toBeFocused();
  }
});

test('deslizar en el título, cancelar y no mover con reducción de movimiento', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Solo en la hoja del teléfono');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  await page.locator('.player-track').click();
  const titulo = page.locator('#npTitle');
  await expect(titulo).toBeVisible();
  const actual = () => page.evaluate(() => window.liquidEstado.currentTrack.id);
  const antes = await actual();
  const deslizar = (fin) => titulo.evaluate((el, tipo) => {
    for (const [evento, x] of [['touchstart', 230], ['touchmove', 110], [tipo, 94]]) {
      const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 200 });
      el.dispatchEvent(new TouchEvent(evento, { bubbles: true, touches: [t], changedTouches: [t] }));
    }
  }, fin);
  await deslizar('touchcancel');
  expect(await actual()).toBe(antes);
  await deslizar('touchend');
  expect(await actual()).not.toBe(antes);
  expect(await page.locator('#cover').evaluate((el) => el.getAnimations().length)).toBe(0);
});

test('la luz sigue la partitura guardada y se apaga al pausar', async ({ page }) => {
  // En un equipo modesto (como el de CI) la luz descansa a propósito: aquí se prueba uno normal
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 });
  });
  // Audio de prueba en silencio. La lectura de bandas procede de IndexedDB.
  const wav = Buffer.alloc(44 + 8000 * 20, 128);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  await page.route(/r2\.dev\/.*\.mp3/i, (r) => r.fulfill({ contentType: 'audio/wav', body: wav, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await abrir(page);
  const fila = page.locator('#trackList .track').nth(2);
  const id = await fila.getAttribute('data-id');
  await page.evaluate((clave) => new Promise((ok, fallo) => {
    const solicitud = indexedDB.open('liquidbrush', 1);
    solicitud.onsuccess = () => {
      const db = solicitud.result;
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put({ v: 1, fps: 20, secciones: [], dur: 20, inicio: 0, fin: 10, golpes: [1], bandas: new Uint8Array(1600).fill(192), forma: new Uint8Array(400).fill(192) }, 'partitura:' + clave);
      tx.oncomplete = () => { db.close(); ok(); };
      tx.onerror = fallo;
    };
  }), id);
  await fila.locator('.track-main').click();
  const marco = page.locator('.cover-wrap');
  await expect.poll(() => marco.evaluate((el) => Number(el.style.getPropertyValue('--energia')))).toBeCloseTo(0.75, 1);
  await page.locator('#playBtn').click();
  await expect(page.locator('body')).not.toHaveClass(/is-playing/);
  await expect.poll(() => marco.evaluate((el) => getComputedStyle(el, '::after').opacity)).toBe('0');
});
