// v101: letras palabra por palabra (LRC mejorado o repartido por letras) y huecos instrumentales
import { test, expect } from '@playwright/test';

const isPhone = (page) => page.viewportSize().width <= 860;

function silentWav(seconds = 40, rate = 8000) {
  const data = Buffer.alloc(seconds * rate * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

test.use({ serviceWorkers: 'block' });

async function abrirConLetra(page, syncedLyrics) {
  await page.addInitScript(() => {
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
  });
  const wav = silentWav();
  await page.route(/r2\.dev/, (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: wav }));
  await page.route(/lrclib\.net/, (route) => route.fulfill({ json: { syncedLyrics, plainLyrics: '', instrumental: false, duration: 40 } }));
  await page.route('https://liquid-cuentas.liquidbulletofficial.workers.dev/', (route) => route.fulfill({ json: { ok: true, servicio: 'liquid-cuentas', version: '1.1.0' } }));
  await page.route(/api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/, (route) => route.abort());
  await page.goto('./?view=library');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  await page.locator('.track .track-main').nth(2).click();
  await expect(page.locator('body')).toHaveClass(/is-playing/);
  if (isPhone(page)) {
    await page.locator('.player-track').click();
    await expect(page.locator('body')).toHaveClass(/np-open/);
  }
  await expect(page.locator('#lyricsBody .lyric-line').first()).toBeAttached({ timeout: 10000 });
}

test('una letra sincronizada por líneas se canta palabra por palabra y las pausas largas son puntos', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await abrirConLetra(page, '[00:00.50] Hola mundo bonito\n[00:03.50] Segunda línea\n[00:20.00] Final');
  const body = page.locator('#lyricsBody');
  // Pausa de más de 8 s entre «Segunda línea» y «Final» → un hueco con tres puntos
  await expect(body.locator('.lyric-gap')).toHaveCount(1);
  await expect(body.locator('.lyric-line').nth(2)).toHaveClass(/lyric-gap/);
  await expect(page.locator('#lyricsBadge')).toHaveText('Sincronizada');
  const hola = body.locator('.lyric-line', { hasText: 'Hola mundo bonito' });
  await expect(hola.locator('.lw')).toHaveText(['Hola ', 'mundo ', 'bonito']);
  // Mientras suena, las palabras se van encendiendo en orden
  await expect(hola).toHaveClass(/is-active/);
  await expect(hola.locator('.lw.is-sung')).toHaveCount(3, { timeout: 6000 });
  // Al pasar a la siguiente, la anterior queda limpia
  await expect(body.locator('.lyric-line', { hasText: 'Segunda línea' })).toHaveClass(/is-active/, { timeout: 6000 });
  await expect(hola.locator('.lw.is-sung, .lw.is-singing')).toHaveCount(0);
  // Copiar la letra no incluye los huecos
  await page.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
  await page.locator('[data-action="lyrics-copy"]').dispatchEvent('click');
  expect(await page.evaluate(() => window.__copied)).toMatch(/\n\nHola mundo bonito\nSegunda línea\nFinal$/);
  expect(errors).toEqual([]);
});

test('el LRC mejorado (marcas por palabra) se sigue al momento exacto de cada palabra', async ({ page }) => {
  await abrirConLetra(page, '[00:02.00] <00:02.00>Uno <00:03.00>dos <00:20.00>tres <00:21.00>\n[00:22.00] <00:22.00>Fin <00:23.00>');
  await expect(page.locator('#lyricsBadge')).toHaveText('Palabra a palabra');
  const line = page.locator('#lyricsBody .lyric-line', { hasText: 'Uno dos tres' });
  // Entre 3 s y 20 s: «Uno» cantada, «dos» llenándose, «tres» aún no
  await expect(line.locator('.lw').nth(0)).toHaveClass(/is-sung/, { timeout: 6000 });
  await expect(line.locator('.lw').nth(1)).toHaveClass(/is-singing/);
  await expect(line.locator('.lw').nth(2)).not.toHaveClass(/is-sung|is-singing/);
  const fill = await line.locator('.lw').nth(1).evaluate((el) => el.style.getPropertyValue('--p'));
  expect(parseFloat(fill)).toBeGreaterThan(0);
  expect(parseFloat(fill)).toBeLessThan(100);
});

// v123: lo que llega de YouTube (la laptop) trae el título del video; la letra se busca con artista y canción limpios
test('la letra sale aunque el título sea el de un video de YouTube, y un «no hay» guardado no es para siempre', async ({ page }) => {
  const FILAS = [
    { title: 'Los Domos - Lluvia (Official Video) [4K] | Disco Nuevo', artist: 'LosDomosVEVO', duration: '3:20' },
    { title: 'Mercurio (Video Oficial) ft. Otra', artist: 'Ana & Beto', duration: '4:10' },
    { title: 'Take Me - 2011 Remaster', artist: 'Los Domos', duration: '3:00' }
  ].map((f, i) => ({ id: `x${i}`, album: '', src: `x/${i}.mp3`, ...f }));
  const LETRAS = {
    'los domos|lluvia': { duration: 200, syncedLyrics: '[00:00.10] Llueve plata', plainLyrics: 'Llueve plata' },
    'ana|mercurio': { duration: 215, syncedLyrics: '[00:00.10] Sube el mercurio', plainLyrics: 'Sube el mercurio' }, // otra duración
    'los domos|take me': { duration: 180, syncedLyrics: '[00:00.10] Llévame', plainLyrics: 'Llévame' }
  };
  await page.addInitScript(() => {
    ['tour', 'cuenta-ofrecida'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    localStorage.setItem('liquidbrush:lyrics:pepper:x0', '""');
  });
  await page.route(/\/musica\/\w+\.json/, (r) => r.fulfill({ json: r.request().url().includes('pepper') ? FILAS : [] }));
  await page.route(/r2\.dev/, (r) => r.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav() }));
  await page.route(/api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org|liquid-cuentas\./, (r) => r.abort());
  await page.route(/lrclib\.net/, (r) => {
    const u = new URL(r.request().url());
    const q = u.searchParams;
    const de = (k) => ({ id: 1, artistName: k.split('|')[0], trackName: k.split('|')[1], instrumental: false, ...LETRAS[k] });
    if (u.pathname.endsWith('/get')) {
      const k = `${q.get('artist_name')}|${q.get('track_name')}`.toLowerCase();
      const cuadra = LETRAS[k] && Math.abs(LETRAS[k].duration - Number(q.get('duration'))) <= 2;
      return r.fulfill(cuadra ? { json: de(k) } : { status: 404, json: { message: 'no' } });
    }
    // Como LRCLIB: tienen que estar todas las palabras
    const palabras = q.get('q').toLowerCase().split(/\s+/);
    return r.fulfill({ json: Object.keys(LETRAS).filter((k) => palabras.every((p) => k.includes(p))).map(de) });
  });
  await page.goto('./?view=library');
  const letra = page.locator('#lyricsBody');
  const tocar = (n) => page.locator('#trackList .track .track-main').nth(n).click();
  await tocar(0);
  await expect(letra.locator('.lyric-line').first()).toContainText('Llueve plata');
  await tocar(1);
  await expect(letra.locator('.lyrics-static')).toHaveText('Sube el mercurio'); // sin tiempos: irían mal
  await tocar(2);
  await expect(letra.locator('.lyric-line').first()).toContainText('Llévame');
});
