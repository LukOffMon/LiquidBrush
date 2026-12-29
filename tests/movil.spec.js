// v122: teléfono o PC, elegir canciones con el dedo, Ajustes en dos niveles, modo MP3 a tu gusto y enlaces cortos
import { test, expect } from '@playwright/test';

async function abrir(page, { ajustes = {}, preguntada = true, ruta = './?view=library' } = {}) {
  await page.addInitScript(([a, p]) => {
    if (sessionStorage.getItem('lista')) return;
    sessionStorage.setItem('lista', '1');
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    if (!p) localStorage.removeItem('liquidbrush:pantalla-preguntada');
    localStorage.setItem('liquidbrush:settings', JSON.stringify(a));
  }, [ajustes, preguntada]);
  await page.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|fonts\.(googleapis|gstatic)\.com|r2\.dev|workers\.dev/, (r) => r.abort());
  await page.goto(ruta);
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
}
const ajustesGuardados = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:settings')));

test('la primera vez pregunta teléfono o PC, propone el que detecta y no vuelve a preguntar', async ({ page }, info) => {
  await abrir(page, { preguntada: false });
  const aqui = info.project.name === 'movil' ? 'movil' : 'pc';
  await expect(page.locator('#pantallaDialog')).toBeVisible();
  await expect(page.locator('#pantallaDialog .is-aqui')).toHaveAttribute('data-pantalla', aqui);
  await page.locator(`#pantallaDialog [data-pantalla="${aqui}"]`).click();
  await expect(page.locator('#pantallaDialog')).toHaveCount(0);
  expect((await ajustesGuardados(page)).pantalla).toBe(aqui);
  await page.reload();
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await expect(page.locator('#pantallaDialog')).toHaveCount(0);
});

test('mantener pulsado y arrastrar marca varias; un toque en la fila quita y «Atrás» sale', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'movil', 'Con el dedo');
  await abrir(page);
  await expect(page.locator('#trackList .track').nth(6)).toBeVisible();
  const cdp = await context.newCDPSession(page);
  const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const centro = async (n) => { const r = await page.locator('#trackList .track').nth(n).boundingBox(); return r.y + r.height / 2; };
  const [a, z] = [await centro(1), await centro(4)];
  await toque('touchStart', 120, a);
  await expect(page.locator('.sel-cuenta')).toHaveText('1 canción');
  for (let i = 1; i <= 6; i++) await toque('touchMove', 120, a + ((z - a) * i) / 6);
  await expect(page.locator('.sel-cuenta')).toHaveText('4 canciones');
  await toque('touchEnd');
  await expect(page.locator('.track.is-elegida')).toHaveCount(4);
  // El borde de la fila también cuenta, y no reproduce nada
  const r = await page.locator('#trackList .track').nth(2).boundingBox();
  await page.waitForTimeout(400);
  await page.touchscreen.tap(r.x + r.width - 18, r.y + r.height / 2);
  await expect(page.locator('.sel-cuenta')).toHaveText('3 canciones');
  await page.goBack();
  await expect(page.locator('.track.is-elegida')).toHaveCount(0);
  await expect(page.locator('body')).toHaveAttribute('data-vista', 'library');
});

test('Ajustes: lista y panel, buscar un ajuste y volver con «Atrás» en el teléfono', async ({ page }, info) => {
  await abrir(page);
  await page.locator('#settingsBtn').click();
  await expect(page.locator('.aj-fila[data-ajuste]')).toHaveCount(13);
  await page.locator('[data-ajuste="sonido"]').click();
  await expect(page.locator('#normalizeToggle')).toBeAttached();
  await expect(page.locator('.settings-group.is-abierto #setSoundTitle')).toBeVisible();
  if (info.project.name === 'movil') {
    await expect(page.locator('.aj-lista')).toBeHidden();
    await page.goBack();
    await expect(page.locator('#settingsDialog')).toBeVisible();
    await expect(page.locator('.aj-lista')).toBeVisible();
  }
  await page.locator('.aj-buscar').fill('vibracion');
  await page.locator('.aj-hallado').first().click();
  await expect(page.locator('#hapticsRow')).toBeInViewport();
});

