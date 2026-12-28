import { test, expect } from '@playwright/test';
import fs from 'node:fs';

/* v137: un solo sistema para toda la interfaz. Si hace falta un valor nuevo, primero mira si sirve una variable
   de :root (--t-*, --ease-*, --r-*, --l-*); si no, apúntalo aquí con su motivo. */
const EXCEPCIONES = {
  escenas: [
    ['Tu Año Líquido: el resumen', 'v65: pulido visual'], // una película: curvas, tiempos y letra propios
    ['v122 · Entrar en Liquid', 'v122 · Perfil y amigos'] // la entrada de la gota: solo sus tiempos
  ],
  // Bucles de ambiente, relojes y animaciones sueltas de lucimiento: 0,8 s o más. Los retrasos (delay) no cuentan
  ambiente: 800,
  // Movimiento reducido: apaga las duraciones
  apagado: '0.01ms'
};
const css = fs.readFileSync('styles.css', 'utf8').replace(/\/\*.*?\*\//gs, (t) => (EXCEPCIONES.escenas.flat().find((m) => t.includes(m)) || ''));
const interfaz = EXCEPCIONES.escenas.reduce((texto, [desde, hasta]) => {
  const i = texto.indexOf(desde);
  const f = texto.indexOf(hasta, i);
  expect(i, desde).toBeGreaterThan(0);
  expect(f, hasta).toBeGreaterThan(i);
  return texto.slice(0, i) + texto.slice(f);
}, css);
const valores = (propiedad, texto = interfaz) => [...texto.matchAll(new RegExp(`[;{\\s](?:${propiedad}):([^;}]*)`, 'g'))].map((m) => m[1].trim());
const variables = (prefijo) => [...css.matchAll(new RegExp(`(--${prefijo}[\\w-]*):`, 'g'))].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i);
const sueltos = (texto) => texto.split(/,(?![^(]*\))/);

test.describe('El sistema, leyendo styles.css', () => {
  test.skip(({ isMobile }) => Boolean(isMobile), 'No depende de la pantalla');

  test('como mucho 5 curvas y 8 duraciones, siempre con su variable', () => {
    expect([...css.matchAll(/cubic-bezier\([^)]*\)/g)].length, 'las curvas se escriben una vez, en :root').toBeLessThanOrEqual(5);
    expect(variables('t-').length).toBeLessThanOrEqual(8);
    const fuera = valores('transition|animation|transition-duration|animation-duration').flatMap(sueltos).filter((v) => {
      if (v.includes(EXCEPCIONES.apagado) || /infinite|var\(--t-/.test(v)) return false;
      const n = /(?<![\w.-])(\d*\.?\d+)(ms|s)\b/.exec(v);
      const ms = n ? Number(n[1]) * (n[2] === 's' ? 1000 : 1) : 0;
      return ms > 0 && ms < EXCEPCIONES.ambiente;
    });
    expect(fuera).toEqual([]);
  });

  test('como mucho 7 esquinas con nombre', () => {
    expect(variables('r-').length + 1).toBeLessThanOrEqual(7); // las --r-* y --radius
    expect(valores('border-radius|border-(?:top|bottom)-(?:left|right)-radius').filter((v) => /(?<![\w.-])[1-9]\d*px/.test(v))).toEqual([]);
  });

  test('como mucho 12 tamaños de letra', () => {
    expect(variables('l-').length).toBeLessThanOrEqual(12);
    const tamano = (v) => v.replace(/\/\S+/, '').match(/(?<![\w.-])\d*\.?\d+(?:rem|px)\b/);
    const fuera = [...valores('font-size'), ...valores('font')].filter((v) => tamano(v)
      && !/clamp\(|calc\(|max\(/.test(v) // títulos que crecen con la pantalla, letra de canciones y pantallita del MP3
      && !/^16px\b/.test(v) // campos de texto: menos de 16 px y el iPhone amplía la página
      && !/^700 \.5rem\/1 ui-monospace/.test(v)); // el «menú» dibujado en la miniatura del MP3: es un dibujo
    expect(fuera).toEqual([]);
  });

  test('lo que pasa al ponerse encima, solo con ratón', () => {
    const pila = [];
    const fuera = [];
    let inicio = 0;
    [...css].forEach((c, i) => {
      if (c === '{') { pila.push(css.slice(inicio, i).trim()); inicio = i + 1; }
      if (c === '}') { const s = pila.pop(); if (/:hover/.test(s) && !pila.some((p) => /hover: hover/.test(p))) fuera.push(s); inicio = i + 1; }
      if (c === ';') inicio = i + 1;
    });
    expect(fuera).toEqual([]);
  });
});

async function abrir(page) {
  await page.addInitScript(() => ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true')));
  await page.route(/r2\.dev|lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|workers\.dev/, (r) => r.abort());
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
}

test('el foco se ve en un botón, una fila y una pestaña', async ({ page }) => {
  await abrir(page);
  await page.keyboard.press('Tab'); // a partir de aquí el foco es de teclado
  for (const selector of ['#settingsBtn', '#trackList .track-main', '.tab.is-active']) {
    const visto = await page.locator(selector).first().evaluate((el) => {
      const marca = () => [el, el.closest('.track') || el].map((e) => { const c = getComputedStyle(e); return `${c.outlineStyle !== 'none' && c.outlineWidth} ${c.boxShadow}`; }).join();
      document.activeElement.blur();
      const antes = marca();
      el.focus({ focusVisible: true });
      return document.activeElement === el && marca() !== antes;
    });
    expect(visto, selector).toBe(true);
  }
});

test('con movimiento reducido no queda ninguna animación de interfaz en marcha', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  await page.locator('#settingsBtn').click();
  await expect(page.locator('#settingsDialog')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty))).toEqual([]);
});
