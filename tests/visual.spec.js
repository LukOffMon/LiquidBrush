// v105: fondo líquido (WebGL2, plan B en CSS) con los colores de la portada y letra en ventana flotante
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

async function sonar(page, { lrc = '[00:00.30] Primera línea flotante\n[00:02.00] Segunda línea flotante\n[00:30.00] Final', tema = 'oscuro' } = {}) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (m) => { if (m.type() === 'error' && /webgl|shader|liquid/i.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
  });
  // v112: el diseño nuevo ya se ofreció (si no, saldría su aviso)
  await page.addInitScript((t) => { localStorage.setItem('liquidbrush:theme', JSON.stringify(t)); localStorage.setItem('liquidbrush:diseno-v112', 'true'); }, tema);
  const wav = silentWav();
  await page.route(/r2\.dev/, (route) => (/\.(jpe?g|png|webp)/i.test(route.request().url())
    ? route.continue()
    : route.fulfill({ status: 200, contentType: 'audio/wav', body: wav })));
  await page.route(/lrclib\.net/, (route) => route.fulfill({ json: { syncedLyrics: lrc, plainLyrics: '', instrumental: false, duration: 40 } }));
  await page.route('https://liquid-cuentas.liquidbulletofficial.workers.dev/', (route) => route.fulfill({ json: { ok: true, servicio: 'liquid-cuentas', version: '1.4.0' } }));
  await page.route(/api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/, (route) => route.abort());
  await page.goto('./?view=library');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  await page.locator('.track .track-main').nth(2).click();
  await expect(page.locator('body')).toHaveClass(/is-playing/);
  return errors;
}

// ¿Se mueve? Cuenta los dibujos de WebGL durante un momento (las fotos recogerían también la interfaz de encima)
async function seMueve(page, ms = 900) {
  const a = await page.evaluate(() => window.__dibujos || 0);
  await page.waitForTimeout(ms);
  const b = await page.evaluate(() => window.__dibujos || 0);
  return b - a > 3;
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!window.WebGL2RenderingContext) return;
    const dibujar = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function drawArrays(...args) {
      window.__dibujos = (window.__dibujos || 0) + 1;
      return dibujar.apply(this, args);
    };
  });
});

test('el fondo líquido se dibuja con WebGL2 y se mueve mientras suena; en pausa se queda quieto', async ({ page }) => {
  const errors = await sonar(page);
  const capa = page.locator('.liquid-bg');
  await expect(capa).toBeVisible();
  await expect(capa).not.toHaveClass(/is-css/);
  expect(await seMueve(page)).toBe(true);
  // En pausa se para
  await page.keyboard.press('Space');
  await expect(page.locator('body')).not.toHaveClass(/is-playing/);
  await page.waitForTimeout(1800);
  expect(await seMueve(page)).toBe(false);
  expect(errors).toEqual([]);
});

test('quien tenía el tema Surrealista (ya no existe) pasa a Gota, sin escena detrás', async ({ page }) => {
  await sonar(page, { tema: 'chrome' });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:theme')))).toBe('gota');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())).toBe('#b9a2ff');
  await expect(page.locator('.surreal, .chrome-sun, .melting-clock')).toHaveCount(0);
  await page.locator('#settingsBtn').click();
  await expect(page.locator('.tema-pick', { hasText: 'Surrealista' })).toHaveCount(0);
  await expect(page.locator('.tema-pick[aria-checked="true"]')).toContainText('Gota');
});

test('el último tema que queda no se puede borrar', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('liquidbrush:temas', JSON.stringify([{ id: 'uno', name: 'Uno', bg: '#101010', accent: '#ffffff', glow: '#ffffff' }])));
  await page.addInitScript(() => localStorage.setItem('liquidbrush:diseno-v115', 'true'));
  await sonar(page, { tema: 'uno' });
  await page.evaluate(() => document.querySelector('.tema-edit').click());
  await expect(page.locator('#temaDialog')).toBeVisible();
  await expect(page.locator('#temaDelete')).toBeHidden();
});

test('sin WebGL2 sale el plan B en CSS con los mismos colores y la consola queda limpia', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(tipo, ...resto) {
      return tipo === 'webgl2' ? null : original.call(this, tipo, ...resto);
    };
  });
  const errors = await sonar(page);
  const capa = page.locator('.liquid-bg');
  await expect(capa).toHaveClass(/is-css/);
  await expect.poll(() => capa.evaluate((el) => el.style.getPropertyValue('--liquid-1'))).toMatch(/^rgb\(/);
  expect(errors).toEqual([]);
});

test('con «Reducir movimiento» el fondo queda quieto, y el ajuste lo apaga', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sonar(page);
  const capa = page.locator('.liquid-bg');
  await expect(capa).toBeVisible();
  await page.waitForTimeout(1800);
  expect(await seMueve(page)).toBe(false);
  // El interruptor de Ajustes lo apaga (y lo guarda)
  await page.locator('#settingsBtn').click();
  await expect(page.locator('#liquidoToggle')).toBeChecked();
  await page.evaluate(() => document.getElementById('liquidoToggle').click());
  await expect(page.locator('.liquid-bg')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:settings')).liquido)).toBe(false);
});

test('la letra en ventana flotante sigue la canción, con sus botones', async ({ page }) => {
  test.skip(isPhone(page), 'Las ventanas flotantes con página solo existen en el escritorio');
  // El navegador de pruebas no tiene Document PiP: una ventana emergente hace de ventana flotante
  await page.addInitScript(() => {
    window.documentPictureInPicture = { requestWindow: async () => window.open('', 'pip', 'width=360,height=480') };
  });
  const popup = page.waitForEvent('popup');
  await sonar(page);
  await page.locator('.plus-pip').click();
  const pip = await popup;
  await expect(pip.locator('.pip-title')).not.toBeEmpty();
  await expect(pip.locator('.pip-lines .karaoke-line').first()).toContainText('Primera línea flotante');
  await expect(pip.locator('.pip-lines .karaoke-line.is-active')).toContainText('Segunda línea flotante', { timeout: 6000 });
  await expect(page.locator('.plus-pip')).toHaveAttribute('aria-pressed', 'true');
  // Pausar desde la ventana flotante
  await pip.locator('.pip-play').click();
  await expect(page.locator('body')).not.toHaveClass(/is-playing/);
  await expect(pip.locator('.pip-play')).toHaveAttribute('aria-label', 'Reproducir');
});
