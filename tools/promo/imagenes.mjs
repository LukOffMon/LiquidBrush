/* global document, Metal */
// hola/metal.webp (respaldo sin WebGL) y hola/og.jpg (la tarjeta al compartir la web)
//     CANAL=msedge node tools/promo/imagenes.mjs     (con el sitio servido en SITIO)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const SITIO = process.env.SITIO || 'http://127.0.0.1:4173/';
const hola = fileURLToPath(new URL('../../hola/', import.meta.url));
const b = await chromium.launch({ ...(process.env.CANAL ? { channel: process.env.CANAL } : {}), args: ['--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(`${SITIO}hola/`);
const png = async (w, h, o) => Buffer.from((await p.evaluate(async ([w_, h_, o_]) => {
  const c = Object.assign(document.createElement('canvas'), { width: w_, height: h_ });
  (await Metal.crear(c, 'liquid.bin', { conservar: true })).pintar(o_);
  return c.toDataURL('image/png');
}, [w, h, o])).split(',')[1], 'base64');
const t = path.join(os.tmpdir(), `liquid-${process.pid}.png`);
fs.writeFileSync(t, await png(1600, 760, { t: 4, ancho: 3.6 }));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', t, '-c:v', 'libwebp', '-quality', '86', path.join(hola, 'metal.webp')]);
const fondo = (await png(2400, 1260, { t: 4, ancho: 3.7, centro: [0, 0.16] })).toString('base64');
await p.goto('about:blank'); // sin la política de seguridad de la web
await p.setContent(`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Onest:wght@500&family=Unbounded:wght@500&display=block"><body style="margin:0;background:#000 url(data:image/png;base64,${fondo}) 0 0/1200px 630px;color:#fff"><div style="position:absolute;left:72px;right:72px;bottom:52px;display:flex;justify-content:space-between;align-items:baseline"><b style="font:500 44px Unbounded;letter-spacing:-.035em">Música que se derrite.</b><span style="font:500 26px Onest;color:#d6d0ea">Gratis y open source</span></div>`);
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(400);
await p.screenshot({ path: path.join(hola, 'og.jpg'), type: 'jpeg', quality: 88 });
await b.close();
fs.rmSync(t);
