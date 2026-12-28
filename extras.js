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

  return { banner, ladrillos };
};
