// v127: iPhone. La música sigue con la pantalla bloqueada: la siguiente y la que suena, enteras en memoria
import { test, expect } from '@playwright/test';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
test.use({ userAgent: IPHONE, viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'movil', 'Solo iPhone')); // eslint-disable-line no-empty-pattern

function wav(segundos) {
  const n = 8000 * segundos;
  const b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
}
const CORTE = 400000; // 50 s de audio: lo que el reproductor llega a cargar de la red

// El reproductor (peticiones con Range) recibe los primeros 50 s y el resto no llega nunca; las descargas enteras, sí
async function abrir(page, { ajustes = {}, memoria = true } = {}) {
  const audio = wav(200);
  const red = { colgada: false, enteras: 0 };
  await page.route(/r2\.dev/, async (route) => {
    const rango = /bytes=(\d+)-/.exec((await route.request().allHeaders()).range || '');
    const base = { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
    if (red.colgada) return;
    if (!rango) {
      if (!memoria) return;
      red.enteras++;
      await route.fulfill({ status: 200, headers: { ...base, 'Content-Length': String(audio.length) }, body: audio }).catch(() => {});
      return;
    }
    const a = Number(rango[1]);
    if (a >= CORTE) return;
    await route.fulfill({ status: 206, headers: { ...base, 'Content-Range': `bytes ${a}-${CORTE - 1}/${audio.length}` }, body: audio.subarray(a, CORTE) }).catch(() => {});
  });
  await page.route(/lrclib\.net|workers\.dev|fonts\.|audius|archive\.org|jamendo/, (r) => r.abort());
  await page.addInitScript((a) => {
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    if (!localStorage.getItem('liquidbrush:settings')) localStorage.setItem('liquidbrush:settings', JSON.stringify(a));
    // Los controles de la pantalla de bloqueo, a mano
    window.bloqueo = {};
    const poner = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);
    navigator.mediaSession.setActionHandler = (accion, fn) => { window.bloqueo[accion] = fn; poner(accion, fn); };
    window.bloquear = (si) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => si });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    window.sonando = () => {
      const s = [...document.querySelectorAll('audio')].find((x) => x.getAttribute('src'));
      return s && { src: s.getAttribute('src').slice(0, 5), t: s.currentTime, listo: s.readyState, parada: s.paused };
    };
  }, ajustes);
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await page.locator('.track .track-main').nth(2).click();
  await expect.poll(() => page.evaluate(() => window.sonando()?.t || 0)).toBeGreaterThan(0.3);
  return red;
}
const indice = (page) => page.evaluate(() => window.liquidEstado.queueIndex);
const avanza = async (page, desde = 0) => expect.poll(() => page.evaluate(() => window.sonando()?.t || 0), { timeout: 8000 }).toBeGreaterThan(desde);

