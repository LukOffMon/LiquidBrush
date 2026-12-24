/* global document */
// Tomas en movimiento de la app para el video: tools/promo/salida/tomas/<toma>/000.jpg… a 60 por segundo.
//     CANAL=msedge node tools/promo/tomas.mjs            (con el sitio servido en SITIO y demo.mp3 hecho)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { abrir, poner, MOVIL, PC } from './app.mjs';

const salida = fileURLToPath(new URL('./salida/tomas/', import.meta.url));
const b = await chromium.launch({ ...(process.env.CANAL ? { channel: process.env.CANAL } : {}), args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--force-device-scale-factor=2'] });
const sonando = (s) => { [...document.querySelectorAll('audio')].find((a) => !a.paused).currentTime = s; };

async function grabar(nombre, segundos, opciones, preparar) {
  const { c, p } = await abrir(b, opciones);
  await preparar(p);
  const cdp = await c.newCDPSession(p);
  const cuadros = [];
  cdp.on('Page.screencastFrame', (f) => {
    cuadros.push([f.metadata.timestamp, f.data]);
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  const { width, height } = opciones.vp.viewport;
  const k = opciones.vp.deviceScaleFactor;
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: width * k, maxHeight: height * k });
  await p.waitForTimeout(segundos * 1000 + 300);
  await cdp.send('Page.stopScreencast');
  await c.close();
  const dir = `${salida}${nombre}/`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  let k2 = 0;
  for (let i = 0; i < segundos * 60; i++) {
    while (k2 + 1 < cuadros.length && cuadros[k2 + 1][0] <= cuadros[0][0] + i / 60) k2++;
    fs.writeFileSync(`${dir}${String(i).padStart(3, '0')}.jpg`, Buffer.from(cuadros[k2][1], 'base64'));
  }
  console.log(nombre, `${cuadros.length} cuadros en ${segundos} s`);
}

const biblioteca = { ruta: '?view=library', listo: '#trackList .track' };
const movil = { vp: MOVIL, ...biblioteca };
const escenario = (p) => async () => {
  await poner(p, 0, 14.4);
  await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelector('.plus-karaoke').click());
  await p.waitForTimeout(2600);
};
// De dos en dos: con más a la vez, los cuadros llegan a saltos
const tareas = [
  () => grabar('pc', 5, { vp: PC, sesion: true }, async (p) => {
    await p.locator('#playBtn, .player [data-action="toggle"], .player-play').first().click();
    await p.waitForFunction(() => [...document.querySelectorAll('audio')].some((a) => a.currentTime > 0.1));
    await p.evaluate(sonando, 61);
    await p.waitForTimeout(2500);
  }),
  ...[['carrusel', 'mezcla'], ['onda', 'mezcla'], ['reloj', 'gorda'], ['letra', 'editorial']].map(([escenario_, escTipo]) => () => grabar(escenario_, 5, { ...movil, ajustes: { escenario: escenario_, escTipo } }, (p) => escenario(p)())),
];
await Promise.all([0, 1].map(async () => { while (tareas.length) await tareas.shift()().catch((e) => console.log('FALLÓ', e.message.split('\n')[0])); }));
await b.close();
