/* =========================================================
   Liquid · Materia (v141)
   La canción hecha metal: un cuerpo líquido a pantalla completa que refleja la portada y se mueve con lo que de verdad
   suena. Lo carga app.js la primera vez que se abre (abrirMateria). No toca el audio: lee la «partitura» de la canción
   (partitura.js) por el segundo en que va, así que un fallo aquí nunca puede cortar la música.

   Cada parte del sonido mueve una cosa distinta (docs/ART_DIRECTION.md):
     bombo → el cuerpo se hincha y una onda lo recorre · medios → se retuerce despacio · agudos → se le riza la piel
     energía → brilla más · sección de la canción → cambia de formación (una gota, tres, corona)
   ========================================================= */
(() => {
  'use strict';
  const limitar = (n, min, max) => Math.min(max, Math.max(min, n));

  const VERTICE = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAGMENTO = `#version 300 es
precision highp float;
uniform sampler2D fotoA, fotoB;
uniform vec2 res, mira, centro;
uniform vec3 tinte; // el color vivo de la portada
uniform float t, mezcla, graves, medios, agudos, energia, golpe, edad, abre, corona, tam;
out vec4 sale;
const float PI = 3.14159265;
float une(float a, float b, float k) { float h = max(k-abs(a-b), 0.)/k; return min(a, b)-h*h*k*.25; }
mat2 giro(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// Distancia al metal. Las gotas salen del cuerpo y vuelven a él: nunca aparecen de la nada
float metal(vec3 p) {
  vec3 q = p;
  q.xz *= giro(t*.16);
  q.xy *= giro(.35*sin(t*.11));
  float r = 1.+.10*graves+.13*golpe;
  float torcer = .035+.16*medios;
  vec3 w = q*1.7+vec3(t*.31, -t*.23, t*.19);
  float d = length(q*vec3(1., 1.+.10*golpe, 1.))-r*mix(1., .74, abre);
  d += torcer*(sin(w.x+sin(w.z*1.3))*sin(w.y*1.2)+.5*sin(w.z*1.9+w.x));
  // La onda del bombo baja del polo de arriba al de abajo y se apaga
  float polo = acos(clamp(q.y/max(length(q), .001), -1., 1.));
  float frente = polo-edad*5.2;
  d -= .085*exp(-frente*frente*9.)*exp(-edad*2.6)*step(.001, golpe+graves);
  if (abre > .01) {
    for (int i = 0; i < 6; i++) {
      float n = float(i), reparto = n/6.*2.*PI;
      float lejos = abre*(1.05+.28*sin(t*.5+n*2.4)+.22*golpe);
      // Racimo (tres pares que orbitan ladeados) o corona (seis en un anillo)
      vec3 racimo = vec3(cos(reparto+t*.33), .75*sin(n*2.1+t*.27), sin(reparto+t*.33));
      vec3 anillo = vec3(cos(reparto+t*.22), .10*sin(t*.9+n), sin(reparto+t*.22));
      vec3 c = mix(racimo, anillo, corona)*lejos*mix(1., 1.28, corona);
      float g = (.20+.09*sin(n*1.7+1.))*abre*(1.+.35*golpe);
      d = une(d, length(q-c)-g, .42);
    }
  }
  return d;
}
vec3 normal(vec3 p, float e) {
  vec2 k = vec2(1., -1.);
  vec3 n = normalize(k.xyy*metal(p+k.xyy*e)+k.yyx*metal(p+k.yyx*e)+k.yxy*metal(p+k.yxy*e)+k.xxx*metal(p+k.xxx*e));
  // Los agudos solo rizan la piel: cambian el reflejo, no la silueta
  vec3 h = p*13.+vec3(0., t*3.1, t*2.3);
  float riza = .13*agudos*agudos;
  return normalize(n+riza*vec3(sin(h.y+sin(h.z)), sin(h.z*1.1+sin(h.x)), sin(h.x*.9+sin(h.y))));
}
vec3 portada(vec2 uv, float nivel) {
  uv = abs(fract(uv*.5)*2.-1.); // en espejo: sin costuras
  return mix(textureLod(fotoA, uv, nivel).rgb, textureLod(fotoB, uv, nivel).rgb, mezcla);
}
// Lo que refleja el metal: la portada rodeándolo y dos ventanas de estudio
vec3 estudio(vec3 r) {
  vec2 uv = vec2(atan(r.x, -r.z)/PI*.9+.5, .5-.52*r.y);
  vec3 c = portada(uv, 3.2);
  float y = r.y+.09*sin(r.x*2.3+t*.2)+.04*sin(r.x*5.1-t*.17);
  c = c*c*1.5*(.25+.75*smoothstep(-.75, .35, y));
  // Una portada negra también da un metal con color: el suelo y los costados llevan su tinte
  c += tinte*.62*smoothstep(-.98, -.62, y)*(1.-smoothstep(-.50, -.12, y));
  c += tinte*1.1*smoothstep(-.10, -.04, y)*(1.-smoothstep(.0, .10, y))*(.5+.5*energia);
  c += tinte*.5*smoothstep(.55, .95, abs(r.x))*smoothstep(-.6, .3, r.z);
  c += vec3(.96, .95, 1.)*smoothstep(.34, .42, y)*(1.-smoothstep(.56, .74, y))*(.62+.35*energia);
  c += vec3(1.)*.95*smoothstep(.86, .94, y);
  return c;
}
void main() {
  vec2 px = gl_FragCoord.xy, uv = px/res;
  vec2 p = (px-centro*res)/(tam*min(res.x, res.y));
  // La sala: la portada muy fundida, casi a oscuras, con la luz justo detrás del metal
  float cerca = length(p);
  vec3 sala = portada(uv*.55+.2, 6.);
  float foco = exp(-cerca*cerca*.30)*(.55+.45*energia+.35*golpe);
  sala = sala*sala*(.12+.30*foco)+tinte*(.012+.13*foco);
  vec3 color = sala;

  vec3 o = vec3(0., 0., -5.2), d = normalize(vec3(p, 3.5));
  o.xy += mira*.25; d.xy -= mira*.045;
  // Fuera de la esfera que lo envuelve todo no hay nada que buscar
  float b = dot(o, d), R = 1.5+1.35*abre, disc = b*b-dot(o, o)+R*R;
  if (disc > 0.) {
    float raiz = sqrt(disc), s = max(0., -b-raiz), fin = -b+raiz, toca = 0., cercano = 9.;
    for (int i = 0; i < 56; i++) {
      float h = metal(o+d*s);
      cercano = min(cercano, h/s);
      if (h < .0025) { toca = 1.; break; }
      s += h*.72;
      if (s > fin) break;
    }
    if (toca > .5) {
      vec3 q = o+d*s, n = normal(q, .004), r = reflect(d, n);
      float fr = pow(1.-max(dot(n, -d), 0.), 3.);
      vec3 c = estudio(r);
      vec3 aceite = .5+.5*cos(6.2831*(vec3(.02, .35, .66)+fr*1.1+q.y*.16+t*.02));
      c = mix(c, c*.45+aceite*(.22+.75*tinte), fr*.75);
      // Hueco: donde el metal se tapa a sí mismo entra menos luz
      c *= .45+.55*smoothstep(0., .5, metal(q+n*.38)/.38);
      c += vec3(1., .98, .95)*pow(max(dot(r, normalize(vec3(-.45, .75, -.5))), 0.), 70.)*(1.1+.8*golpe);
      c = c/(1.+.22*c);
      color = pow(c, vec3(.86));
    } else {
      float borde = 1.-smoothstep(0., 1.6/(3.5*tam*min(res.x, res.y)), cercano);
      color = mix(color, tinte*.4, borde*.6);
    }
  }
  float ruido = fract(sin(dot(px, vec2(12.9898, 78.233)))*43758.5453)-.5; // sin bandas en los degradados
  sale = vec4(color+ruido/255., 1.);
}`;

  /* ---------- El dibujo ---------- */
  const UNIFORMES = ['fotoA', 'fotoB', 'res', 'mira', 'centro', 't', 'mezcla', 'graves', 'medios', 'agudos', 'energia', 'golpe', 'edad', 'abre', 'corona', 'tam', 'tinte'];

  // El color que más se nota de la portada, llevado a una luz parecida en todas
  function colorVivo(imagen) {
    const c = Object.assign(document.createElement('canvas'), { width: 24, height: 24 });
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(imagen, 0, 0, 24, 24);
    const { data } = ctx.getImageData(0, 0, 24, 24);
    const suma = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      const max = Math.max(data[i], data[i + 1], data[i + 2]);
      const peso = (max - Math.min(data[i], data[i + 1], data[i + 2])) ** 2 + 1;
      for (let k = 0; k < 3; k++) suma[k] += data[i + k] * peso;
    }
    const alto = Math.max(...suma);
    return alto > 0 ? suma.map((x) => 0.15 + 0.75 * (x / alto) ** 1.4) : SIN_COLOR;
  }
  const SIN_COLOR = [0.62, 0.52, 0.95];

  class Motor {
    constructor(lienzo, { fragmento = FRAGMENTO, modesto = false } = {}) {
      const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('Sin WebGL 2');
      Object.assign(this, { lienzo, gl, mezcla: 1, tope: modesto ? 0.3 : 1, escala: modesto ? 0.3 : 0.75, tiempos: [], estable: 0, tintes: [SIN_COLOR, SIN_COLOR] });
      const prog = gl.createProgram();
      [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, fragmento]].forEach(([tipo, fuente]) => {
        const s = gl.createShader(tipo);
        gl.shaderSource(s, fuente);
        gl.compileShader(s);
        gl.attachShader(prog, s);
      });
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getAttachedShaders(prog).map((s) => gl.getShaderInfoLog(s)).join('\n') || 'El dibujo no se pudo preparar');
      }
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this.u = Object.fromEntries(UNIFORMES.map((n) => [n, gl.getUniformLocation(prog, n)]));
      gl.uniform1i(this.u.fotoA, 0);
      gl.uniform1i(this.u.fotoB, 1);
      this.fotos = [0, 1].map((unidad) => {
        const foto = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unidad);
        gl.bindTexture(gl.TEXTURE_2D, foto);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 34, 60, 255]));
        return foto;
      });
    }

    // La portada nueva entra por la unidad 1; la que había pasa a la 0 y se funden
    poner(imagen) {
      const { gl, fotos } = this;
      fotos.reverse();
      fotos.forEach((foto, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, foto); });
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      this.tintes = [this.tintes[1], colorVivo(imagen)];
      this.mezcla = 0;
    }

    // Menos puntos si el equipo no llega; se recuperan solo tras un buen rato sobrado, para que no se note el vaivén
    ajustar(ms) {
      this.tiempos.push(ms);
      if (this.tiempos.length < 45) return;
      const orden = this.tiempos.sort((a, b) => a - b);
      const tipico = orden[orden.length >> 1];
      this.tiempos = [];
      if (tipico > 21) { this.escala = Math.max(0.22, this.escala * 0.8); this.estable = 0; }
      else if (tipico < 17.5 && ++this.estable >= 8 && this.escala < this.tope) { this.escala = Math.min(this.tope, this.escala * 1.12); this.estable = 0; }
    }

    dibujar(e) {
      const { gl, lienzo, u } = this;
      const px = Math.min(devicePixelRatio || 1, 2) * this.escala;
      const ancho = Math.max(2, Math.round(lienzo.clientWidth * px));
      const alto = Math.max(2, Math.round(lienzo.clientHeight * px));
      if (lienzo.width !== ancho || lienzo.height !== alto) { lienzo.width = ancho; lienzo.height = alto; }
      gl.viewport(0, 0, ancho, alto);
      gl.uniform2f(u.res, ancho, alto);
      gl.uniform2f(u.mira, e.mira[0], e.mira[1]);
      gl.uniform2f(u.centro, e.centro[0], e.centro[1]);
      ['t', 'graves', 'medios', 'agudos', 'energia', 'golpe', 'edad', 'abre', 'corona', 'tam'].forEach((n) => gl.uniform1f(u[n], e[n]));
      const m = this.mezcla * this.mezcla * (3 - 2 * this.mezcla);
      gl.uniform1f(u.mezcla, m);
      gl.uniform3fv(u.tinte, this.tintes[0].map((x, i) => x + (this.tintes[1][i] - x) * m));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    soltar() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  }

  /* ---------- De la partitura al cuerpo ---------- */
  // Cada sección se compara con las demás de SU canción: el estribillo abre el cuerpo aunque la canción sea suave
  function formaciones(partitura) {
    if (!partitura) return [];
    const { bandas, fps, dur } = partitura;
    const cortes = [0, ...partitura.secciones, dur];
    const energias = cortes.slice(0, -1).map((desde, i) => {
      const a = Math.floor(desde * fps);
      const b = Math.max(a + 1, Math.min(bandas.length / 4, Math.floor(cortes[i + 1] * fps)));
      let suma = 0;
      for (let k = a; k < b; k++) suma += bandas[k * 4 + 3];
      return suma / (b - a);
    });
    const min = Math.min(...energias);
    const rango = Math.max(...energias) - min;
    return energias.map((e, i) => {
      const nivel = rango > 12 ? (e - min) / rango : 0.4;
      return { desde: cortes[i], abre: nivel < 0.3 ? 0 : 0.35 + 0.65 * nivel, corona: nivel > 0.72 ? 1 : 0 };
    });
  }

  class Cuerpo {
    constructor(calma) {
      Object.assign(this, { calma, t: 20, edad: 9, golpe: 0, abre: 0, vAbre: 0, corona: 0, energia: 0, graves: 0, medios: 0, agudos: 0, mira: [0, 0], meta: [0, 0], escenas: [], de: null });
    }

    // s: lo que suena ahora { sonando, segundo, partitura, golpe (0–1), graves, medios, agudos, energia }
    avanzar(dt, s) {
      if (this.de !== s.partitura) { this.de = s.partitura; this.escenas = formaciones(s.partitura); }
      const hacia = (n, meta, sube, baja) => { this[n] += (meta - this[n]) * (1 - Math.exp(-dt / (meta > this[n] ? sube : baja))); };
      const k = s.sonando ? 1 : 0;
      // Menos movimiento: respira con la canción en una sola postura, sin golpes, rizos, formaciones ni seguir al dedo
      if (this.calma) {
        this.abre = 0.5;
        hacia('energia', s.energia * k, 0.8, 1.6);
        hacia('graves', s.graves * k, 0.6, 1.2);
        hacia('medios', s.medios * k, 0.8, 1.6);
        this.t += dt * 0.3;
        return;
      }
      hacia('graves', s.graves * k, 0.03, 0.22);
      hacia('medios', s.medios * k, 0.18, 0.5);
      hacia('agudos', s.agudos * k, 0.02, 0.12);
      hacia('energia', s.energia * k, 0.12, 0.6);
      if (s.golpe && k) { this.golpe = 1; this.edad = 0; }
      this.golpe *= Math.exp(-dt / 0.16);
      this.edad += dt;
      const escena = this.escenas.findLast?.((x) => x.desde <= s.segundo) ?? this.escenas[0];
      // Muelle con algo de rebote: al cambiar de sección el metal se pasa un poco y vuelve
      const abre = k && escena ? escena.abre : 0;
      this.vAbre += ((abre - this.abre) * 14 - this.vAbre * 5.2) * dt;
      this.abre = limitar(this.abre + this.vAbre * dt, 0, 1.15);
      hacia('corona', escena?.corona || 0, 0.9, 0.9);
      [0, 1].forEach((i) => { this.mira[i] += (this.meta[i] - this.mira[i]) * (1 - Math.exp(-dt / 0.35)); });
      this.t += dt * (0.35 + 0.9 * this.energia);
    }

    // En pausa y ya asentado no hay nada nuevo que dibujar
    get quieto() { return this.golpe < 0.004 && this.energia < 0.01 && (this.calma || this.abre < 0.01 && Math.abs(this.vAbre) < 0.01); }
  }

  /* ---------- La ventana ---------- */
  // app: lo que presta app.js. { sonido(), pista(), linea(), alternar(), saltar(±1), ir(segundo), total(), vestir(caja), reloj, icono, vigilar, alCerrar, alFallar, calma, modesto }
  function abrir(app) {
    const { makeEl, makeButton } = app;
    const d = makeEl('dialog', 'materia');
    d.setAttribute('aria-label', 'Materia: la canción hecha metal');
    const lienzo = makeEl('canvas', 'materia-lienzo');
    lienzo.setAttribute('aria-hidden', 'true');
    const titulo = makeEl('p', 'materia-titulo');
    const artista = makeEl('p', 'materia-artista');
    const datos = makeEl('div', 'materia-datos');
    datos.append(titulo, artista);
    const boton = (clase, texto, icono, hacer) => {
      const b = makeButton(`icon-btn ${clase}`, 'materia', texto, icono);
      b.addEventListener('click', hacer);
      return b;
    };
    const cerrar = boton('materia-cerrar', 'Cerrar', 'close', () => d.close());
    const arriba = makeEl('div', 'materia-arriba');
    arriba.append(datos, cerrar);
    const verso = makeEl('p', 'materia-verso');
    const barra = makeEl('div', 'materia-barra');
    const forma = makeEl('i', 'silueta');
    forma.setAttribute('aria-hidden', 'true');
    const rango = Object.assign(document.createElement('input'), { type: 'range', min: '0', step: 'any', className: 'range' });
    rango.setAttribute('aria-label', 'Progreso de la canción');
    const caja = makeEl('div', 'materia-progreso');
    caja.append(forma, rango);
    const play = boton('materia-play', 'Reproducir / pausa', 'play', () => app.alternar());
    const mandos = makeEl('div', 'materia-mandos');
    mandos.append(boton('', 'Anterior', 'prev', () => app.saltar(-1)), play, boton('', 'Siguiente', 'next', () => app.saltar(1)));
    barra.append(caja, mandos);
    d.append(lienzo, arriba, verso, barra);
    document.body.append(d);

    let motor;
    try { motor = new Motor(lienzo, { modesto: app.modesto }); } catch (error) { d.remove(); throw error; }
    const cuerpo = new Cuerpo(app.calma);
    let raf = 0;
    let antes = 0;
    let pista = null;
    let sonaba = null;
    let texto = null;
    let ultimoGesto = performance.now();
    let arrastra = false;
    let vestida;

    const despertar = () => {
      ultimoGesto = performance.now();
      d.classList.remove('is-solo');
      if (!raf && d.open && !document.hidden) { antes = 0; raf = requestAnimationFrame(cuadro); }
    };

    function cambiarPista(nueva) {
      pista = nueva;
      titulo.textContent = nueva.titulo;
      artista.textContent = nueva.artista;
      const img = new Image();
      img.crossOrigin = 'anonymous'; // sin esto, la gráfica no admite una portada de otro servidor
      img.onload = () => {
        if (!d.open || pista !== nueva) return;
        // A 256 px y cuadrada: el metal la refleja borrosa y así pesa poco en la gráfica
        const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
        c.getContext('2d').drawImage(img, 0, 0, 256, 256);
        motor.poner(c);
        despertar();
      };
      img.src = nueva.portada;
    }

    function cambiarVerso(nuevo) {
      texto = nuevo;
      verso.replaceChildren();
      if (!nuevo) return;
      const linea = makeEl('span', '', nuevo);
      linea.classList.toggle('es-larga', nuevo.length > 46);
      verso.append(linea);
    }

    function pintarBarra(s) {
      const total = app.total();
      if (!arrastra) { rango.max = String(total || 1); rango.value = String(s.segundo); }
      const clave = `${pista?.id}${s.partitura ? ':real' : ''}`;
      if (clave !== vestida) { vestida = clave; app.vestir(caja); }
      caja.style.setProperty('--fill', `${((Number(rango.value) / Number(rango.max)) * 100).toFixed(2)}%`);
      rango.setAttribute('aria-valuetext', app.reloj(Number(rango.value)));
    }

    function cuadro(ahora) {
      raf = 0;
      if (!d.open || document.hidden) return;
      const ms = antes ? ahora - antes : 16;
      antes = ahora;
      const dt = Math.min(0.05, ms / 1000);
      const s = app.sonido();
      const nueva = app.pista();
      if (nueva && nueva.id !== pista?.id) cambiarPista(nueva);
      const linea = app.linea();
      if (linea !== texto) cambiarVerso(linea);
      if (s.sonando !== sonaba) { sonaba = s.sonando; app.icono(play, s.sonando ? 'pause' : 'play'); }
      cuerpo.avanzar(dt, s);
      motor.mezcla = Math.min(1, motor.mezcla + dt / 1.2);
      const alto = lienzo.clientHeight > lienzo.clientWidth;
      motor.dibujar(Object.assign(cuerpo, { centro: alto ? [0.5, 0.6] : [0.57, 0.56], tam: alto ? 0.36 : 0.35 }));
      pintarBarra(s);
      if (s.sonando) {
        if (ms < 200) motor.ajustar(ms);
        // Los mandos se retiran solos: queda la música. Con el teclado dentro de ellos, no
        if (ahora - ultimoGesto > 3500 && !arrastra && !d.querySelector(':focus-visible')) d.classList.add('is-solo');
      } else d.classList.remove('is-solo');
      if (s.sonando || motor.mezcla < 1 || !cuerpo.quieto || ahora - ultimoGesto < 1500) raf = requestAnimationFrame(cuadro);
    }

    // Tocar el metal lo atrae; un toque limpio en él enseña u oculta los mandos
    d.addEventListener('pointermove', (event) => {
      cuerpo.meta = [(event.clientX / innerWidth - 0.5) * 2, (0.5 - event.clientY / innerHeight) * 2];
      despertar();
    });
    lienzo.addEventListener('click', () => {
      if (d.classList.contains('is-solo')) despertar();
      else if (sonaba) { ultimoGesto = 0; d.classList.add('is-solo'); }
    });
    d.addEventListener('focusin', despertar);
    rango.addEventListener('input', () => { arrastra = true; despertar(); });
    rango.addEventListener('change', () => { arrastra = false; app.ir(Number(rango.value)); despertar(); });
    d.addEventListener('keydown', (event) => {
      despertar();
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Space' && !event.target.closest('button')) { event.preventDefault(); app.alternar(); }
      if (event.target === rango) return;
      if (event.code === 'ArrowRight') { event.preventDefault(); if (event.shiftKey) app.saltar(1); else app.ir(app.sonido().segundo + 5); }
      if (event.code === 'ArrowLeft') { event.preventDefault(); if (event.shiftKey) app.saltar(-1); else app.ir(app.sonido().segundo - 5); }
    });
    lienzo.addEventListener('webglcontextlost', (event) => { event.preventDefault(); if (d.open) { d.close(); app.alFallar(); } });
    document.addEventListener('visibilitychange', despertar);
    addEventListener('resize', despertar);
    d.addEventListener('close', () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', despertar);
      removeEventListener('resize', despertar);
      motor.soltar();
      app.alCerrar();
      d.remove();
    });
    app.vigilar(d);
    d.showModal();
    // El foco en el lienzo, no en un botón: así los mandos se pueden retirar
    d.tabIndex = -1;
    d.focus({ preventScroll: true });
    despertar(); // no cuadro(): el foco ya pudo pedir uno, y serían dos bucles
    return { cerrar: () => d.close(), despertar, motor, cuerpo };
  }

  window.LiquidMateria = { abrir, Motor, Cuerpo, FRAGMENTO };
})();
