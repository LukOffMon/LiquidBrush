/* global window */
// Medidas de laboratorio, siempre con el mismo protocolo: node tools/medir.mjs [dirección] [veces]
// Antes, en otra terminal: npm start. Mediana de N cargas con caché fría y otras N con caché caliente.
// Son de este equipo: sirven para comparar antes y después, no dicen cómo va en otros teléfonos.
import { chromium } from '@playwright/test';

const [url = 'http://127.0.0.1:8000/', veces = '5'] = process.argv.slice(2);
const mediana = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const filas = { fría: [], caliente: [] };
const navegador = await chromium.launch();
for (let i = 0; i < Number(veces); i++) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await contexto.addInitScript(() => {
    window.medidas = { lcp: 0, cls: 0 };
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { window.medidas.lcp = e.startTime; })).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.medidas.cls += e.value; })).observe({ type: 'layout-shift', buffered: true });
  });
  const pagina = await contexto.newPage();
  for (const cache of ['fría', 'caliente']) {
    await pagina.goto(new URL('?view=library', url).href);
    await pagina.locator('#trackList .track').first().waitFor();
    const lista = await pagina.evaluate(() => performance.now());
    await pagina.waitForTimeout(1500);
    const t = Date.now();
    await pagina.locator('#searchInput').fill('amor');
    await pagina.locator('.search-top, #trackList .track').first().waitFor();
    filas[cache].push({ lista, buscar: Date.now() - t, ...(await pagina.evaluate(() => window.medidas)) });
  }
  await contexto.close();
}
await navegador.close();
console.table(Object.fromEntries(Object.entries(filas).map(([cache, l]) => [cache, {
  'LCP (ms)': Math.round(mediana(l.map((f) => f.lcp))), CLS: Number(mediana(l.map((f) => f.cls)).toFixed(3)),
  'primera canción (ms)': Math.round(mediana(l.map((f) => f.lista))), 'buscar (ms)': mediana(l.map((f) => f.buscar))
}])));
