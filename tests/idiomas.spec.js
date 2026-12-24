// v107 (F8): idiomas. Español por defecto para quien ya usaba Liquid; inglés o portugués según el navegador
// para quien llega nuevo; se cambia en Ajustes › Apariencia. Lo de la música (títulos, artistas) no se traduce.
import { test, expect } from '@playwright/test';

const ATK = /api\.audius\.co|archive\.org|api\.jamendo\.com|hearthis\.at|api\.openverse\.org/;

async function preparar(page, settings) {
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('prueba-lista')) return;
    sessionStorage.setItem('prueba-lista', '1');
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    if (s) localStorage.setItem('liquidbrush:settings', JSON.stringify(s));
  }, settings);
  await page.route(ATK, (r) => r.abort());
}

// Textos visibles que siguen en español (sin contar títulos, artistas ni nombres de playlists)
const sobras = (page) => page.evaluate(() => {
  const fuera = 'script,style,[translate="no"],.track-title,.track-artist,.qp-title,.qp-artist,.artist-name,.artist-meta,.explore-name,.pl-card-name,.pl-card-desc,.home-tile-name,.home-card-title,.home-hero-sub,.chip,.radio-card-name,.radio-card-meta,.sotd-title,.sotd-artist,.recent-title,.recent-artist,.search-top-title';
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n = w.nextNode();
  while (n) {
    const t = n.data.trim();
    const el = n.parentElement;
    if (t && el && !el.closest(fuera) && el.getClientRects().length && /[áéíóúñ¿¡]|\b(de|la|el|tus|canciones|para|con|sin|más|que)\b/i.test(t)) out.push(t);
    n = w.nextNode();
  }
  return out;
});

test.describe('quien llega nuevo con el navegador en inglés', () => {
  test.use({ locale: 'en-US' });
  test('la app sale en inglés, sin restos en español, y las canciones no se tocan', async ({ page }) => {
    await preparar(page, null);
    await page.goto('./?view=library');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#searchInput')).toHaveAttribute('placeholder', 'What do you want to listen to?');
    await expect(page.locator('li.track').first()).toBeVisible();
    await expect(page.locator('[data-view="library"]').first()).toContainText('Library');
    // Los títulos son los de la biblioteca, tal cual (ninguno cambia aunque coincida con un texto de la app)
    const titulos = await page.locator('li.track .track-title').evaluateAll((els) => els.slice(0, 40).map((e) => e.textContent));
    const reales = await page.evaluate(() => fetch('musica/pepper.json').then((r) => r.json()).then((d) => (Array.isArray(d) ? d : d.tracks || []).map((t) => t.title)).catch(() => []));
    expect(titulos.length).toBeGreaterThan(5);
    if (reales.length) expect(titulos.filter((t) => reales.includes(t)).length).toBeGreaterThan(0);
    for (const v of ['library', 'home', 'stats']) {
      await page.goto(`./?view=${v}`);
      await page.waitForTimeout(1500);
      expect(await sobras(page), v).toEqual([]);
    }
    // Se guarda el idioma detectado
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:settings')).idioma)).toBe('en');
  });
});

test('quien ya usaba Liquid sigue en español aunque el navegador esté en inglés', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'en-US' });
  const page = await ctx.newPage();
  await preparar(page, { theme: 'dark' });
  await page.goto('./?view=library');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#searchInput')).toHaveAttribute('placeholder', '¿Qué quieres escuchar?');
  await ctx.close();
});

test('se cambia en Ajustes y se queda: portugués', async ({ page }) => {
  await preparar(page, { idioma: 'es' });
  await page.goto('./?view=home');
  await page.locator('#settingsBtn').click();
  await page.locator('[data-ajuste="apariencia"]').click();
  const sel = page.locator('#idiomaSelect');
  await expect(sel).toHaveValue('es');
  await expect(sel.locator('option')).toHaveText(['Español', 'English', 'Português']);
  await Promise.all([page.waitForEvent('load'), sel.selectOption('pt')]);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt');
  await expect(page.locator('#searchInput')).toHaveAttribute('placeholder', 'O que você quer ouvir?');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt');
  await expect(page.locator('#settingsBtn')).toHaveAttribute('aria-label', /Configurações|Ajustes/);
  // Los avisos también: un toast con número
  await page.goto('./?view=library');
  await expect(page.locator('li.track').first()).toBeVisible();
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('s');
  await expect(page.locator('.toast').last()).toContainText('Aleatório ativado');
});
