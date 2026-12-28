// v133: conectar a la tele. La tele enseña un código y un QR, y también suena sola. Con el Worker de cuentas de verdad en
// local (cd cuentas && npx wrangler dev --local --port 8787) se prueba el teléfono con la tele; sin él, esas pruebas se
// omiten. AirPlay va simulado (solo existe en Safari).
import { test, expect, devices } from '@playwright/test';

// Sin service worker: si no, a veces pide él la canción a internet y se salta el audio de prueba
test.use({ serviceWorkers: 'block' });
const LOCAL = 'http://127.0.0.1:8787';
const WS = LOCAL.replace(/^http/, 'ws');
const SAMSUNG = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/5.0 TV Safari/537.36';

// La sala de la tele llegó con el Worker 1.11
async function workerLocal() {
  try { return Number((await (await fetch(`${LOCAL}/`)).json()).version.split('.')[1]) >= 11; } catch { return false; }
}
function wavMudo(segundos = 100, rate = 4000) {
  const data = Buffer.alloc(segundos * rate, 128);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate, 28);
  h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
const wav = wavMudo();
async function rutas(context) {
  await context.route(/r2\.dev/, (r) => {
    const [, desde = 0, hasta] = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '') || [];
    const fin = hasta ? Number(hasta) : wav.length - 1;
    return r.fulfill({ status: 206, contentType: 'audio/wav', body: wav.subarray(Number(desde), fin + 1), headers: { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${desde}-${fin}/${wav.length}` } });
  });
  await context.route(/workers\.dev|lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|fonts\./, (r) => r.abort());
}
async function laTele(browser, baseURL, { sala = true } = {}) {
  const c = await browser.newContext({ viewport: { width: 1920, height: 1080 }, userAgent: SAMSUNG, baseURL, serviceWorkers: 'block' });
  if (sala) await c.addInitScript((ws) => { localStorage.setItem('liquidbrush:prueba-salas', JSON.stringify(ws)); }, WS);
  await rutas(c);
  const tv = await c.newPage();
  tv.errores = [];
  tv.on('pageerror', (e) => tv.errores.push(e.message));
  await tv.goto('./');
  await expect(tv).toHaveURL(/\/tv\/$/);
  return tv;
}
async function elTelefono(browser, baseURL) {
  const c = await browser.newContext({ ...devices['Pixel 7'], baseURL, serviceWorkers: 'block', bypassCSP: true });
  await c.addInitScript((ws) => {
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    localStorage.setItem('liquidbrush:prueba-salas', JSON.stringify(ws));
  }, WS);
  await rutas(c);
  return c;
}
const enTv = (tv) => tv.evaluate(() => { const a = document.getElementById('audio'); return { suena: !a.paused, t: a.currentTime, titulo: document.getElementById('titulo').textContent }; });
const enTel = (tel) => tel.evaluate(() => ({ titulo: window.liquidEstado.currentTrack?.title, id: window.liquidEstado.currentTrack?.id, mudo: [...document.querySelectorAll('audio')].every((a) => a.muted), suena: document.body.classList.contains('is-playing') }));
const foto = (p, nombre) => (process.env.CAPTURAS ? p.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` }) : null);

test('la tele suena sola, sin teléfono: una playlist de un clic y botones grandes', async ({ browser, baseURL }, info) => {
  test.skip(info.project.name !== 'escritorio', 'Una sola vez');
  const tv = await laTele(browser, baseURL, { sala: false });
  await expect(tv.locator('.lista')).toHaveCount(8);
  // Sin servidor de salas se dice, y lo demás sigue funcionando
  await expect(tv.locator('#aviso')).toContainText('Sin código por ahora');
  // Con las flechas del mando también se llega a todo
  await tv.locator('.lista').first().focus();
  await tv.keyboard.press('ArrowRight');
  await expect(tv.locator('.lista').nth(1)).toBeFocused();
  await tv.keyboard.press('ArrowDown');
  await expect(tv.locator('.lista').nth(5)).toBeFocused();
  await tv.locator('#mas').click();
  await expect(tv.locator('#pagina')).toContainText('2 /');
  await tv.locator('.lista').nth(2).click();
  await expect(tv.locator('#sonando')).toBeVisible();
  await expect.poll(async () => (await enTv(tv)).t, { timeout: 10000 }).toBeGreaterThan(0.2);

  // Todo lo que se toca es grande, para acertar con un cursor
  for (const b of await tv.locator('#sonando button').all()) expect((await b.boundingBox()).height).toBeGreaterThan(90);
  const primera = (await enTv(tv)).titulo;
  await tv.locator('#sigue').click();
  await expect.poll(async () => (await enTv(tv)).titulo).not.toBe(primera);
  await tv.locator('#atras').click();
  await expect.poll(async () => (await enTv(tv)).titulo).toBe(primera);
  await expect.poll(async () => (await enTv(tv)).t).toBeGreaterThan(0.1);
  const barra = await tv.locator('#barra').boundingBox();
  await tv.mouse.click(barra.x + barra.width / 2, barra.y + barra.height / 2);
  await expect.poll(async () => Math.round((await enTv(tv)).t)).toBeGreaterThan(45);
  await tv.locator('#play').click();
  await expect.poll(async () => (await enTv(tv)).suena).toBe(false);
  await tv.locator('#play').click();
  // Al acabar la canción pasa sola a otra
  await tv.evaluate(() => { const a = document.getElementById('audio'); a.currentTime = a.duration - 0.4; });
  await expect.poll(async () => (await enTv(tv)).titulo, { timeout: 10000 }).not.toBe(primera);
  await tv.locator('#irInicio').click();
  await expect(tv.locator('#volver')).toBeVisible();
  expect(tv.errores).toEqual([]);
  await tv.context().close();
});

test('si la tele no deja sonar, sale un botón enorme y al tocarlo suena', async ({ browser, baseURL }, info) => {
  test.skip(info.project.name !== 'escritorio', 'Una sola vez');
  const tv = await laTele(browser, baseURL, { sala: false });
  await tv.evaluate(() => {
    const de = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (window.tocada) return de.call(this);
      return Promise.reject(new DOMException('no', 'NotAllowedError'));
    };
    document.getElementById('tocar').addEventListener('click', () => { window.tocada = true; }, true);
  });
  await tv.locator('.lista').first().click();
  await expect(tv.locator('#tocar')).toBeVisible();
  await tv.locator('#tocar').click();
  await expect(tv.locator('#tocar')).toBeHidden();
  await expect.poll(async () => (await enTv(tv)).t, { timeout: 10000 }).toBeGreaterThan(0.2);
  await tv.context().close();
});

test('por QR y sin cuenta: el teléfono manda, la Samsung suena, sigue sola y al volver se encuentran', async ({ browser, baseURL }, info) => {
  test.skip(info.project.name !== 'escritorio', 'Una sola vez');
  test.skip(!(await workerLocal()), 'Sin Worker de cuentas 1.11 en local');
  test.setTimeout(90000);
  const tv = await laTele(browser, baseURL);
  await expect(tv.locator('#codigo')).toHaveText(/^[A-Z2-9]{6}$/);
  const codigo = await tv.locator('#codigo').textContent();
  await expect(tv.locator('#qr svg')).toBeVisible();
  await tv.waitForTimeout(800);
  await foto(tv, 'tv-inicio');

  const c1 = await elTelefono(browser, baseURL);
  const tel = await c1.newPage();
  const errores = [];
  tel.on('pageerror', (e) => errores.push(e.message));
  // Lo que abre la cámara al leer el QR
  await tel.goto(`./?tele=${codigo}`);
  await tel.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await expect(tel.locator('input.tele-codigo')).toHaveValue(codigo);
  expect(tel.url()).not.toContain('tele=');
  await foto(tel, 'tel-qr');
  await tel.locator('[data-action="tele-codigo"]').click();
  await expect(tel.locator('.tele-estado')).toContainText('Tele conectada', { timeout: 10000 });
  await expect(tv.locator('#aviso')).toContainText('Teléfono conectado');
  await foto(tel, 'tel-conectado');
  await tel.locator('[data-action="tele-cerrar"]').click();
  await tel.evaluate(() => window.liquidEstado && document.querySelector('[data-view="library"]')?.click());
  await tel.locator('#trackList .track-main').first().click();
  await expect.poll(async () => (await enTv(tv)).titulo, { timeout: 10000 }).toBe((await enTel(tel)).titulo);
  await expect.poll(async () => (await enTv(tv)).t, { timeout: 10000 }).toBeGreaterThan(0.2);
  expect((await enTel(tel)).mudo).toBe(true);
  await tv.waitForTimeout(1500);
  await foto(tv, 'tv-suena');

  // Otra canción y otro segundo desde el teléfono
  await tel.locator('#trackList .track-main').nth(3).click();
  await expect.poll(async () => (await enTv(tv)).titulo).toBe((await enTel(tel)).titulo);
  await tel.evaluate(() => { const a = [...document.querySelectorAll('audio')].find((x) => !x.paused); a.currentTime = 60; });
  await expect.poll(async () => (await enTv(tv)).t).toBeGreaterThan(58);
  // Pausa en la tele: el teléfono también para, y al revés
  await tv.locator('#play').click();
  await expect.poll(async () => (await enTel(tel)).suena).toBe(false);
  await tv.waitForTimeout(1600);
  await tel.evaluate(() => document.getElementById('playBtn').click());
  await expect.poll(async () => (await enTv(tv)).suena).toBe(true);
  // Dos «Siguiente» muy seguidos en la tele: los dos cuentan y el teléfono la sigue
  const antes = (await enTel(tel)).id;
  await tv.locator('#sigue').click();
  await tv.locator('#sigue').click();
  await tv.waitForTimeout(2500);
  expect((await enTel(tel)).id).not.toBe(antes);
  expect((await enTv(tv)).titulo).toBe((await enTel(tel)).titulo);
  // Una playlist elegida en la tele se abre también en el teléfono
  await tv.locator('#irInicio').click();
  await tv.locator('.lista').nth(1).click();
  await expect.poll(() => tel.evaluate(() => window.liquidEstado.queueContext)).toBe(await tv.evaluate(() => fetch('../catalog.json').then((r) => r.json()).then((c) => c.playlists[1].name)));
  await tv.waitForTimeout(2000);
  expect((await enTv(tv)).titulo).toBe((await enTel(tel)).titulo);

  // El teléfono desaparece: la tele acaba la canción y sigue sola con la cola
  const guardado = await tel.evaluate(() => localStorage.getItem('liquidbrush:tele'));
  const ultima = (await enTv(tv)).titulo;
  await tel.close();
  await tv.evaluate(() => { const a = document.getElementById('audio'); a.currentTime = a.duration - 0.5; });
  await expect.poll(async () => (await enTv(tv)).titulo, { timeout: 12000 }).not.toBe(ultima);
  await expect.poll(async () => (await enTv(tv)).suena).toBe(true);
  // Y al volver, el teléfono se pone donde va ella en vez de devolverla atrás o pararla
  expect(guardado).toContain(codigo);
  const sola = (await enTv(tv)).titulo;
  const otra = await c1.newPage();
  await otra.goto('./?view=library');
  await otra.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await expect.poll(() => otra.evaluate(() => window.liquidEstado.currentTrack?.title), { timeout: 15000 }).toBe(sola);
  await otra.waitForTimeout(2000);
  expect((await enTv(tv)).titulo).toBe(sola);
  expect((await enTv(tv)).suena).toBe(true);
  expect([...errores, ...tv.errores]).toEqual([]);
  await c1.close();
  await tv.context().close();
});

test('escribiendo el código, con la tele ya sonando: el teléfono se une sin cortarla; uno que no vale se avisa', async ({ browser, baseURL }, info) => {
  test.skip(info.project.name !== 'escritorio', 'Una sola vez');
  test.skip(!(await workerLocal()), 'Sin Worker de cuentas 1.11 en local');
  test.setTimeout(60000);
  const tv = await laTele(browser, baseURL);
  await expect(tv.locator('#codigo')).toHaveText(/^[A-Z2-9]{6}$/);
  const codigo = await tv.locator('#codigo').textContent();
  await tv.locator('#sorpresa').click();
  await expect.poll(async () => (await enTv(tv)).t, { timeout: 10000 }).toBeGreaterThan(0.2);
  const { titulo } = await enTv(tv);

  const c1 = await elTelefono(browser, baseURL);
  const tel = await c1.newPage();
  await tel.goto('./?view=library');
  await tel.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await tel.evaluate(() => document.getElementById('castBtn').click());
  await foto(tel, 'tel-codigo');
  await tel.locator('input.tele-codigo').fill('ZZZZZZ');
  await tel.locator('[data-action="tele-codigo"]').click();
  await expect(tel.locator('.toast', { hasText: 'no vale' }).first()).toBeVisible({ timeout: 10000 });
  await tel.locator('input.tele-codigo').fill(codigo.toLowerCase());
  await tel.locator('input.tele-codigo').press('Enter');
  await expect(tel.locator('.tele-estado')).toContainText('Tele conectada', { timeout: 10000 });
  await expect.poll(async () => (await enTel(tel)).titulo, { timeout: 15000 }).toBe(titulo);
  await tel.waitForTimeout(2000);
  expect((await enTv(tv)).titulo).toBe(titulo);
  expect((await enTv(tv)).suena).toBe(true);
  // «Código nuevo» en la tele echa al teléfono
  await tv.locator('#irInicio').click();
  await tv.locator('#nuevo').click();
  await expect(tv.locator('#codigo')).toHaveText(/^[A-Z2-9]{6}$/);
  expect(await tv.locator('#codigo').textContent()).not.toBe(codigo);
  await expect(tel.locator('#castBtn')).not.toHaveClass(/is-active/);
  expect(tv.errores).toEqual([]);
  await c1.close();
  await tv.context().close();
});

test('AirPlay: siempre el mismo reproductor y la dirección de internet, sin ecualizador ni mezcla', async ({ page }) => {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await rutas(page.context());
  await page.addInitScript(() => {
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    localStorage.setItem('liquidbrush:dj', 'true');
    localStorage.setItem('liquidbrush:settings', JSON.stringify({ eq: { on: true, preset: 'bass', gains: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] } }));
    window.WebKitPlaybackTargetAvailabilityEvent = class {};
    HTMLMediaElement.prototype.webkitShowPlaybackTargetPicker = function () {
      window.elegido = this;
      setTimeout(() => { this.webkitCurrentPlaybackTargetIsWireless = true; this.dispatchEvent(new Event('webkitcurrentplaybacktargetiswirelesschanged')); }, 100);
    };
  });
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await page.locator('#trackList .track-main').first().click();
  await expect(page.locator('body')).toHaveClass(/is-playing/);
  await page.evaluate(() => document.getElementById('castBtn').click());
  await expect(page.locator('.tele-tarjeta').first()).toContainText('Samsung de 2018');
  await page.locator('[data-action="tele-dispositivo"]').click();
  await expect(page.locator('#castBtn')).toHaveClass(/is-active/);
  await page.locator('[data-action="tele-cerrar"]').click();
  for (let i = 1; i < 4; i++) {
    await page.locator('#trackList .track-main').nth(i).click();
    await expect.poll(() => page.evaluate(() => {
      const vivos = [...document.querySelectorAll('audio')].filter((a) => a.getAttribute('src'));
      return vivos.length === 1 && vivos[0] === window.elegido && !vivos[0].paused && /^https:.*r2\.dev\/[^?]+$/.test(vivos[0].getAttribute('src'));
    })).toBe(true);
  }
  // La tele no avisa de que la canción acabó: pasa a la siguiente igualmente
  const id = await page.evaluate(() => {
    const a = window.elegido;
    Object.defineProperty(a, 'currentTime', { configurable: true, get: () => a.duration - 0.2, set() { delete a.currentTime; } });
    return window.liquidEstado.currentTrack.id;
  });
  await expect.poll(() => page.evaluate(() => window.liquidEstado.currentTrack.id), { timeout: 12000 }).not.toBe(id);
  expect(errores).toEqual([]);
});
