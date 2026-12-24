// v107 (F8): «¿Por qué no suena?», atajos que se graban y «Proteger mis datos».
import { test, expect } from '@playwright/test';

function silentWav(seconds = 30, rate = 8000) {
  const data = Buffer.alloc(seconds * rate);
  data.fill(128);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate, 28); header.writeUInt16LE(1, 32); header.writeUInt16LE(8, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

// El primer servidor de la biblioteca (pepper) está caído; el resto responde
const CAIDO = 'pub-cb798ce2901a49a6a6363d57fbd5ee19.r2.dev';

async function abrir(page, { caido = false, persistido = null } = {}) {
  const wav = silentWav();
  await page.addInitScript(({ persistido }) => {
    if (!sessionStorage.getItem('prueba-lista')) {
      sessionStorage.setItem('prueba-lista', '1');
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    }
    if (persistido !== null && navigator.storage) {
      let dado = persistido;
      navigator.storage.persisted = async () => dado;
      navigator.storage.persist = async () => { window.__pedido = (window.__pedido || 0) + 1; dado = true; return true; };
    }
  }, { persistido });
  await page.route(/r2\.dev/, (route) => {
    const url = route.request().url();
    if (/\.(jpe?g|png|webp|json)(\?|$)/i.test(url)) return route.continue();
    if (caido && url.includes(CAIDO)) return route.abort();
    return route.fulfill({ status: 200, contentType: 'audio/wav', body: wav });
  });
  await page.route(/lrclib\.net/, (route) => route.fulfill({ json: [] }));
  await page.route(/youtube-nocookie\.com/, (route) => route.fulfill({ status: 200, body: '' }));
  await page.route('https://liquid-cuentas.liquidbulletofficial.workers.dev/', (route) => route.fulfill({ json: { ok: true, servicio: 'liquid-cuentas', version: '1.4.0' } }));
  await page.route(/api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/, (route) => route.abort());
  await page.goto('./?view=library');
  await expect(page.locator('#libCount')).not.toHaveText('0');
}

const fila = (page, nombre) => page.locator('.diag-fila', { has: page.locator('.diag-nombre', { hasText: nombre }) });

test('«¿Por qué no suena?»: encuentra el servidor caído, las fuentes ATK que no responden y el volumen a 0', async ({ page }) => {
  await abrir(page, { caido: true });
  await page.locator('#settingsBtn').click();
  await page.locator('[data-ajuste="sonido"]').click();
  await page.locator('#diagBtn').click();
  const dialogo = page.locator('#diagDialog');
  await expect(dialogo).toBeVisible();
  await expect(fila(page, 'Servidor de música 1')).toHaveAttribute('data-estado', 'fallo', { timeout: 15000 });
  await expect(fila(page, 'Servidor de música 2')).toHaveAttribute('data-estado', 'ok');
  await expect(fila(page, 'Audius')).toHaveAttribute('data-estado', 'aviso', { timeout: 15000 });
  await expect(fila(page, 'Letras (LRCLIB)')).toHaveAttribute('data-estado', 'ok');
  // YouTube: Chromium de pruebas bloquea youtube-nocookie antes de la ruta simulada; basta con que termine
  await expect(fila(page, 'YouTube')).toHaveAttribute('data-estado', /^(ok|aviso)$/);
  await expect(page.locator('.diag-veredicto')).toHaveAttribute('data-estado', 'fallo', { timeout: 15000 });
  await expect(page.locator('.diag-veredicto-texto')).toContainText('Servidor de música 1');
  await expect(page.locator('.diag-arreglo')).toContainText('tus descargas');

  // Copiar el informe
  await page.evaluate(() => { window.__copiado = ''; navigator.clipboard.writeText = async (t) => { window.__copiado = t; }; });
  await page.locator('[data-diag="copiar"]').click();
  await expect.poll(() => page.evaluate(() => window.__copiado)).toContain('Servidor de música 1');
  await page.locator('[data-diag="cerrar"]').click();

  // Silenciado: es lo primero que dice
  await page.keyboard.press('m');
  await page.locator('#settingsBtn').click();
  await page.locator('[data-ajuste="sonido"]').click();
  await page.locator('#diagBtn').click();
  await expect(fila(page, 'Volumen de Liquid')).toHaveAttribute('data-estado', 'fallo');
  await expect(page.locator('.diag-veredicto-texto')).toContainText('Volumen de Liquid');
});

test('atajos: grabar otra tecla, intercambiar si ya estaba usada y restaurar', async ({ page }) => {
  await abrir(page);
  const aleatorio = page.locator('#shuffleBtn');
  await expect(aleatorio).toHaveAttribute('aria-pressed', 'false');

  await page.keyboard.press('Shift+Slash'); // «?»
  const dialogo = page.locator('#shortcutsDialog');
  await expect(dialogo).toBeVisible();
  const tecla = dialogo.locator('[data-atajo="KeyS"]');
  await expect(tecla).toHaveText('S');
  await tecla.click();
  await expect(tecla).toHaveText('Pulsa una tecla…');
  await page.keyboard.press('ArrowUp'); // reservada: no vale
  await expect(page.locator('.toast').last()).toContainText('no se puede usar');
  await dialogo.locator('[data-atajo="KeyS"]').click();
  await page.keyboard.press('y');
  await expect(dialogo.locator('[data-atajo="KeyS"]')).toHaveText('Y');
  await expect(dialogo.locator('[data-atajo="KeyS"]')).toHaveClass(/is-cambiada/);
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();

  // Y activa el aleatorio; S ya no hace nada
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('s');
  await expect(aleatorio).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('y');
  await expect(aleatorio).toHaveAttribute('aria-pressed', 'true');

  // Repetir (R) pasa a la Y: el aleatorio se queda con la R
  await page.keyboard.press('Shift+Slash');
  await dialogo.locator('[data-atajo="KeyR"]').click();
  await page.keyboard.press('y');
  await expect(dialogo.locator('[data-atajo="KeyR"]')).toHaveText('Y');
  await expect(dialogo.locator('[data-atajo="KeyS"]')).toHaveText('R');
  await expect(page.locator('.toast').last()).toContainText('Intercambiadas');

  // Se guarda y sobrevive a recargar
  await page.reload();
  await expect(page.locator('#libCount')).not.toHaveText('0');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:settings')).atajos)).toEqual({ KeyS: 'KeyR', KeyR: 'KeyY' });

  // Restaurar
  await page.keyboard.press('Shift+Slash');
  await page.locator('[data-atajos="restaurar"]').click();
  await expect(page.locator('#shortcutsDialog [data-atajo="KeyS"]')).toHaveText('S');
  await expect(page.locator('[data-atajos="restaurar"]')).toBeHidden();
});

test('«Proteger mis datos»: sin protección se ofrece y, al tocarlo, se pide al navegador', async ({ page }) => {
  await abrir(page, { persistido: false });
  await page.locator('#settingsBtn').click();
  await page.locator('[data-ajuste="descargas"]').click();
  const proteger = page.locator('[data-action="storage-protect"]');
  await expect(proteger).toBeVisible({ timeout: 10000 });
  await proteger.click();
  await expect(page.locator('.toast').last()).toContainText('no borrará tus datos');
  await expect(page.locator('#storageInfo')).toContainText('protegid');
  await expect(proteger).toHaveCount(0);
});
