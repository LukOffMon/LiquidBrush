// v108 (F9): la página de bienvenida (hola/) en es, en y pt. Suena sin descargar nada, no rompe su CSP
// y no tiene enlaces rotos.
import { test, expect } from '@playwright/test';

const PAGINAS = [
  { ruta: './hola/', lang: 'es', h1: 'Música que se derrite.', play: 'Escuchar la demo', parar: 'Parar la demo' },
  { ruta: './hola/en/', lang: 'en', h1: 'Music that melts.', play: 'Play the demo', parar: 'Stop the demo' },
  { ruta: './hola/pt/', lang: 'pt', h1: 'Música que derrete.', play: 'Ouvir a demo', parar: 'Parar a demo' },
];

for (const p of PAGINAS) {
  test(`hola (${p.lang}): carga sin errores, sin desplazamiento lateral y con sus idiomas enlazados`, async ({ page }) => {
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    await page.addInitScript(() => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    await page.goto(p.ruta);
    await expect(page.locator('html')).toHaveAttribute('lang', p.lang);
    await expect(page.locator('h1')).toHaveText(p.h1);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(4);
    await expect(page.locator('.idiomas a[aria-current="page"]')).toHaveAttribute('hreflang', p.lang);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // Todo lo que enlaza o carga dentro del sitio existe
    const urls = await page.evaluate(() => [...new Set([
      ...[...document.querySelectorAll('a[href]')].map((a) => a.href),
      ...[...document.querySelectorAll('img[src], script[src], link[rel="stylesheet"], link[rel="icon"]')].map((e) => e.src || e.href),
    ])].filter((u) => u.startsWith(location.origin)).map((u) => u.split('#')[0]));
    for (const u of new Set(urls)) {
      const r = await page.request.get(u);
      expect(r.status(), u).toBe(200);
    }
    // Los datos estructurados se leen
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.map((t) => JSON.parse(t)['@type'])).toEqual(['WebApplication', 'FAQPage']);
    expect(await page.evaluate(() => window.__csp)).toEqual([]);
    expect(errores).toEqual([]);
  });
}

test('hola: la demo suena y la letra se enciende palabra por palabra; se para con el mismo botón', async ({ page }) => {
  await page.goto('./hola/en/');
  const boton = page.locator('.demo-play');
  await expect(boton).toHaveAttribute('aria-label', 'Play the demo');
  await expect(page.locator('.verso')).toHaveCount(4);
  await boton.click();
  await expect(page.locator('.demo')).toHaveAttribute('data-sonando', '');
  await expect(boton).toHaveAttribute('aria-label', 'Stop the demo');
  // Tras el compás de entrada (2,5 s), la primera palabra se completa y el primer verso es el actual
  await expect(page.locator('.verso').first().locator('.palabra').first()).toHaveClass(/hecha/, { timeout: 6000 });
  await expect(page.locator('.verso').first()).toHaveClass(/ahora/);
  const estado = await page.evaluate(() => ({
    audio: !!(window.AudioContext || window.webkitAudioContext),
    avance: parseFloat(getComputedStyle(document.querySelector('.demo')).getPropertyValue('--avance')),
  }));
  expect(estado.audio).toBe(true);
  expect(estado.avance).toBeGreaterThan(0);
  await boton.click();
  await expect(page.locator('.demo')).not.toHaveAttribute('data-sonando', '');
  await expect(boton).toHaveAttribute('aria-label', 'Play the demo');
});

test('hola: con «Reducir movimiento» el fondo no late', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('./hola/');
  await page.locator('.demo-play').click();
  await page.waitForTimeout(4000);
  const pulso = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pulse').trim());
  expect(pulso).toBe('0');
  await expect(page.locator('.verso').first().locator('.palabra').first()).toHaveClass(/hecha/);
  await ctx.close();
});

test('hola: el metal de la portada se pinta, y sin WebGL queda la imagen fija', async ({ page, browser }) => {
  await page.goto('./hola/');
  const lienzo = page.locator('.metal canvas');
  const fija = page.locator('.metal > img');
  // Según el equipo hay WebGL o no: siempre se ve una de las dos cosas, nunca un hueco
  await expect.poll(async () => (await fija.isVisible()) || (await lienzo.evaluate((c) => c.width > 300))).toBe(true);
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  const sin = await ctx.newPage();
  await sin.goto('./hola/en/');
  await expect(sin.locator('.metal > img')).toBeVisible();
  await expect(sin.locator('.metal canvas')).toBeHidden();
  await ctx.close();
});

test('hola: los estilos de la letra y los colores del MP3 cambian la foto, con el ratón y con las flechas', async ({ page }) => {
  await page.goto('./hola/en/');
  const estilos = page.locator('#escenario [role="radio"]');
  const foto = page.locator('#escenario .telefono img');
  await expect(estilos).toHaveCount(4);
  await estilos.nth(2).click();
  await expect(estilos.nth(2)).toHaveAttribute('aria-checked', 'true');
  await expect(estilos.nth(0)).toHaveAttribute('aria-checked', 'false');
  await expect(foto).toHaveAttribute('src', /reloj-en\.webp$/);
  await expect(foto).toHaveAttribute('alt', /Clock/);
  await estilos.nth(2).press('ArrowDown');
  await expect(estilos.nth(3)).toBeFocused();
  await expect(foto).toHaveAttribute('src', /letra-en\.webp$/);
  await page.locator('#mp3 [role="radio"][data-color="rojo"]').click();
  await expect(page.locator('#mp3')).toHaveAttribute('data-color', 'rojo');
  await expect(page.locator('#mp3 .telefono img')).toHaveAttribute('src', /mp3-rojo\.webp$/);
});

test('hola: explica los tres niveles, enlaza el código y la licencia, y todas sus fotos existen', async ({ page }) => {
  for (const p of PAGINAS) {
    await page.goto(p.ruta);
    await expect(page.locator('.capas > div')).toHaveCount(3);
    await expect(page.locator('#codigo a[href$="/LiquidBrush"]')).toHaveCount(1);
    await expect(page.locator('#codigo a[href$="/LICENSE"]')).toHaveCount(1);
    const fotos = await page.locator('[data-foto]').evaluateAll((l) => l.map((b) => new URL(b.dataset.foto, location.href).href));
    expect(fotos).toHaveLength(9);
    const estados = await Promise.all(fotos.map(async (u) => (await page.request.get(u)).status()));
    expect(new Set(estados)).toEqual(new Set([200]));
  }
});

test('la app enlaza la bienvenida en su idioma desde «Conoce Liquid»', async ({ browser }) => {
  for (const [idioma, ruta, texto] of [['es', 'hola/', 'Qué es Liquid'], ['en', 'hola/en/', 'What is Liquid']]) {
    const ctx = await browser.newContext();
    await ctx.addInitScript((i) => {
      localStorage.setItem('liquidbrush:tour', 'true');
      localStorage.setItem('liquidbrush:settings', JSON.stringify({ idioma: i }));
    }, idioma);
    await ctx.route(/api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/, (r) => r.abort());
    const page = await ctx.newPage();
    await page.goto('./?cuenta=entrar');
    await page.locator('#cuentaDialog [data-ir="bienvenida"]').first().click();
    const enlace = page.locator(`.cuenta-conoce-card[href$="/${ruta}"]`);
    await expect(enlace).toHaveCount(1, { timeout: 15000 });
    await expect(enlace).toContainText(texto);
    await ctx.close();
  }
});
