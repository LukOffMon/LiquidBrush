/* Mide cuánto ocupa la portada incrustada (etiqueta ID3v2) al principio de cada MP3 y lo apunta en saltos.json.
   Con eso el reproductor se la salta y la canción empieza antes (ver «salto» en la app y en sw.js).

     node tools/saltos.mjs            # solo mide las que faltan
     node tools/saltos.mjs --todo     # vuelve a medirlas todas

   Las direcciones salen de musica/*.json y de las bases de tools/bases.json. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const leer = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const DESTINO = new URL('../saltos.json', import.meta.url);

// La misma huella que hashString() de la app
export const huella = (texto) => {
  let h = 2166136261;
  for (const c of texto) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
};
const direccion = (base, src) => `${base}/${src.split('/').map(encodeURIComponent).join('/')}`;

async function medir(url) {
  for (let intento = 0; intento < 3; intento++) {
    try {
      const r = await fetch(url, { headers: { Range: 'bytes=0-9' } });
      if (r.status !== 206) { await r.body?.cancel(); if (r.status === 404) return 0; throw new Error(String(r.status)); }
      const d = new Uint8Array(await r.arrayBuffer());
      const id3 = d[0] === 0x49 && d[1] === 0x44 && d[2] === 0x33;
      return id3 ? 10 + ((d[6] << 21) | (d[7] << 14) | (d[8] << 7) | d[9]) + (d[5] & 0x10 ? 10 : 0) : 0;
    } catch { await new Promise((ok) => { setTimeout(ok, 500 * (intento + 1)); }); }
  }
  return null;
}

const bases = leer('tools/bases.json');
const antes = existsSync(DESTINO) && !process.argv.includes('--todo') ? JSON.parse(readFileSync(DESTINO, 'utf8')) : {};
const pendientes = [];
const saltos = {};
for (const [lista, base] of Object.entries(bases)) {
  for (const { src } of leer(`musica/${lista}.json`)) {
    const url = /^https:/.test(src) ? src : direccion(base, src);
    const clave = huella(url);
    if (clave in antes) saltos[clave] = antes[clave];
    else pendientes.push([clave, url]);
  }
}
let fallos = 0;
await Promise.all(Array.from({ length: 24 }, async () => {
  while (pendientes.length) {
    const [clave, url] = pendientes.pop();
    const n = await medir(url);
    if (n === null) fallos++;
    else saltos[clave] = n;
  }
}));
writeFileSync(DESTINO, `${JSON.stringify(Object.fromEntries(Object.entries(saltos).sort(([a], [b]) => (a < b ? -1 : 1))))}\n`);
const v = Object.values(saltos);
console.log(`${v.length} canciones · ${fallos} sin medir · portada media ${Math.round(v.reduce((a, b) => a + b, 0) / v.length / 1024)} KB · más de 32 KB: ${v.filter((n) => n > 32768).length}`);
