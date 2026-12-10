// v100: YouTube con su reproductor oficial (IFrame Player API) como fuente de Liquid ATK.
// Sin red: el oEmbed y el reproductor de YouTube son falsos; se prueba la lógica de Liquid.
import { test, expect } from '@playwright/test';

const ID = 'abcDEF12345';

const preparar = async (page, ajustes = { atk: true }) => {
  await page.addInitScript((a) => {
    try {
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
      if (!sessionStorage.getItem('ajustes-puestos')) {
        localStorage.setItem('liquidbrush:settings', JSON.stringify(a));
        sessionStorage.setItem('ajustes-puestos', '1');
      }
    } catch { /* sin almacenamiento */ }
    // Un reproductor de YouTube de mentira con la misma forma que el de verdad
    window.__yt = null;
    window.YT = {
      Player: class {
        constructor(el, opts) {
          this.opts = opts;
          this.t = 0;
          this.state = -1;
          window.__yt = this;
          setTimeout(() => opts.events.onReady({ target: this }), 10);
        }
        set(s) { this.state = s; this.opts.events.onStateChange({ data: s }); }
        loadVideoById(id) { this.id = id; this.t = 0; setTimeout(() => this.set(1), 20); }
        cueVideoById(id) { this.id = id; setTimeout(() => this.set(5), 20); }
        playVideo() { this.set(1); }
        pauseVideo() { this.set(2); }
        stopVideo() { this.state = -1; }
        seekTo(t) { this.t = t; }
        getCurrentTime() { if (this.state === 1) this.t += 0.25; return this.t; }
        getDuration() { return 200; }
        setVolume() {}
        mute() {}
        unMute() {}
        setPlaybackRate() {}
      }
    };
  }, ajustes);
  await page.route(/r2\.dev|lrclib\.net/, (route) => route.abort());
  await page.route('https://liquid-cuentas.liquidbulletofficial.workers.dev/', (route) => route.fulfill({ json: { ok: true, servicio: 'liquid-cuentas', version: '1.1.0' } }));
  await page.route(/api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/, (route) => route.abort());
  const oembed = [];
  await page.route(/youtube\.com\/oembed/, (route) => {
    oembed.push(route.request().url());
    route.fulfill({ json: { title: 'Banda Prueba - Canción Prueba (Official Video)', author_name: 'Banda Prueba - Topic' } });
  });
  // El script de verdad no se pide: el falso ya está
  await page.route(/youtube\.com\/iframe_api/, (route) => route.abort());
  return oembed;
};

test('un enlace de YouTube en Buscar suena con su reproductor a la vista y se guarda', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const oembed = await preparar(page);
  await page.goto('./');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  await page.fill('#searchInput', `https://youtu.be/${ID}?si=algo`);
  // Título y artista limpios (sin «(Official Video)» ni « - Topic»)
  const play = page.getByRole('button', { name: 'Reproducir Canción Prueba', exact: true });
  await expect(play).toBeVisible();
  expect(oembed[0]).toContain(encodeURIComponent(`watch?v=${ID}`));
  await play.click();
  await expect(page.locator('.embed-stage')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__yt?.id)).toBe(ID);
  await expect(page.locator('#miniTitle')).toHaveText('Canción Prueba');
  await expect(page.locator('body')).toHaveClass(/\bis-playing\b/);
  // El reproductor visible mide al menos 200×200
  const box = await page.locator('.embed-stage').boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(200);
  expect(box.height).toBeGreaterThanOrEqual(200);
  // La pausa de Liquid pausa el reproductor de YouTube
  await page.locator('#playBtn').click();
  await expect.poll(() => page.evaluate(() => window.__yt.state)).toBe(2);
  await expect(page.locator('body')).not.toHaveClass(/\bis-playing\b/);
  // Se guarda como una canción ATK más (con su miniatura de YouTube)
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:atk-tracks') || '{}'));
  expect(saved[`atk:yt:${ID}`]?.u).toBe(`yt:${ID}`);
  await expect(page.locator('#miniCover')).toHaveAttribute('src', new RegExp(`i\\.ytimg\\.com/vi/${ID}/`));
  expect(errors).toEqual([]);
});

