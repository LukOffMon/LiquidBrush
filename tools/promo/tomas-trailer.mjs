/* global document, window, location, getComputedStyle, requestAnimationFrame */
// Tomas en movimiento y fotos de la app para el tráiler: tools/promo/salida/trailer/<toma>/000.jpg… a 60 por segundo.
//     CANAL=msedge node tools/promo/tomas-trailer.mjs            todas (con el sitio en SITIO y demo.mp3 hecho)
//     CANAL=msedge node tools/promo/tomas-trailer.mjs jam,tele   solo esas
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { abrir, poner, MOVIL, PC } from './app.mjs';

const salida = fileURLToPath(new URL('./salida/trailer/', import.meta.url));
const solo = process.argv[2]?.split(',');
const b = await chromium.launch({ ...(process.env.CANAL ? { channel: process.env.CANAL } : {}), args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--force-device-scale-factor=2', '--ignore-gpu-blocklist'] });
const portada = (n) => fs.readFileSync(new URL(`./portadas/${String(n).padStart(2, '0')}.jpg`, import.meta.url));
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Un año entero de escucha inventada y un servidor de cuentas y salas de mentira
async function antes(p, { T, amigos, libre }) {
  await p.addInitScript(() => {
    const g = (k, v) => localStorage.setItem(`liquidbrush:${k}`, JSON.stringify(v));
    if (!/resumen=/.test(location.search)) { g('resumen-aviso', 2026); g('resumen-cine', 2026); }
    g('cuentas-version', { v: '1.10.0', t: Date.now() });
    const azar = (n) => { const x = Math.sin(n * 91.345) * 47453.5453; return x - Math.floor(x); };
    const log = {};
    for (let i = 0, d = new Date(2026, 0, 2, 12); d < new Date(2026, 11, 28); d.setDate(d.getDate() + 1), i++) {
      if (azar(i) < 0.08) continue;
      const min = 20 + 130 * azar(i + 500) * (0.5 + 0.5 * Math.sin(i / 19));
      const s = {}; const pl = {};
      for (let k = 0; k < 7; k++) { const n = Math.floor(16 * azar(i * 7 + k) ** 1.8) + 1; s[`pepper:demo-${n}`] = Math.round((min * 60) / 7); pl[`pepper:demo-${n}`] = 2; }
      log[d.toLocaleDateString('sv')] = { s, p: pl, g: {}, h: Array.from({ length: 24 }, (_, h) => Math.round(min * 60 * Math.exp(-(((h - 22 + 36) % 24 - 12) ** 2) / 14) / 6)) };
    }
    g('listen', log);
  });
  const demo = (n) => `pepper:demo-${n}`;
  await p.routeWebSocket(/\/salas\//, (ws) => {
    p.sala = ws;
    const jam = /\/jam\//.test(ws.url());
    const gente = [['a1', 'Irene', true], ['b2', 'Teo'], ['c3', 'Maia'], ['yo', 'Sam']].map(([id, nombre, anfitrion]) => ({ id, nombre, disp: 'Teléfono', anfitrion: Boolean(anfitrion), invitado: !anfitrion }));
    ws.onMessage((x) => {
      const m = JSON.parse(x);
      if (m.t === 'ping') ws.send(JSON.stringify({ t: 'pong', c: m.c || 0, s: Date.now() }));
      if (jam && (m.t === 'chat' || m.t === 'reaccion') && !/"tv"/.test(m.texto || '')) ws.send(JSON.stringify({ ...m, de: 'yo', nombre: 'Sam', at: Date.now() }));
    });
    setTimeout(() => ws.send(JSON.stringify({ t: 'bienvenida', yo: 'yo', anfitrion: false, miembros: jam ? gente : [gente[3]], estado: jam ? { de: 'a1', disp: 'Teléfono', track: demo(1), pos: 40, sonando: true, at: Date.now(), cola: [demo(2), demo(3)] } : null })), 60);
    if (jam) setTimeout(() => ws.send(JSON.stringify({ t: 'estado', de: 'a1', disp: 'Teléfono', track: demo(1), pos: 61, sonando: true, at: Date.now(), cola: [demo(2), demo(3)] })), 700);
  });
  const banner = { f: 'f'.repeat(12) };
  const buzon = [[1, 'Irene', 9, '#ff9ad5', 'irene', 'Ponla de noche, con audífonos'], [6, 'Teo', 0, '#7ad9ff', 'teo', 'Esta eres tú manejando'], [8, 'Maia', 0, '#ffd166', 'maia', 'El bajo del minuto dos…']]
    .map(([k, nombre, , color, alias, nota], i) => ({ id: 'abc'[i].repeat(22), alias, nombre, avatar: `inicial:${color}`, cancion: T[k], nota, reaccion: '', visto: false, hace: 300 + i * 4000 }));
  const estados = ['En bucle con esta', 'Domingo de limpieza', 'No molesten', ''];
  await p.route(/liquid-cuentas\./, (r) => {
    const u = new URL(r.request().url()).pathname;
    const metodo = r.request().method();
    const json = (j) => r.fulfill({ json: { ok: true, ...j }, headers: libre });
    if (metodo === 'OPTIONS') return r.fulfill({ status: 204, headers: libre });
    if (/\/social\/banner\/.+\/foto\//.test(u)) return r.fulfill({ body: portada(4), contentType: 'image/jpeg', headers: libre });
    if (u === '/') return json({ version: '1.10.0' });
    if (u === '/social/yo') return json({ perfil: { alias: 'sam', nombre: 'Sam', avatar: 'inicial:#b9a0ff', relacion: 'yo', banner, estado: 'Música que se derrite' }, privacidad: { escuchando: 'amigos', gusto: 'amigos', hitos: 'amigos' } });
    if (u === '/social/amigos') return json({ amigos: amigos.map((a, i) => ({ ...a, estado: estados[i] })), recibidas: [], enviadas: [], buzon: 3 });
    if (u === '/social/buzon') return json({ recibidas: buzon, enviadas: [] });
    if (u.startsWith('/social/perfil')) return json({ perfil: { ...amigos[0], banner, estado: estados[0], hitos: 12 } });
    if (u === '/jam') return json({ codigo: 'LQD234' });
    return json({ id: 'd'.repeat(22) });
  });
  const radios = [['Radio Marea', 'México'], ['Onda Cromo', 'España'], ['Bahía FM', 'Brasil'], ['Nocturna 24', 'Argentina'], ['Selva Sur', 'Colombia'], ['Niebla Radio', 'Chile'], ['Costa Azul', 'Francia'], ['Kiosko FM', 'Japón'], ['Tranvía', 'Portugal'], ['Vidrio', 'Italia']];
  await p.route(/radio-browser\.info/, (r) => r.fulfill({ headers: libre, json: /search/.test(r.request().url()) ? radios.map(([name, country], i) => ({ stationuuid: `u${i}`, name, country, countrycode: ['MX', 'ES', 'BR', 'AR', 'CO', 'CL', 'FR', 'JP', 'PT', 'IT'][i], url_resolved: `https://pub-x.r2.dev/r${i}.mp3`, favicon: '', tags: 'indie,electronic', bitrate: 192, codec: 'MP3', clickcount: 900 - i, votes: 50, hls: 0 })) : { stations: 52000, countries: 200 } }));
}

const biblioteca = { ruta: '?view=library', listo: '#trackList .track' };
const movil = { vp: MOVIL, sesion: true, antes, ...biblioteca };
const vista = (v) => ({ ...movil, ruta: `?view=${v}`, listo: '#libraryView' });
const pulsa = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error(`no está ${s}`); e.click(); }, sel);
const sonar = async (p, s = 18, n = 0) => { await poner(p, n, s); await p.locator('.player-track').click(); await p.waitForTimeout(1300); };
// Desliza como un dedo: el elemento que se desplaza de verdad es el primero que tenga recorrido
const deslizar = (p, px, ms) => p.evaluate(([dist, dura]) => {
  const e = [document.querySelector('dialog[open]'), ...document.querySelectorAll('dialog[open] *, .library, #libraryView, main'), document.scrollingElement].filter(Boolean)
    .find((x) => x.scrollHeight > x.clientHeight + 200 && (x === document.scrollingElement || /auto|scroll/.test(getComputedStyle(x).overflowY)));
  if (!e) throw new Error('nada que deslizar');
  const [a, t0] = [e.scrollTop, performance.now()];
  const paso = (t) => { const k = Math.min(1, (t - t0) / dura); e.scrollTop = a + dist * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2); if (k < 1) requestAnimationFrame(paso); };
  requestAnimationFrame(paso);
}, [px, ms]);
const mp3 = (m) => ({ ...movil, ajustes: { ultra: true, mp3: m } });
const menuMp3 = (p) => p.locator('.mp3-tecla.es-menu').click();

