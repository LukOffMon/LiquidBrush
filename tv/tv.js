/* Liquid en la tele (v133). La tele pone el sonido y se maneja de dos formas:
   - Sola: se toca una playlist con el cursor o el mando y suena.
   - Con el teléfono: la tele abre una sala (cuentas/src/sala.js) y enseña su código y un QR. El teléfono que entra es el
     mando: manda el «estado» y la tele lo obedece. Si se bloquea, la tele sigue con la cola que ya tiene.
   Escrito en ES5 y sin fetch, para el navegador de teles de 2015 en adelante. El linter avisa de lo que no entienden. */
/* global Promise */
(function () {
  'use strict';
  var SERVIDORES = {
    pepper: 'pub-cb798ce2901a49a6a6363d57fbd5ee19',
    salt: 'pub-b05e243e7441423f9c4a25dfe8411da3',
    brush3: 'pub-342aee3eb054410cb02224940f684884',
    db4: 'pub-0854e4225565462db16fa787cf2ab81c',
    db5: 'pub-864cd199a5e04cb0b5faf77320b1e47b',
    db6: 'pub-5650a817f3404929a60bc899b7a1afe4'
  };
  var POR_PAGINA = 8;
  var CODIGO = 'liquidbrush:tele-sala';
  function $(id) { return document.getElementById(id); }
  var audio = $('audio');
  function guardar(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* modo privado */ } }
  function leer(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function nada() { /* a propósito */ }

  // Pruebas en local: las salas pueden apuntar al Worker de wrangler dev (igual que en app.js)
  var local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? leer('liquidbrush:prueba-salas').replace(/"/g, '') : '';
  var WS = /^ws:\/\/(127\.0\.0\.1|localhost):\d+$/.test(local) ? local : 'wss://liquid-cuentas.liquidbulletofficial.workers.dev';
  var API = WS.replace(/^ws/, 'http');

  function pedir(url, metodo) {
    return new Promise(function (ok, mal) {
      var x = new XMLHttpRequest();
      x.open(metodo || 'GET', url);
      x.timeout = 20000;
      x.onload = function () {
        if (x.status < 200 || x.status >= 300) { mal(new Error('http')); return; }
        try { ok(JSON.parse(x.responseText)); } catch (e) { mal(e); }
      };
      x.onerror = x.ontimeout = function () { mal(new Error('red')); };
      x.send();
    });
  }

  /* ---------- Canciones: solo se baja la lista del servidor que haga falta ---------- */
  var listas = {};
  var catalogo = null;
  function lista(nombre) {
    if (!listas[nombre]) {
      listas[nombre] = pedir('../musica/' + nombre + '.json').then(function (filas) {
        var mapa = {};
        filas.forEach(function (f) { mapa[f.id] = f; });
        return mapa;
      });
      listas[nombre].catch(function () { delete listas[nombre]; });
    }
    return listas[nombre];
  }
  function cancion(id) {
    var corte = id.indexOf(':');
    var servidor = id.slice(0, corte);
    if (!Object.prototype.hasOwnProperty.call(SERVIDORES, servidor)) return Promise.reject(new Error('fuera'));
    return lista(servidor).then(function (mapa) {
      var f = mapa[id.slice(corte + 1)];
      if (!f) throw new Error('fuera');
      var ruta = f.src.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
      return { id: id, titulo: f.title, artista: f.artist, src: /^https:/.test(f.src) ? f.src : 'https://' + SERVIDORES[servidor] + '.r2.dev/' + ruta };
    });
  }
  function verCatalogo() {
    if (!catalogo) {
      catalogo = pedir('../catalog.json');
      catalogo.catch(function () { catalogo = null; });
    }
    return catalogo;
  }
  function portada(id) {
    return verCatalogo().then(function (c) {
      var archivo = (c.songCoverFiles || [])[(c.songCovers || {})[id]];
      return archivo ? '../' + archivo : '../logo.svg';
    }).catch(function () { return '../logo.svg'; });
  }
  function mezcla(ids) {
    var r = ids.slice();
    for (var i = r.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = r[i];
      r[i] = r[j];
      r[j] = t;
    }
    return r;
  }

  /* ---------- Sonar ---------- */
  var ahora = null;       // la canción puesta
  var cola = [];
  var oidas = [];         // para «Anterior»
  var base = [];          // la lista elegida en la tele: al acabarse, vuelve a empezar
  var pedida = '';        // la última que se pidió (si llega otra mientras se busca, manda la nueva)
  var quiereSonar = false;
  var saltar = null;
  var relevo = 0;
  var fallos = 0;
  var quieta = 0;
  var ultimoSegundo = -1;
  var tocado = 0;         // la última vez que se tocó algo en la tele
  function tiempo(n) { var s = Math.max(0, Math.floor(n || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function estado(t) { $('estado').textContent = t; }

  function pideToque() {
    if (!quiereSonar || !$('tocar').hidden) return;
    $('tocar').hidden = false;
    $('tocar').focus();
  }
  function arrancar() {
    var p = audio.play();
    if (p && p.catch) p.catch(function (e) { if (e.name === 'NotAllowedError') pideToque(); });
    // Las teles viejas no dan promesa ni error: se quedan en pausa sin decir nada
    else setTimeout(function () { if (audio.paused && audio.readyState >= 2) pideToque(); }, 1500);
  }
  function poner(id, segundo, sonando, atras) {
    if (ahora && ahora.id !== id && !atras) { oidas.push(ahora.id); if (oidas.length > 50) oidas.shift(); }
    pedida = id;
    quiereSonar = sonando;
    clearTimeout(relevo);
    quieta = 0;
    verSonando();
    return cancion(id).then(function (c) {
      if (pedida !== id) return;
      ahora = c;
      $('titulo').textContent = c.titulo;
      $('artista').textContent = c.artista;
      estado('');
      saltar = segundo > 1 ? segundo : null;
      audio.src = c.src;
      audio.load();
      if (quiereSonar) arrancar();
      pintar();
      portada(id).then(function (src) { if (ahora === c) { $('portada').src = src; $('fondo').src = src; } });
      verDespues();
    }).catch(function (e) {
      if (pedida !== id) return;
      if (e.message === 'fuera') { audio.pause(); estado('Esa canción no puede sonar en la tele: aquí suena la música de Liquid.'); return; }
      estado('Sin conexión. Reintentando…');
      relevo = setTimeout(function () { poner(id, segundo, quiereSonar, true); }, 4000);
    });
  }
  function verDespues() {
    var c = ahora;
    var id = cola[0];
    $('despues').textContent = '';
    if (id) cancion(id).then(function (s) { if (ahora === c && cola[0] === id) $('despues').textContent = 'A continuación: ' + s.titulo + ' · ' + s.artista; }).catch(nada);
  }
  function contar() { decir('voy'); }
  function toque() { tocado = Date.now(); contar(); }

  // Los botones obedecen al momento en la tele y se lo cuentan al teléfono, que se pone donde va ella
  function siguiente() {
    if (!cola.length && base.length) cola = mezcla(base);
    if (!cola.length && conMando) { decir('next'); return; }
    var id = cola.shift();
    if (!id) { quiereSonar = false; audio.pause(); pintar(); return; }
    tocado = Date.now();
    poner(id, 0, true).then(toque);
  }
  function anterior() {
    if (audio.currentTime > 4 || !oidas.length) { try { audio.currentTime = 0; } catch (e) { /* aún no ha cargado */ } toque(); return; }
    if (ahora) cola.unshift(ahora.id);
    tocado = Date.now();
    poner(oidas.pop(), 0, true, true).then(toque);
  }
  function alternar() {
    if (!ahora) return;
    quiereSonar = audio.paused;
    if (quiereSonar) arrancar(); else audio.pause();
    toque();
  }
  // Elegida en la tele: empieza por una cualquiera. Si hay teléfono, abre la misma playlist
  function ponerLista(ids, playlist) {
    base = ids;
    cola = mezcla(ids);
    var id = cola.shift();
    tocado = Date.now();
    poner(id, 0, true).then(function () { tocado = Date.now(); if (playlist) decir('lista', playlist); else contar(); });
  }

  function atender(m) {
    // Se cruzó con algo que se acaba de tocar en la tele: vale lo último que tocó la persona
    if (Date.now() - tocado < 1500 && (m.track !== pedida || m.sonando !== quiereSonar)) { contar(); return; }
    if (!m.track) { cola = []; base = []; quiereSonar = false; audio.pause(); return; }
    // El teléfono sigue a la tele pero no tiene cola propia: se queda la de aquí
    if (m.track !== pedida || (m.cola && m.cola.length)) { cola = (m.cola || []).slice(); base = []; }
    if (m.track !== pedida || !ahora) { poner(m.track, m.pos, m.sonando); return; }
    verDespues();
    clearTimeout(relevo);
    quiereSonar = m.sonando;
    // Hasta 4 s de diferencia se dejan estar: corregirlos se oiría como un salto
    if (audio.readyState < 1) saltar = m.pos;
    else if (Math.abs(audio.currentTime - m.pos) > 4) audio.currentTime = m.pos;
    if (m.sonando && audio.paused) arrancar();
    if (!m.sonando) audio.pause();
  }
  audio.addEventListener('loadedmetadata', function () { if (saltar !== null) { audio.currentTime = saltar; saltar = null; } });
  audio.addEventListener('ended', function () {
    // Con teléfono, suele mandar él la siguiente enseguida; si no, sigue la tele
    clearTimeout(relevo);
    relevo = setTimeout(siguiente, conMando ? 1200 : 0);
  });
  audio.addEventListener('playing', function () { fallos = 0; quieta = 0; estado(''); $('tocar').hidden = true; });
  audio.addEventListener('waiting', function () { if (quiereSonar) estado('Cargando…'); });
  function fallo(porque) {
    if (!ahora || !audio.getAttribute('src')) return;
    fallos += 1;
    var va = audio.currentTime || saltar || 0;
    var id = ahora.id;
    clearTimeout(relevo);
    if (fallos <= 3) {
      estado('Se cortó (' + porque + '). Reintentando…');
      relevo = setTimeout(function () { poner(id, va, quiereSonar, true); }, 1500 * fallos);
    } else if (fallos <= 6) {
      estado('Esta canción no se pudo reproducir en la tele (' + porque + '). Pasando a otra…');
      relevo = setTimeout(siguiente, 2500);
    } else {
      // Ni esta ni las siguientes: no es la canción. Se dice y se deja de insistir
      quiereSonar = false;
      fallos = 0;
      estado('La tele no puede reproducir la música (' + porque + '). Revisa su conexión y toca reproducir.');
    }
  }
  audio.addEventListener('error', function () { fallo('error ' + (audio.error ? audio.error.code : '?')); });
  // Algunas teles se quedan colgadas sin avisar de ningún error
  setInterval(function () {
    if (!quiereSonar || !ahora || audio.paused || audio.ended) { quieta = 0; return; }
    quieta = audio.currentTime === ultimoSegundo ? quieta + 1 : 0;
    ultimoSegundo = audio.currentTime;
    if (quieta >= 15) { quieta = 0; fallo('sin datos'); }
  }, 1000);
  function pintar() {
    $('avance').style.width = (audio.duration ? Math.min(100, (audio.currentTime / audio.duration) * 100) : 0) + '%';
    $('va').textContent = tiempo(audio.currentTime);
    $('dura').textContent = tiempo(isFinite(audio.duration) ? audio.duration : 0);
    $('playForma').setAttribute('d', audio.paused ? 'M7 4v16l13-8z' : 'M6 4h4v16H6zM14 4h4v16h-4z');
  }
  ['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach(function (t) { audio.addEventListener(t, pintar); });

  /* ---------- La sala: código y QR para el teléfono ---------- */
  var ws = null;
  var codigo = '';
  var intentos = 0;
  var latido = 0;
  var conMando = false;
  function aviso(t) { $('aviso').textContent = t; }

  function decir(que, playlist) {
    if (!ws || ws.readyState !== 1) return;
    ws.send(JSON.stringify({ t: 'tv', tv: que, i: ahora ? ahora.id : '', l: playlist || '', p: Math.round(audio.currentTime || 0), s: quiereSonar }));
  }
  function verCodigo() {
    $('codigo').textContent = codigo || '······';
    $('codigo').setAttribute('aria-label', codigo ? 'Código: ' + codigo.split('').join(' ') : 'Código');
    $('qr').innerHTML = codigo ? window.liquidQr(location.href.replace(/tv\/[^/]*$/, '') + '?tele=' + codigo) : '';
  }
  function miembros(l) {
    conMando = (l || []).some(function (x) { return x.papel === 'mando'; });
    aviso(conMando ? 'Teléfono conectado. Elige música en él o aquí.' : '');
  }
  function sala() {
    aviso('Creando el código…');
    pedir(API + '/tele', 'POST').then(function (r) {
      codigo = r.codigo;
      guardar(CODIGO, codigo);
      intentos = 0;
      verCodigo();
      conectar();
    }).catch(function () {
      aviso('Sin código por ahora. Puedes escuchar con los botones de aquí al lado.');
      setTimeout(function () { if (!codigo) sala(); }, 15000);
    });
  }
  function conectar() {
    var c = codigo;
    var dentro = false;
    var s;
    clearInterval(latido);
    try { s = new WebSocket(WS + '/salas/tele/' + c + '?papel=tele&disp=Tele', ['liquid', 'invitado']); } catch (e) { aviso('Este navegador no puede conectarse al teléfono. Usa los botones de aquí al lado.'); return; }
    ws = s;
    s.onmessage = function (e) {
      var m;
      try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'bienvenida') {
        dentro = true;
        intentos = 0;
        miembros(m.miembros);
        latido = setInterval(function () { if (ws === s && s.readyState === 1) s.send('{"t":"ping"}'); }, 25000);
      } else if (m.t === 'miembros') miembros(m.miembros);
      else if (m.t === 'estado') atender(m);
      else if (m.t === 'tv' && m.tv === 'donde') contar();
    };
    s.onclose = function () {
      if (ws !== s) return;
      ws = null;
      conMando = false;
      clearInterval(latido);
      intentos += 1;
      // El código guardado caducó (dura 12 horas): otro nuevo. Un corte de red, en cambio, se reintenta con el mismo
      if (!dentro && intentos > 2 && navigator.onLine !== false) { codigo = ''; guardar(CODIGO, ''); verCodigo(); setTimeout(sala, 1500); return; }
      aviso('Reconectando…');
      setTimeout(function () { if (!ws && codigo === c) conectar(); }, 1000 * Math.min(intentos, 6));
    };
  }
  // Echa a los teléfonos que estuvieran conectados
  function codigoNuevo() {
    var s = ws;
    ws = null;
    codigo = '';
    conMando = false;
    clearInterval(latido);
    guardar(CODIGO, '');
    verCodigo();
    if (s) s.close(1000, 'adiós');
    sala();
  }

  /* ---------- Pantallas ---------- */
  function verSonando() {
    if (!$('sonando').hidden) return;
    $('inicio').hidden = true;
    $('sonando').hidden = false;
    $('volver').hidden = false;
    $('play').focus();
  }
  function verInicio() {
    $('sonando').hidden = true;
    $('inicio').hidden = false;
    var b = $('listas').firstChild;
    if (b && b.focus) b.focus();
  }
  var pagina = 0;
  var todas = [];
  function verListas() {
    var caja = $('listas');
    var paginas = Math.max(1, Math.ceil(todas.length / POR_PAGINA));
    pagina = Math.max(0, Math.min(pagina, paginas - 1));
    caja.textContent = '';
    todas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).forEach(function (pl) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lista';
      var foto = document.createElement(pl.cover && pl.cover.src ? 'img' : 'i');
      if (pl.cover && pl.cover.src) { foto.src = '../' + pl.cover.src; foto.alt = ''; } else if (pl.cover && pl.cover.color) foto.style.background = pl.cover.color;
      var nombre = document.createElement('span');
      nombre.textContent = pl.name;
      b.appendChild(foto);
      b.appendChild(nombre);
      b.addEventListener('click', function () { ponerLista(pl.trackIds, pl.id); });
      caja.appendChild(b);
    });
    $('pagina').textContent = todas.length ? (pagina + 1) + ' / ' + paginas : '';
    $('menos').disabled = pagina === 0;
    $('mas').disabled = pagina >= paginas - 1;
    $('sorpresa').disabled = !todas.length;
  }
  function cargarListas() {
    verCatalogo().then(function (c) {
      todas = (c.playlists || []).filter(function (p) { return p.trackIds && p.trackIds.length; });
      verListas();
      if (!$('inicio').hidden && document.activeElement === document.body && $('listas').firstChild) $('listas').firstChild.focus();
    }).catch(function () {
      $('listas').textContent = 'Sin conexión. Reintentando…';
      setTimeout(cargarListas, 5000);
    });
  }

  $('play').addEventListener('click', alternar);
  $('sigue').addEventListener('click', siguiente);
  $('atras').addEventListener('click', anterior);
  $('irInicio').addEventListener('click', verInicio);
  $('volver').addEventListener('click', verSonando);
  $('nuevo').addEventListener('click', codigoNuevo);
  $('menos').addEventListener('click', function () { pagina -= 1; verListas(); });
  $('mas').addEventListener('click', function () { pagina += 1; verListas(); });
  $('sorpresa').addEventListener('click', function () {
    var ids = {};
    todas.forEach(function (p) { p.trackIds.forEach(function (id) { ids[id] = 1; }); });
    ponerLista(Object.keys(ids), '');
  });
  $('tocar').addEventListener('click', function () {
    $('tocar').hidden = true;
    if (!$('sonando').hidden) $('play').focus();
    arrancar();
  });
  $('barra').addEventListener('click', function (e) {
    var r = $('barra').getBoundingClientRect();
    if (!audio.duration) return;
    audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (audio.duration - 1);
    pintar();
    toque();
  });

  // Flechas del mando: al botón más cercano en esa dirección
  function mover(dx, dy) {
    var botones = [].slice.call(document.querySelectorAll('main:not([hidden]) button:not([disabled]):not([hidden])'));
    var de = document.activeElement;
    if (botones.indexOf(de) < 0) { botones[0].focus(); return; }
    var a = de.getBoundingClientRect();
    var mejor = null;
    var distancia = Infinity;
    botones.forEach(function (b) {
      if (b === de) return;
      var r = b.getBoundingClientRect();
      var x = (r.left + r.right - a.left - a.right) / 2;
      var y = (r.top + r.bottom - a.top - a.bottom) / 2;
      var alFrente = dx ? x * dx : y * dy;
      var alLado = Math.abs(dx ? y : x);
      if (alFrente < 4 || alFrente < alLado / 3) return;
      if (alFrente + alLado * 2 < distancia) { distancia = alFrente + alLado * 2; mejor = b; }
    });
    if (mejor) mejor.focus();
  }
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    var sonando = !$('sonando').hidden;
    if (!$('tocar').hidden) { if (k >= 37 && k <= 40) { e.preventDefault(); $('tocar').focus(); } return; }
    if (k >= 37 && k <= 40) mover(k === 37 ? -1 : k === 39 ? 1 : 0, k === 38 ? -1 : k === 40 ? 1 : 0);
    // Teclas de música del mando (Samsung, LG y teclados), también con las playlists a la vista
    else if (ahora && [415, 19, 10252, 179].indexOf(k) >= 0) alternar();
    else if (ahora && k === 413) { if (!audio.paused) alternar(); }
    else if (ahora && [417, 10233, 176].indexOf(k) >= 0) siguiente();
    else if (ahora && [412, 10232, 177].indexOf(k) >= 0) anterior();
    // «Volver» (Samsung, LG, teclado): de la canción a las playlists
    else if (sonando && [10009, 461, 27, 8].indexOf(k) >= 0) verInicio();
    else return;
    e.preventDefault();
  });

  verListas();
  cargarListas();
  // Se recarga la página o se enciende la tele: vuelve a la misma sala, y el teléfono la encuentra
  codigo = /^[A-Z2-9]{6}$/.test(leer(CODIGO)) ? leer(CODIGO) : '';
  verCodigo();
  if (codigo) conectar(); else sala();
}());
