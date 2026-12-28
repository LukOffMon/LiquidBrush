import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
const wav = Buffer.alloc(44 + 200 * 4000, 128);
wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(4000, 24); wav.writeUInt32LE(4000, 28);
wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);

async function abrir(page, ajustes = {}) {
  await page.addInitScript((a) => {
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    if (!localStorage.getItem('liquidbrush:settings')) localStorage.setItem('liquidbrush:settings', JSON.stringify(a));
  }, ajustes);
  await page.route(/lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|fonts\.|workers\.dev/, (r) => r.abort());
  await page.route(/r2\.dev/, (r) => {
    const [, desde = 0, hasta] = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '') || [];
    const fin = hasta ? Number(hasta) : wav.length - 1;
    return r.fulfill({ status: 206, contentType: 'audio/wav', body: wav.subarray(Number(desde), fin + 1), headers: { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${desde}-${fin}/${wav.length}` } });
  });
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  // Probar las fuentes de esta copia antes de generar los minificados.
  await page.route(/\/app\.min\.js(\?|$)/, (r) => r.fulfill({ path: 'app.js' }));
  await page.route(/\/styles\.min\.css(\?|$)/, (r) => r.fulfill({ path: 'styles.css' }));
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  return errores;
}

async function menu(page, info, motion = true) {
  const errores = await abrir(page, { ultra: true, motion });
  await page.locator('#trackList .track-main').first().click();
  if (info.project.name === 'movil') await page.evaluate(() => document.querySelector('.player-track, #playerTrack')?.click());
  await page.locator('.mp3-tecla.es-menu').click();
  await expect(page.locator('.mp3-menu')).toBeVisible();
  return errores;
}

test('MP3 conserva las filas al girar y al desplazar la ventana', async ({ page }, info) => {
  const errores = await menu(page, info);
  await page.locator('.mp3-menu-fila b', { hasText: /^Canciones$/ }).click();
  await page.locator('.mp3-menu').press('Home');
  const resultado = await page.locator('.mp3-menu-lista').evaluate((lista) => {
    const caja = lista.closest('.mp3-menu');
    const filas = [...lista.children];
    const contador = caja.querySelector('.mp3-menu-cabeza span');
    const total = filas[0].getAttribute('aria-setsize');
    const cambios = new MutationObserver(() => {});
    cambios.observe(lista, { childList: true, subtree: true });
    const paso = (deltaY) => lista.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true }));
    const coincide = (i) => {
      const elegidas = lista.querySelectorAll('[aria-selected="true"]');
      return elegidas.length === 1 && elegidas[0].id === 'mp3MenuFila' + i &&
        caja.getAttribute('aria-activedescendant') === elegidas[0].id &&
        contador.textContent === (i + 1) + '/' + total;
    };
    let correcto = true;
    for (let i = 0; i < 20; i++) {
      paso(i % 2 ? -1 : 1);
      correcto &&= coincide(i % 2 ? 0 : 1);
    }
    const mutaciones = cambios.takeRecords().length;
    cambios.disconnect();
    for (let i = 0; i < filas.length; i++) paso(1);
    const mismas = filas.every((fila, i) => lista.children[i] === fila && fila.id === 'mp3MenuFila' + (i + 1));
    return { correcto, mutaciones, mismas, final: coincide(filas.length) };
  });
  expect(resultado).toEqual({ correcto: true, mutaciones: 0, mismas: true, final: true });
  expect(errores).toEqual([]);
});

for (const modo of ['normal', 'reducido', 'apagado']) {
  test('MP3 cambia de nivel con movimiento ' + modo, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: modo === 'reducido' ? 'reduce' : 'no-preference' });
    const errores = await menu(page, info, modo !== 'apagado');
    const datos = await page.locator('.mp3-menu-lista').evaluate((lista) => {
      [...lista.querySelectorAll('b')].find((b) => b.textContent === 'Canciones').click();
      const [entrada] = lista.getAnimations();
      lista.closest('.mp3-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      const [salida] = lista.getAnimations();
      return [entrada?.effect.getKeyframes()[0].transform, entrada?.playState,
        salida?.effect.getKeyframes()[0].transform, salida?.effect.getTiming().duration].map((x) => x ?? null);
    });
    expect(datos).toEqual(modo === 'normal' ? ['translateX(24%)', 'idle', 'translateX(-24%)', 140] : [null, null, null, null]);
    expect(errores).toEqual([]);
  });
}

test('MP3 mantiene los dos canales del vúmetro mientras suena', async ({ page }, info) => {
  const errores = await abrir(page, { ultra: true, mp3: { vu: true } });
  await page.locator('#trackList .track-main').first().click();
  if (info.project.name === 'movil') await page.evaluate(() => document.querySelector('.player-track, #playerTrack')?.click());
  const vu = page.locator('#mp3LcdVu');
  await expect(vu.locator('span')).toHaveText([/^I [▮▯]{16}$/, /^D [▮▯]{16}$/]);
  const canales = await vu.evaluateHandle((el) => [...el.children]);
  const tiempo = () => page.evaluate(() => [...document.querySelectorAll('audio')].find((a) => !a.paused)?.currentTime || 0);
  const inicio = await tiempo();
  await expect.poll(tiempo).toBeGreaterThan(inicio + 0.4);
  expect(await vu.evaluate((el, antes) => antes.every((canal, i) => el.children[i] === canal), canales)).toBe(true);
  expect(errores).toEqual([]);
});