// [toma, segundos, opciones, preparar, durante]; con 0 segundos es una foto
const TOMAS = [
  ['pc', 5, { vp: PC, sesion: true, antes }, async (p) => {
    await p.locator('#playBtn').click();
    await p.waitForFunction(() => [...document.querySelectorAll('audio')].some((a) => a.currentTime > 0.1));
    await p.waitForTimeout(1500);
  }, async (p) => { await espera(1500); await deslizar(p, 900, 3000); }],
  ['inicio', 5, { vp: MOVIL, sesion: true, antes }, async (p) => p.waitForTimeout(800), async (p) => { await espera(700); await deslizar(p, 1500, 3800); }],
  ['sonando', 4, movil, (p) => sonar(p)],
  ...[['carrusel', 'mezcla'], ['onda', 'mezcla'], ['reloj', 'gorda'], ['letra', 'editorial']].map(([escenario, escTipo]) => [escenario, 5, { ...movil, ajustes: { escenario, escTipo } }, async (p) => {
    await poner(p, 0, 14.4);
    await p.waitForTimeout(700);
    await pulsa(p, '.plus-karaoke');
    await p.waitForTimeout(2600);
  }]),
  ['importar', 4, vista('playlists'), async (p) => {
    await p.locator('[data-action="import-playlist"]').click();
    await p.locator('.import-textarea').fill(['Se derrite - Nube Magenta', 'Mercurio - Vera Tejado', 'Lluvia cromada - Los Domos', 'Marea de lunes - Kilo Farola', 'Fósforo - Ana Tranvía', 'Ámbar - Domingo Eléctrico', 'Satélite de sal - Nube Magenta', 'Eco de vidrio - Tercer Balcón', 'Rosa neón - Vera Tejado', 'Musgo - Los Domos', 'Placa solar - Kilo Farola', 'Medianoche blanda - Ana Tranvía'].join('\n'));
    await p.locator('.import-paste input[name="nombre"]').fill('Mi playlist de siempre');
  }, async (p) => { await espera(500); await p.locator('.import-paste button[type="submit"]').click(); await p.locator('.import-row').first().waitFor(); await espera(700); await deslizar(p, 500, 1500); }],
  ...[['mp3-arcade', { pantalla: 'menta', carcasa: 'lila', fuente: 'pixel', barra: 'puntos', fondo: 'caja' }], ['mp3-oceano', { pantalla: 'hielo', carcasa: 'cobalto', acabado: 'metal', fondo: 'caja' }],
    ['mp3-cereza', { pantalla: 'rosa', carcasa: 'cereza', barra: 'puntos', fondo: 'caja' }], ['mp3-casete', { pantalla: 'papel', carcasa: 'mostaza', barra: 'cinta', lineas: false, fondo: 'caja' }],
    ['mp3-ambar', { vu: true }]].map(([n, m]) => [n, 3, mp3(m), (p) => sonar(p)]),
  ['mp3-juego', 5, mp3({ pantalla: 'verde', carcasa: 'hueso', fuente: 'pixel', fondo: 'caja' }), async (p) => {
    await sonar(p);
    await menuMp3(p);
    for (const k of ['End', 'ArrowUp', 'ArrowUp']) await p.locator('.mp3-menu').press(k);
    await p.locator('.mp3-menu-fila', { hasText: 'Ladrillos' }).first().click();
    await p.locator('.mp3-tecla.es-centro').click();
  }, async (p) => { await espera(300); await p.locator('.mp3-tecla.es-centro').click(); for (let i = 0; i < 40; i++) { await p.locator('.mp3-rueda').dispatchEvent('wheel', { deltaY: Math.floor(i / 7) % 2 ? -100 : 100 }).catch(() => {}); await espera(110); } }],
  ['amigos', 5, movil, async (p) => { await p.locator('.amigos-arriba').click(); await p.locator('#amigosBox .amigo-item').first().waitFor(); await p.waitForTimeout(1200); }, async (p) => { await espera(1200); await deslizar(p, 420, 2200); }],
  ['buzon', 4, movil, async (p) => { await p.locator('.amigos-arriba').click(); await p.locator('#amigosBox [data-action="amigos-buzon"]').click(); await p.locator('.buzon-nota').first().waitFor(); await p.waitForTimeout(900); },
    async (p) => { await espera(900); await p.locator('#amigosBox [data-r="🔥"]').first().click(); await espera(900); await p.locator('#amigosBox [data-r]').nth(6).click().catch(() => {}); }],
  ['jam', 6, { vp: MOVIL, antes, ruta: '?view=library&jam=LQD234', listo: '#jamName' }, async (p) => {
    await p.locator('#jamName').fill('Sam');
    await p.locator('.jam-join button[type="submit"]').click();
    await p.locator('.jam-chat-input').waitFor();
    await p.waitForTimeout(2500);
    // Las reacciones suben por detrás de una hoja abierta: se ven en Sonando
    await p.evaluate(() => document.getElementById('connectDialog').close());
    await p.locator('.player-track').click();
    await p.waitForTimeout(1300);
  }, async (p) => {
    const di = (m) => p.sala.send(JSON.stringify({ at: Date.now(), ...m }));
    const guion = [['a1', 'Irene', 'Ya estamos todos'], ['c3', 'Maia', 'Sube el volumen'], ['b2', 'Teo', 'ESTE coro'], ['yo', 'Sam', 'Otra, otra'], ['a1', 'Irene', 'Va la siguiente']];
    const emojis = '🔥 ❤️ 🙌 💃 🎉 🔥 👏 ❤️ 💃 🔥 🎉 ❤️ 🙌 🔥 💃 🎉'.split(' ');
    for (let i = 0; i < 16; i++) { di({ t: 'reaccion', de: 'c3', nombre: '', emoji: emojis[i] }); if (i % 3 === 0 && guion[i / 3]) { const [de, nombre, texto] = guion[i / 3]; di({ t: 'chat', de, nombre, texto }); } await espera(330); }
  }],
  ['tele', 7, { vp: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }, antes, ruta: 'tv/', listo: '#teclas button' }, async (p) => p.waitForTimeout(600),
    async (p) => { await espera(300); for (const l of 'LQD234') { await p.evaluate((x) => [...document.querySelectorAll('#teclas button')].find((q) => q.textContent === x).click(), l); await espera(230); } }],
  ['tele-codigo', 0, movil, async (p) => { await sonar(p); await pulsa(p, '#castBtn'); await pulsa(p, '[data-action="tele-codigo"]'); await p.waitForTimeout(1600); await p.evaluate(() => { const w = document.createTreeWalker(document.body, 4); while (w.nextNode()) if (/127\.0\.0\.1/.test(w.currentNode.data)) w.currentNode.data = 'lukoffmon.github.io/LiquidBrush/tv'; }); }],
  ['descargas', 4, vista('playlists'), async (p) => {
    await p.locator('#playlistGrid .pl-card').first().click();
    await p.waitForTimeout(800);
    await pulsa(p, '.playlist-download');
    await p.locator('#descargasDialog [data-dl="empezar"]').waitFor();
  }, async (p) => { await espera(400); await p.locator('#descargasDialog [data-dl="empezar"]').click(); await espera(500); await pulsa(p, '#descargaIsla').catch(() => {}); }],
  ...['artista', 'genero', 'forma'].map((e) => [`anio-${e}`, 4, { ...movil, ruta: '?resumen=2026', listo: 'body' }, async (p) => {
    await p.waitForFunction(() => window.__cine);
    await p.waitForTimeout(2500);
    await p.evaluate((x) => window.__cine.ir(window.__cine.escenas.indexOf(x)), e);
    await p.waitForTimeout(e === 'artista' ? 5600 : 1500); // el nombre llega a los 4,8 s
  }]),
  ...['library', 'playlists', 'artists', 'stats', 'radio', 'favorites', 'copiar'].map((v) => [`f-${v}`, 0, vista(v), async (p) => p.waitForTimeout(1500)]),
  ['f-lab', 0, { ...movil, ruta: 'lab.html', listo: 'main' }, async (p) => p.waitForTimeout(1200)],
  ['f-cola', 0, movil, async (p) => { await sonar(p); await pulsa(p, '#queueBtn'); await p.waitForTimeout(900); }],
  ['f-dormir', 0, movil, async (p) => { await sonar(p); await pulsa(p, '#sleepBtn'); await p.waitForTimeout(900); }],
  ['f-compartir', 0, movil, async (p) => { await sonar(p); await pulsa(p, '#npShareBtn'); await p.waitForTimeout(2200); }],
  ['f-ajustes', 0, movil, async (p) => { await pulsa(p, '#settingsBtn'); await p.waitForTimeout(1200); }],
  ['f-perfil', 0, movil, async (p) => { await p.locator('.amigos-arriba').click(); await p.locator('#amigosBox .amigo-main').first().click(); await p.waitForTimeout(1500); }],
  ['f-artista', 0, vista('artists'), async (p) => { await p.waitForTimeout(600); await pulsa(p, '[data-action="open-artist"]'); await p.waitForTimeout(1200); }],
  ['f-lista', 0, vista('playlists'), async (p) => { await p.locator('#playlistGrid .pl-card').nth(4).click(); await p.waitForTimeout(1200); }],
  ['f-pc-ajustes', 0, { vp: PC, sesion: true, antes }, async (p) => { await pulsa(p, '#settingsBtn'); await p.waitForTimeout(1200); }],
];