test('bloqueado y sin red: «siguiente» suena desde la memoria', async ({ page }) => {
  const red = await abrir(page);
  await expect.poll(() => red.enteras, { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(500);
  red.colgada = true;
  const antes = await indice(page);
  await page.evaluate(() => { window.bloquear(true); window.bloqueo.nexttrack({ action: 'nexttrack' }); });
  expect(await indice(page)).toBe(antes + 1);
  await avanza(page, 0.4);
  expect((await page.evaluate(() => window.sonando())).src).toBe('blob:');
});

test('bloqueado: al terminar la canción empieza sola la siguiente aunque la red no responda', async ({ page }) => {
  const red = await abrir(page);
  await expect.poll(() => red.enteras, { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(500);
  red.colgada = true;
  const antes = await indice(page);
  await page.evaluate(() => { window.bloquear(true); window.bloqueo.seekto({ action: 'seekto', seekTime: 199 }); });
  await expect.poll(() => indice(page), { timeout: 10000 }).toBe(antes + 1);
  await avanza(page, 0.4);
});

test('bloqueado: adelantar a un punto que no ha cargado sigue sonando desde ahí', async ({ page }) => {
  const red = await abrir(page);
  await expect.poll(() => red.enteras, { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(500);
  const antes = await indice(page);
  await page.evaluate(() => { window.bloquear(true); window.bloqueo.seekto({ action: 'seekto', seekTime: 150 }); });
  await avanza(page, 150.4);
  expect(await indice(page)).toBe(antes);
});

test('bloqueado: adelantar nada más empezar, sin copia todavía, también sigue', async ({ page }) => {
  const red = await abrir(page);
  const antes = await indice(page);
  // La única copia que sirve es la que se pida desde ahora
  expect(await page.evaluate(() => window.sonando().src)).not.toBe('blob:');
  await page.evaluate(() => { window.bloquear(true); window.bloqueo.seekto({ action: 'seekto', seekTime: 120 }); });
  await avanza(page, 120.4);
  expect(red.enteras).toBeGreaterThanOrEqual(1);
  expect(await indice(page)).toBe(antes);
});

// v130. Como iOS tras una pausa: el reproductor dice que suena, pero no avanza hasta que se le vuelve a dar el audio
const matar = (page) => page.evaluate(() => {
  const s = [...document.querySelectorAll('audio')].find((x) => x.getAttribute('src'));
  const t = s.currentTime;
  let parada = s.paused;
  const propias = ['paused', 'currentTime', 'readyState', 'play', 'src'];
  Object.defineProperty(s, 'paused', { configurable: true, get: () => parada });
  Object.defineProperty(s, 'currentTime', { configurable: true, get: () => t, set: () => {} });
  Object.defineProperty(s, 'readyState', { configurable: true, get: () => 4 });
  s.play = () => { parada = false; return Promise.resolve(); };
  Object.defineProperty(s, 'src', { configurable: true, set(v) { propias.forEach((p) => delete s[p]); window.renovada = (window.renovada || 0) + 1; s.src = v; } });
  return t;
});
const pausar = async (page) => {
  await page.evaluate(() => window.bloqueo.pause({ action: 'pause' }));
  await expect.poll(() => page.evaluate(() => window.sonando().parada)).toBe(true);
};

test('bloqueado: ▶ tras una pausa larga sigue en el mismo segundo aunque iOS matara el audio', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => window.bloqueo.seekto({ action: 'seekto', seekTime: 30 }));
  await avanza(page, 30.3);
  const antes = await indice(page);
  await page.evaluate(() => window.bloquear(true));
  await pausar(page);
  const t = await matar(page);
  await page.evaluate(() => {
    const ahora = Date.now;
    Date.now = () => ahora() + 10 * 60000;
    window.bloqueo.play({ action: 'play' });
  });
  expect(await page.evaluate(() => window.renovada)).toBe(1); // en el propio toque, sin esperas
  await avanza(page, t + 0.3);
  expect((await page.evaluate(() => window.sonando())).t).toBeLessThan(t + 6);
  expect(await indice(page)).toBe(antes);
});

test('pausa y ▶ seguidos: si se queda trabada, se recupera sola', async ({ page }) => {
  await abrir(page);
  await pausar(page);
  const t = await matar(page);
  await page.evaluate(() => window.bloqueo.play({ action: 'play' }));
  await avanza(page, t + 0.3);
  expect(await page.evaluate(() => window.renovada)).toBe(1);
});

test('pausa corta y sana: ▶ no vuelve a cargar la canción', async ({ page }) => {
  // Sin copia en memoria: pasar a ella al dar ▶ (v127) sí cambia de audio y aquí no toca
  await abrir(page, { memoria: false });
  await pausar(page);
  await page.evaluate(() => {
    const s = [...document.querySelectorAll('audio')].find((x) => x.getAttribute('src'));
    window.vaciada = 0;
    s.addEventListener('emptied', () => { window.vaciada++; });
    window.bloqueo.play({ action: 'play' });
  });
  await page.waitForTimeout(5000);
  expect(await page.evaluate(() => [window.sonando().parada, window.vaciada])).toEqual([false, 0]);
});

test('al volver a Liquid con la canción clavada, sigue sola', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => window.bloquear(true));
  const t = await matar(page);
  await page.evaluate(() => window.bloquear(false));
  await avanza(page, t + 0.3);
});

test('si el navegador pide un toque para sonar, vale tocar en cualquier parte',async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => {
    window.bloqueo.pause({ action: 'pause' });
    const real = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      HTMLMediaElement.prototype.play = real;
      return Promise.reject(new DOMException('hace falta un toque', 'NotAllowedError'));
    };
    window.bloqueo.play({ action: 'play' });
  });
  await expect(page.locator('.toast')).toContainText('Toca la pantalla');
  expect((await page.evaluate(() => window.sonando())).parada).toBe(true);
  await page.touchscreen.tap(200, 30); // un hueco de la cabecera
  await expect.poll(() => page.evaluate(() => window.sonando().parada)).toBe(false);
});