test('el modo MP3 se personaliza y se recuerda; la rueda manda', async ({ page }) => {
  await abrir(page, { ajustes: { ultra: true } });
  await page.locator('#settingsBtn').click();
  await page.locator('[data-ajuste="mp3"]').click();
  await page.locator('[data-pestana="pantalla"]').click();
  await page.locator('.mp3-muestra[data-pantalla="verde"]').click();
  await page.locator('[data-pestana="carcasa"]').click();
  await page.locator('.mp3-muestra[data-carcasa="hueso"]').click();
  await expect(page.locator('.mp3-muestra[data-pantalla="verde"]')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await ajustesGuardados(page)).mp3.carcasa).toBe('hueso');
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await expect(page.locator('html')).toHaveAttribute('data-mp3-pantalla', 'verde');
  await expect(page.locator('html')).toHaveAttribute('data-mp3-carcasa', 'hueso');
  await page.locator('#trackList .track .track-main').nth(1).click();
  await page.waitForFunction(() => window.liquidEstado.currentTrack);
  const antes = await page.evaluate(() => window.liquidEstado.queueIndex);
  await page.evaluate(() => document.querySelector('.mp3-tecla.es-next').click());
  await expect.poll(() => page.evaluate(() => window.liquidEstado.queueIndex)).toBe(antes + 1);
});

