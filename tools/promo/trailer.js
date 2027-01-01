/* global document, window, Image, fetch */
// La escena del tráiler de 60 s: pintar(t) deja la página exactamente como va en el segundo t.
// 120 pulsos por minuto: un golpe cada medio segundo, y los cortes caen en golpe (musica_trailer.py).
// Un solo cuerpo de metal, el de Tu Año Líquido (ano.js), pone todos los fondos y toma todas las formas.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tramo = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const sale = (x) => 1 - (1 - x) ** 4;
  const suave = (x) => x * x * (3 - 2 * x);
  const muelle = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(7 * x) * (1 - x));
  const azar = (n) => { const x = Math.sin(n * 91.345) * 47453.5453; return x - Math.floor(x); };
  const golpeDe = (t, a, k = 3) => (t >= a ? Math.exp(-(t - a) * k) : 0);

  // trailer.html?v = 1080×1920, para Reels, TikTok y Shorts. o(apaisado, vertical) elige el valor.
  // Lo que se lee queda entre y 220 y 1560: arriba y abajo tapan los botones de esas apps.
  const V = window.location.search === '?v';
  const o = (h, v) => (V ? v : h);
  const [CX, CY] = o([960, 540], [540, 960]);
  // escena: [líneas del título, arriba, cuerpo, centrado, arriba del subtítulo, su cuerpo]
  const TITULOS = { e0: [['¿Y si fuera', 'una sola?'], 1290, 112, 1], e1: [['Música', 'que se derrite.'], 1210, 100, 1], e2: [['Abres el enlace', 'y ya suena.'], 230, 100, 0, 480, 46], e4: [['La letra,', 'palabra por palabra.'], 230, 76], e5: [['Trae tus playlists', 'de donde estén.'], 230, 86], e6: [['También cabe', 'en el bolsillo.'], 230, 104], e7: [['Y trae juego.'], 230, 116, 0, 385, 50],
    e8: [['Escuchar juntos,', 'aunque estén lejos.'], 230, 80, 0, 440, 44], e9: [['En la tele.', 'Tu teléfono es el mando.'], 230, 65], e12: [['Tu Año Líquido'], 230, 108, 0, 370, 42], e13: [['Todo en una', 'pestaña.'], 800, 134, 1], e14: [null, 0, 0, 0, 1290, 48], e15: [['Ábrelo', 'y dale al play.'], 730, 100, 1, 1015, 44] };
  if (V) {
    document.body.classList.add('v');
    Object.assign($('#metal'), { width: 1080, height: 1920 });
    Object.entries(TITULOS).forEach(([id, [textos, arriba, cuerpo, centro, ySub, sub]]) => {
      if (textos) {
        const h = $(`#${id} h2`);
        h.innerHTML = textos.map((x) => `<span class="l"><i>${x}</i></span>`).join('');
        h.style.cssText = `top:${arriba}px;font-size:${cuerpo}px;${centro ? '' : 'left:70px'}`;
        h.classList.toggle('medio', Boolean(centro));
      }
      if (sub) Object.assign($(`#${id} .sub`).style, { top: `${ySub}px`, fontSize: `${sub}px`, left: id === 'e14' || id === 'e15' ? '' : '74px' });
    });
    $('#e0').insertAdjacentHTML('beforeend', '<h2 class="medio" id="gancho" style="top:800px;font-size:96px">¿Cuántas apps<br>para tu música?</h2>');
  }

  // [escena, entra, sale]
  const ESCENAS = [['e0', 0, 8], ['e1', 8, 12], ['e2', 12, 16], ['e3', 16, 20], ['e4', 20, 24], ['e5', 24, 28], ['e6', 28, 30.5], ['e7', 30.5, 32], ['e8', 32, 36], ['e9', 36, 40], ['e11', 40, 44], ['e12', 44, 50], ['e13', 50, 52], ['e14', 52, 55], ['e15', 55, 61]];
  const SECOS = new Set([30.5, 40, 50, 52, 53, 54]); // cortes a golpe, sin cortina
  const MP3 = [['mp3-arcade', '#b9a2ea', 1], ['mp3-oceano', '#1c3fae'], ['mp3-cereza', '#a3142b'], ['mp3-casete', '#e0a526', 1], ['mp3-ambar', '#17181a']];
  // [texto, toma, segundo, fondo, tinta oscura]
  const RAFAGA = [['Radio<br>en directo', 'f-radio', 0, '#d9391f'], ['Transiciones<br>de DJ', 'sonando', 1, '#1c0b4a'], ['Sin<br>conexión', 'descargas', 2.4, '#0c5f4a'], ['Lab de<br>mezclas', 'f-lab', 0, '#dcd9e8', 1],
    ['Mixes<br>del día', 'inicio', 4, '#173fb4'], ['Tus<br>estadísticas', 'f-stats', 0, '#b9a0ff', 1], ['Manda<br>canciones', 'buzon', 2.5, '#a3142b'], ['Tu perfil,<br>a tu gusto', 'f-perfil', 0, '#e0a526', 1]];
  const FONDOS = [[0, '#000000'], [12, '#dcd9e8'], [16, '#000000'], [20, '#1c0b4a'], [24, '#0c5f4a'], ...MP3.map(([, c], i) => [28 + i * 0.5, c]), [30.5, '#ece8df'], [32, '#b9a0ff'], [36, '#2a1266'], ...RAFAGA.map((r, i) => [40 + i * 0.5, r[3]]), [44, '#7a0c22'], [50, '#000000'], [53, '#dcd9e8'], [54, '#1c0b4a'], [55, '#000000']];
  const VIOLETA = [0.62, 0.5, 1];

  /* ---------- Aparatos ---------- */
  function cosa(clase, escena, ancho, alto) {
    const d = document.createElement('div');
    d.className = `cosa ${clase}`;
    d.innerHTML = `<b class="sombra" style="transform:translateZ(-90px)"></b>${Array.from({ length: 9 }, (_, k) => `<i style="transform:translateZ(${-26 + k * 3}px)"></i>`).join('')}<canvas width="${ancho}" height="${alto}"></canvas><b class="brillo" style="inset:0;transform:translateZ(1px)"></b>`;
    const [h] = $$('h2', $(`#${escena}`));
    if (escena === 'e4' || escena === 'e9') $(`#${escena}`).append(d); else $(`#${escena}`).insertBefore(d, h || null);
    d.lienzo = $('canvas', d);
    d.brillo = $('.brillo', d);
    d.w = clase === 'tel' ? 410 : clase === 'tv' ? 1230 : 1240;
    d.h = clase === 'tel' ? 864 : clase === 'tv' ? 698 : 775;
    return d;
  }
  // Centro en x, y (píxeles de pantalla)
  function mover(d, { x, y, z = 0, rx = 0, ry = 0, rz = 0, s = 1, luz = 0 }) {
    d.style.transform = `translate3d(${x - d.w / 2}px, ${y - d.h / 2}px, ${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`;
    d.brillo.style.backgroundPosition = `${120 - luz * 140}% 0`;
  }
  const tel = (e) => cosa('tel', e, 780, 1688);
  const A = {};
  const cache = new Map();
  async function imagen(src) {
    if (cache.has(src)) return cache.get(src);
    const im = new Image();
    for (let k = 0; ; k++) { // con muchas a la vez, alguna falla: se vuelve a pedir
      im.src = k ? `${src}?${k}` : src;
      try { await im.decode(); break; } catch (e) { if (k > 4) throw new Error(src, { cause: e }); }
    }
    cache.set(src, im);
    if (cache.size > 30) cache.delete(cache.keys().next().value);
    return im;
  }
  const LARGO = { sonando: 240, pc: 300, inicio: 300, importar: 240, 'mp3-juego': 300, amigos: 300, buzon: 240, jam: 360, tele: 420, descargas: 240 };
  const largo = (n) => LARGO[n] || (n.startsWith('f-') || n === 'tele-codigo' ? 1 : n.startsWith('mp3') ? 180 : n.startsWith('anio') ? 240 : 300);
  async function ver(d, toma, s) {
    const im = await imagen(`salida/trailer/${toma}/${String(Math.min(largo(toma) - 1, Math.max(0, Math.round(s * 60)))).padStart(3, '0')}.jpg`);
    const c = d.lienzo || d;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, 0, 0, c.width, c.height);
  }

  /* ---------- Metal ---------- */
  const TAM = [1024, 512];
  const F = {};
  let metal;
  // La palabra «Liquid» de la marca (hola/liquid.bin), llevada al tamaño de las demás formas
  async function deMarca() {
    const datos = await (await fetch('../../hola/liquid.bin')).arrayBuffer();
    const [w, h] = new Uint16Array(datos, 0, 2);
    const v = new Int16Array(datos, 4);
    const [W, H] = TAM;
    const k = (W * 0.97) / w;
    const e = (k * h) / H;
    const peso = (f) => [(1 - f) ** 3 / 6, (4 - 6 * f * f + 3 * f ** 3) / 6, (1 + 3 * f + 3 * f * f - 3 * f ** 3) / 6, f ** 3 / 6];
    const campo = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const [u0, v0] = [(x - W / 2) / k + w / 2 - 0.5, (y - H / 2) / k + h / 2 - 0.5];
      const [u, q] = [Math.min(w - 2.01, Math.max(1, u0)), Math.min(h - 2.01, Math.max(1, v0))];
      const [i, j] = [Math.floor(u), Math.floor(q)];
      const [a, b] = [peso(u - i), peso(q - j)];
      let s = 0;
      for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) s += a[m] * b[n] * v[Math.min(h - 1, j - 1 + n) * w + Math.min(w - 1, i - 1 + m)];
      campo[y * W + x] = (s / 32767 - (0.18 * Math.hypot(u0 - u, v0 - q)) / h) * e * e;
    }
    return { campo, pies: [-1.02, -0.205, -0.73, -0.205, -0.13, -0.33, 0.7, -0.205, 1.27, -0.205].map((n) => n * e) };
  }

  const gotas = new Float32Array(30);
  function vagar(t, cuanto = 1) { // gotas sueltas que flotan
    for (let i = 0; i < 10; i++) {
      const a = t * (0.2 + 0.07 * (i % 4)) + i * 1.9;
      gotas.set([Math.cos(a) * (o(0.62, 0.3) + o(0.3, 0.22) * azar(i)), Math.sin(a * 1.27 + i) * (o(0.3, 0.5) + o(0.2, 0.36) * azar(i + 9)), (0.012 + 0.03 * azar(i + 4) ** 2) * cuanto], i * 3);
    }
  }
  // Donde se lee algo, las gotas sueltas se encogen: [desde, hasta, x0, y0, x1, y1] en píxeles
  const LIBRES = V ? [[8.9, 12, 40, 500, 1040, 1480], [12, 16, 40, 200, 1040, 570], [16, 20, 40, 460, 1040, 1400], [20, 24, 40, 200, 1040, 440], [24, 28, 40, 200, 1040, 460], [28, 30.5, 40, 200, 1040, 490], [30.5, 32, 40, 200, 1040, 470], [32, 36, 40, 200, 1040, 520], [36, 40, 40, 200, 1040, 420],
    [40, 44, 40, 200, 1040, 560], [44, 50, 0, 200, 1080, 900], [52, 55, 20, 600, 1060, 1400], [55, 61, 20, 250, 1060, 1560]] : [[8.9, 12, 200, 100, 1720, 960], [12, 16, 60, 330, 900, 680], [16, 20, 60, 100, 1300, 1080], [20, 24, 350, 30, 1570, 190], [24, 28, 60, 90, 1250, 960], [28, 30.5, 60, 370, 1000, 660], [30.5, 32, 60, 370, 1000, 640], [32, 36, 40, 300, 860, 720], [36, 40, 60, 60, 1420, 1000],
    [40, 44, 60, 340, 1230, 740], [44, 50, 60, 60, 1300, 1020], [52, 55, 130, 90, 1790, 1010], [55, 61, 60, 180, 1830, 960]];
  function despejar(t) {
    const zona = LIBRES.find(([a, b]) => t >= a && t < b);
    if (!zona) return;
    const [a, , x0, y0, x1, y1] = zona;
    const fuerza = SECOS.has(a) ? 1 : tramo(t, a, a + 0.25);
    for (let i = 0; i < 10; i++) {
      const [x, y] = [CX + gotas[i * 3] * 1080, CY - gotas[i * 3 + 1] * 1080];
      const lejos = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
      gotas[i * 3 + 2] *= 1 - fuerza * (1 - suave(tramo(lejos, 10, 80)));
    }
  }
  const PUNTOS = [-0.66, -0.22, 0.22, 0.66];
  const FILAS = [0.39, 0.13, -0.13, -0.39];

  function metalEn(t) {
    let n = 0;
    while (n + 1 < FONDOS.length && t >= FONDOS[n + 1][0] - (SECOS.has(FONDOS[n + 1][0]) || FONDOS[n + 1][0] % 4 ? 0 : 0.28)) n++;
    const [desde, color] = FONDOS[n];
    const cortina = desde > 0 && !SECOS.has(desde) && !(desde > 40 && desde < 44) && !(desde > 28 && desde < 30.5);
    const compas = (t >= 8 && t < 44) || (t >= 50 && t < 52) ? Math.exp(-((t * 2) % 1) * 3.4) : 0;
    const e = {
      A: null, B: null, posA: [0, 0, 1, 0], posB: [0, 0, 1, 0], mezcla: 1, fondoA: { color: FONDOS[Math.max(0, n - 1)][1] }, fondoB: { color },
      corte: cortina ? tramo(t, desde - 0.28, desde + 0.34) : 1, tinte: VIOLETA, t: t * 1.1 + 2, golpe: compas * 0.4, derretir: 0, unidad: o(1.7778, 1), lente: 0, chorros: 0, gotas,
    };
    vagar(t);
    if (t < 8) {
      // Cuatro gotas caen, tiemblan y se funden en una
      gotas.fill(0);
      const junta = suave(tramo(t, 5, 6.1));
      PUNTOS.forEach((x, i) => {
        const a = 1 + i;
        const x0 = t - a + 0.42;
        if (x0 < 0) return;
        const cae = x0 < 0.42 ? 0.62 - (0.62 - 0.03) * (x0 / 0.42) ** 2 : 0.03 + 0.09 * Math.sin((x0 - 0.42) * 7) * Math.exp(-(x0 - 0.42) * 2.4);
        const aplasta = 1 + 0.35 * golpeDe(t, a, 7);
        const [gx, y] = o([x, cae], [-0.3 - cae * 0.8, FILAS[i]]); // en vertical, en lista y desde la izquierda
        gotas.set([gx * (1 - junta), y * (1 - junta) + 0.06 * junta, 0.085 * aplasta * (1 - 0.35 * junta)], i * 3);
      });
      if (junta > 0.5) {
        const tension = tramo(t, 6.1, 7.9);
        const temblor = tension * tension * 0.012;
        e.B = F.gota;
        e.posB = [o(0, -0.3) * (1 - junta) + Math.sin(t * 71) * temblor, 0.06 + Math.cos(t * 83) * temblor, 0.18 + 0.36 * sale(tramo(t, 5.6, 6.5)) - 0.16 * tension, 0];
        e.derretir = 0.4 + tension;
        e.golpe = 0.5 * Math.max(golpeDe(t, 6.1, 4), tension * 0.8);
      }
    } else if (t < 12.4) {
      const m = tramo(t, 8, 8.5);
      Object.assign(e, { A: F.gota, B: F.liquid, posA: [0, 0.06, 0.4 + m, 0], posB: [0, 0.1, o(0.74, 0.46) + o(0.045, 0.02) * tramo(t, 8, 12), 0], mezcla: sale(m), derretir: 1.6 * Math.exp(-(t - 8) * 3.5), golpe: Math.max(golpeDe(t, 8, 2.4) * 1.3, e.golpe), chorros: tramo(t, 8.4, 9.2) });
      for (let i = 0; i < 10; i++) { // salpicadura
        const a = i * 0.63 + 0.4;
        const k = sale(tramo(t, 8, 8.9));
        const sig = [gotas[i * 3], gotas[i * 3 + 1]];
        const mz = suave(tramo(t, 8.5, 10.5));
        gotas.set([Math.cos(a) * k * o(0.75, 0.46) * (1 - mz) + sig[0] * mz, 0.06 + Math.sin(a) * k * o(0.42, 0.75) * (1 - mz) + sig[1] * mz], i * 3);
      }
      if (t > 11.8) e.posB[1] -= tramo(t, 11.8, 12.2) ** 2 * 1.2;
    } else if (t >= 16 && t < 20) {
      const [f, a, z, x] = t < 18 ? [F.derrita, 17.0, 0.56, -0.24] : [F.lugar, 19.0, 0.5, -0.29];
      const m = tramo(t, a - 0.12, a + 0.35);
      if (m > 0) Object.assign(e, { B: f, posB: o([x, -0.27, z, 0], [0, -0.16, 0.455, 0]), mezcla: sale(m), derretir: 1.1 * (1 - m) , chorros: tramo(t, a, a + 0.5), golpe: Math.max(golpeDe(t, a, 4), e.golpe) });
      vagar(t, 0.6);
      if (t > 19.75) e.posB[1] -= tramo(t, 19.75, 20.1) ** 2 * 1.4;
    } else if (t >= 44 && t < 50) {
      const m = tramo(t, 46.4, 47.3);
      const tension = tramo(t, 48.4, 50) ** 2;
      Object.assign(e, { tinte: [1, 0.35, 0.5], A: F.anio, B: m > 0 ? F.escultura : F.anio, posA: o([-0.3, -0.02, 0.62, 0], [0, 0.28, 0.46, 0]), posB: m > 0 ? [o(-0.3, 0) + Math.sin(t * 70) * 0.01 * tension, o(-0.06, 0.24), o(0.72, 0.47) + 0.05 * tension, (t - 46) * 0.35 + tension * 2.2] : [o(-0.31, 0), o(-0.02, 0.28), o(0.53, 0.45) + 0.02 * tramo(t, 44, 46.4), 0],
        mezcla: m > 0 ? suave(m) : sale(tramo(t, 44.05, 44.7)), derretir: m > 0 ? Math.sin(Math.PI * m) + tension * 0.5 : 1 - tramo(t, 44, 44.8), chorros: m > 0 ? 0 : tramo(t, 44.6, 45.4), golpe: Math.max(golpeDe(t, 44, 2), golpeDe(t, 46.6, 3) * 0.6, tension) });
      if (m <= 0) e.A = null;
    } else if (t >= 52 && t < 55) {
      const i = Math.floor(t - 52);
      const x = t - 52 - i;
      Object.assign(e, { B: [F.gratis, F.sin, F.open][i], posB: [0, i === 2 ? 0.07 : 0, o(i === 2 ? 0.7 : 0.78, 0.47) + o(0.1, 0.02) * Math.exp(-x * 9) + o(0.03, 0.015) * x, 0], mezcla: sale(tramo(x, -0.1, 0.16)), derretir: 0.9 * Math.exp(-x * 7), golpe: Math.exp(-x * 3.2), chorros: tramo(x, 0.1, 0.4) });
      vagar(t * 2.2, 1.3);
    } else if (t >= 54.7) {
      const m = tramo(t, 55, 55.6);
      Object.assign(e, { B: F.liquid, posB: [o(-0.32, 0), o(0.16, 0.42), o(0.56, 0.45) + 0.02 * tramo(t, 55, 60), 0], mezcla: sale(m), derretir: 1.4 * (1 - m), chorros: tramo(t, 55.5, 56.2), golpe: Math.max(golpeDe(t, 55, 2.2), 0) });
    }
    despejar(t);
    return e;
  }

  /* ---------- Letra ---------- */
  const VERSOS = [
    [16, 18, [['Deja ', 16.05, 0.2], ['que ', 16.26, 0.12], ['la ', 16.4, 0.1]], [['música ', 16.5, 0.3], ['se', 16.82, 0.14]]],
    [18, 20, [['Tráela ', 18.05, 0.3], ['de', 18.38, 0.1]], [['cualquier', 18.5, 0.42]]],
  ];
  const palabras = [];
  const bloques = VERSOS.map(([, , ...lineas]) => {
    const div = Object.assign(document.createElement('div'), { className: 'letra' });
    for (const linea of lineas) {
      const l = document.createElement('div');
      for (const [p, a, d] of linea) {
        const s = Object.assign(document.createElement('span'), { className: 'p', textContent: p });
        s.dataset.t = p;
        l.append(s);
        palabras.push([s, a, d]);
      }
      div.append(l);
    }
    $('#e3').append(div);
    return div;
  });

  const FICHAS = (V ? [['CSV de Spotify', 60, 640], ['Apple Music', 640, 740], ['Enlace de YouTube', 50, 880], ['M3U', 800, 1000], ['Tu carpeta de música', 60, 1130], ['Una lista pegada', 580, 1270]] : [['CSV de Spotify', 120, 470], ['Apple Music', 560, 540], ['Enlace de YouTube', 150, 640], ['M3U', 660, 690], ['Tu carpeta de música', 120, 810], ['Una lista pegada', 610, 870]])
    .map(([texto, x, y]) => { const d = Object.assign(document.createElement('div'), { className: 'ficha', textContent: texto }); $('#e5').insertBefore(d, $('#e5 h2')); return [d, x, y]; });
  const EMOJIS = Array.from({ length: 16 }, (_, i) => { const d = Object.assign(document.createElement('div'), { className: 'emoji', textContent: ['🔥', '❤️', '🙌', '💃', '🎉', '👏'][i % 6] }); $('#e8').append(d); return d; });
  const ETIQUETAS = [['Una app para', 'la música'], ['Otra para', 'la letra'], ['Otra para', 'los amigos'], ['Otra para', 'la tele']].map(([a, b], i) => {
    const d = Object.assign(document.createElement('div'), { className: 'gota', innerHTML: `<small>${a}</small>${b}` });
    Object.assign(d.style, o({ left: `${960 + PUNTOS[i] * 1080 - 230}px` }, { left: '350px', top: `${870 - FILAS[i] * 1080}px` }));
    $('#e0').append(d);
    return d;
  });
  const MURO = ['inicio', 'f-library', 'carrusel', 'f-radio', 'mp3-arcade', 'amigos', 'f-stats', 'onda', 'mp3-casete', 'f-lab', 'jam', 'f-artists', 'mp3-oceano', 'sonando', 'f-lista', 'reloj', 'buzon', 'f-playlists', 'mp3-cereza', 'descargas', 'f-perfil', 'letra', 'anio-artista', 'f-cola', 'mp3-juego', 'importar', 'f-artista', 'f-dormir', 'anio-genero', 'f-ajustes', 'mp3-ambar', 'f-favorites', 'anio-forma', 'tele-codigo', 'sonando', 'onda', 'f-stats', 'mp3-arcade', 'inicio', 'jam', 'f-lab', 'mp3-oceano', 'carrusel', 'f-radio', 'amigos'];

  const lineas = (sel, t, a, cada = 0.09) => $$(`${sel} .l > i`).forEach((l, i) => { l.style.transform = `translateY(${(1 - sale(tramo(t, a + i * cada, a + i * cada + 0.55))) * 135}%)`; });
  const aparece = (sel, t, a) => { $(sel).style.opacity = tramo(t, a, a + 0.3); $(sel).style.transform = `translateY(${(1 - sale(tramo(t, a, a + 0.5))) * 30}px)`; };

  window.preparar = async () => {
    await Promise.all(['500 80px Unbounded', '700 80px Unbounded', '800 80px Unbounded', '500 34px Onest', '700 34px Onest'].map((f) => document.fonts.load(f, 'áéMúsica¿')));
    // ano.js no enseña sus piezas: se lee y se le pide que las deje aquí
    const fuente = await (await fetch('../../ano.js')).text();
    const pieza = fuente.replace('window.AnoLiquido = { abrir };', 'window.AnoPiezas = { Metal, fragua, pintarTexto, pintarEscultura, disco };');
    // La cortina mide los chorros con la vertical al revés (salen sueltos): aquí, bien
    const derecha = pieza.replace('b = r-length(px-a)', 'b = r-length(vec2(px.x,y)-a)');
    if (pieza === fuente || (derecha === pieza && !pieza.includes('vec2(px.x,y)-a'))) throw new Error('ano.js ha cambiado: no se encuentran sus piezas');
    (0, eval)(derecha);
    const P = window.AnoPiezas;
    metal = new P.Metal($('#metal'), TAM, { conservar: true });
    const taller = P.fragua('../../ano.js', TAM);
    const days = new Map();
    for (let i = 0, d = new Date(2026, 0, 1, 12); d.getFullYear() === 2026; d.setDate(d.getDate() + 1), i++) days.set(d.toLocaleDateString('sv'), azar(i) < 0.1 ? 0 : 15 + 90 * azar(i + 500) ** 1.6 * (0.6 + 0.4 * Math.sin(i / 19)));
    const formas = { gota: P.disco(0.44), derrita: P.pintarTexto('derrita'), lugar: P.pintarTexto('lugar'), anio: P.pintarTexto('2026'), escultura: P.pintarEscultura({ year: 2026, days }), gratis: P.pintarTexto('Gratis'), sin: P.pintarTexto('Sin anuncios'), open: P.pintarTexto('Open source') };
    F.liquid = await deMarca();
    await Promise.all(Object.entries(formas).map(async ([k, f]) => { F[k] = await taller.forma(k, f, k === 'escultura' ? { redondeo: 5, pasadas: 4 } : undefined); if (!F[k]) throw new Error(`sin forma ${k}`); }));
    taller.cerrar();

    A.pc = cosa('pc', 'e2', 2480, 1550);
    A.pcTel = tel('e2');
    A.cuatro = [0, 1, 2, 3].map(() => tel('e4'));
    A.importar = tel('e5');
    A.mp3 = MP3.map(() => tel('e6'));
    A.juego = tel('e7');
    A.juntos = [0, 1, 2].map(() => tel('e8'));
    A.tv = cosa('tv', 'e9', 1920, 1080);
    A.mando = tel('e9');
    A.rafaga = tel('e11');
    A.anio = tel('e12');
    EMOJIS.forEach((d) => $('#e8').append(d));
    if (V) {
      FICHAS.forEach(([d]) => $('#e5').append(d));
      A.juntos[1].style.zIndex = 1;
      EMOJIS.forEach((d) => { d.style.zIndex = 2; });
    }
    // El muro no cambia de imagen: se pinta una vez, y de una en una (todas a la vez no caben en memoria)
    for (const [i, n] of MURO.entries()) {
      const c = Object.assign(document.createElement('canvas'), { width: 390, height: 844 });
      const [col, fila] = [i % 9, Math.floor(i / 9)];
      c.style.left = `${(col - 4) * 322 - 146}px`;
      c.style.top = `${(fila - 2) * 666 - 316 + (col % 2 ? 160 : -100)}px`;
      c.dataset.col = col;
      $('#muro').append(c);
      await ver(c, n, 2);
    }
    await $('#placa img').decode();
    return ['500 80px Unbounded', '800 80px Unbounded', '500 34px Onest'].every((f) => document.fonts.check(f));
  };

  window.pintar = async (t) => {
    metal.pintar(metalEn(t));
    let sacudida = 0;
    for (const [a, v] of [[8, 26], [50, 24], [52, 14], [53, 14], [54, 14], [55, 16]]) sacudida += v * golpeDe(t, a, 7);
    $('#todo').style.transform = `translate(${Math.sin(t * 97) * sacudida}px, ${Math.cos(t * 113) * sacudida}px) scale(${1 + sacudida * 0.0022})`;
    $('#destello').style.opacity = 0.75 * golpeDe(t, 8, 9) + 0.6 * golpeDe(t, 50, 10) + 0.3 * golpeDe(t, 55, 10);
    ESCENAS.forEach(([id, a, b]) => {
      const e = $(`#${id}`);
      const cae = SECOS.has(b) ? 0 : tramo(t, b - 0.24, b + 0.12);
      e.style.visibility = t >= a - (SECOS.has(a) ? 0 : 0.2) && t < (SECOS.has(b) ? b : b + 0.12) ? 'visible' : 'hidden';
      // La cortina empuja hacia abajo lo que había
      e.style.transform = cae ? `translateY(${cae * cae * o(1250, 2150)}px)` : 'none';
    });
    const compas = Math.exp(-((t * 2) % 1) * 5);
    const espera = [];

    if (t < 8) {
      ETIQUETAS.forEach((d, i) => {
        const a = 1.02 + i;
        const v = tramo(t, 4.95 + i * 0.04, 5.35 + i * 0.04);
        d.style.opacity = tramo(t, a, a + 0.12) * (1 - v);
        d.style.transform = `translateY(${(1 - sale(tramo(t, a, a + 0.45))) * 50 + v * v * 90}px)`;
      });
      if (V) $('#gancho').style.opacity = 1 - tramo(t, 0.86, 0.98);
      lineas('#e0', t, 6.05);
      $('#e0 h2').style.opacity = 1 - tramo(t, 7.55, 7.7);
    }
    if (t >= 7.9 && t < 12.2) lineas('#e1', t, 9);
    if (t >= 11.7 && t < 16.2) {
      const d = tramo(t, 12, 16);
      const a = sale(tramo(t, 11.95, 13.1));
      const k = muelle(tramo(t, 12.45, 13.7));
      lineas('#e2', t, 12.2);
      aparece('#e2 .sub', t, 13);
      mover(A.pc, { x: o(1470, 620) + (1 - a) * 1500 + d * -30, y: o(480, 900), z: -160, s: o(1, 0.9), ry: -34 + a * 14 + d * 8, rx: 5 - d * 3, luz: d });
      mover(A.pcTel, { x: o(1660, 690) - d * 25, y: o(630, 1310) + (1 - k) * 1100, z: 170, ry: -24 + d * 12, rx: 2, rz: 2, s: o(0.86, 0.98), luz: d * 1.2 });
      espera.push(ver(A.pc, 'pc', t - 11.7), ver(A.pcTel, 'inicio', t - 12.2));
    }
    if (t >= 15.7 && t < 20.2) {
      palabras.forEach(([s, a, d]) => s.style.setProperty('--p', tramo(t, a, a + d).toFixed(4)));
      bloques[0].style.opacity = t < 18 ? tramo(t, 15.95, 16.05) : 0;
      bloques[1].style.opacity = t >= 18 ? 1 : 0;
      bloques.forEach((b, i) => { b.style.transform = `translateY(${(1 - sale(tramo(t, 16 + i * 2, 16.4 + i * 2))) * 60}px) scale(${1 + 0.02 * tramo(t, 16 + i * 2, 18 + i * 2)})`; b.style.transformOrigin = '0 50%'; });
    }
    if (t >= 19.7 && t < 24.2) {
      lineas('#e4', t, 20.15);
      const g = -9 + 18 * suave(tramo(t, 20, 24)); // la cámara rodea el grupo
      A.cuatro.forEach((d, i) => {
        const k = muelle(tramo(t, 20 + i * 0.25, 21.2 + i * 0.25));
        const lado = i - 1.5;
        if (V) { // de uno en uno, grandes: uno por segundo
          const lejos = i - [21, 22, 23].reduce((n, c) => n + suave(tramo(t, c - 0.2, c + 0.2)), 0);
          d.style.visibility = Math.abs(lejos) < 1.7 ? 'inherit' : 'hidden';
          mover(d, { x: 540 + lejos * 700, y: 1130 + (1 - muelle(tramo(t, 20, 21.2))) * 1500, z: -Math.abs(lejos) * 260, ry: -lejos * 32 + g * 0.8, rx: 2, s: 1.36, luz: tramo(t, 20.2 + i, 21.4 + i) });
        } else mover(d, { x: 960 + lado * 436, y: 640 + (1 - k) * 1100, z: -Math.abs(lado) * 50 + lado * g * 8, ry: -lado * 9 + g * 1.5, rx: 2, s: 0.93, luz: tramo(t, 21 + i * 0.2, 23 + i * 0.2) });
        espera.push(ver(d, ['carrusel', 'onda', 'reloj', 'letra'][i], t - 19.7));
      });
    }
    if (t >= 23.7 && t < 28.2) {
      lineas('#e5', t, 24.15);
      const k = muelle(tramo(t, 24.1, 25.3));
      const d = tramo(t, 24, 28);
      let traga = 0;
      FICHAS.forEach(([f, x, y], i) => {
        const a = sale(tramo(t, 24.5 + i * 0.1, 25 + i * 0.1));
        const v = suave(tramo(t, 25.5 + i * 0.125, 26.05 + i * 0.125));
        traga += golpeDe(t, 26.05 + i * 0.125, 14) * 0.02;
        f.style.opacity = a * (1 - tramo(v, 0.86, 1));
        f.style.transform = `translate(${x + (1 - a) * -260 + v * (o(1330, 390) - x)}px, ${y + v * (o(560, 1180) - y) - Math.sin(v * Math.PI) * 150}px) rotate(${(i % 2 ? 3 : -3) * (1 - v) + v * 12}deg) scale(${1 - v * 0.6})`;
      });
      mover(A.importar, { x: o(1480, 540), y: o(550, 1120) + (1 - k) * o(1200, 1600), ry: -20 + d * o(14, 24), rx: 3, rz: 2, s: o(1.08, 1.34) + traga, luz: d });
      espera.push(ver(A.importar, 'importar', (t - 25.3) * 1.35));
    }
    if (t >= 27.7 && t < 30.5) {
      lineas('#e6', t, 28.1);
      const n = Math.min(4, Math.max(0, Math.floor((t - 28) * 2)));
      $('#e6 h2').style.color = MP3[n][2] ? '#0b0716' : '#fff';
      const p = n + suave(tramo((t - 28) * 2 - n, 0.72, 1)) * (n < 4);
      A.mp3.forEach((d, i) => {
        const q = i - p;
        d.style.visibility = q > -1 && q < 1.6 ? 'inherit' : 'hidden';
        mover(d, { x: o(1420, 540) + q * (q < 0 ? 120 : 660), y: o(540, 1130) + (1 - muelle(tramo(t, 27.95, 28.9))) * o(1200, 1600) + Math.max(0, -q) ** 1.5 * o(1300, 2000), z: -Math.abs(q) * 260, ry: -q * 34 - 8, rz: 2, s: o(1.1, 1.38) + (t > 28.4 ? compas * 0.03 : 0), luz: 0.5 + q * 0.5 });
        if (q > -1 && q < 1.6) espera.push(ver(d, MP3[i][0], t - 28));
      });
    }
    if (t >= 30.5 && t < 32.2) {
      lineas('#e7', t, 30.5);
      aparece('#e7 .sub', t, 30.75);
      const d = tramo(t, 30.5, 32);
      mover(A.juego, { x: o(1400, 540), y: o(760, 1170) - d * 40, z: 200, ry: -16 + d * 10, rx: 8, rz: 4 - d * 2, s: o(1.3, 1.38) + 0.12 * golpeDe(t, 30.5, 8), luz: d });
      espera.push(ver(A.juego, 'mp3-juego', 0.4 + (t - 30.5) * 0.7));
    }
    if (t >= 31.7 && t < 36.2) {
      lineas('#e8', t, 32.15);
      aparece('#e8 .sub', t, 32.9);
      const d = tramo(t, 32, 36);
      [['amigos', o(1065, 235), -60, 24], ['jam', o(1385, 540), 130, 0], ['buzon', o(1705, 845), -60, -24]].forEach(([toma, x, z, ry], i) => {
        const k = muelle(tramo(t, 32.05 + [0.25, 0, 0.5][i], 33.2 + [0.25, 0, 0.5][i]));
        mover(A.juntos[i], { x: x + (d - 0.5) * (i - 1) * 40, y: o(560, 1130) + (1 - k) * o(1200, 1600) + Math.sin(t * 1.6 + i) * 10, z, ry: ry * (1.2 - d * 0.4), rx: 2, s: o(0.86, i === 1 ? 1.2 : 1.12), luz: tramo(t, 32.6 + i * 0.3, 35 + i * 0.3) });
        espera.push(ver(A.juntos[i], toma, t - 31.7));
      });
      EMOJIS.forEach((em, i) => {
        const x = tramo(t, 33 + i * 0.16, 34.7 + i * 0.16);
        em.style.opacity = x > 0 ? 1 - tramo(x, 0.7, 1) : 0;
        em.style.transform = `translate(${o(880, 60) + azar(i + 3) * o(900, 840) + Math.sin(x * 7 + i) * 40}px, ${o(1040, 1800) - sale(x) * (o(500, 550) + o(480, 700) * azar(i))}px) scale(${muelle(tramo(x, 0, 0.35)) * (0.8 + 0.7 * azar(i + 8))}) rotate(${Math.sin(x * 5 + i) * 18}deg)`;
      });
    }
    if (t >= 35.7 && t < 40) {
      lineas('#e9', t, o(36.3, 36.55));
      const d = tramo(t, 36, 40);
      const a = sale(tramo(t, 35.95, 37));
      const k = muelle(tramo(t, 36.4, 37.6));
      mover(A.tv, { x: o(760, 530) + d * 20, y: o(445, 730) - (1 - a) * o(1000, 1300), s: o(1, 0.83), z: -420 + a * 370 + d * 60, ry: 38 - a * 24 - d * 6, rx: -2, luz: d });
      mover(A.mando, { x: o(1590, 560), y: o(560, 1340) + (1 - k) * 1200, z: 120, ry: -22 + d * o(10, 18), rx: 3, rz: 2, s: o(0.95, 0.98), luz: d });
      espera.push(ver(A.tv, 'tele', t - 35.9), t < 38.5 ? ver(A.mando, 'tele-codigo', 0) : ver(A.mando, 'sonando', t - 38.5));
    }
    if (t >= 40 && t < 44.2) {
      const i = Math.min(7, Math.floor((t - 40) * 2));
      const x = t - 40 - i / 2;
      const [texto, toma, s, , oscura] = RAFAGA[i];
      const h = $('#e11 h2');
      if (h.dataset.i !== String(i)) { h.dataset.i = i; h.innerHTML = texto; }
      h.style.color = oscura ? '#0b0716' : '#fff';
      h.style.transform = `translateY(${o(-50, 0)}%) translateX(${-60 * Math.exp(-x * 14)}px) scale(${1 + x * 0.05})`;
      h.style.transformOrigin = '0 50%';
      const lado = i % 2 ? 1 : -1;
      mover(A.rafaga, { x: o(1500, 560), y: o(600, 1190) + 160 * Math.exp(-x * 13) * lado, z: 160, ry: lado * (16 - x * 10), rx: 6 * lado, rz: -3 * lado, s: o(1.24, 1.3) + 0.16 * Math.exp(-x * 12), luz: 0.2 + x * 1.4 });
      espera.push(ver(A.rafaga, toma, s + x));
    }
    if (t >= 43.7 && t < 50) {
      lineas('#e12', t, 44.3);
      aparece('#e12 .sub', t, 45);
      const k = muelle(tramo(t, 44.3, 45.7));
      const d = tramo(t, 44, 50);
      const x = t < 46 ? ['anio-genero', t - 44] : t < 48 ? ['anio-artista', t - 46] : ['anio-forma', t - 48];
      const cambio = golpeDe(t, 46, 8) * (t < 48) + golpeDe(t, 48, 8);
      mover(A.anio, { x: o(1510, 540), y: o(545, 1370) + (1 - k) * 1200, ry: -20 + d * o(14, 26) + cambio * 14, rx: 2, rz: 1, s: o(1.04, 1.08) + cambio * 0.03, luz: (d * 3) % 1 });
      espera.push(ver(A.anio, ...x));
    }
    if (t >= 50 && t < 52) {
      const x = sale(tramo(t, 50, 51.9));
      const m = $('#muro');
      m.style.transform = `translateZ(${900 - x * 1500}px) rotateX(${42 - x * 12}deg) rotateZ(${-26 + x * 12}deg)`;
      $$('canvas', m).forEach((c) => { c.style.transform = `translateY(${(c.dataset.col % 2 ? 1 : -1) * (1 - x) * 420}px)`; });
      $('#velo').style.opacity = tramo(t, 50.1, 50.5);
      lineas('#e13', t, 50.2);
    }
    if (t >= 52 && t < 55.2) $('#e14 .sub').style.opacity = tramo(t, 54.15, 54.35);
    if (t >= 54.8) {
      lineas('#e15', t, 55.7);
      aparece('#e15 .sub', t, 56.2);
      $('#placa').style.transform = `translateY(${(1 - muelle(tramo(t, 55.2, 56.3))) * o(950, 1000)}px)`;
    }
    await Promise.all(espera);
  };
})();