test('bloqueado: de una canción a otra descargada, sin hueco y sin saltarse ninguna', async ({ page }) => {
  const red = await abrir(page, { ajustes: { siempreLista: false } });
  // Las tres siguientes, descargadas; su lectura tarda, como en un teléfono ocupado
  await page.evaluate(async () => {
    const e = window.liquidEstado;
    const cache = await caches.open('liquidbrush-audio');
    for (const n of [1, 2, 3]) {
      const t = e.trackMap.get(e.queue[e.queueIndex + n]);
      const r = await fetch(t.src);
      await cache.put(t.src, new Response(await r.blob(), { headers: { 'Content-Type': 'audio/wav' } }));
    }
  });
  await page.reload();
  await page.waitForFunction(() => window.liquidEstado?.currentTrack);
  await page.evaluate(() => {
    const leer = Response.prototype.blob;
    Response.prototype.blob = async function () { const b = await leer.call(this); await new Promise((r) => setTimeout(r, 400)); return b; };
  });
  await page.locator('#playBtn').click();
  await avanza(page, 0.2);
  red.colgada = true;
  const antes = await indice(page);
  const hueco = await page.evaluate(() => {
    window.bloquear(true);
    window.bloqueo.nexttrack({ action: 'nexttrack' });
    return window.sonando()?.parada;
  });
  expect(hueco).toBe(false);
  await expect.poll(() => page.evaluate(() => window.sonando()?.src)).toBe('blob:');
  await avanza(page, 0.4);
  expect(await indice(page)).toBe(antes + 1);
});

test('una canción que se queda clavada en el final sin avisar pasa a la siguiente', async ({ page }) => {
  await abrir(page);
  const antes = await indice(page);
  await page.evaluate(() => {
    const s = [...document.querySelectorAll('audio')].find((x) => x.getAttribute('src'));
    // Como iOS: el segundo se clava en el final, sigue «sonando» y no llega «ended»
    Object.defineProperty(s, 'currentTime', { configurable: true, get: () => s.duration - 0.1, set: () => {} });
  });
  await expect.poll(() => indice(page), { timeout: 12000 }).toBe(antes + 1);
});

test('el ajuste apagado no baja nada de más', async ({ page }) => {
  const red = await abrir(page, { ajustes: { siempreLista: false } });
  await page.waitForTimeout(5000);
  expect(red.enteras).toBe(0);
});

test('letra en la pantalla de bloqueo: solo si se enciende, y vuelve el artista al desbloquear', async ({ page }) => {
  await abrir(page, { ajustes: { letraBloqueo: true } });
  const artista = await page.evaluate(() => navigator.mediaSession.metadata.artist);
  await page.evaluate(() => {
    window.liquidEstado.lyrics = { synced: true, lines: [{ time: 0, text: 'Primer verso', words: [] }] };
    window.bloquear(true);
  });
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata.artist)).toBe('♪ Primer verso');
  await page.evaluate(() => window.bloquear(false));
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata.artist)).toBe(artista);
});

test('Sonido enseña en iPhone solo lo que ahí funciona', async ({ page }) => {
  await abrir(page);
  await page.locator('#settingsBtn').click();
  await page.locator('[data-ajuste="sonido"]').click();
  await expect(page.locator('#siempreListaToggle')).toBeChecked();
  await expect(page.locator('.setting:has(#normalizeToggle)')).toBeHidden();
  await expect(page.locator('.setting:has(#softPauseToggle)')).toBeHidden();
});

test('con muesca, «Saltar al contenido» no asoma por arriba', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34, left: 0, right: 0 } });
  await abrir(page);
  const caja = await page.locator('.skip-link').boundingBox();
  expect(caja.y + caja.height).toBeLessThanOrEqual(0);
});
