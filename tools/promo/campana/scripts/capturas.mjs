/* global document */
// Capturas a 4× (1560×3376) de la app real para los planos macro. Mismo catálogo de demostración que tools/promo/app.mjs.
//     SITIO=http://127.0.0.1:4173/ CANAL=msedge node scripts/capturas.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { abrir, poner, MOVIL } from '../../app.mjs';

const salida = fileURLToPath(new URL('../remotion/public/ui/', import.meta.url));
const SEG = 4.2, FPS = 30;
const VP = { ...MOVIL, deviceScaleFactor: 4 };
const b = await chromium.launch({ ...(process.env.CANAL ? { channel: process.env.CANAL } : {}), args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--force-device-scale-factor=4', '--ignore-gpu-blocklist'] });

async function toma(nombre, ajustes, preparar) {
  const { c, p } = await abrir(b, { vp: VP, sesion: true, ruta: '?view=library', listo: '#trackList .track', ajustes, antes: (q) => q.addInitScript(() => ['resumen-aviso', 'resumen-cine'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, '2026'))) });
  await preparar(p);
  const dir = `${salida}${nombre}/`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await c.newCDPSession(p);
  const cuadros = [];
  cdp.on('Page.screencastFrame', (f) => { cuadros.push([f.metadata.timestamp, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: 1560, maxHeight: 3376 });
  await p.waitForTimeout(SEG * 1000 + 300);
  await cdp.send('Page.stopScreencast');
  let j = 0;
  for (let i = 0; i < Math.round(SEG * FPS); i++) {
    while (j + 1 < cuadros.length && cuadros[j + 1][0] <= cuadros[0][0] + i / FPS) j++;
    fs.writeFileSync(`${dir}${String(i + 1).padStart(4, '0')}.jpg`, Buffer.from(cuadros[j][1], 'base64'));
  }
  console.log(nombre, `${cuadros.length} cuadros reales`);
  await c.close();
}
const letra = (escenario, escTipo) => [{ escenario, escTipo }, async (p) => { await poner(p, 0, 14.4); await p.waitForTimeout(700); await p.evaluate(() => document.querySelector('.plus-karaoke').click()); await p.waitForTimeout(2600); }];
await toma('sonando4', {}, async (p) => { await poner(p, 0, 40); await p.locator('.player-track').click(); await p.waitForTimeout(1500); });
await toma('letra4', ...letra('letra', 'gorda'));
await b.close();
