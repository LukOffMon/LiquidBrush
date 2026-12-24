/* global document */
// Capturas de la app para la web (hola/img), en español, inglés y portugués.
//     python tools/promo/musica.py m.wav && ffmpeg -stream_loop 7 -i m.wav -t 214 -b:a 128k tools/promo/demo.mp3
//     CANAL=msedge node tools/promo/capturas.mjs          (con el sitio servido en SITIO)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { abrir, poner, MOVIL, PC } from './app.mjs';

const destino = fileURLToPath(new URL('../../hola/img/', import.meta.url));
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'liquid-cap-'));
fs.mkdirSync(destino, { recursive: true });
const b = await chromium.launch({ ...(process.env.CANAL ? { channel: process.env.CANAL } : {}), args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const biblioteca = { ruta: '?view=library', listo: '#trackList .track' };
const escenario = async (p) => {
  await poner(p, 0, 18.6);
  await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('.plus-karaoke').click());
  await p.waitForTimeout(3300);
};
const una = async (nombre, ancho, opciones, preparar) => {
  const { c, p } = await abrir(b, opciones);
  await preparar(p);
  const png = path.join(temporal, `${nombre}.png`);
  await p.screenshot({ path: png });
  await c.close();
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', `scale=${ancho}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '82', path.join(destino, `${nombre}.webp`)]);
};
const tareas = [];
for (const idioma of ['es', 'en', 'pt']) {
  tareas.push(() => una(`pc-${idioma}`, 1920, { vp: PC, sesion: true, idioma }, async (p) => {
    await p.locator('#playBtn, .player [data-action="toggle"], .player-play').first().click();
    await p.waitForFunction(() => [...document.querySelectorAll('audio')].some((a) => a.currentTime > 0.1));
    await p.evaluate(() => { [...document.querySelectorAll('audio')].find((a) => !a.paused).currentTime = 61; });
    await p.waitForTimeout(2500);
  }));
  for (const [estilo, escTipo] of [['carrusel', 'mezcla'], ['onda', 'mezcla'], ['reloj', 'gorda'], ['letra', 'editorial']]) {
    tareas.push(() => una(`${estilo}-${idioma}`, 640, { vp: MOVIL, ...biblioteca, idioma, ajustes: { escenario: estilo, escTipo } }, escenario));
  }
  tareas.push(() => una(`inicio-${idioma}`, 640, { vp: MOVIL, sesion: true, idioma }, (p) => p.waitForTimeout(2500)));
  tareas.push(() => una(`amigos-${idioma}`, 640, { vp: MOVIL, sesion: true, idioma }, async (p) => {
    await p.locator('.amigos-arriba').waitFor();
    await p.waitForTimeout(900);
    await p.locator('.amigos-arriba').click();
    await p.waitForTimeout(1500);
  }));
}
for (const [pantalla, carcasa] of [['ambar', 'grafito'], ['verde', 'hueso'], ['azul', 'cobalto'], ['papel', 'hueso'], ['rojo', 'cereza']]) {
  tareas.push(() => una(`mp3-${pantalla}`, 640, { vp: MOVIL, ...biblioteca, ajustes: { ultra: true, mp3: { pantalla, carcasa } } }, async (p) => {
    await poner(p, 0, 18);
    await p.locator('.player-track').click();
    await p.waitForTimeout(1500);
  }));
}
await Promise.all(Array.from({ length: 5 }, async () => { while (tareas.length) await tareas.shift()().catch((e) => console.log('FALLÓ', e.message.split('\n')[0])); }));
await b.close();
fs.rmSync(temporal, { recursive: true });
console.log(`${fs.readdirSync(destino).length} capturas en hola/img`);