test('«Solo fuentes sin anuncios» deja fuera a YouTube', async ({ page }) => {
  const oembed = await preparar(page, { atk: true, noAds: true });
  await page.goto('./');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  await page.fill('#searchInput', `https://www.youtube.com/watch?v=${ID}`);
  await expect(page.locator('#listInfo')).toContainText('Nada en Liquid para');
  await page.waitForTimeout(900);
  expect(oembed).toEqual([]);
  await expect(page.getByRole('button', { name: 'Reproducir Canción Prueba', exact: true })).toHaveCount(0);
});

// v110: buscar en YouTube por nombre, sin pegar el enlace
const buscarYt = async (page, { worker, mb }) => {
  const pedidas = { worker: [], mb: [] };
  await page.route(/workers\.dev\/yt\/buscar/, (route) => {
    pedidas.worker.push(route.request().url());
    return worker ? route.fulfill({ json: worker }) : route.fulfill({ status: 503, json: { error: 'sin_clave' } });
  });
  await page.route(/musicbrainz\.org/, (route) => {
    const url = route.request().url();
    pedidas.mb.push(url);
    if (!mb) return route.abort();
    if (/\/recording\?/.test(url)) {
      return route.fulfill({ json: { recordings: [{ id: 'r-1', score: 100, title: 'Canción Prueba', length: 201000, 'artist-credit': [{ name: 'Banda Prueba' }] }] } });
    }
    return route.fulfill({ json: { relations: [{ url: { resource: `https://music.youtube.com/watch?v=${ID}` } }] } });
  });
  return pedidas;
};

test('buscar por nombre encuentra la canción en YouTube (Worker con la clave oficial)', async ({ page }) => {
  await preparar(page);
  const pedidas = await buscarYt(page, { worker: { canciones: [{ id: ID, title: 'Banda Prueba - Canción Prueba (Official Video)', channel: 'Banda Prueba - Topic', seconds: 201 }] } });
  await page.goto('./');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  await page.fill('#searchInput', 'cancion prueba');
  const play = page.getByRole('button', { name: 'Reproducir Canción Prueba', exact: true });
  await expect(play).toBeVisible();
  expect(pedidas.worker[0]).toContain('q=cancion%20prueba');
  expect(pedidas.mb).toEqual([]);
  await play.click();
  await expect.poll(() => page.evaluate(() => window.__yt?.id)).toBe(ID);
  await expect(page.locator('#miniTitle')).toHaveText('Canción Prueba');
});

test('sin clave en el Worker, MusicBrainz da el vídeo oficial', async ({ page }) => {
  await preparar(page);
  const pedidas = await buscarYt(page, { worker: null, mb: true });
  await page.goto('./');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  await page.fill('#searchInput', 'banda prueba cancion');
  const play = page.getByRole('button', { name: 'Reproducir Canción Prueba', exact: true });
  await expect(play).toBeVisible({ timeout: 10000 });
  expect(pedidas.worker.length).toBe(1);
  expect(pedidas.mb.length).toBe(2);
  await play.click();
  await expect.poll(() => page.evaluate(() => window.__yt?.id)).toBe(ID);
  await expect(page.locator('#miniArtist')).toHaveText('Banda Prueba');
});

test('con «Solo fuentes sin anuncios» no se busca en YouTube por nombre', async ({ page }) => {
  await preparar(page, { atk: true, noAds: true });
  const pedidas = await buscarYt(page, { worker: { canciones: [] }, mb: true });
  await page.goto('./');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  await page.fill('#searchInput', 'cancion prueba');
  await expect(page.locator('#listInfo')).toContainText('Nada en Liquid para');
  await page.waitForTimeout(1500);
  expect(pedidas.worker).toEqual([]);
  expect(pedidas.mb).toEqual([]);
});
