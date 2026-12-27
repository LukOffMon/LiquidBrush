/* Liquid en la tele (v128). La tele pone el sonido y el teléfono es el mando: entra como invitada, con un código, en
   una sala en tiempo real (la misma pieza que el Jam, cuentas/src/sala.js) y obedece el «estado» que manda el teléfono.
   Si el teléfono se bloquea, sigue sola con la cola que ya tiene y, al volver, le cuenta por dónde va.
   Escrito para el navegador de teles de 2019 en adelante (Chromium 63): nada de ?., ??, .at(), replaceChildren… */
(function () {
  'use strict';
  const API = 'https://liquid-cuentas.liquidbulletofficial.workers.dev';
  const SERVIDORES = {
    pepper: 'pub-cb798ce2901a49a6a6363d57fbd5ee19',
    salt: 'pub-b05e243e7441423f9c4a25dfe8411da3',
    brush3: 'pub-342aee3eb054410cb02224940f684884',
    db4: 'pub-0854e4225565462db16fa787cf2ab81c',
    db5: 'pub-864cd199a5e04cb0b5faf77320b1e47b',
    db6: 'pub-5650a817f3404929a60bc899b7a1afe4'
  };
  const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const LARGO = 6;
  const $ = (id) => document.getElementById(id);
  const audio = $('audio');
  const guardar = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* modo privado */ } };
  const leer = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const CODIGO = 'liquidbrush:tele-codigo';

  /* ---------- Canciones: solo se baja la lista del servidor que haga falta ---------- */
  const listas = {};
  let catalogo = null;
  function lista(nombre) {
    if (!listas[nombre]) {
      listas[nombre] = fetch(`../musica/${nombre}.json`).then((r) => {
        if (!r.ok) throw new Error('lista');
        return r.json();
      }).then((filas) => {
        const mapa = {};
        filas.forEach((f) => { mapa[f.id] = f; });
        return mapa;
      }).catch((e) => { delete listas[nombre]; throw e; });
    }
    return listas[nombre];
  }
  function cancion(id) {
    const corte = id.indexOf(':');
    const servidor = id.slice(0, corte);
    if (!Object.prototype.hasOwnProperty.call(SERVIDORES, servidor)) return Promise.reject(new Error('fuera'));
    return lista(servidor).then((mapa) => {
      const f = mapa[id.slice(corte + 1)];
      if (!f) throw new Error('fuera');
      const ruta = f.src.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
      return { id, titulo: f.title, artista: f.artist, src: /^https:/.test(f.src) ? f.src : `https://${SERVIDORES[servidor]}.r2.dev/${ruta}` };
    });
  }
  function portada(id) {
    if (!catalogo) catalogo = fetch('../catalog.json').then((r) => r.json()).catch(() => { catalogo = null; return {}; });
    return catalogo.then((c) => {
      const archivo = (c.songCoverFiles || [])[(c.songCovers || {})[id]];
      return archivo ? `../${archivo}` : '../logo.svg';
    });
  }

  /* ---------- Sonar ---------- */
  let ahora = null;       // la canción puesta
  let cola = [];
  let pedida = '';        // la última que se pidió (si llega otra mientras se busca, manda la nueva)
  let quiereSonar = false;
  let saltar = null;
  let relevo = 0;
  let fallos = 0;
  const tiempo = (n) => { const s = Math.max(0, Math.floor(n || 0)); return `${Math.floor(s / 60)}:${`0${s % 60}`.slice(-2)}`; };
  const estado = (t) => { $('estado').textContent = t; };

  function arrancar() {
    const p = audio.play();
    if (p) p.catch((e) => { if (e.name === 'NotAllowedError') { estado('Pulsa OK en el mando para que suene.'); $('play').focus(); } });
  }
  function poner(id, segundo, sonando) {
    pedida = id;
    quiereSonar = sonando;
    clearTimeout(relevo);
    return cancion(id).then((c) => {
      if (pedida !== id) return;
      ahora = c;
      $('titulo').textContent = c.titulo;
      $('artista').textContent = c.artista;
      estado('');
      saltar = segundo > 1 ? segundo : null;
      audio.src = c.src;
      audio.load();
      if (quiereSonar) arrancar();
      portada(id).then((src) => { if (ahora === c) { $('portada').src = src; $('fondo').src = src; } });
      $('despues').textContent = '';
      if (cola[0]) cancion(cola[0]).then((s) => { if (ahora === c) $('despues').textContent = `A continuación: ${s.titulo} · ${s.artista}`; }).catch(() => { /* esa no es de Liquid */ });
    }).catch((e) => {
      if (pedida !== id) return;
      if (e.message === 'fuera') { audio.pause(); estado('Esa canción no puede sonar en la tele: aquí suena la música de Liquid.'); return; }
      estado('Sin conexión. Reintentando…');
      relevo = setTimeout(() => { poner(id, segundo, quiereSonar); }, 4000);
    });
  }
  // Sigue sola: el teléfono está bloqueado o no contestó
  function seguirSola() {
    const id = cola.shift();
    if (!id) { quiereSonar = false; pintar(); return; }
    poner(id, 0, true).then(() => decir({ tv: 'voy' }));
  }
  function atender(m) {
    cola = (m.cola || []).slice();
    if (!m.track) { quiereSonar = false; audio.pause(); return; }
    if (m.track !== pedida || !ahora) { poner(m.track, m.pos, m.sonando); return; }
    clearTimeout(relevo);
    quiereSonar = m.sonando;
    // Hasta 4 s de diferencia se dejan estar: corregirlos se oiría como un salto
    if (audio.readyState < 1) saltar = m.pos;
    else if (Math.abs(audio.currentTime - m.pos) > 4) audio.currentTime = m.pos;
    if (m.sonando && audio.paused) arrancar();
    if (!m.sonando) audio.pause();
  }
  audio.addEventListener('loadedmetadata', () => { if (saltar !== null) { audio.currentTime = saltar; saltar = null; } });
  audio.addEventListener('ended', () => {
    // El teléfono suele mandar la siguiente enseguida; si no, sigue la tele
    clearTimeout(relevo);
    relevo = setTimeout(seguirSola, 2500);
  });
  audio.addEventListener('playing', () => { fallos = 0; estado(''); });
  audio.addEventListener('waiting', () => { if (quiereSonar) estado('Cargando…'); });
  audio.addEventListener('error', () => {
    if (!ahora || !audio.getAttribute('src')) return;
    fallos += 1;
    const va = audio.currentTime || saltar || 0;
    clearTimeout(relevo);
    if (fallos <= 3) {
      estado('Se cortó. Reintentando…');
      relevo = setTimeout(() => { poner(ahora.id, va, quiereSonar); }, 1500 * fallos);
    } else {
      estado('Esta canción no se pudo reproducir en la tele.');
      fallos = 0;
      relevo = setTimeout(seguirSola, 2500);
    }
  });
  function pintar() {
    $('avance').style.width = `${audio.duration ? Math.min(100, (audio.currentTime / audio.duration) * 100) : 0}%`;
    $('va').textContent = tiempo(audio.currentTime);
    $('dura').textContent = tiempo(audio.duration);
    $('playForma').setAttribute('d', audio.paused ? 'M7 4v16l13-8z' : 'M6 4h4v16H6zM14 4h4v16h-4z');
  }
  ['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach((t) => audio.addEventListener(t, pintar));

  /* ---------- La sala ---------- */
  let ws = null;
  let codigo = '';
  let intentos = 0;
  let ultimoDicho = 0;
  let pendiente = 0;
  let latido = 0;
  // Pruebas en local: las salas pueden apuntar al Worker de wrangler dev (igual que en app.js)
  const local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? leer('liquidbrush:prueba-salas').replace(/"/g, '') : '';
  const BASE = /^ws:\/\/(127\.0\.0\.1|localhost):\d+$/.test(local) ? local : API.replace(/^http/, 'ws');

  // De la tele al teléfono solo se puede hablar por el chat de la sala: un mensaje cada segundo y medio, como mucho
  function decir(orden) {
    clearTimeout(pendiente);
    const falta = ultimoDicho + 1600 - Date.now();
    if (falta > 0) { pendiente = setTimeout(() => decir(orden), falta); return; }
    if (!ws || ws.readyState !== 1) return;
    ultimoDicho = Date.now();
    const m = orden.tv === 'voy' ? { tv: 'voy', i: ahora ? ahora.id : '', p: Math.round(audio.currentTime || 0), s: quiereSonar } : orden;
    ws.send(JSON.stringify({ t: 'chat', texto: JSON.stringify(m) }));
  }
  function conectar(c) {
    codigo = c;
    let dentro = false;
    clearInterval(latido);
    $('aviso').textContent = 'Conectando…';
    let s;
    try { s = new WebSocket(`${BASE}/salas/jam/${c}?nombre=Tele&disp=Tele`, ['liquid', 'invitado']); } catch (e) { $('aviso').textContent = 'Este navegador no puede conectarse.'; return; }
    ws = s;
    s.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'bienvenida') {
        dentro = true;
        intentos = 0;
        guardar(CODIGO, c);
        if ($('sonando').hidden) {
          $('entrar').hidden = true;
          $('sonando').hidden = false;
          $('play').focus();
        }
        estado(ahora ? '' : 'Conectada a tu teléfono');
        // Se cortó la red un momento y la música siguió: el teléfono se entera de por dónde va
        if (ahora) decir({ tv: 'voy' });
        latido = setInterval(() => { if (ws === s && s.readyState === 1) s.send('{"t":"ping"}'); }, 25000);
      } else if (m.t === 'estado') atender(m);
      else if (m.t === 'chat') {
        try { if (JSON.parse(m.texto).tv === 'donde') decir({ tv: 'voy' }); } catch (x) { /* un mensaje normal */ }
      }
    };
    s.onclose = () => {
      if (ws !== s) return;
      ws = null;
      clearInterval(latido);
      intentos += 1;
      if (!dentro && !ahora && intentos > 1) {
        guardar(CODIGO, '');
        verEntrada('Ese código no vale o ya caducó. Mira el que sale ahora en tu teléfono.');
        return;
      }
      if (ahora) estado('Reconectando con tu teléfono…');
      setTimeout(() => { if (!ws && codigo === c) conectar(c); }, 1000 * Math.min(intentos, 6));
    };
  }
  function salir() {
    const s = ws;
    ws = null;
    codigo = '';
    ahora = null;
    pedida = '';
    cola = [];
    quiereSonar = false;
    clearTimeout(relevo);
    clearTimeout(pendiente);
    clearInterval(latido);
    guardar(CODIGO, '');
    audio.pause();
    audio.removeAttribute('src');
    if (s) s.close(1000, 'adiós');
    verEntrada('');
  }

  /* ---------- Escribir el código con el mando, el puntero o un teclado ---------- */
  let escrito = '';
  function pintarHuecos() {
    const h = $('huecos');
    h.textContent = '';
    for (let i = 0; i < LARGO; i++) {
      const s = document.createElement('span');
      s.textContent = escrito[i] || '';
      if (i === escrito.length) s.className = 'es-ahora';
      h.appendChild(s);
    }
  }
  function verEntrada(texto) {
    escrito = '';
    intentos = 0;
    $('sonando').hidden = true;
    $('entrar').hidden = false;
    $('aviso').textContent = texto;
    pintarHuecos();
    $('teclas').firstChild.focus();
  }
  function letra(l) {
    if (escrito.length >= LARGO) return;
    escrito += l;
    pintarHuecos();
    if (escrito.length < LARGO) return;
    const c = escrito;
    escrito = '';
    intentos = 0;
    // Este toque deja el reproductor listo para sonar sin volver a preguntar
    const p = audio.play();
    if (p) p.catch(() => { /* aún no hay canción */ });
    conectar(c);
  }
  const borrar = () => { escrito = escrito.slice(0, -1); pintarHuecos(); };
  const tecla = (texto, hacer, clase) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = texto;
    if (clase) b.className = clase;
    b.addEventListener('click', hacer);
    $('teclas').appendChild(b);
  };
  LETRAS.split('').forEach((l) => tecla(l, () => letra(l)));
  tecla('Borrar', borrar, 'ancha');
  tecla('Empezar de nuevo', () => { escrito = ''; pintarHuecos(); }, 'ancha');

  // Los mandos obedecen al momento en la tele y se lo cuentan al teléfono, que es quien lleva la cola
  function alternar() {
    if (!ahora) return;
    quiereSonar = audio.paused;
    if (quiereSonar) arrancar(); else audio.pause();
    decir({ tv: 'voy' });
  }
  function pedir(que) {
    decir({ tv: que });
    clearTimeout(relevo);
    if (que === 'next') relevo = setTimeout(seguirSola, 3500);
  }
  $('play').addEventListener('click', alternar);
  $('sigue').addEventListener('click', () => pedir('next'));
  $('atras').addEventListener('click', () => pedir('prev'));
  $('salir').addEventListener('click', salir);

  // Flechas del mando: al botón más cercano en esa dirección
  function mover(dx, dy) {
    const botones = [].slice.call(document.querySelectorAll('main:not([hidden]) button'));
    const de = document.activeElement;
    if (botones.indexOf(de) < 0) { botones[0].focus(); return; }
    const a = de.getBoundingClientRect();
    let mejor = null;
    let distancia = Infinity;
    botones.forEach((b) => {
      if (b === de) return;
      const r = b.getBoundingClientRect();
      const x = (r.left + r.right - a.left - a.right) / 2;
      const y = (r.top + r.bottom - a.top - a.bottom) / 2;
      const alFrente = dx ? x * dx : y * dy;
      const alLado = Math.abs(dx ? y : x);
      if (alFrente < 4 || (dx && alLado > a.height / 2)) return;
      if (alFrente + alLado * 2 < distancia) { distancia = alFrente + alLado * 2; mejor = b; }
    });
    if (mejor) mejor.focus();
  }
  document.addEventListener('keydown', (e) => {
    const k = e.keyCode;
    const sonando = !$('sonando').hidden;
    if (k >= 37 && k <= 40) mover(k === 37 ? -1 : k === 39 ? 1 : 0, k === 38 ? -1 : k === 40 ? 1 : 0);
    // Teclas de música del mando (Samsung, LG y teclados)
    else if (sonando && [415, 19, 10252, 179].indexOf(k) >= 0) alternar();
    else if (sonando && k === 413) { if (!audio.paused) alternar(); }
    else if (sonando && [417, 10233, 176].indexOf(k) >= 0) pedir('next');
    else if (sonando && [412, 10232, 177].indexOf(k) >= 0) pedir('prev');
    else if (!sonando && k === 8) borrar();
    else if (!sonando && e.key && e.key.length === 1 && LETRAS.indexOf(e.key.toUpperCase()) >= 0) letra(e.key.toUpperCase());
    else return;
    e.preventDefault();
  });

  verEntrada('');
  // Se recarga la página o se enciende la tele: vuelve al mismo código (dura 12 horas)
  const antes = leer(CODIGO);
  if (/^[A-Z2-9]{6}$/.test(antes)) conectar(antes);
}());
