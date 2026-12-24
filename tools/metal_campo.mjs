/* global document */
// Calcula el volumen de la palabra «Liquid» en metal (hola/liquid.bin), que hola/metal.js ilumina.
//
//     node tools/metal_campo.mjs
//
// Dentro de las letras resuelve ∇²u = −1 (así se infla una membrana: queda redondo, sin aristas) y fuera
// guarda la distancia en negativo. En un círculo, 4u = r² − ρ², la misma fórmula que las gotas del sombreador:
// por eso letras y gotas se funden sin costuras. Formato: Uint16 ancho, Uint16 alto y luego Int16 (valor × 32767).
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const MITAD = 2; // se calcula al doble y se guarda a la mitad: bordes limpios
const ANCHO = 448 * MITAD;
const ALTO = 144 * MITAD;
const navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
const pagina = await navegador.newPage();
await pagina.setContent('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@800&display=block"><p style="font:800 40px Unbounded">Liquid</p>');
await pagina.evaluate(() => document.fonts.load('800 40px Unbounded', 'Liquid'));
const mascara = await pagina.evaluate(([W, H]) => {
  if (!document.fonts.check('800 40px Unbounded')) throw new Error('No cargó la tipografía');
  const E = 4;
  const c = document.createElement('canvas');
  c.width = W * E; c.height = H * E;
  const x = c.getContext('2d');
  x.font = '800 100px Unbounded';
  x.letterSpacing = '-2px';
  const m = x.measureText('Liquid');
  const tam = 100 * Math.min((W * E * 0.9) / m.width, 1e3);
  x.font = `800 ${tam}px Unbounded`;
  x.filter = `blur(${E * 5}px)`; // redondea esquinas, como el metal al enfriarse
  x.letterSpacing = `${-tam * 0.02}px`;
  const n = x.measureText('Liquid');
  const alto = n.actualBoundingBoxAscent + n.actualBoundingBoxDescent;
  x.fillText('Liquid', (W * E - n.width) / 2, (H * E - alto) / 2 + n.actualBoundingBoxAscent);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const s = new Array(W * H).fill(0);
  for (let j = 0; j < H * E; j++) for (let i = 0; i < W * E; i++) s[((j / E) | 0) * W + ((i / E) | 0)] += d[(j * W * E + i) * 4 + 3] / 255 / (E * E);
  return s;
}, [ANCHO, ALTO]);
await navegador.close();

const dentro = mascara.map((v) => v >= 0.5);
const u = new Float64Array(ANCHO * ALTO);
for (let k = 0; k < 2600; k++) {
  for (let j = 1; j < ALTO - 1; j++) for (let i = 1; i < ANCHO - 1; i++) {
    const p = j * ANCHO + i;
    if (dentro[p]) u[p] += 1.92 * ((u[p - 1] + u[p + 1] + u[p - ANCHO] + u[p + ANCHO] + 1) / 4 - u[p]);
  }
}
const borde = [];
for (let j = 1; j < ALTO - 1; j++) for (let i = 1; i < ANCHO - 1; i++) {
  const p = j * ANCHO + i;
  if (dentro[p] && !(dentro[p - 1] && dentro[p + 1] && dentro[p - ANCHO] && dentro[p + ANCHO])) borde.push([i, j]);
}
// Unidades: el alto del lienzo vale 1
const radio = Math.sqrt(u.reduce((m, v) => Math.max(m, v), 0) * 4) / ALTO;
let campo = new Float64Array(u.length);
for (let p = 0; p < u.length; p++) {
  campo[p] = u[p] * 4 / (ALTO * ALTO);
  if (dentro[p]) continue;
  const i = p % ANCHO;
  const j = (p / ANCHO) | 0;
  let d = Infinity;
  for (const [a, b] of borde) d = Math.min(d, (a - i) ** 2 + (b - j) ** 2);
  campo[p] = -radio * (Math.sqrt(d) - 0.5) / ALTO;
}
// Un desenfoque corto borra los escalones de la rejilla
for (const paso of [1, ANCHO, 1, ANCHO, 1, ANCHO]) {
  const n = campo.slice();
  for (let p = 2 * paso; p < n.length - 2 * paso; p++) n[p] = (campo[p - 2 * paso] + 4 * campo[p - paso] + 6 * campo[p] + 4 * campo[p + paso] + campo[p + 2 * paso]) / 16;
  campo = n;
}
const W = ANCHO / MITAD;
const H = ALTO / MITAD;
const sal = Buffer.alloc(4 + W * H * 2);
sal.writeUInt16LE(W, 0);
sal.writeUInt16LE(H, 2);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const p = j * 2 * ANCHO + i * 2;
  const v = (campo[p] + campo[p + 1] + campo[p + ANCHO] + campo[p + ANCHO + 1]) / 4;
  sal.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * 4)) * 32767), 4 + (j * W + i) * 2); // × 4: aprovecha los 16 bits
}
fs.writeFileSync(new URL('../hola/liquid.bin', import.meta.url), sal);
console.log(`hola/liquid.bin: ${W}×${H}, radio máximo ${radio.toFixed(3)}, ${sal.length} bytes`);
