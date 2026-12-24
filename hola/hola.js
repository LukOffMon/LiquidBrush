// Liquid · página de bienvenida. La demo suena sin descargar nada: la música se toca aquí mismo con
// Web Audio y la letra (escrita para Liquid) se ilumina palabra por palabra, como en la app.
(() => {
  'use strict';
  const demo = document.querySelector('.demo');
  const datos = document.getElementById('letra-datos');
  if (!demo || !datos) return;
  const versos = JSON.parse(datos.textContent);
  const letra = demo.querySelector('.letra');
  const boton = demo.querySelector('.demo-play');
  const raiz = document.documentElement;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const BPM = 96;
  const PULSO = 60 / BPM; // un tiempo
  const COMPAS = PULSO * 4;
  const INTRO = COMPAS; // un compás antes de cantar
  const ACORDES = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]]; // Am7 Fmaj7 Cmaj7 G
  const FRASES = [[69, 72, 74, 76, 74, 72], [72, 69, 67, 69, 72, 69], [76, 74, 72, 74, 76, 79], [74, 72, 69, 67, 69, 69]];
  const COMPASES = 1 + versos.length * 2 + 1;
  const DURA = COMPASES * COMPAS;

  // Tiempos de cada palabra: repartidas en 6 de los 8 tiempos de su verso, según cuántas sílabas tienen
  const silabas = (p) => Math.max(1, (p.match(/[aeiouyáéíóúâêôãõàü]+/gi) || []).length);
  const tiempos = versos.map((v, i) => {
    const palabras = v.split(/\s+/).filter(Boolean);
    const total = palabras.reduce((s, p) => s + silabas(p), 0);
    const inicio = INTRO + i * 2 * COMPAS;
    let t = inicio;
    return palabras.map((p, j) => {
      const d = (silabas(p) / total) * PULSO * 6;
      const w = { p, t, d, nota: FRASES[i % FRASES.length][j % 6] };
      t += d;
      return w;
    });
  });

  // Pintar la letra
  letra.textContent = '';
  const nodos = tiempos.map((ws) => {
    const div = document.createElement('div');
    div.className = 'verso';
    const spans = ws.map((w, j) => {
      const s = document.createElement('span');
      s.className = 'palabra';
      const txt = w.p + (j < ws.length - 1 ? ' ' : '');
      s.textContent = txt;
      s.dataset.t = txt;
      div.append(s);
      return s;
    });
    letra.append(div);
    return { div, spans };
  });

  let ctx = null;
  let t0 = 0;
  let raf = 0;
  let fin = 0;
  let golpes = [];

  const hz = (m) => 440 * 2 ** ((m - 69) / 12);

  function tocar(c, salida, t) {
    const ruido = c.createBuffer(1, c.sampleRate * 0.2, c.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const nota = (tipo, f, ini, dur, vol, filtro = 0) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = tipo;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, ini);
      g.gain.linearRampToValueAtTime(vol, ini + Math.min(0.04, dur / 4));
      g.gain.setTargetAtTime(0, ini + dur * 0.7, dur * 0.25);
      let n = o;
      if (filtro) {
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = filtro;
        o.connect(lp);
        n = lp;
      }
      n.connect(g).connect(salida);
      o.start(ini);
      o.stop(ini + dur + 0.6);
    };

    for (let b = 0; b < COMPASES; b++) {
      const ini = t + b * COMPAS;
      const ac = ACORDES[b % 4];
      const ultimo = b === COMPASES - 1;
      // Colchón
      ac.forEach((m) => { nota('sawtooth', hz(m) * 0.998, ini, COMPAS, 0.035, 900); nota('sawtooth', hz(m) * 1.003, ini, COMPAS, 0.03, 1100); });
      if (ultimo) continue;
      // Bajo
      [0, 1.5, 2, 3].forEach((p, k) => nota('triangle', hz(ac[0] - 24), ini + p * PULSO, k === 1 ? PULSO * 0.45 : PULSO * 0.9, 0.22));
      // Bombo y platillo (sin batería en la intro, entra con la voz)
      if (b === 0) continue;
      for (let p = 0; p < 4; p++) {
        const tg = ini + p * PULSO;
        if (p % 2 === 0) {
          const o = c.createOscillator();
          const g = c.createGain();
          o.frequency.setValueAtTime(130, tg);
          o.frequency.exponentialRampToValueAtTime(42, tg + 0.18);
          g.gain.setValueAtTime(0.55, tg);
          g.gain.exponentialRampToValueAtTime(0.001, tg + 0.3);
          o.connect(g).connect(salida);
          o.start(tg);
          o.stop(tg + 0.32);
          golpes.push(tg - t);
        }
        const hs = c.createBufferSource();
        hs.buffer = ruido;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 7000;
        const hg = c.createGain();
        const th = tg + PULSO / 2;
        hg.gain.setValueAtTime(0.06, th);
        hg.gain.exponentialRampToValueAtTime(0.001, th + 0.06);
        hs.connect(hp).connect(hg).connect(salida);
        hs.start(th);
        hs.stop(th + 0.08);
      }
    }
    // La melodía: una nota por palabra
    tiempos.flat().forEach((w) => {
      nota('square', hz(w.nota), t + w.t, Math.max(0.12, w.d * 0.92), 0.045, 2400);
      nota('sine', hz(w.nota + 12), t + w.t, Math.max(0.12, w.d * 0.92), 0.03);
    });
  }

  function cuadro() {
    const t = ctx.currentTime - t0;
    raiz.style.setProperty('--avance', Math.min(1, t / DURA).toFixed(4));
    demo.style.setProperty('--avance', Math.min(1, t / DURA).toFixed(4));
    if (!quieto) {
      const g = golpes.reduce((m, x) => (t >= x && t - x < m ? t - x : m), 9);
      raiz.style.setProperty('--pulse', Math.max(0, 1 - g * 3).toFixed(3));
    }
    tiempos.forEach((ws, i) => {
      const { div, spans } = nodos[i];
      const desde = ws[0].t;
      const hasta = ws[ws.length - 1].t + ws[ws.length - 1].d;
      div.classList.toggle('ahora', t >= desde - 0.3 && t < hasta + COMPAS * 0.5);
      div.classList.toggle('ya', t >= hasta + COMPAS * 0.5);
      ws.forEach((w, j) => {
        const p = Math.min(1, Math.max(0, (t - w.t) / w.d));
        spans[j].style.setProperty('--p', p.toFixed(3));
        spans[j].classList.toggle('hecha', p >= 1);
      });
    });
    if (t >= DURA) return parar(true);
    raf = requestAnimationFrame(cuadro);
  }

  function limpiar() {
    nodos.forEach(({ div, spans }) => { div.classList.remove('ahora', 'ya'); spans.forEach((s) => { s.classList.remove('hecha'); s.style.removeProperty('--p'); }); });
    demo.style.setProperty('--avance', 0);
    raiz.style.setProperty('--pulse', 0);
  }

  function parar(terminado) {
    cancelAnimationFrame(raf);
    clearTimeout(fin);
    if (ctx) ctx.close().catch(() => {});
    ctx = null;
    delete demo.dataset.sonando;
    boton.setAttribute('aria-label', boton.dataset.play);
    raiz.style.setProperty('--pulse', 0);
    if (terminado) setTimeout(limpiar, 1200);
  }

  function empezar() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    limpiar();
    ctx = new AC();
    golpes = [];
    const comp = ctx.createDynamicsCompressor();
    const maestro = ctx.createGain();
    maestro.gain.value = 0.8;
    comp.connect(maestro).connect(ctx.destination);
    t0 = ctx.currentTime + 0.08;
    tocar(ctx, comp, t0);
    demo.dataset.sonando = '';
    boton.setAttribute('aria-label', boton.dataset.pausa);
    raf = requestAnimationFrame(cuadro);
  }

  boton.dataset.play = boton.getAttribute('aria-label');
  boton.addEventListener('click', () => (ctx ? parar(false) : empezar()));
  document.addEventListener('visibilitychange', () => { if (document.hidden && ctx) parar(false); });
})();

