// Capturas nítidas (4×) para los anuncios CAZA y GRITO. Reutiliza las tomas de ../../tomas-trailer.mjs sin tocarlo y añade temas, DJ, búsqueda y Lab.
//     SITIO=http://127.0.0.1:4199/ CANAL=msedge node scripts/capturas_caza.mjs [toma,toma]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../../tomas-trailer.mjs', import.meta.url));
const gen = fileURLToPath(new URL('./.tomas.gen.mjs', import.meta.url));
const cambia = (t, a, b) => { if (!t.includes(a)) throw new Error(`ya no está: ${a}`); return t.replaceAll(a, b); };
const TEMAS = [
  ['claro', '#f4f3f0', '#151515', '#e0245e', 'inter', 'suave', 'liso'], ['lava', '#1a0503', '#ff5a1f', '#ffb02e', 'syne', 'redondo', 'degradado'],
  ['selva', '#04140d', '#2dff9a', '#c8ff3d', 'geist', 'recto', 'aura'], ['chicle', '#ffd6ea', '#d1006c', '#7a2bff', 'rubik', 'redondo', 'degradado'], ['hielo', '#061326', '#6fd8ff', '#ffffff', 'serif', 'suave', 'aura'],
].map(([id, bg, accent, glow, font, shape, aura]) => ({ id, name: id, bg, accent, glow, font, shape, aura, glass: 30, tint: 15 }));
const extra = `
  ...${JSON.stringify(TEMAS)}.map((t) => ['tema-' + t.id, 0, { ...movil, antes: async (p, x) => { await antes(p, x); await p.addInitScript((q) => { localStorage.setItem('liquidbrush:temas', JSON.stringify([q])); localStorage.setItem('liquidbrush:theme', JSON.stringify(q.id)); }, t); } }, async (p) => { await sonar(p); await p.waitForTimeout(600); }]),
  ['f-sonando', 0, movil, async (p) => { await sonar(p, 40); }],
  ['f-dj', 0, movil, async (p) => { await sonar(p, 40); await p.evaluate(() => { const d = document.getElementById('djToggle'); if (!d.checked) d.click(); }); await p.waitForTimeout(900); }],
  ['f-buscar', 0, movil, async (p) => { await pulsa(p, '#searchInput').catch(() => {}); await p.locator('#searchInput').fill('metal'); await p.waitForTimeout(1500); }],
  ['f-inicio', 0, { vp: MOVIL, sesion: true, antes }, async (p) => p.waitForTimeout(1500)],
  ['lab-mezcla', 0, { ...movil, ruta: 'lab.html', listo: 'main' }, async (p) => { await p.waitForTimeout(900); await p.getByText('Lo mejor de ti').first().click(); await p.waitForTimeout(2200); }],
  ['lab-adn', 0, { ...movil, ruta: 'lab.html', listo: 'main' }, async (p) => { await p.waitForTimeout(900); await p.getByText(/ADN musical/i).first().scrollIntoViewIfNeeded(); await p.mouse.wheel(0, 500); await p.waitForTimeout(900); }],
];
`;
let t = fs.readFileSync(src, 'utf8');
t = cambia(t, "'./app.mjs'", "'../../app.mjs'");
t = cambia(t, 'MOVIL, PC }', 'MOVIL as M2, PC }');
t = cambia(t, "new URL('./salida/trailer/', import.meta.url)", "new URL('../remotion/public/ui2/', import.meta.url)");
t = cambia(t, './portadas/', '../../portadas/');
t = cambia(t, "--force-device-scale-factor=2", '--force-device-scale-factor=4');
t = cambia(t, "const solo =", 'const MOVIL = { ...M2, deviceScaleFactor: 4 };\nconst solo =');
t = t.replace(/\n\];\n\nasync function grabar/, `${extra}\nasync function grabar`);
t = cambia(t, "TOMAS.filter(([n]) => !solo || solo.includes(n))", "TOMAS.filter(([n, seg]) => (solo ? solo.includes(n) : !seg))");
t = t.replace('!t[1]), 5)', '!t[1]), 3)');
fs.writeFileSync(gen, t);
try { await import(`file:///${gen.replaceAll('\\', '/')}`); } finally { fs.rmSync(gen, { force: true }); }
