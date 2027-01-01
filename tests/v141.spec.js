// v141: la partitura de cada canción y lo que se mueve con ella: Materia, la silueta y la mezcla DJ con ritmo
import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

// Bombo en cada pulso, una nota de fondo, silencio al principio y al final
function cancion({ bpm, silencio }) {
  const rate = 8000;
  const dur = 50;
  const pulso = 60 / bpm;
  const wav = Buffer.alloc(44 + dur * rate * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(dur * rate * 2, 40);
  for (let i = 0; i < dur * rate; i++) {
    const t = i / rate - silencio;
    if (t < 0 || t > dur - silencio - 1.5) continue;
    const b = t % pulso;
    const x = 0.8 * Math.sin(2 * Math.PI * 55 * b) * Math.exp(-b * 12) + 0.1 * Math.sin(2 * Math.PI * 330 * t);
    wav.writeInt16LE(Math.round(15000 * x), 44 + i * 2);
  }
  return wav;
}
const A = { bpm: 120, silencio: 0.2 };
const B = { bpm: 124, silencio: 1.37 };

// La tercera canción de la biblioteca es la A; todas las demás, la B
async function abrir(page, { ajustes = {}, dj = false, antes } = {}) {
  await page.addInitScript(([a, d]) => {
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    localStorage.setItem('liquidbrush:settings', JSON.stringify(a));
    if (d) localStorage.setItem('liquidbrush:dj', 'true');
  }, [ajustes, dj]);
  if (antes) await page.addInitScript(antes);
  const audios = [A, B].map(cancion);
  let primera = '';
  await page.route(/lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|workers\.dev/, (r) => r.abort());
  await page.route(/r2\.dev/, (r) => {
    const { pathname } = new URL(r.request().url());
    if (!/\.mp3$/i.test(pathname)) return r.abort();
    const audio = audios[decodeURIComponent(pathname).endsWith(primera) ? 0 : 1];
    const rango = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
    const desde = rango ? Number(rango[1]) : 0;
    const hasta = rango?.[2] ? Number(rango[2]) : audio.length - 1;
    return r.fulfill({
      status: rango ? 206 : 200,
      contentType: 'audio/wav',
      headers: { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes', ...(rango ? { 'content-range': `bytes ${desde}-${hasta}/${audio.length}` } : {}) },
      body: audio.subarray(desde, hasta + 1)
    });
  });
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  const tercera = page.locator('.track').nth(2);
  const id = await tercera.getAttribute('data-id');
  primera = await page.evaluate((x) => decodeURIComponent(window.liquidEstado.tracks.find((t) => t.id === x).src.split('/').pop()), id);
  await tercera.locator('.track-main').click();
}
const abrirMateria = (page) => page.evaluate(() => document.querySelector('.plus-materia').click());

test('Materia abre, conoce la canción, se maneja con el teclado y al cerrar la música sigue', async ({ page }) => {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await abrir(page);
  await abrirMateria(page);
  await expect(page.locator('.materia .materia-titulo')).not.toBeEmpty();
  await expect(page.locator('.materia-progreso.hay-forma')).toBeAttached({ timeout: 20000 });
  // La misma forma queda en la barra del reproductor
  await expect(page.locator('.progress-wrap.hay-forma .silueta')).toBeAttached();
  const suena = () => page.evaluate(() => [...document.querySelectorAll('audio')].some((a) => !a.paused));
  await page.keyboard.press('Space');
  await expect.poll(suena).toBe(false);
  await page.keyboard.press('Space');
  await expect.poll(suena).toBe(true);
  await page.keyboard.press('v');
  await expect(page.locator('.materia')).toHaveCount(0);
  expect(await suena()).toBe(true);
  // Cerrarla suelta la gráfica: eso no es un fallo y no se avisa
  await page.waitForTimeout(400);
  await expect(page.locator('#toast')).not.toContainText('memoria gráfica');
  expect(errores).toEqual([]);
});

test('Materia: el bombo mueve el metal, y con menos movimiento no', async ({ page }) => {
  await abrir(page);
  await abrirMateria(page);
  await page.locator('.materia').waitFor();
  const golpe = (calma) => page.evaluate((c) => {
    const cuerpo = new window.LiquidMateria.Cuerpo(c);
    cuerpo.avanzar(0.016, { sonando: true, segundo: 1, partitura: null, golpe: true, graves: 1, medios: 0, agudos: 1, energia: 1 });
    return [cuerpo.golpe, cuerpo.agudos];
  }, calma);
  const [g, a] = await golpe(false);
  expect(g).toBeGreaterThan(0.5);
  expect(a).toBeGreaterThan(0.1);
  expect(await golpe(true)).toEqual([0, 0]);
});

for (const [nombre, ajustes, reducedMotion] of [['sin «Animaciones»', { motion: false }, 'no-preference'], ['con menos movimiento en el sistema', {}, 'reduce']]) {
  test(`Materia ${nombre}: el metal no se queda congelado`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await abrir(page, { ajustes });
    await abrirMateria(page);
    await page.locator('.materia').waitFor();
    await page.waitForTimeout(4000); // ya se fundió la portada: lo que cambie es el metal
    const { width, height } = page.viewportSize();
    const clip = { x: width * 0.35, y: height * 0.3, width: width * 0.4, height: height * 0.3 };
    const antes = await page.screenshot({ clip });
    await page.waitForTimeout(1500);
    expect((await page.screenshot({ clip })).equals(antes)).toBe(false);
  });
}

test('sin WebGL, Materia lleva a la letra grande', async ({ page }) => {
  await abrir(page, {
    antes: () => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) { return tipo === 'webgl2' ? null : original.call(this, tipo, ...resto); };
    }
  });
  await abrirMateria(page);
  await expect(page.locator('.karaoke[open]')).toBeVisible();
  await expect(page.locator('.materia')).toHaveCount(0);
});

