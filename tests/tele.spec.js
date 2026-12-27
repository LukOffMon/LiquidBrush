// v128: conectar a la tele. Con el Worker de cuentas de verdad en local (cd cuentas && npx wrangler dev --local --port 8787)
// se prueba el teléfono con la tele; sin él, esas pruebas se omiten. AirPlay va simulado (solo existe en Safari).
import { test, expect, devices } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

// Sin service worker: si no, a veces pide él la canción a internet y se salta el audio de prueba
test.use({ serviceWorkers: 'block' });
const LOCAL = 'http://127.0.0.1:8787';
let ADMIN = '';
try { ADMIN = /^ADMIN=(.+)$/m.exec(readFileSync('cuentas/.dev.vars', 'utf8'))?.[1].trim() || ''; } catch { /* sin Worker local */ }
const SAMSUNG = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/5.0 TV Safari/537.36';

async function workerLocal() {
  if (!ADMIN) return false;
  try { return Boolean((await (await fetch(`${LOCAL}/`)).json()).version); } catch { return false; }
}
async function crearCuenta() {
  const correo = `tele-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@ejemplo.test`;
  const clave = Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const h = { 'Content-Type': 'application/json', 'X-Admin': ADMIN, 'CF-Connecting-IP': `10.4.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
  const alta = await (await fetch(`${LOCAL}/alta`, { method: 'POST', headers: h, body: JSON.stringify({ correo, clave, nombre: 'Ana' }) })).json();
  const ok = await (await fetch(`${LOCAL}/alta/confirmar`, { method: 'POST', headers: h, body: JSON.stringify({ correo, codigo: alta.codigoPrueba }) })).json();
  return { ...ok.sesion, perfil: ok.perfil, ultimaSync: 0 };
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
  await context.route(/lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|fonts\./, (r) => r.abort());
}
const WS = LOCAL.replace(/^http/, 'ws');

test('el teléfono manda y la Samsung suena: poner, pausar, saltar, seguir sola y volver', async ({ browser }, info) => {
  test.skip(info.project.name !== 'escritorio', 'Una sola vez');
  test.skip(!(await workerLocal()), 'Sin Worker de cuentas en local');
  test.setTimeout(90000);
  const sesion = await crearCuenta();
  const c1 = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4173/', serviceWorkers: 'block', bypassCSP: true });
  await c1.addInitScript(({ sesion, ws }) => {
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    if (!localStorage.getItem('liquidbrush:cuenta')) localStorage.setItem('liquidbrush:cuenta', JSON.stringify(sesion));
    localStorage.setItem('liquidbrush:cuentas-version', JSON.stringify({ v: '1.9.0', t: Date.now() }));
    localStorage.setItem('liquidbrush:prueba-salas', JSON.stringify(ws));
  }, { sesion, ws: WS });
  await rutas(c1);
  await c1.route(/workers\.dev/, async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const headers = { ...req.headers() };
    delete headers.origin;
    try {
      const res = await fetch(LOCAL + u.pathname + u.search, { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
      await route.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
    } catch { await route.abort(); }
  });
  const tel = await c1.newPage();
  const errores = [];
  tel.on('pageerror', (e) => errores.push(e.message));
  await tel.goto('./?view=library');
  await tel.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await tel.locator('#trackList .track-main').first().click();
  await tel.evaluate(() => document.getElementById('castBtn').click());
  await tel.locator('[data-action="tele-codigo"]').click();
  const codigo = (await tel.locator('.tele-codigo').textContent()).trim();
  expect(codigo).toMatch(/^[A-Z2-9]{6}$/);

  // La Samsung abre Liquid y va sola a su pantalla; el código se escribe con el mando
  const c2 = await browser.newContext({ viewport: { width: 1920, height: 1080 }, userAgent: SAMSUNG, baseURL: 'http://127.0.0.1:4173/', serviceWorkers: 'block' });
  await c2.addInitScript((ws) => { localStorage.setItem('liquidbrush:prueba-salas', JSON.stringify(ws)); }, WS);
  await rutas(c2);
  const tv = await c2.newPage();
  tv.on('pageerror', (e) => errores.push(`tele: ${e.message}`));
  await tv.goto('./');
  await expect(tv).toHaveURL(/\/tv\/$/);
  // Con las flechas se llega a otra tecla
  await tv.keyboard.press('ArrowRight');
  await expect(tv.locator('#teclas button:focus')).toHaveText('B');
  await tv.keyboard.press('ArrowDown');
  await expect(tv.locator('#teclas button:focus')).toHaveText('K');
  if (process.env.CAPTURAS) await tv.screenshot({ path: `${process.env.CAPTURAS}/tv-codigo.png` });
  for (const l of codigo) await tv.locator('#teclas button', { hasText: new RegExp(`^${l}$`) }).click();

  const enTv = () => tv.evaluate(() => { const a = document.getElementById('audio'); return { suena: !a.paused, t: a.currentTime, titulo: document.getElementById('titulo').textContent }; });
  const enTel = () => tel.evaluate(() => ({ titulo: window.liquidEstado.currentTrack.title, id: window.liquidEstado.currentTrack.id, mudo: [...document.querySelectorAll('audio')].every((a) => a.muted), suena: document.body.classList.contains('is-playing') }));
  await expect(tel.locator('.tele-estado')).toContainText('Tele conectada', { timeout: 10000 });
  await expect.poll(async () => (await enTv()).titulo, { timeout: 10000 }).toBe((await enTel()).titulo);
  await expect.poll(async () => (await enTv()).t, { timeout: 10000 }).toBeGreaterThan(0.2);
  expect((await enTel()).mudo).toBe(true);
  if (process.env.CAPTURAS) { await tv.waitForTimeout(1500); await tv.screenshot({ path: `${process.env.CAPTURAS}/tv-suena.png` }); await tel.screenshot({ path: `${process.env.CAPTURAS}/tel-conectado.png` }); }

  // Otra canción y otro segundo desde el teléfono
  await tel.locator('[data-action="tele-cerrar"]').click();
  await tel.locator('#trackList .track-main').nth(3).click();
  await expect.poll(async () => (await enTv()).titulo).toBe((await enTel()).titulo);
  await tel.evaluate(() => { const a = [...document.querySelectorAll('audio')].find((x) => !x.paused); a.currentTime = 60; });
  await expect.poll(async () => (await enTv()).t).toBeGreaterThan(58);
  // Pausa con el mando de la tele: el teléfono también para, y al revés
  await tv.locator('#play').click();
  await expect.poll(async () => (await enTel()).suena).toBe(false);
  await tel.evaluate(() => document.getElementById('playBtn').click());
  await expect.poll(async () => (await enTv()).suena).toBe(true);
  // «Siguiente» en la tele la elige el teléfono, que lleva la cola
  const antes = (await enTel()).id;
  await tv.locator('#sigue').click();
  await expect.poll(async () => (await enTel()).id).not.toBe(antes);
  await expect.poll(async () => (await enTv()).titulo).toBe((await enTel()).titulo);

  // El teléfono desaparece: la tele acaba la canción y sigue sola con la cola
  const estado = await tel.evaluate(() => ({ s: { ...localStorage } }));
  const ultima = (await enTv()).titulo;
  await tel.close();
  await tv.evaluate(() => { const a = document.getElementById('audio'); a.currentTime = a.duration - 0.5; });
  await expect.poll(async () => (await enTv()).titulo, { timeout: 12000 }).not.toBe(ultima);
  await expect.poll(async () => (await enTv()).suena).toBe(true);
  // Y al volver, el teléfono se pone donde va ella en vez de devolverla atrás
  expect(estado.s['liquidbrush:tele']).toContain(codigo);
  const sola = (await enTv()).titulo;
  const otra = await c1.newPage();
  await otra.goto('./?view=library');
  await otra.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await expect.poll(() => otra.evaluate(() => window.liquidEstado.currentTrack?.title), { timeout: 15000 }).toBe(sola);
  await otra.waitForTimeout(2000);
  expect((await enTv()).titulo).toBe(sola);
  expect((await enTv()).suena).toBe(true);
  expect(errores).toEqual([]);
  await c1.close();
  await c2.close();
});

test('un código que no existe se avisa y se puede escribir otro', async ({ browser }, info) => {
  test.skip(info.project.name !== 'escritorio', 'Una sola vez');
  test.skip(!(await workerLocal()), 'Sin Worker de cuentas en local');
  const c = await browser.newContext({ viewport: { width: 1920, height: 1080 }, baseURL: 'http://127.0.0.1:4173/' });
  await c.addInitScript((ws) => { localStorage.setItem('liquidbrush:prueba-salas', JSON.stringify(ws)); }, WS);
  const tv = await c.newPage();
  await tv.goto('./tv/');
  await tv.keyboard.type('zzzzzz');
  await expect(tv.locator('#aviso')).toContainText('no vale', { timeout: 10000 });
  await expect(tv.locator('.huecos .es-ahora')).toHaveCount(1);
  await c.close();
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