const sonandoMp3 = async (page, info, mp3 = {}) => {
  await abrir(page, { ajustes: { ultra: true, mp3 } });
  // Con audio que suena: si falla, Liquid salta a la siguiente y las pruebas de la rueda dependían de la prisa del equipo
  const wav = Buffer.alloc(44 + 200 * 4000, 128);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(4000, 24); wav.writeUInt32LE(4000, 28);
  wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  await page.route(/r2\.dev/, (r) => r.fulfill({ contentType: 'audio/wav', body: wav, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.locator('#trackList .track .track-main').nth(1).click();
  await page.waitForFunction(() => window.liquidEstado.currentTrack);
  if (info.project.name === 'movil') await page.locator('.player-track').click();
  await page.waitForTimeout(500);
};

test('modo MP3: la rueda cabe entera, girarla no cambia de canción y con el menú abierto lo recorre', async ({ page }, info) => {
  await sonandoMp3(page, info);
  const rueda = page.locator('.mp3-rueda');
  await rueda.scrollIntoViewIfNeeded();
  const r = await rueda.boundingBox();
  expect(Math.abs(r.width - r.height)).toBeLessThan(2);
  const lcd = await page.locator('#mp3Lcd').boundingBox();
  expect(lcd.x).toBeGreaterThanOrEqual(0);
  expect(lcd.x + lcd.width).toBeLessThanOrEqual(page.viewportSize().width);
  // Media vuelta con el puntero, por el aro
  const girar = async () => {
    const [cx, cy, radio] = [r.x + r.width / 2, r.y + r.height / 2, r.width * 0.42];
    for (let i = 0; i <= 20; i++) {
      const a = -Math.PI / 4 + (Math.PI * i) / 20;
      await page.mouse.move(cx + radio * Math.cos(a), cy + radio * Math.sin(a));
      if (!i) await page.mouse.down();
    }
    await page.mouse.up();
    await page.waitForTimeout(100);
  };
  const antes = await page.evaluate(() => { window.liquidEstado.volume = 0.3; return window.liquidEstado.queueIndex; });
  await girar();
  expect(await page.evaluate(() => window.liquidEstado.queueIndex)).toBe(antes);
  expect(await page.evaluate(() => window.liquidEstado.volume)).toBeGreaterThan(0.5);
  await expect(rueda).toBeVisible();
  await page.locator('.mp3-tecla.es-menu').click();
  await expect(page.locator('.mp3-menu')).toBeVisible();
  await expect(page.locator('.mp3-menu-fila').first()).toHaveAttribute('aria-selected', 'true');
  await girar();
  await expect(page.locator('.mp3-menu-fila').first()).toHaveAttribute('aria-selected', 'false');
  expect(await page.evaluate(() => window.liquidEstado.queueIndex)).toBe(antes);
});

test('modo MP3: el menú llega a una canción con el teclado y vuelve atrás por niveles', async ({ page }, info) => {
  await sonandoMp3(page, info);
  const titulo = page.locator('.mp3-menu-cabeza b');
  await page.locator('.mp3-tecla.es-menu').click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(titulo).toHaveText('Canciones');
  await page.keyboard.press('Escape');
  // Al volver sigue marcado «Canciones»
  await expect(titulo).toHaveText('Menú');
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  const nombre = await page.locator('.mp3-menu-fila[aria-selected="true"] b').textContent();
  await page.locator('.mp3-tecla.es-centro').click();
  await expect(page.locator('.mp3-menu')).toBeHidden();
  await expect(page.locator('#mp3LcdTitle')).toHaveText(nombre);
});

test('modo MP3: modelos, colores propios, botones en vez de rueda y «De fábrica»', async ({ page }, info) => {
  // Quien apagó la rueda en la versión anterior sigue sin ella
  await abrir(page, { ajustes: { ultra: true, mp3: { rueda: false } } });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-mp3-mandos', 'nada');
  await page.locator('#settingsBtn').click();
  await page.locator('[data-ajuste="mp3"]').click();
  // El aparato no se va de la vista al bajar por las opciones
  await page.locator('.mp3-modelo-boton', { hasText: 'Jardín' }).click();
  await expect(page.locator('.mp3-aparato')).toBeInViewport();
  await expect(page.locator('.mp3-modelo-boton', { hasText: 'Jardín' })).toHaveAttribute('aria-checked', 'true');
  await page.locator('[data-pestana="pantalla"]').click();
  await page.locator('.mp3-muestra[data-pantalla="propia"]').click();
  await page.locator('[data-color="cristal"]').fill('#102030');
  // Una letra que no se leería se corrige sola
  await page.locator('[data-color="tinta"]').fill('#112233');
  await expect(page.locator('.mp3-aviso-color')).toBeVisible();
  await page.locator('[data-pestana="mandos"]').click();
  await page.locator('.mp3-segmento[data-mandos="teclas"]').click();
  await expect(html).toHaveAttribute('data-mp3-mandos', 'teclas');
  await expect.poll(async () => (await ajustesGuardados(page)).mp3.cristal).toBe('#102030');
  await page.reload();
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await expect(html).toHaveAttribute('data-mp3-pantalla', 'propia');
  await expect(html).toHaveAttribute('data-mp3-mandos', 'teclas');
  if (info.project.name === 'movil') return;
  await page.locator('#settingsBtn').click();
  await page.locator('[data-ajuste="mp3"]').click();
  await page.locator('.mp3-acciones button', { hasText: 'De fábrica' }).click();
  await expect(html).toHaveAttribute('data-mp3-mandos', 'rueda');
});

test('compartir una canción da un enlace corto y ese enlace la abre', async ({ page }) => {
  await abrir(page);
  const id = await page.evaluate(() => window.liquidEstado.tracks[3].id);
  await page.locator('#trackList .track .track-main').nth(3).click();
  await page.waitForFunction(() => window.liquidEstado.currentTrack);
  await page.evaluate(() => document.getElementById('npShareBtn').click());
  const enlace = (await page.locator('#shareUrl').textContent()).trim();
  expect(enlace).toMatch(/\/s\/[a-z0-9]{6,8}$/i);
  const codigo = enlace.split('/').pop();
  await page.goto(`./?tc=${codigo}`);
  await page.waitForFunction(() => window.liquidEstado?.currentTrack);
  expect(await page.evaluate(() => window.liquidEstado.currentTrack.id)).toBe(id);
});

test('«⋯» sigue funcionando aunque la cabecera se repinte con la hoja abierta', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Solo en el teléfono');
  await abrir(page, { ruta: './?view=playlists' });
  const tarjeta = page.locator('#playlistGrid .pl-card').nth(2);
  const clave = await tarjeta.getAttribute('data-key');
  await tarjeta.click();
  await page.locator('.pl-detail .acc-mas').click();
  // Como cuando llegan datos nuevos: la cabecera entera se cambia por otra igual
  await page.evaluate(() => { const c = document.querySelector('.pl-detail'); c.replaceWith(c.cloneNode(true)); });
  await page.locator('.hoja-mas .hoja-fila', { hasText: 'Ocultar de las listas' }).click();
  await expect(page.locator('.toast')).toContainText('oculta');
  await expect(page.locator(`#playlistGrid .pl-card[data-key="${clave}"]`)).toHaveCount(0);
});

test('la voz viene apagada: suena música y no dice nada', async ({ page }) => {
  await page.addInitScript(() => {
    window.__dichas = [];
    if (window.speechSynthesis) speechSynthesis.speak = (u) => { window.__dichas.push(u.text); };
  });
  // Un «sí» guardado antes de v122 (cuando venía encendida sola) no cuenta
  await abrir(page, { ajustes: { djVoz: true } });
  await page.locator('#trackList .track .track-main').nth(3).click();
  await page.waitForTimeout(4000);
  expect(await page.evaluate(() => window.__dichas)).toEqual([]);
});
