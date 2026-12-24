/* global window */
// El video de Liquid (30 s, 1920×1080, 60 cuadros por segundo).
//     CANAL=msedge node tools/promo/video.mjs musica.wav        → tools/promo/salida/liquid.mp4
//     CANAL=msedge node tools/promo/video.mjs --ver 1,5.5,12    → esos segundos, en salida/ver-*.jpg
// Antes: musica.py, capturas.mjs y tomas.mjs. Con el sitio servido en SITIO.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const SITIO = process.env.SITIO || 'http://127.0.0.1:4173/';
const salida = fileURLToPath(new URL('./salida/', import.meta.url));
const FPS = 60;
const [modo, lista] = process.argv.slice(2);
const ver = modo === '--ver';
const tiempos = ver ? lista.split(',').map(Number) : Array.from({ length: 30 * FPS }, (_, i) => i / FPS);
const dir = path.join(salida, 'cuadros');
if (!ver) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); }

const N = ver ? 2 : 6;
let siguiente = 0;
await Promise.all(Array.from({ length: N }, async () => {
  const b = await chromium.launch({ ...(process.env.CANAL ? { channel: process.env.CANAL } : {}), args: ['--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => { throw e; });
  await p.goto(`${SITIO}tools/promo/video.html`);
  if (!await p.evaluate(() => window.preparar())) throw new Error('No han cargado las letras');
  while (siguiente < tiempos.length) {
    const i = siguiente++;
    await p.evaluate((t) => window.pintar(t), tiempos[i]);
    await p.screenshot({ path: ver ? path.join(salida, `ver-${String(i).padStart(2, '0')}.jpg`) : path.join(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: ver ? 80 : 96 });
  }
  await b.close();
}));
if (!ver) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-i', modo, '-t', '30',
    '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', 
    '-af', 'volume=-2.2dB,aresample=192000,alimiter=limit=0.8:attack=2:release=60:level=false,aresample=48000', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', path.join(salida, 'liquid.mp4')]);
}