// Las dos partituras, guardadas: la que suena y la que sigue
const conocidas = (page) => expect.poll(() => page.evaluate(() => new Promise((listo) => {
  const abierta = indexedDB.open('liquidbrush', 1);
  abierta.onsuccess = () => {
    const claves = abierta.result.transaction('kv').objectStore('kv').getAllKeys();
    claves.onsuccess = () => { listo(claves.result.filter((k) => String(k).startsWith('partitura:')).length); abierta.result.close(); };
  };
})), { timeout: 25000 }).toBeGreaterThanOrEqual(2);

test('DJ: los golpes de las dos canciones caen juntos y la nueva vuelve a su velocidad', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'el análisis en segundo plano pide conexión sin límite');
  test.setTimeout(60000);
  await abrir(page, { dj: true });
  await conocidas(page);
  const medidas = await page.evaluate(([a, b]) => new Promise((listo) => {
    const lista = [];
    const sale = [...document.querySelectorAll('audio')].find((x) => !x.paused);
    sale.currentTime = 40;
    const falta = (c, t) => { const paso = 60 / c.bpm; return paso - ((((t - c.silencio) % paso) + paso) % paso); };
    const reloj = setInterval(() => {
      const entra = [...document.querySelectorAll('audio')].find((x) => x !== sale && x.getAttribute('src') && !x.paused);
      if (entra && !sale.paused && entra.volume > 0.35) {
        const d = falta(b, entra.currentTime) / entra.playbackRate - falta(a, sale.currentTime);
        lista.push({ ms: Math.round(Math.abs(d - Math.round(d / 0.5) * 0.5) * 1000), vel: entra.playbackRate });
      }
      if (entra && sale.paused && entra.playbackRate === 1 && lista.length) { clearInterval(reloj); listo(lista); }
    }, 100);
  }), [A, B]);
  medidas.sort((x, y) => x.ms - y.ms);
  // La mediana: una máquina de pruebas cargada puede dar una lectura suelta mala
  const { ms, vel } = medidas[medidas.length >> 1];
  expect(ms).toBeLessThan(40);
  expect(Math.abs(vel - 120 / 124)).toBeLessThan(0.025);
});

test('DJ: saltar en plena mezcla no deja a la canción nueva con la velocidad de la anterior', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'el análisis en segundo plano pide conexión sin límite');
  test.setTimeout(60000);
  await abrir(page, { dj: true });
  await conocidas(page);
  const velocidades = await page.evaluate(async () => {
    const sonando = () => [...document.querySelectorAll('audio')].filter((a) => !a.paused);
    const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
    sonando()[0].currentTime = 40;
    while (!sonando().some((a) => a.playbackRate < 0.99)) await pausa(50);
    document.getElementById('nextBtn').click();
    await pausa(300);
    const lista = [];
    for (let i = 0; i < 20; i++) { lista.push(...sonando().map((a) => a.playbackRate)); await pausa(100); }
    return lista;
  });
  expect(velocidades.length).toBeGreaterThan(0);
  expect(velocidades.every((v) => v === 1)).toBe(true);
});

test('DJ: la última canción de la cola suena hasta el final', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'la mezcla es la misma en los dos');
  await abrir(page, { dj: true });
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('audio')].some((a) => !a.paused && a.duration > 45))).toBe(true);
  const llega = await page.evaluate(async () => {
    const e = window.liquidEstado;
    e.queue = [e.currentTrack.id];
    e.queueIndex = 0;
    e.repeat = 'off';
    const audio = [...document.querySelectorAll('audio')].find((a) => !a.paused);
    audio.currentTime = 46;
    await new Promise((r) => setTimeout(r, 1500));
    return !audio.paused && audio.currentTime > 46;
  });
  expect(llega).toBe(true);
});
