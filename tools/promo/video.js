/* global Metal, document, window, Image */
// La escena del video de 30 s: pintar(t) deja la página exactamente como va en el segundo t.
// 120 pulsos por minuto: un golpe cada medio segundo, y los cortes caen en golpe (musica.py).
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const W = 1920;
  const H = 1080;
  const T = 'salida/tomas/';
  const tramo = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const sale = (x) => 1 - (1 - x) ** 4;
  const suave = (x) => x * x * (3 - 2 * x);
  const muelle = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(7 * x) * (1 - x));
  // [escena, entra, sale, ¿chorreando?]
  const ESCENAS = [['e1', 0, 6.4], ['e2', 6, 10.4, 1], ['e3', 10, 14.4, 1], ['e4', 14, 18.4, 1], ['e5', 18, 20.4, 1], ['e6', 20, 22, 1], ['e7', 22, 23], ['e8', 23, 24], ['e9', 24, 25.6], ['e10', 25.15, 31, 1]];

  // La escena que entra cae desde arriba con el borde goteando
  const LARGOS = [0.35, 0.8, 0.2, 0.6, 1, 0.3, 0.7, 0.15, 0.9, 0.45, 0.25, 0.75, 0.5, 0.1, 0.65, 0.4];
  function chorreo(p, k) {
    const n = LARGOS.length;
    const paso = W / n;
    const r = paso * 0.27;
    const v = paso - 2 * r;
    const base = -260 + p ** 1.5 * (H + 330);
    let d = `M0 -400H${W}V${base}`;
    for (let i = 0; i < n; i++) {
      const g = base + r * 1.3 + LARGOS[(i * 5 + k * 3) % n] * (90 + 330 * Math.sin(Math.min(1, p * 1.25) * Math.PI));
      d += `V${g}a${r} ${r} 0 0 1 ${-2 * r} 0V${base + r * 1.3}a${v / 2} ${v / 2} 0 0 0 ${-v} 0`;
    }
    return `path("${d}V-400z")`;
  }

  // Letra: [palabra, empieza, dura]
  const VERSOS = [
    [90, 10, [['Deja ', 10.1, 0.25], ['que ', 10.36, 0.18], ['la ', 10.55, 0.16]], [['música ', 10.72, 0.5]], [['se ', 11.24, 0.16], ['derrita', 11.42, 0.52]]],
    [90, 12, [['tráela ', 12.05, 0.42]], [['de ', 12.5, 0.18], ['cualquier ', 12.7, 0.5]], [['lugar', 13.24, 0.55]]],
  ];
  const palabras = [];
  const bloques = VERSOS.map(([y, , ...lineas]) => {
    const div = document.createElement('div');
    div.className = 'letra';
    div.style.top = `${y + 110}px`;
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

  const cache = new Map();
  async function imagen(src, guardar) {
    if (cache.has(src)) return cache.get(src);
    const im = new Image();
    im.src = src;
    await im.decode();
    if (guardar) cache.set(src, im);
    return im;
  }
  async function dibujar(c, src, guardar) {
    const im = await imagen(src, guardar);
    if (!c.dataset.listo) { c.dataset.listo = 1; if (c.id !== 'pc') { c.width = 780; c.height = 1688; } c.getContext('2d').imageSmoothingQuality = 'high'; }
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  }
  const toma = (nombre, s) => `${T}${nombre}/${String(Math.min(299, Math.max(0, Math.round(s * 60)))).padStart(3, '0')}.jpg`;
  const lineas = (sel, t, a, cada = 0.09) => $$(`${sel} .l > i`).forEach((l, i) => { l.style.transform = `translateY(${(1 - sale(tramo(t, a + i * cada, a + i * cada + 0.6))) * 125}%)`; });
  let metal;

  window.preparar = async () => {
    await Promise.all(['500 80px Unbounded', '700 80px Unbounded', '500 34px Onest'].map((f) => document.fonts.load(f, 'áéMúsica')));
    metal = await Metal.crear($('#metal'), '../../hola/liquid.bin', { conservar: true });
    await $('#placa img').decode();
    return document.fonts.check('500 80px Unbounded') && document.fonts.check('500 34px Onest');
  };

  window.pintar = async (t) => {
    ESCENAS.forEach(([id, a, b, gotea], k) => {
      const e = $(`#${id}`);
      e.style.zIndex = k + 1; // el metal va en 0 (al principio, bajo todo) o en 20 (al final)
      const desde = gotea ? a - 0.35 : a;
      e.style.visibility = t >= desde && t < b ? 'visible' : 'hidden';
      const p = tramo(t, desde, a + 0.3);
      e.style.clipPath = gotea && p < 1 ? chorreo(p, k) : 'none';
    });
    const compas = t >= 4 && t < 22 ? Math.exp(-((t * 2) % 1) * 3.2) : 0;

    // 1 y 10: el metal
    const m = $('#metal');
    const fin = t > 20;
    m.style.visibility = t < 6.4 || t >= 24.8 ? 'visible' : 'hidden';
    if (!fin && t < 6.4) {
      m.style.zIndex = 0;
      const f = suave(tramo(t, 1.3, 3.9));
      const golpe = t >= 4 ? Math.exp(-(t - 4) * 3) + compas * 0.35 : 0;
      // La gota que lo empieza todo: cae, rebota y se abre en las letras
      const cae = tramo(t, 0.05, 0.95);
      const y = t < 0.95 ? 1 - cae * cae : 0.1 * Math.sin((t - 0.95) * 5.2) * Math.exp(-(t - 0.95) * 1.6);
      const gota = (1 + 0.9 * suave(tramo(t, 0.95, 1.6))) * (1 - suave(tramo(t, 1.7, 3)));
      metal.pintar({ cursor: [0, y, gota], t: t * 1.2 + 1.2, letras: f, derretir: (1 - f) * 1.7, golpe, ancho: 2.5 + 1.35 * suave(tramo(t, 0, 4)) - 0.05 * tramo(t, 4, 6.4), centro: [0, 0.2 * suave(tramo(t, 2.6, 4))] });
      $$('#e1 h2 i').forEach((s, i) => { s.style.transform = `translateY(${(1 - sale(tramo(t, 3.96 + i * 0.25, 4.5 + i * 0.25))) * 130}%)`; });
    }
    if (t >= 24.8) {
      m.style.zIndex = 20;
      const f = suave(tramo(t, 24.95, 26.1));
      m.style.clipPath = $('#e10').style.clipPath;
      metal.pintar({ t: t * 1.1, letras: f, derretir: (1 - f) * 1.5, golpe: t >= 25 ? Math.exp(-(t - 25) * 2.5) : 0, ancho: 5.5, centro: [-0.98, 0.42] });
      lineas('#e10', t, 25.7);
      $('#e10 p').style.opacity = tramo(t, 26.2, 26.6);
      $('#placa').style.transform = `translateY(${(1 - muelle(tramo(t, 25.35, 26.5))) * 900}px)`;
    } else m.style.clipPath = 'none';

    if (t >= 5.6 && t < 10.4) {
      lineas('#e2', t, 6.24);
      await dibujar($('#pc'), toma('pc', t - 5.6));
      await dibujar($('#e2 .movil'), '../../hola/img/inicio-es.webp', true);
      const a = t < 6.12 ? -1 : sale(tramo(t, 6.12, 7.2));
      const d = tramo(t, 5.9, 10.4);
      $('#pc').style.transform = `perspective(2200px) translate(${(a < 0 ? 1600 : (1 - a) * 1100) + d * 30}px, 0) rotateY(${-24 + 12 * Math.max(0, a) + d * 5}deg) rotateX(${3 - d * 2}deg)`;
      $('#e2 .movil').style.transform = `perspective(2200px) translate(0, ${(1 - muelle(tramo(t, 6.5, 7.7))) * 1100 - d * 40}px) rotateY(${-12 + d * 5}deg)`;
    }
    if (t >= 9.6 && t < 14.4) {
      palabras.forEach(([s, a, d]) => s.style.setProperty('--p', tramo(t, a, a + d).toFixed(4)));
      const cambio = sale(tramo(t, 11.93, 12.4));
      bloques[0].style.opacity = tramo(t, 10.02, 10.2);
      bloques[0].style.transform = `translateY(${-cambio * 1100}px)`;
      bloques[1].style.transform = `translateY(${(1 - cambio) * 1100}px)`;
    }
    if (t >= 13.6 && t < 18.4) {
      lineas('#e4', t, 14.12);
      await Promise.all($$('#e4 .movil').map((c, i) => {
        c.style.left = `${105 + i * 440}px`;
        c.style.top = '270px';
        c.style.transform = `translateY(${(1 - muelle(tramo(t, 13.95 + i * 0.25, 15.05 + i * 0.25))) * 900 - tramo(t, 14, 18.4) * (i % 2 ? 60 : 25)}px)`;
        return dibujar(c, toma(c.dataset.toma, t - 13.6));
      }));
    }
    if (t >= 17.6 && t < 20.4) {
      const i = Math.min(3, Math.max(0, Math.floor((t - 18) * 2)));
      const [foto, fondo, tinta] = [['ambar', '#ffb340', '#1c1002'], ['verde', '#a9c18a', '#131c08'], ['azul', '#173fb4', '#fff'], ['rojo', '#a50f27', '#fff']][i];
      $('#e5').style.background = fondo;
      $('#e5').style.color = tinta;
      lineas('#e5', t, 18.18);
      await dibujar($('#e5 .movil'), `../../hola/img/mp3-${foto}.webp`, true);
      const g = t >= 18.5 ? Math.exp(-((t * 2) % 1) * 5) : 0;
      $('#e5 .movil').style.transform = `translateY(${(1 - muelle(tramo(t, 18.12, 19.1))) * 1250}px) rotate(${5 - tramo(t, 18, 20.4) * 4}deg) scale(${1 + g * 0.035})`;
    }
    if (t >= 19.6 && t < 22) {
      lineas('#e6', t, 20.18);
      await dibujar($('#e6 .movil'), '../../hola/img/amigos-es.webp', true);
      $('#e6 .movil').style.transform = `translateY(${(1 - muelle(tramo(t, 20.12, 21.1))) * 1250}px) rotate(${-5 + tramo(t, 20, 22) * 3}deg)`;
    }
    [['#e7', 22], ['#e8', 23], ['#e9', 24]].forEach(([s, a]) => {
      if (t < a || t >= a + 1.4) return;
      const x = t - a;
      $(`${s} h2`).style.transform = `scale(${1 + 0.16 * Math.exp(-x * 11) + x * 0.03})`;
    });
    $('#e9 p').style.opacity = tramo(t, 24.15, 24.35);
  };
})();
