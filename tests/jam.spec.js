// v102: entrar a un Jam sin cuenta, solo con un nombre; chat y reacciones.
// Necesita el Worker en local (si no está, se salta):
//   cd cuentas && npx wrangler dev --local --port 8787
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';

const BASE = 'http://127.0.0.1:8787';
const WS = 'ws://127.0.0.1:8787';

function silentWav(seconds = 90, rate = 8000) {
  const data = Buffer.alloc(seconds * rate * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

async function workerLocal() {
  try { return (await fetch(`${BASE}/`)).ok; } catch { return false; }
}

// Anfitrión de prueba: cuenta en el Worker local, crea el Jam y escucha la sala
async function anfitrion() {
  const admin = /^ADMIN=(.+)$/m.exec(readFileSync(new URL('../cuentas/.dev.vars', import.meta.url), 'utf8'))?.[1].trim();
  const correo = `anfitriona-${Date.now()}@ejemplo.test`;
  const clave = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const h = { 'Content-Type': 'application/json', 'X-Admin': admin, 'CF-Connecting-IP': `10.9.${Math.floor(Math.random() * 200)}.1` };
  const alta = await (await fetch(`${BASE}/alta`, { method: 'POST', headers: h, body: JSON.stringify({ correo, clave, nombre: 'Ana' }) })).json();
  const ok = await (await fetch(`${BASE}/alta/confirmar`, { method: 'POST', headers: h, body: JSON.stringify({ correo, codigo: alta.codigoPrueba }) })).json();
  const pase = ok.sesion.pase;
  const { codigo } = await (await fetch(`${BASE}/jam`, { method: 'POST', headers: { Authorization: `Bearer ${pase}`, 'CF-Connecting-IP': h['CF-Connecting-IP'] } })).json();
  const ws = new WebSocket(`${WS}/salas/jam/${codigo}?disp=Prueba`, ['liquid', pase]);
  const recibidos = [];
  ws.onmessage = (e) => recibidos.push(JSON.parse(e.data));
  await new Promise((ok2, mal) => { ws.onopen = ok2; ws.onerror = () => mal(new Error('no abrió')); });
  return { codigo, ws, recibidos, enviar: (m) => ws.send(JSON.stringify(m)) };
}

// Chrome frena las conexiones de una página a otro puerto local (Local Network Access): aquí se permite
test.use({ serviceWorkers: 'block', launchOptions: { args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] } });

test('un invitado sin cuenta entra al Jam con su nombre, suena lo del anfitrión, chatea y reacciona', async ({ page }) => {
  test.skip(!(await workerLocal()), 'sin el Worker en local (wrangler dev en el puerto 8787)');
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    localStorage.setItem('liquidbrush:prueba-salas', JSON.stringify('ws://127.0.0.1:8787'));
  });
  // La CSP solo deja hablar con el Worker de producción: en la prueba se añade el local
  await page.route((url) => url.port === '4173' && /\/(\?.*)?$/.test(url.pathname + url.search), async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const response = await route.fetch();
    const html = (await response.text()).replace('connect-src ', 'connect-src ws://127.0.0.1:8787 ');
    return route.fulfill({ response, body: html });
  });
  const wav = silentWav();
  // Con «Range» (como R2): así el invitado puede saltar al segundo del anfitrión
  await page.route(/r2\.dev/, (route) => {
    const rango = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || '');
    if (!rango) return route.fulfill({ status: 200, contentType: 'audio/wav', body: wav, headers: { 'Accept-Ranges': 'bytes' } });
    const desde = Number(rango[1]);
    const hasta = rango[2] ? Math.min(Number(rango[2]), wav.length - 1) : wav.length - 1;
    return route.fulfill({ status: 206, contentType: 'audio/wav', body: wav.subarray(desde, hasta + 1),
      headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${desde}-${hasta}/${wav.length}` } });
  });
  await page.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/, (route) => route.abort());
  await page.route('https://liquid-cuentas.liquidbulletofficial.workers.dev/', (route) => route.fulfill({ json: { ok: true, servicio: 'liquid-cuentas', version: '1.4.0' } }));

  // Una canción del catálogo para el anfitrión
  await page.goto('./?view=library');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  const cancion = await page.locator('.track').nth(4).evaluate((li) => ({ id: li.dataset.id, title: li.querySelector('.track-title, .track-name')?.textContent || '' }));
  const host = await anfitrion();
  const inicio = Date.now();
  host.enviar({ t: 'estado', track: cancion.id, pos: 20, sonando: true, cola: [] });

  // El enlace del Jam abre la hoja con el nombre (sin cuenta)
  await page.goto(`./?jam=${host.codigo}`);
  const nombre = page.locator('#jamName');
  await expect(nombre).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#connectList')).toBeHidden();
  await nombre.fill('Carla');
  await page.locator('.jam-join button[type="submit"]').click();

  // Suena lo del anfitrión, y el anfitrión la ve entrar como invitada
  await expect(page.locator('body')).toHaveClass(/is-playing/, { timeout: 10000 });
  await expect.poll(() => page.evaluate(() => document.querySelector('.player-track, #miniTitle')?.textContent || '')).toContain(cancion.title.trim().slice(0, 12));
  await expect.poll(() => host.recibidos.filter((m) => m.t === 'miembros').flatMap((m) => m.miembros).some((x) => x.nombre === 'Carla' && x.invitado)).toBe(true);

  // v104: suena en el mismo segundo que el anfitrión (menos de 300 ms de diferencia)
  const deriva = () => page.evaluate((t0) => {
    const a = [...document.querySelectorAll('audio')].find((x) => !x.paused && x.getAttribute('src'));
    return a ? Math.abs(a.currentTime - (20 + (Date.now() - t0) / 1000)) : 99;
  }, inicio);
  await expect.poll(deriva, { timeout: 15000, intervals: [500] }).toBeLessThan(0.3);
  // …y en unos segundos, acelerando o frenando un poco, queda a menos de 0,1 s
  await expect.poll(deriva, { timeout: 8000, intervals: [500] }).toBeLessThan(0.1);
  await page.waitForTimeout(1500);
  expect(await deriva()).toBeLessThan(0.15);

  // Chat en los dos sentidos
  await expect(page.locator('.jam-chat-input')).toBeVisible();
  host.enviar({ t: 'chat', texto: 'Bienvenida, Carla' });
  await expect(page.locator('.jam-chat-msg', { hasText: 'Bienvenida, Carla' })).toBeVisible();
  await page.locator('.jam-chat-input').fill('¡Hola a todos!');
  await page.locator('.jam-chat-form button[type="submit"]').click();
  await expect.poll(() => host.recibidos.some((m) => m.t === 'chat' && m.texto === '¡Hola a todos!' && m.nombre === 'Carla')).toBe(true);
  await expect(page.locator('.jam-chat-msg.is-me', { hasText: '¡Hola a todos!' })).toBeVisible();

  // Reacciones en los dos sentidos
  await page.locator('.jam-reaction', { hasText: '🔥' }).click();
  await expect.poll(() => host.recibidos.some((m) => m.t === 'reaccion' && m.emoji === '🔥')).toBe(true);
  host.enviar({ t: 'reaccion', emoji: '🎉' });
  await expect(page.locator('.jam-float', { hasText: '🎉' })).toBeAttached();

  host.ws.close();
  expect(errors).toEqual([]);
});
