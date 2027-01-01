/* global window */
// El tráiler de Liquid (60 s, 1920×1080, 60 cuadros por segundo).
//     CANAL=msedge node tools/promo/trailer.mjs trailer.wav      → tools/promo/salida/liquid-trailer.mp4
//     CANAL=msedge node tools/promo/trailer.mjs --ver 1,5.5,12   → esos segundos, en salida/trailer-ver/
// Con --vertical al final, 1080×1920 → salida/liquid-trailer-vertical.mp4 (cuadros en trailer-v-ver/ y trailer-v-cuadros/)
// Antes: musica_trailer.py y tomas-trailer.mjs. Con el sitio servido en SITIO.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const SITIO = process.env.SITIO || 'http://127.0.0.1:4173/';
const salida = fileURLToPath(new URL('./salida/', import.meta.url));
const FPS = 60;
const [modo, lista] = process.argv.slice(2);
const vertical = process.argv.at(-1) === '--vertical';
const ver = modo === '--ver';
const tiempos = ver ? lista.split(',').map(Number) : Array.from({ length: 60 * FPS }, (_, i) => i / FPS);
const dir = path.join(salida, `trailer-${vertical ? 'v-' : ''}${ver ? 'ver' : 'cuadros'}`);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });

let siguiente = 0;
await Promise.all(Array.from({ length: ver ? 3 : 8 }, async (_, n) => {
  await new Promise((ok) => setTimeout(ok, n * 1500)); // todos a la vez tumban un servidor local pequeño
  const b = await chromium.launch({ ...(process.env.CANAL ? { channel: process.env.CANAL } : {}), args: ['--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: vertical ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => { throw e; });
  // Las tomas, directas del disco: son miles y un servidor local pequeño corta conexiones
  await p.route(/\/salida\/trailer\//, (r) => r.fulfill({ path: path.join(salida, new URL(r.request().url()).pathname.split('/salida/')[1]) }));
  await p.goto(`${SITIO}tools/promo/trailer.html${vertical ? '?v' : ''}`);
  if (!await p.evaluate(() => window.preparar())) throw new Error('No han cargado las letras');
  while (siguiente < tiempos.length) {
    const i = siguiente++;
    await p.evaluate((t) => window.pintar(t), tiempos[i]);
    await p.screenshot({ path: path.join(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: ver ? 80 : 96 });
  }
  await b.close();
}));
if (!ver) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-i', modo, '-t', '60',
    '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17',
    '-af', 'volume=-1.5dB,aresample=192000,alimiter=limit=0.84:attack=2:release=60:level=false,aresample=48000', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', path.join(salida, `liquid-trailer${vertical ? '-vertical' : ''}.mp4`)]);
}
