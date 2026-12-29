/* =========================================================
   Liquid · extras (v128)
   Lo que casi nunca hace falta al abrir la app, para que pese menos: el editor del banner del perfil y el juego del
   modo MP3. Lo carga app.js la primera vez que se usa (cargarExtras). Nada de aquí habla con la red: la foto se
   recorta y se comprime en el propio dispositivo, y es la app quien la sube.
   ========================================================= */
window.LiquidExtras = (app) => {
  'use strict';
  const { makeEl, makeButton, svgIcon, showToast, haptic, storage } = app;

  const limitar = (n, min, max) => Math.min(max, Math.max(min, n));

  /* ---------- Banner: una foto ---------- */
  const ANCHO = 1000;
  const ALTO = 420;

  const aBlob = (lienzo, tipo, calidad) => new Promise((resolve) => { lienzo.toBlob(resolve, tipo, calidad); });

  // El trozo del original que se ve: todo el ancho posible y, de alto, el que se elija con la barra (0 arriba, 1 abajo)
  function recorte(w, h, y) {
    const escala = Math.max(ANCHO / w, ALTO / h);
    const ancho = ANCHO / escala;
    const alto = ALTO / escala;
    return [(w - ancho) / 2, (h - alto) * y, ancho, alto];
  }
  function dibujar(ctx, origen, w, h, y) {
    ctx.drawImage(origen, ...recorte(w, h, y), 0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  function banner({ actual, subir, quitar, errorTexto }) {
    let origen = null;   // { el, w, h, url }
    let y = 0.5;
    let ocupado = false;
    const d = makeEl('dialog', 'sheet banner-sheet');
    d.setAttribute('aria-labelledby', 'bannerTitulo');
    const cuerpo = makeEl('div', 'sheet-body');
    const titulo = makeEl('h2', 'sheet-title', 'Tu banner');
    titulo.id = 'bannerTitulo';
    const vista = makeEl('div', 'banner-vista');
    const elegir = makeEl('label', 'banner-elegir');
    const archivo = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    archivo.setAttribute('aria-label', 'Elegir una foto para tu banner');
    elegir.append(svgIcon('upload'), makeEl('b', '', 'Elegir foto'), archivo);
    vista.append(elegir);
    const mandos = makeEl('div', 'banner-mandos');
    mandos.dataset.noArrastrar = '';
    mandos.hidden = true;
    const altura = makeEl('label', 'banner-mando');
    const barra = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '100', value: '50' });
    barra.addEventListener('input', () => { y = Number(barra.value) / 100; colocar(); });
    altura.append(makeEl('span', '', 'Encuadre'), barra);
    mandos.append(altura);
    const estado = makeEl('p', 'banner-estado');
    estado.setAttribute('role', 'status');
    const pie = makeEl('div', 'sheet-actions');
    const cerrar = makeButton('btn btn-ghost', 'cerrar', 'Cancelar', '', 'Cancelar');
    const fuera = makeButton('btn', 'quitar', 'Quitar tu banner', '', 'Quitar');
    fuera.hidden = !actual;
    const guardar = makeButton('btn btn-primary', 'guardar', 'Guardar el banner', '', 'Guardar');
    guardar.disabled = true;
    pie.append(cerrar, fuera, guardar);
    cuerpo.append(titulo, vista, mandos, estado, pie);
    d.append(cuerpo);

    const colocar = () => { if (origen) origen.el.style.objectPosition = `50% ${y * 100}%`; };
    const soltar = () => { if (origen) { URL.revokeObjectURL(origen.url); origen.el.remove(); origen = null; } };

    async function cargar(f) {
      soltar();
      estado.textContent = '';
      guardar.disabled = true;
      const url = URL.createObjectURL(f);
      const el = Object.assign(document.createElement('img'), { className: 'banner-previa', alt: '' });
      try {
        if (/^video\//.test(f.type)) throw new Error('video');
        await new Promise((resolve, reject) => { el.onload = resolve; el.onerror = () => reject(new Error('foto')); el.src = url; });
        origen = { el, w: el.naturalWidth, h: el.naturalHeight, url };
        if (!origen.w || !origen.h) throw new Error('vacío');
      } catch (error) {
        URL.revokeObjectURL(url);
        origen = null;
        vista.classList.remove('is-lista');
        mandos.hidden = true;
        estado.textContent = error.message === 'video' ? 'El banner es solo con foto. Elige una imagen.' : 'No se pudo abrir esa imagen. Prueba con otra.';
        return;
      }
      y = 0.5;
      barra.value = '50';
      vista.prepend(el);
      vista.classList.add('is-lista');
      colocar();
      mandos.hidden = origen.w / origen.h >= ANCHO / ALTO;
      guardar.disabled = false;
    }

    function preparar() {
      const lienzo = document.createElement('canvas');
      lienzo.width = ANCHO;
      lienzo.height = ALTO;
      dibujar(lienzo.getContext('2d', { alpha: false }), origen.el, origen.w, origen.h, y);
      return aBlob(lienzo, 'image/jpeg', 0.84);
    }

    const bloquear = (si) => {
      ocupado = si;
      d.classList.toggle('is-ocupado', si);
      [guardar, cerrar, fuera, archivo, barra].forEach((x) => { x.disabled = si; });
    };
    archivo.addEventListener('change', () => { if (archivo.files[0]) cargar(archivo.files[0]); archivo.value = ''; });
    cerrar.addEventListener('click', () => d.close());
    fuera.addEventListener('click', async () => {
      bloquear(true);
      try { await quitar(); d.close(); showToast('Banner quitado.'); } catch (error) { estado.textContent = errorTexto(error); bloquear(false); }
    });
    guardar.addEventListener('click', async () => {
      bloquear(true);
      try {
        estado.textContent = 'Subiendo…';
        await subir(await preparar());
        haptic(12);
        ocupado = false;
        d.close();
        showToast('Tu banner ya está en tu perfil.');
      } catch (error) {
        estado.textContent = errorTexto(error);
        bloquear(false);
      }
    });
    d.addEventListener('cancel', (event) => { if (ocupado) event.preventDefault(); });
    d.addEventListener('click', (event) => { if (event.target === d && !ocupado) d.close(); });
    d.addEventListener('close', () => { soltar(); d.remove(); });
    document.body.append(d);
    d.showModal();
  }

  /* ---------- Ladrillos: el juego del modo MP3 ----------
     Se juega girando la rueda, con el dedo sobre la pantalla o con las flechas. La música no se corta. */
  const RECORD = 'liquidbrush:ladrillos';
  function ladrillos({ sitio, clic, nombre, alSalir }) {
    const lienzo = makeEl('canvas', 'mp3-juego');
    lienzo.tabIndex = 0;
    lienzo.dataset.noArrastrar = '';
    lienzo.setAttribute('role', 'img');
    lienzo.setAttribute('aria-label', 'Ladrillos: mueve la pala con la rueda, el dedo o las flechas. Menú para salir.');
    sitio.append(lienzo);
    const ctx = lienzo.getContext('2d');
    const W = 240;
    const H = 150;
    let record = Number(storage.get(RECORD, 0)) || 0;
    let fotograma = 0;
    let antes = 0;
    let tinta = '#fff';
    let j;

    const nivel = (n) => {
      const muros = [];
      for (let f = 0; f < 5; f++) {
        for (let c = 0; c < 10; c++) {
          // Cada nivel quita unos ladrillos distintos para que no sean todos iguales
          if (n % 4 === 1 || (n % 4 === 2 && (f + c) % 2) || (n % 4 === 3 && Math.abs(c - 4.5) > f - 0.5) || (n % 4 === 0 && c % 3)) muros.push({ x: 6 + c * 23, y: 22 + f * 9, vivo: true });
        }
      }
      return muros;
    };
    const saque = () => { j.bola = { x: j.pala, y: H - 18, vx: 0, vy: 0 }; j.espera = true; };
    const nueva = () => { j = { nivel: 1, puntos: 0, vidas: 3, pala: W / 2, ancho: 40, muros: nivel(1), fin: false }; saque(); };

    function medir() {
      const r = lienzo.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      lienzo.width = Math.max(1, Math.round(r.width * dpr));
      lienzo.height = Math.max(1, Math.round(r.height * dpr));
      tinta = getComputedStyle(lienzo).color;
      pintar();
    }

    function pintar() {
      ctx.setTransform(lienzo.width / W, 0, 0, lienzo.height / H, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = tinta;
      ctx.font = '700 9px ui-monospace, Menlo, monospace';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(String(j.puntos).padStart(4, '0'), 6, 5);
      ctx.textAlign = 'center';
      ctx.fillText(nombre().slice(0, 26), W / 2, 5);
      ctx.textAlign = 'right';
      ctx.fillText('●'.repeat(j.vidas), W - 6, 5);
      ctx.fillRect(0, 16, W, 1);
      j.muros.forEach((m) => { if (m.vivo) ctx.fillRect(m.x, m.y, 21, 7); });
      ctx.fillRect(j.pala - j.ancho / 2, H - 12, j.ancho, 4);
      ctx.fillRect(j.bola.x - 2, j.bola.y - 2, 4, 4);
      ctx.textAlign = 'center';
      if (j.fin) {
        ctx.fillText(j.puntos && j.puntos >= record ? '¡RÉCORD!' : 'FIN', W / 2, 78);
        ctx.fillText(`${j.puntos} · MÁX ${record}`, W / 2, 90);
        ctx.fillText('CENTRO: OTRA', W / 2, 104);
      } else if (j.espera) ctx.fillText(`NIVEL ${j.nivel} · CENTRO: SACAR`, W / 2, 90);
    }

    function paso(dt) {
      const b = j.bola;
      if (j.espera || j.fin) { b.x = j.pala; return; }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < 3 || b.x > W - 3) { b.vx = Math.abs(b.vx) * (b.x < 3 ? 1 : -1); b.x = limitar(b.x, 3, W - 3); }
      if (b.y < 20) { b.vy = Math.abs(b.vy); b.y = 20; }
      if (b.vy > 0 && b.y > H - 14 && b.y < H - 6 && Math.abs(b.x - j.pala) < j.ancho / 2 + 3) {
        // Donde le da a la pala decide hacia dónde sale
        const rapidez = Math.hypot(b.vx, b.vy);
        const a = limitar((b.x - j.pala) / (j.ancho / 2), -1, 1) * 1.05;
        b.vx = Math.sin(a) * rapidez;
        b.vy = -Math.cos(a) * rapidez;
        b.y = H - 14;
        clic();
      }
      const m = j.muros.find((x) => x.vivo && b.x > x.x - 2 && b.x < x.x + 23 && b.y > x.y - 2 && b.y < x.y + 9);
      if (m) {
        m.vivo = false;
        j.puntos += 10 * j.nivel;
        const deLado = b.x - b.vx * dt < m.x - 2 || b.x - b.vx * dt > m.x + 23;
        if (deLado) b.vx = -b.vx; else b.vy = -b.vy;
        clic();
        if (!j.muros.some((x) => x.vivo)) { j.nivel++; j.ancho = Math.max(24, j.ancho - 3); j.muros = nivel(j.nivel); saque(); }
      }
      if (b.y > H + 4) {
        j.vidas--;
        if (j.vidas > 0) { saque(); return; }
        j.fin = true;
        if (j.puntos > record) { record = j.puntos; storage.set(RECORD, record); }
      }
    }

    function vuelta(t) {
      fotograma = requestAnimationFrame(vuelta);
      if (!lienzo.offsetWidth) { cerrar(); return; }
      const dt = Math.min(0.05, (t - antes) / 1000 || 0);
      antes = t;
      // En pasos cortos: a mucha velocidad la bola no atraviesa un ladrillo
      for (let i = 0; i < 3; i++) paso(dt / 3);
      pintar();
    }
    const mover = (x) => { j.pala = limitar(x, j.ancho / 2 + 1, W - j.ancho / 2 - 1); };
    function centro() {
      if (j.fin) { nueva(); return; }
      if (!j.espera) return;
      const rapidez = 95 + j.nivel * 12;
      const a = (Math.random() - 0.5) * 0.9;
      Object.assign(j.bola, { vx: Math.sin(a) * rapidez, vy: -Math.cos(a) * rapidez });
      j.espera = false;
    }
    function cerrar() {
      if (!fotograma) return;
      cancelAnimationFrame(fotograma);
      fotograma = 0;
      vigila?.disconnect();
      lienzo.remove();
      alSalir();
    }
    const alDedo = (e) => { const r = lienzo.getBoundingClientRect(); mover(((e.clientX - r.left) / r.width) * W); };
    let tocado = null;
    lienzo.addEventListener('pointerdown', (e) => { tocado = e.clientX; try { lienzo.setPointerCapture(e.pointerId); } catch { /* sin captura */ } });
    lienzo.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || tocado !== null) alDedo(e); });
    lienzo.addEventListener('pointerup', (e) => { if (tocado !== null && Math.abs(e.clientX - tocado) < 8) centro(); tocado = null; });
    ['touchstart', 'touchmove', 'touchend', 'dblclick'].forEach((tipo) => lienzo.addEventListener(tipo, (e) => e.stopPropagation(), { passive: true }));
    lienzo.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') mover(j.pala - 14);
      else if (e.key === 'ArrowRight') mover(j.pala + 14);
      else if (e.key === 'Enter' || e.key === ' ') centro();
      else if (e.key === 'Escape' || e.key === 'Backspace') cerrar();
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    const vigila = 'ResizeObserver' in window ? new ResizeObserver(medir) : null;
    nueva();
    medir();
    vigila?.observe(lienzo);
    lienzo.focus({ preventScroll: true });
    fotograma = requestAnimationFrame(vuelta);
    return { girar: (d) => mover(j.pala + d * 34), centro, cerrar, estado: () => ({ puntos: j.puntos, vidas: j.vidas, espera: j.espera, pala: j.pala }) };
  }

  /* ---------- Camino: de una canción a otra (v138) ----------
     Dos canciones y, entre ellas, una ruta que cambia de estilo poco a poco. Cada estilo de Liquid es una estación;
     dos estaciones están cerca si sus canciones comparten géneros. Se busca la ruta con los pasos más suaves
     (Dijkstra; un salto sin géneros en común cuesta más que varios pasos cortos) y en cada parada se elige la canción
     que mejor une la anterior con lo que viene. */
  const parecido = (a, b) => {
    let punto = 0;
    let na = 0;
    let nb = 0;
    a.forEach((v, k) => { na += v * v; punto += v * (b.get(k) || 0); });
    b.forEach((v) => { nb += v * v; });
    return na && nb ? punto / Math.sqrt(na * nb) : 0;
  };
  const vector = (lista) => {
    const v = new Map();
    lista.forEach((t) => t.generos.forEach((g) => v.set(g, (v.get(g) || 0) + 1 / t.generos.length)));
    return v;
  };

  function estaciones(canciones) {
    const mapa = new Map();
    canciones.forEach((t) => {
      if (!t.genre || !t.generos.length) return;
      if (!mapa.has(t.genre)) mapa.set(t.genre, { nombre: t.genre, canciones: [] });
      mapa.get(t.genre).canciones.push(t);
    });
    mapa.forEach((e) => { e.v = vector(e.canciones); });
    return mapa;
  }

  // La estación de una canción: su estilo o, si no lo tiene (tus archivos, por ejemplo), el que más se le parece
  function estacionDe(track, mapa) {
    if (mapa.has(track.genre)) return track.genre;
    const v = vector([track]);
    let mejor = null;
    let nota = 0;
    mapa.forEach((e) => { const p = parecido(v, e.v); if (p > nota) { nota = p; mejor = e.nombre; } });
    return mejor;
  }

  function rutaDeEstilos(mapa, desde, hasta) {
    const coste = new Map([[desde, 0]]);
    const previo = new Map();
    const pendientes = new Set(mapa.keys());
    while (pendientes.size) {
      let u = null;
      pendientes.forEach((k) => { if (coste.has(k) && (u === null || coste.get(k) < coste.get(u))) u = k; });
      if (u === null || u === hasta) break;
      pendientes.delete(u);
      pendientes.forEach((k) => {
        // Sin nada en común ≈ 9; con un poco ≈ 4; casi iguales ≈ 0
        const paso = coste.get(u) + 1 / (parecido(mapa.get(u).v, mapa.get(k).v) + 0.1) - 0.86;
        if (paso < (coste.get(k) ?? Infinity)) { coste.set(k, paso); previo.set(k, u); }
      });
    }
    const ruta = [hasta];
    while (ruta[0] !== desde && previo.has(ruta[0])) ruta.unshift(previo.get(ruta[0]));
    return ruta;
  }

  function crearCamino(a, b, n) {
    const mapa = estaciones(app.canciones());
    const desde = estacionDe(a, mapa);
    const hasta = estacionDe(b, mapa);
    if (!desde || !hasta) return null;
    let ruta = rutaDeEstilos(mapa, desde, hasta);
    // Más estaciones que huecos: unas cuantas repartidas, siempre con la salida y la llegada
    if (ruta.length > n - 1) ruta = Array.from({ length: n - 1 }, (_, i) => ruta[Math.round((i * (ruta.length - 1)) / (n - 2))]);
    const usadas = new Set([a.songKey, b.songKey]);
    const artistas = new Map();
    const contar = (t) => app.artistas(t).forEach((k) => artistas.set(k, (artistas.get(k) || 0) + 1));
    [a, b].forEach(contar);
    const meta = vector([b]);
    const pasos = [a];
    const parada = [desde];
    for (let i = 1; i < n - 1; i++) {
      const avance = i / (n - 1);
      const donde = Math.min(ruta.length - 1, Math.floor(avance * ruta.length));
      const sigue = mapa.get(ruta[Math.min(ruta.length - 1, donde + 1)]).v;
      const antes = vector([pasos[pasos.length - 1]]);
      let mejor = null;
      let nota = -Infinity;
      mapa.get(ruta[donde]).canciones.forEach((c) => {
        if (usadas.has(c.songKey) || !app.sePuede(c)) return;
        const v = vector([c]);
        const p = parecido(v, antes) + parecido(v, sigue) * 0.8 + parecido(v, meta) * avance
          + app.gusto(c) * 0.25 + app.descanso(c) * 0.3 + Math.random() * 0.35
          - app.artistas(c).reduce((s, k) => s + (artistas.get(k) || 0), 0) * 1.5;
        if (p > nota) { nota = p; mejor = c; }
      });
      if (!mejor) continue;
      usadas.add(mejor.songKey);
      contar(mejor);
      pasos.push(mejor);
      parada.push(ruta[donde]);
    }
    return { pasos: [...pasos, b], parada: [...parada, hasta], ruta };
  }

  // Por qué va ahí: lo que comparte con la anterior
  function motivo({ pasos, parada }, i) {
    if (i === 0) return 'Sales de aquí';
    if (i === pasos.length - 1) return 'Has llegado';
    if (parada[i] === parada[i - 1]) return `Sigue en ${parada[i]}`;
    const comun = pasos[i].generos.find((g) => pasos[i - 1].generos.includes(g));
    return comun ? `Pasa a ${parada[i]} por ${comun}` : `Entra en ${parada[i]}`;
  }

  const FILA = 68;
  const viaje = { a: null, b: null, n: 12, ruta: null };

  // «sugerida»: la que suena, solo para no empezar en blanco. Con una ruta ya hecha, se vuelve a esa ruta
  function camino(desde = null, sugerida = null) {
    if (desde ? desde.id !== viaje.a?.id : !viaje.a) Object.assign(viaje, { a: desde || sugerida, b: null, ruta: null });
    let eligiendo = '';
    const d = makeEl('dialog', 'sheet camino-sheet');
    d.setAttribute('aria-labelledby', 'caminoTitulo');
    const cuerpo = makeEl('div', 'sheet-body');
    const titulo = makeEl('h2', 'sheet-title', 'Camino');
    titulo.id = 'caminoTitulo';
    const extremos = makeEl('div', 'camino-extremos');
    const buscador = makeEl('div', 'camino-buscador');
    const campo = Object.assign(document.createElement('input'), { type: 'search', placeholder: 'Busca una canción o un artista', autocomplete: 'off' });
    campo.setAttribute('aria-label', 'Busca una canción o un artista');
    const opciones = makeEl('div', 'camino-opciones');
    buscador.append(campo, opciones);
    const largo = makeEl('div', 'camino-largo');
    largo.setAttribute('role', 'group');
    largo.setAttribute('aria-label', 'Cuántas canciones');
    const mapa = makeEl('div', 'camino-mapa');
    const estado = makeEl('p', 'camino-estado');
    estado.setAttribute('role', 'status');
    const pie = makeEl('div', 'sheet-actions');
    const cerrar = makeButton('btn btn-ghost', 'cerrar', 'Cerrar', '', 'Cerrar');
    const otra = makeButton('btn', 'otra', 'Otra ruta', 'dice', 'Otra ruta');
    const guardar = makeButton('btn', 'guardar', 'Guardar', 'playlist-add', 'Guardar');
    const poner = makeButton('btn btn-primary', 'poner', 'Reproducir', 'play', 'Reproducir');
    pie.append(cerrar, otra, guardar, poner);
    cuerpo.append(titulo, makeEl('p', 'sheet-text', 'Elige dos canciones. Liquid te lleva de una a otra cambiando de estilo poco a poco.'),
      extremos, buscador, largo, mapa, estado, pie);
    d.append(cuerpo);

    // Títulos y artistas son de la música: no se traducen
    const ficha = (track) => {
      const caja = makeEl('span', 'camino-texto');
      caja.append(makeEl('b', '', app.titulo(track)), makeEl('span', '', track.knownArtist || track.artist));
      [...caja.children].forEach((x) => x.setAttribute('translate', 'no'));
      return caja;
    };

    function pintarExtremos() {
      extremos.replaceChildren(...[['a', 'Sales de'], ['b', 'Llegas a']].map(([cual, rotulo]) => {
        const track = viaje[cual];
        const boton = makeEl('button', `camino-extremo${eligiendo === cual ? ' is-active' : ''}`);
        boton.type = 'button';
        boton.dataset.cual = cual;
        boton.setAttribute('aria-expanded', String(eligiendo === cual));
        const lado = makeEl('span', 'camino-lado');
        lado.append(makeEl('small', '', rotulo), track ? ficha(track) : makeEl('b', '', 'Elige una canción'));
        const hueco = makeEl('span', 'camino-hueco');
        hueco.append(svgIcon('plus'));
        boton.append(track ? app.portada(track, 48) : hueco, lado);
        return boton;
      }));
    }

    // Sin escribir nada: canciones que te gustan, cada una de un estilo y ninguna del de salida
    function sugeridas() {
      const vistos = new Set([viaje.a?.genre, viaje.b?.genre]);
      return app.canciones().filter((t) => t.genre && t.generos.length && app.sePuede(t))
        .map((t) => [t, app.gusto(t) + Math.random() * 0.6]).sort((x, y) => y[1] - x[1])
        .filter(([t]) => !vistos.has(t.genre) && vistos.add(t.genre)).map(([t]) => t);
    }

    function pintarOpciones() {
      const q = campo.value.trim();
      const otraPunta = viaje[eligiendo === 'a' ? 'b' : 'a'];
      const lista = (q ? app.buscar(q).filter((t) => t.generos.length && app.sePuede(t)) : sugeridas())
        .filter((t) => t.songKey !== otraPunta?.songKey).slice(0, 6);
      opciones.replaceChildren(...lista.map((t) => {
        const fila = makeEl('button', 'camino-opcion');
        fila.type = 'button';
        fila.append(app.portada(t, 40), ficha(t));
        fila.addEventListener('click', () => {
          viaje[eligiendo] = t;
          haptic(8);
          elegir(!viaje.a ? 'a' : !viaje.b ? 'b' : '');
          trazar();
        });
        return fila;
      }));
      if (!lista.length) opciones.append(makeEl('p', 'sheet-note', 'No hay canciones con ese nombre en Liquid.'));
    }

    function elegir(cual) {
      eligiendo = cual;
      buscador.hidden = !cual;
      campo.value = '';
      pintarExtremos();
      if (!cual) { extremos.lastElementChild.focus({ preventScroll: true }); return; }
      pintarOpciones();
      // En el teléfono el teclado taparía las sugerencias: ahí se abre al tocar el campo
      if (matchMedia('(hover: hover)').matches) campo.focus();
      else extremos.querySelector(`[data-cual="${cual}"]`).focus({ preventScroll: true });
    }

    function pintarMapa() {
      const c = eligiendo ? null : viaje.ruta;
      [otra, guardar, poner, largo, mapa].forEach((x) => { x.hidden = !c; });
      if (!c) { mapa.replaceChildren(); return; }
      largo.replaceChildren(...[8, 12, 20].map((n) => {
        const chip = makeEl('button', `chip${viaje.n === n ? ' is-active' : ''}`, `${n} canciones`);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(viaje.n === n));
        chip.addEventListener('click', () => { viaje.n = n; trazar(); largo.querySelector('.is-active')?.focus({ preventScroll: true }); });
        return chip;
      }));
      const x = (i) => 40 + Math.sin(i * 0.95) * 16;
      const y = (i) => i * FILA + FILA / 2;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'camino-linea');
      svg.setAttribute('width', '80');
      svg.setAttribute('height', String(c.pasos.length * FILA));
      svg.setAttribute('aria-hidden', 'true');
      const trazo = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      trazo.setAttribute('d', c.pasos.map((_, i) => (i ? `C ${x(i - 1)} ${y(i) - FILA / 2} ${x(i)} ${y(i) - FILA / 2} ${x(i)} ${y(i)}` : `M ${x(0)} ${y(0)}`)).join(' '));
      trazo.setAttribute('pathLength', '1');
      svg.append(trazo);
      const lista = makeEl('ol', 'camino-pasos');
      c.pasos.forEach((t, i) => {
        const li = makeEl('li', `camino-paso${t.id === app.suena()?.id ? ' is-current' : ''}`);
        li.style.setProperty('--x', `${x(i) - 22}px`);
        li.style.setProperty('--i', i);
        const boton = makeEl('button', 'camino-ir');
        boton.type = 'button';
        const lado = ficha(t);
        const extremo = !i || i === c.pasos.length - 1;
        lado.append(makeEl('small', extremo || c.parada[i] !== c.parada[i - 1] ? 'es-cambio' : '', motivo(c, i)));
        boton.append(app.portada(t, 44), lado);
        boton.addEventListener('click', () => reproducir(t));
        li.append(boton);
        lista.append(li);
      });
      mapa.replaceChildren(svg, lista);
      estado.textContent = `${c.pasos.length} canciones · ${app.duracion(c.pasos)}`;
    }

    function trazar() {
      viaje.ruta = viaje.a && viaje.b ? crearCamino(viaje.a, viaje.b, viaje.n) : null;
      estado.textContent = viaje.a && viaje.b && !viaje.ruta ? 'Liquid no sabe el estilo de una de las dos. Prueba con otra canción.' : '';
      pintarMapa();
    }
    const nombre = () => `${app.titulo(viaje.a)} → ${app.titulo(viaje.b)}`;
    function reproducir(primera) {
      haptic(12);
      d.close();
      app.poner(viaje.ruta.pasos, primera, `Camino · ${nombre()}`);
    }

    extremos.addEventListener('click', (event) => {
      const cual = event.target.closest('[data-cual]')?.dataset.cual;
      if (!cual) return;
      elegir(eligiendo === cual && viaje.ruta ? '' : cual);
      estado.textContent = '';
      pintarMapa();
    });
    let espera = 0;
    campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(pintarOpciones, 140); });
    otra.addEventListener('click', () => { haptic(8); trazar(); });
    guardar.addEventListener('click', () => { d.close(); app.guardar(`Camino: ${nombre()}`, viaje.ruta.pasos); });
    poner.addEventListener('click', () => reproducir(viaje.ruta.pasos[0]));
    cerrar.addEventListener('click', () => d.close());
    d.addEventListener('click', (event) => { if (event.target === d) d.close(); });
    d.addEventListener('close', () => { clearTimeout(espera); d.remove(); });
    document.body.append(d);
    app.vigilar(d);
    d.showModal();
    elegir(!viaje.a ? 'a' : !viaje.b ? 'b' : '');
    pintarMapa();
  }

  return { banner, ladrillos, camino, crearCamino };
};