async function grabar([nombre, segundos, opciones, preparar, durante]) {
  const { c, p } = await abrir(b, opciones);
  try {
    await preparar(p);
    const dir = `${salida}${nombre}/`;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    if (!segundos) { await p.screenshot({ path: `${dir}000.jpg`, type: 'jpeg', quality: 92 }); console.log(nombre, 'foto'); return; }
    const cdp = await c.newCDPSession(p);
    const cuadros = [];
    cdp.on('Page.screencastFrame', (f) => { cuadros.push([f.metadata.timestamp, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
    const { viewport: { width, height }, deviceScaleFactor: k } = opciones.vp;
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: width * k, maxHeight: height * k });
    const accion = durante?.(p).catch((e) => console.log(nombre, 'acción:', e.message.split('\n')[0]));
    await p.waitForTimeout(segundos * 1000 + 300);
    await cdp.send('Page.stopScreencast');
    await accion;
    let j = 0;
    for (let i = 0; i < segundos * 60; i++) {
      while (j + 1 < cuadros.length && cuadros[j + 1][0] <= cuadros[0][0] + i / 60) j++;
      fs.writeFileSync(`${dir}${String(i).padStart(3, '0')}.jpg`, Buffer.from(cuadros[j][1], 'base64'));
    }
    console.log(nombre, `${cuadros.length} cuadros en ${segundos} s`);
  } finally { await c.close(); }
}
// Las tomas, de dos en dos: con más a la vez, los cuadros llegan a saltos. Las fotos, después y de cinco en cinco
const lista = TOMAS.filter(([n]) => !solo || solo.includes(n));
const tanda = (tareas, n) => Promise.all(Array.from({ length: n }, async () => { while (tareas.length) { const t = tareas.shift(); await grabar(t).catch((e) => console.log('FALLÓ', t[0], e.message.split('\n').slice(0, 2).join(' '))); } }));
await tanda(lista.filter((t) => t[1]), 2);
await tanda(lista.filter((t) => !t[1]), 5);
await b.close();