// El metal de la portada: se forma al entrar, sigue al cursor (o al dedo) y late con la demo
(() => {
  'use strict';
  const caja = document.querySelector('.metal');
  const lienzo = caja?.querySelector('canvas');
  if (!lienzo) return;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const raiz = document.documentElement;
  const sinMetal = () => { lienzo.hidden = true; caja.querySelector('img').hidden = false; };
  if (!window.Metal) { sinMetal(); return; }

  window.Metal.crear(lienzo, caja.dataset.campo).then((metal) => {
    let ancho = 1;
    let alto = 1;
    let cuadro = 0;
    let visible = true;
    let inicio = 0;
    let finura = 1; // baja si el equipo no llega
    let previo = 0;
    let lentos = 0;
    const meta = [0, 0, 0];
    const cursor = [0, 0, 0];
    // La palabra mide 3,1; en pantallas anchas se deja aire a los lados
    const vista = () => (ancho > 900 ? 3.75 : 3.3);
    const centro = () => {
      const pie = caja.parentElement.querySelector('.heroe-pie').offsetHeight;
      const libre = alto - pie;
      return ((alto / 2 - (libre * 0.54 + 10)) / ancho) * vista();
    };
    const medir = () => {
      ancho = caja.clientWidth;
      alto = caja.clientHeight;
      const d = Math.min(devicePixelRatio || 1, ancho > 900 ? 1.5 : 2) * finura;
      lienzo.width = Math.round(ancho * d);
      lienzo.height = Math.round(alto * d);
    };
    const pintar = (ms) => {
      cuadro = 0;
      inicio ||= ms;
      // Por debajo de unos 28 cuadros por segundo de forma seguida: menos resolución y, si ni así, la imagen fija
      const salto = ms - previo;
      previo = ms;
      if (salto < 1500) lentos = Math.max(0, lentos + (salto > 36 ? Math.min(8, salto / 36) : -1));
      if (lentos > 40) {
        lentos = 0;
        if (finura < 0.6) { sinMetal(); return; }
        finura *= 0.7;
        medir();
      }
      const s = (ms - inicio) / 1000;
      const forma = quieto ? 1 : 1 - (1 - Math.min(1, s / 1.8)) ** 3;
      for (let i = 0; i < 3; i++) cursor[i] += (meta[i] - cursor[i]) * 0.09;
      const golpe = parseFloat(raiz.style.getPropertyValue('--pulse')) || 0;
      metal.pintar({ t: quieto ? 4 : s + 2, golpe, letras: forma, derretir: (1 - forma) * 1.6, cursor, centro: [0, centro()], ancho: vista() });
      if (!quieto && visible && !document.hidden) cuadro = requestAnimationFrame(pintar);
    };
    const seguir = () => { if (!cuadro) cuadro = requestAnimationFrame(pintar); };
    medir();
    new ResizeObserver(() => { medir(); seguir(); }).observe(caja);
    new IntersectionObserver(([x]) => { visible = x.isIntersecting; if (visible) seguir(); }).observe(caja);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) seguir(); });
    lienzo.addEventListener('webglcontextlost', sinMetal);
    const heroe = caja.parentElement;
    const mover = (e) => {
      const r = caja.getBoundingClientRect();
      meta[0] = ((e.clientX - r.left) / ancho - 0.5) * vista();
      meta[1] = ((alto / 2 - (e.clientY - r.top)) / ancho) * vista() - centro();
      if (cursor[2] < 0.02) { cursor[0] = meta[0]; cursor[1] = meta[1]; }
      meta[2] = 1;
    };
    if (!quieto) {
      heroe.addEventListener('pointermove', mover, { passive: true });
      heroe.addEventListener('pointerdown', mover, { passive: true });
      ['pointerleave', 'pointerup', 'pointercancel'].forEach((n) => heroe.addEventListener(n, (e) => { if (n === 'pointerleave' || e.pointerType !== 'mouse') meta[2] = 0; }));
    }
  }).catch(sinMetal);
})();

// Selectores con foto: estilos de la letra y colores del modo MP3 (un grupo de opciones, también con flechas)
document.querySelectorAll('[data-galeria]').forEach((galeria) => {
  'use strict';
  const foto = galeria.querySelector('.telefono img');
  const botones = [...galeria.querySelectorAll('[role="radio"]')];
  const elegir = (b, foco) => {
    botones.forEach((x) => { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
    if (foco) b.focus();
    if (b.dataset.color) galeria.closest('section').dataset.color = b.dataset.color;
    const nueva = new Image();
    nueva.src = b.dataset.foto;
    const poner = () => {
      if (b.getAttribute('aria-checked') !== 'true') return;
      foto.src = nueva.src;
      foto.alt = b.dataset.alt;
      foto.classList.remove('cambia');
      void foto.offsetWidth; // reinicia la animación
      foto.classList.add('cambia');
    };
    nueva.decode().then(poner, poner);
  };
  botones.forEach((b, i) => {
    b.tabIndex = i ? -1 : 0;
    b.addEventListener('click', () => elegir(b));
    b.addEventListener('keydown', (e) => {
      const paso = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!paso) return;
      e.preventDefault();
      elegir(botones[(i + paso + botones.length) % botones.length], true);
    });
  });
});
