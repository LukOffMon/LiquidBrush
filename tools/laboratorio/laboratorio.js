// Tres direcciones para «la música es materia», movidas por el mismo sonido para poder compararlas de verdad.
//   mercurio (la elegida, en materia.js): metal con cuerpo que refleja la portada
//   vidrio: la portada vista a través de agua en un cristal
//   tinta: la paleta de la portada disuelta en un líquido
(() => {
  'use strict';
  const { Motor, Cuerpo, FRAGMENTO } = window.LiquidMateria;
  const CABEZA = `#version 300 es
precision highp float;
uniform sampler2D fotoA, fotoB; uniform vec2 res, mira, centro; uniform vec3 tinte;
uniform float t, mezcla, graves, medios, agudos, energia, golpe, edad, abre, corona, tam;
out vec4 sale;`;
  const VIDRIO = `${CABEZA}
float ola(vec2 p) {
  float h = 0.;
  for (int i = 0; i < 4; i++) { float n = float(i); vec2 c = .5*vec2(sin(n*2.4+t*.1), cos(n*1.9-t*.13)); h += sin(length(p-c)*(9.+n*3.)-t*(2.+n*.4))*(.12+.25*medios)/(1.+n); }
  float r = length(p)-edad*1.5; h += 1.3*exp(-r*r*40.)*exp(-edad*2.5);
  return h+.10*agudos*sin(p.x*38.+t*5.)*sin(p.y*34.-t*4.);
}
void main() {
  vec2 p = (gl_FragCoord.xy-.5*res)/min(res.x, res.y); float e = .004;
  vec2 g = vec2(ola(p+vec2(e,0.))-ola(p-vec2(e,0.)), ola(p+vec2(0.,e))-ola(p-vec2(0.,e)))/(2.*e);
  vec2 uv = p*.8*vec2(1.,-1.)+.5; vec2 k = g*.016;
  vec3 c = vec3(textureLod(fotoB, uv+k*.9, 1.).r, textureLod(fotoB, uv+k, 1.).g, textureLod(fotoB, uv+k*1.12, 1.).b);
  float luz = max(0., 1.-length(g+vec2(1.5,-2.))*.33);
  sale = vec4(c*(.5+.4*energia)+pow(luz, 5.)*.7*(1.+golpe), 1.);
}`;
  const TINTA = `${CABEZA}
float h(vec2 q) { return fract(sin(dot(q, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x), mix(h(i+vec2(0.,1.)),h(i+1.),f.x), f.y); }
float fbm(vec2 q) { float v = 0., a = .5; for (int k = 0; k < 5; k++) { v += a*n(q); q = mat2(.8,.6,-.6,.8)*q*2.03+7.1; a *= .5; } return v; }
void main() {
  vec2 p = (gl_FragCoord.xy-.5*res)/min(res.x, res.y)*2.; p *= 1.-.08*golpe;
  vec2 w = vec2(fbm(p+t*.1), fbm(p+5.2-t*.08)); float k = 2.+3.*medios; float a = fbm(p+k*w), b = fbm(p*1.3-k*w+3.);
  vec3 c0 = textureLod(fotoB, vec2(.3), 5.).rgb, c1 = textureLod(fotoB, vec2(.7,.3), 5.).rgb, c2 = textureLod(fotoB, vec2(.5,.8), 5.).rgb;
  c1 += tinte*.4; c2 += tinte.brg*.3;
  vec3 c = mix(c0*.2, c1*1.5, smoothstep(.3,.7,a)); c = mix(c, c2*1.8, smoothstep(.5,.8,b));
  float hilo = pow(1.-abs(2.*fract(a*(5.+4.*agudos))-1.), 9.); sale = vec4(c*(.5+.6*graves+.4*golpe)+hilo*.35*agudos, 1.);
}`;
  const DIRECCIONES = { mercurio: FRAGMENTO, vidrio: VIDRIO, tinta: TINTA };

  // 40 s a 120 bpm: calma, subida y estribillo
  const FPS = 21.5;
  const bandas = new Uint8Array(Math.round(40 * FPS) * 4);
  for (let i = 0; i < bandas.length / 4; i++) {
    const s = i / FPS;
    const nivel = s < 12 ? 0.25 : s < 24 ? 0.6 : 1;
    const bombo = Math.exp(-(s % 0.5) * 9) * (s < 12 ? 0.2 : 1);
    const plato = Math.exp(-((s + 0.25) % 0.5) * 14);
    [bombo, 0.35 + 0.5 * nivel * Math.abs(Math.sin(s * 0.8)), plato * nivel, nivel].forEach((v, k) => { bandas[i * 4 + k] = 255 * Math.min(1, v); });
  }
  const partitura = { fps: FPS, dur: 40, bandas, secciones: [12, 24] };

  const q = new URLSearchParams(location.search);
  const fijo = q.has('s') ? Number(q.get('s')) : null;
  const elegidas = q.get('d') ? [q.get('d')] : Object.keys(DIRECCIONES);
  const portada = new Image();
  portada.onload = () => {
    const piezas = elegidas.map((nombre) => {
      const caja = document.createElement('figure');
      const lienzo = document.createElement('canvas');
      const pie = document.createElement('figcaption');
      caja.append(lienzo, pie);
      document.querySelector('main').append(caja);
      const motor = new Motor(lienzo, { fragmento: DIRECCIONES[nombre] });
      if (q.has('escala')) motor.escala = Number(q.get('escala'));
      motor.poner(portada);
      motor.mezcla = 1;
      return { nombre, motor, pie, cuerpo: new Cuerpo(false) };
    });
    const paso = (s, dt) => piezas.forEach(({ cuerpo }) => {
      const i = Math.floor((s % 40) * FPS) * 4;
      const b = [0, 1, 2, 3].map((k) => bandas[i + k] / 255);
      cuerpo.avanzar(dt, { sonando: true, segundo: s % 40, partitura, golpe: s >= 12 && s % 0.5 < dt, graves: b[0], medios: b[1], agudos: b[2], energia: b[3] });
    });
    const dibujar = () => piezas.forEach(({ cuerpo, motor }) => {
      const alto = motor.lienzo.clientHeight > motor.lienzo.clientWidth;
      motor.dibujar(Object.assign(cuerpo, { centro: [0.5, 0.55], tam: alto ? 0.34 : 0.27 }));
    });
    if (fijo !== null) {
      // Un momento exacto y repetible, para las capturas
      for (let s = Math.max(0, fijo - 6); s < fijo; s += 1 / 60) paso(s, 1 / 60);
      dibujar();
      document.title = 'listo';
      return;
    }
    let antes = performance.now();
    const inicio = antes;
    const cuadro = (ahora) => {
      const ms = ahora - antes;
      antes = ahora;
      paso((ahora - inicio) / 1000, Math.min(0.05, ms / 1000));
      dibujar();
      piezas.forEach(({ nombre, pie, motor }) => { pie.textContent = `${nombre} · ${ms.toFixed(0)} ms · ${motor.lienzo.width}×${motor.lienzo.height}`; });
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  };
  portada.src = q.get('foto') || '../../covers/cover-12.jpg';
})();
