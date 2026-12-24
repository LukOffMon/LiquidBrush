// v106: amigos, «escuchando ahora», perfil con privacidad y ListenBrainz.
// Lo social va de punta a punta contra el Worker de cuentas de verdad en local
// (cd cuentas && npx wrangler d1 migrations apply liquid-cuentas-db --local && npx wrangler dev --local --port 8787).
// Sin ese Worker 1.6.0, esa prueba se omite. ListenBrainz va con su API simulada.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

const LOCAL = process.env.CUENTAS_URL || 'http://127.0.0.1:8787';
const PROD = 'https://liquid-cuentas.liquidbulletofficial.workers.dev';
let ADMIN = '';
try { ADMIN = /^ADMIN=(.+)$/m.exec(readFileSync('cuentas/.dev.vars', 'utf8'))?.[1].trim() || ''; } catch { /* sin Worker local */ }

async function workerLocal() {
  if (!ADMIN) return false;
  try {
    const [a, b] = String((await (await fetch(`${LOCAL}/`)).json()).version).split('.').map(Number);
    return a > 1 || (a === 1 && b >= 6);
  } catch { return false; }
}

async function crearCuenta(nombre) {
  const correo = `${nombre.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@ejemplo.test`;
  const clave = Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const h = { 'Content-Type': 'application/json', 'X-Admin': ADMIN, 'CF-Connecting-IP': `10.7.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
  const alta = await (await fetch(`${LOCAL}/alta`, { method: 'POST', headers: h, body: JSON.stringify({ correo, clave, nombre }) })).json();
  const ok = await (await fetch(`${LOCAL}/alta/confirmar`, { method: 'POST', headers: h, body: JSON.stringify({ correo, codigo: alta.codigoPrueba }) })).json();
  return { ...ok.sesion, perfil: ok.perfil, ultimaSync: 0 };
}

function silentWav(seconds = 60, rate = 8000) {
  const data = Buffer.alloc(seconds * rate);
  data.fill(128);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate, 28); header.writeUInt16LE(1, 32); header.writeUInt16LE(8, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

async function dispositivo(browser, sesion, ruta = './?view=library') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL: 'http://127.0.0.1:4173/', serviceWorkers: 'block' });
  await context.addInitScript(({ sesion }) => {
    if (sessionStorage.getItem('prueba-lista')) return;
    sessionStorage.setItem('prueba-lista', '1');
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    if (sesion) localStorage.setItem('liquidbrush:cuenta', JSON.stringify(sesion));
    localStorage.setItem('liquidbrush:cuentas-version', JSON.stringify({ v: '1.6.0', t: Date.now() }));
  }, { sesion });
  const wav = silentWav();
  await context.route(/r2\.dev/, (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: wav }));
  await context.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/, (route) => route.abort());
  await context.route(`${PROD}/**`, async (route) => {
    const req = route.request();
    const headers = { ...req.headers() };
    delete headers.origin;
    try {
      const res = await fetch(req.url().replace(PROD, LOCAL), { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
      await route.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { 'content-type': res.headers.get('content-type') || 'application/json', 'access-control-allow-origin': '*' } });
    } catch { await route.abort(); }
  });
  const page = await context.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto(ruta);
  await expect(page.locator('#libCount')).not.toHaveText('0');
  return { context, page, errores };
}

// El título sin la versión («Remix», «Album Mix»): lo que se comparte
const tituloActual = (page) => page.evaluate(() => document.getElementById('npTitle').firstChild?.textContent || '');
const abrirAmigos = async (page) => {
  await expect(page.locator('#amigosBtn')).toBeVisible({ timeout: 15000 });
  await page.locator('#amigosBtn').click();
  await expect(page.locator('#amigosDialog')).toBeVisible();
};

test.describe('v106: amigos y «escuchando ahora» (Worker local)', () => {
  test('Ana y Beto se hacen amigos; Beto ve lo que suena en el Liquid de Ana y lo escucha; el perfil respeta la privacidad', async ({ browser }, info) => {
    test.skip(info.project.name !== 'escritorio', 'Una sola vez (escritorio)');
    test.skip(!(await workerLocal()), 'Sin Worker de cuentas 1.6.0 en local');
    test.setTimeout(120000);
    const sufijo = Date.now().toString(36).slice(-5);
    const aliasAna = `ana_${sufijo}`;
    const aliasBeto = `beto_${sufijo}`;
    const ana = await dispositivo(browser, await crearCuenta('Ana'));
    const beto = await dispositivo(browser, await crearCuenta('Beto'));

    // Ana elige su nombre: «escuchando ahora» empieza apagado y se ofrece encenderlo
    await abrirAmigos(ana.page);
    await ana.page.locator('#amigosAlias').fill(aliasAna);
    await ana.page.locator('.amigos-alias [type="submit"]').click();
    await expect(ana.page.locator('.amigos-yo .amigo-alias')).toHaveText(`@${aliasAna}`);
    await expect(ana.page.locator('.amigos-tip')).toBeVisible();
    await ana.page.locator('[data-action="amigos-encender"]').click();
    await expect(ana.page.locator('.amigos-tip')).toHaveCount(0);
    // Y deja su gusto a la vista de todos
    await ana.page.locator('[data-action="amigos-ajustes"]').click();
    await ana.page.locator('[data-modulo="gusto"][data-nivel="todos"]').click();
    await expect(ana.page.locator('[data-modulo="gusto"][data-nivel="todos"]')).toHaveAttribute('aria-checked', 'true');
    await ana.page.locator('[data-action="amigos-volver"]').click();
    await ana.page.evaluate(() => document.getElementById('amigosDialog').close());

    // Ana pone una canción
    await ana.page.locator('#trackList .track').nth(4).locator('.track-main').click();
    await expect.poll(() => ana.page.evaluate(() => document.body.classList.contains('is-playing'))).toBe(true);
    const enAna = (await tituloActual(ana.page)).trim();

    // Beto elige nombre y pide amistad a Ana
    await abrirAmigos(beto.page);
    await beto.page.locator('#amigosAlias').fill(aliasBeto);
    await beto.page.locator('.amigos-alias [type="submit"]').click();
    await beto.page.locator('#amigosAnadir').fill(`@${aliasAna}`);
    await beto.page.locator('.amigos-anadir [type="submit"]').click();
    await expect(beto.page.locator('.amigos-list.is-pendiente .amigo-alias')).toHaveText(`@${aliasAna}`);
    await beto.page.evaluate(() => document.getElementById('amigosDialog').close());

    // Ana ve la solicitud y la acepta
    await abrirAmigos(ana.page);
    const solicitud = ana.page.locator('[data-action="amigo-aceptar"]');
    await expect(solicitud).toBeVisible({ timeout: 10000 });
    await solicitud.click();
    await expect(ana.page.locator('.amigos-list .amigo-alias')).toHaveText(`@${aliasBeto}`);
    await ana.page.evaluate(() => document.getElementById('amigosDialog').close());

    // Beto ve a Ana «escuchando ahora» con su canción, y la pone
    await abrirAmigos(beto.page);
    const ahora = beto.page.locator('.amigo-now.is-live');
    await expect(ahora).toBeVisible({ timeout: 10000 });
    await expect(ahora.locator('.amigo-now-track')).toContainText(enAna);
    await ahora.click();
    await expect.poll(async () => (await tituloActual(beto.page)).trim(), { timeout: 10000 }).toBe(enAna);
    await expect(beto.page.locator('#amigosDialog')).toBeHidden();

    // El perfil de Ana: Beto (amigo) lo ve; sin sesión, solo lo que es para todos
    await abrirAmigos(beto.page);
    await beto.page.locator('.amigos-list .amigo-main').first().click();
    await expect(beto.page.locator('.amigos-perfil-nombre')).toHaveText('Ana');
    await expect(beto.page.locator('.amigos-chip', { hasText: 'Amigos' })).toBeVisible();
    await expect(beto.page.locator('.amigo-now')).toBeVisible();

    const anonimo = await dispositivo(browser, null, `./?view=library&perfil=${aliasAna}`);
    await expect(anonimo.page.locator('.amigos-perfil-nombre')).toHaveText('Ana', { timeout: 15000 });
    await expect(anonimo.page.locator('.amigo-now')).toHaveCount(0);
    await expect(anonimo.page.locator('[data-action="amigos-entrar"]')).toBeVisible();
    expect(await anonimo.page.evaluate(() => location.search)).not.toContain('perfil=');

    // Ana apaga «escuchando ahora»: Beto deja de verlo
    await abrirAmigos(ana.page);
    await ana.page.locator('[data-action="amigos-ajustes"]').click();
    await ana.page.locator('[data-modulo="escuchando"][data-nivel="nadie"]').click();
    await expect(ana.page.locator('[data-modulo="escuchando"][data-nivel="nadie"]')).toHaveAttribute('aria-checked', 'true');
    await beto.page.evaluate(() => document.getElementById('amigosDialog').close());
    await abrirAmigos(beto.page);
    await expect(beto.page.locator('.amigos-list .amigo-alias')).toHaveText(`@${aliasAna}`);
    await expect(beto.page.locator('.amigo-now')).toHaveCount(0, { timeout: 10000 });

    expect([...ana.errores, ...beto.errores, ...anonimo.errores]).toEqual([]);
    await Promise.all([ana.context.close(), beto.context.close(), anonimo.context.close()]);
  });
});

test.describe('v106: ListenBrainz', () => {
  test('conectar con el token, «sonando ahora» al reproducir, la cola pendiente se manda y desconectar', async ({ page }) => {
    const envios = [];
    await page.route('https://liquid-cuentas.liquidbulletofficial.workers.dev/', (route) => route.fulfill({ json: { ok: true, servicio: 'liquid-cuentas', version: '1.6.0' } }));
    await page.route(/api\.listenbrainz\.org\/1\/validate-token/, (route) => {
      const ok = route.request().headers().authorization === 'Token buen-token-123';
      return route.fulfill({ json: ok ? { code: 200, valid: true, user_name: 'ana_lb' } : { code: 200, valid: false } });
    });
    await page.route(/api\.listenbrainz\.org\/1\/submit-listens/, (route) => {
      envios.push({ auth: route.request().headers().authorization, ...route.request().postDataJSON() });
      return route.fulfill({ json: { status: 'ok' } });
    });
    await page.route(/r2\.dev/, (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav() }));
    await page.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/, (route) => route.abort());
    await page.addInitScript(() => {
      if (sessionStorage.getItem('prueba-lista')) return;
      sessionStorage.setItem('prueba-lista', '1');
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    });
    await page.goto('./?view=library');
    await expect(page.locator('#libCount')).not.toHaveText('0');

    // Ajustes → ListenBrainz: un token que no vale, luego el bueno
    await page.locator('#settingsBtn').click();
    await page.locator('[data-ajuste="historial"]').click();
    const caja = page.locator('#lbSettings');
    await caja.locator('#lbToken').fill('token-malo-123');
    await caja.locator('[type="submit"]').click();
    await expect(caja.locator('.amigos-error')).toHaveText('ListenBrainz no reconoce ese token.');
    await caja.locator('#lbToken').fill('buen-token-123');
    await caja.locator('[type="submit"]').click();
    await expect(caja).toContainText('como ana_lb');
    await page.keyboard.press('Escape');

    // Al reproducir, «sonando ahora»
    await page.locator('#trackList .track').nth(2).locator('.track-main').click();
    const titulo = (await tituloActual(page)).trim();
    await expect.poll(() => envios.filter((e) => e.listen_type === 'playing_now').length, { timeout: 10000 }).toBeGreaterThan(0);
    const ahora = envios.find((e) => e.listen_type === 'playing_now');
    expect(ahora.auth).toBe('Token buen-token-123');
    expect(ahora.payload[0].track_metadata.track_name).toBe(titulo);
    expect(ahora.payload[0].track_metadata.additional_info.media_player).toBe('Liquid');

    // Lo escuchado sin conexión se manda junto al volver (como importación)
    await page.evaluate(() => {
      const t = Math.floor(Date.now() / 1000);
      localStorage.setItem('liquidbrush:listenbrainz-cola', JSON.stringify([
        { listened_at: t - 600, track_metadata: { artist_name: 'A', track_name: 'Uno' } },
        { listened_at: t - 300, track_metadata: { artist_name: 'B', track_name: 'Dos' } }
      ]));
      window.dispatchEvent(new Event('online'));
    });
    await expect.poll(() => envios.some((e) => e.listen_type === 'import' && e.payload.length === 2), { timeout: 10000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:listenbrainz-cola')).length)).toBe(0);

    // Desconectar borra el token
    await page.locator('#settingsBtn').click();
    await page.locator('[data-ajuste="historial"]').click();
    await caja.locator('[data-action="lb-quitar"]').click();
    await expect(caja.locator('#lbToken')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('liquidbrush:listenbrainz'))).toBe('null');
  });
});
