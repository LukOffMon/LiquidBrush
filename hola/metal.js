// Liquid · metal fundido. Dibuja la palabra «Liquid» como cromo líquido con WebGL 2: letras y gotas son
// un solo campo, así que se unen y se separan como metal de verdad. El volumen sale de liquid.bin
// (tools/metal_campo.mjs). Lo usan la página (hola.js) y el video (tools/video).
//
//     const m = await Metal.crear(canvas, 'liquid.bin');
//     m.pintar({ t, golpe, derretir, cursor: [x, y, fuerza], centro: [x, y], ancho, letras })
window.Metal = (() => {
  'use strict';
  const VERTICE = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAGMENTO = `#version 300 es
precision highp float;
uniform sampler2D campo; uniform vec2 res, tam, centro; uniform vec3 cursor;
uniform float t, golpe, derretir, ancho, letras, luz;
out vec4 sale;
// Lectura bicúbica: con la lineal el reflejo sale facetado
float leer(vec2 uv) {
  vec2 p = uv * tam - .5, f = fract(p); p -= f;
  vec2 f2 = f*f, f3 = f2*f;
  vec2 w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4.-6.*f2+3.*f3)/6., w2 = (1.+3.*f+3.*f2-3.*f3)/6., w3 = f3/6.;
  vec2 g0 = w0+w1, g1 = w2+w3, h0 = (p-.5+w1/g0)/tam, h1 = (p+1.5+w3/g1)/tam;
  return (g0.y*(g0.x*texture(campo,vec2(h0.x,h0.y)).r + g1.x*texture(campo,vec2(h1.x,h0.y)).r)
        + g1.y*(g0.x*texture(campo,vec2(h0.x,h1.y)).r + g1.x*texture(campo,vec2(h1.x,h1.y)).r)) * .25;
}
float une(float a, float b, float k) { float h = max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
float azar(float n) { return fract(sin(n*91.345)*47453.5453); }
float gota(vec2 p, vec2 c, float r) { vec2 d = p-c; return r*r-dot(d,d); }
// Chorro: un hilo que se afina y termina en gota
float chorro(vec2 p, vec2 a, float largo, float r) {
  float y = clamp((a.y-p.y)/max(largo,.001),0.,1.);
  float g = r*mix(1.,.42,smoothstep(0.,.55,y)); g = mix(g, r*1.12, smoothstep(.72,1.,y));
  vec2 d = vec2(p.x-a.x, p.y-(a.y-y*largo)); return g*g-dot(d,d);
}
const vec2 PIES[6] = vec2[6](vec2(-1.02,-.205), vec2(-.73,-.205), vec2(-.13,-.33), vec2(.20,-.21), vec2(.70,-.205), vec2(1.27,-.205));
float F(vec2 q) {
  vec2 p = q;
  // Oleaje lento; con la música, más
  float am = .008 + .016*golpe + .02*derretir;
  p.x += am*sin(q.y*9.+t*1.1)+am*.7*sin(q.x*4.3-t*.8);
  p.y += am*.9*sin(q.x*5.1+t*.9)+am*.6*cos(q.x*11.-t*1.3);
  float f = -1.;
  float aspecto = tam.x/tam.y;
  if (letras > .001) {
    vec2 s = p; float abajo = smoothstep(.12,-.5,s.y);
    s.y += derretir*abajo*(.10+.16*sin(s.x*7.+1.7)*sin(s.x*3.1));
    vec2 uv = vec2(s.x/aspecto+.5, .5-s.y);
    vec2 cl = clamp(uv, vec2(.004), vec2(.996));
    f = leer(cl) - 2.*length((uv-cl)*vec2(aspecto,1.))*.09;
    f -= (1.-letras)*.03;
  }
  // Chorros: cuelgan de donde acaba cada trazo, crecen, sueltan la gota y se recogen
  if (letras > .01) for (int i = 0; i < 6; i++) {
    float n = float(i), per = 7.+4.*azar(n+3.), fase = fract(t/per+azar(n));
    vec2 pie = PIES[i]; pie.y += derretir*-.05;
    float crece = smoothstep(0.,.62,fase)*(1.-smoothstep(.70,.86,fase));
    float cuelga = (.10+.13*azar(n+5.))*(.7+1.5*derretir)*letras, r = .034+.012*azar(n+2.);
    f = une(f, chorro(q, pie, crece*cuelga+.001, r*smoothstep(0.,.25,crece)), .010);
    float cae = (fase-.66)/.34;
    if (cae > 0.) f = une(f, gota(q, vec2(pie.x, pie.y-cuelga-cae*cae*1.1), r*(1.1-cae*.95)), .004);
  }
  // Satélites que orbitan y se pegan
  for (int i = 0; i < 4; i++) {
    float n = float(i), a = t*(.16+.07*azar(n+20.))+n*1.9;
    vec2 c = vec2(cos(a)*aspecto*(.50+.05*sin(t*.3+n)), sin(a*1.27+n)*(.30+.03*n)+.07);
    f = une(f, gota(q, c, (.045+.05*azar(n+30.))*(1.+.22*golpe)), .012);
  }
  if (cursor.z > .001) f = une(f, gota(q, cursor.xy, .13*cursor.z), .022);
  return f;
}
// Estudio: dos ventanas largas, un suelo violeta y el resto a oscuras
vec3 estudio(vec3 r) {
  float y = r.y + .10*sin(r.x*2.4+t*.25) + .05*sin(r.x*5.7-t*.2);
  vec3 c = vec3(.006,.004,.014);
  c = mix(c, vec3(.17,.10,.42), smoothstep(-1.,-.25,y)*(1.-smoothstep(-.25,.06,y)));
  c += vec3(.93,.92,1.)*smoothstep(.16,.24,y)*(1.-smoothstep(.40,.66,y));
  c += vec3(.62,.50,1.)*.75*smoothstep(-.44,-.36,y)*(1.-smoothstep(-.34,-.20,y));
  c += vec3(1.)*1.3*smoothstep(.80,.9,y)*(1.-smoothstep(.93,1.,y));
  c += vec3(.55,.42,1.)*.5*smoothstep(.55,.95,abs(r.x))*smoothstep(-.7,.3,r.z);
  return c;
}
void main() {
  vec2 q = (gl_FragCoord.xy-.5*res)/res.x*ancho - centro;
  float e = max(ancho/res.x, .0012);
  float f = F(q);
  float fx = F(q+vec2(e,0.))-F(q-vec2(e,0.)), fy = F(q+vec2(0.,e))-F(q-vec2(0.,e));
  vec2 g = vec2(fx,fy)/(2.*e);
  float borde = f/max(length(g)*e,1e-6);
  float a = smoothstep(-.7,.7,borde);
  if (a <= 0.) {
    // Resplandor alrededor del metal
    float h = exp(f*26.)*(.10+.16*golpe)*luz; sale = vec4(vec3(.42,.27,.95)*h, h*.6); return;
  }
  vec3 N = normalize(vec3(-g*.5, sqrt(max(f,0.))*.92+.004));
  vec3 R = reflect(vec3(0.,0.,-1.), N);
  vec3 c = estudio(R);
  float fr = pow(1.-N.z, 2.2);
  // Película de aceite: los tonos solo salen en los bordes, como en el logotipo
  vec3 aceite = .5+.5*cos(6.2831*(vec3(.0,.33,.62)+fr*1.15+q.x*.22+t*.03));
  c = mix(c, c*.55+aceite*vec3(.62,.50,1.)*.75, fr*.62);
  c += vec3(.72,.62,1.)*pow(max(dot(N,normalize(vec3(-.45,.72,.55))),0.),60.)*1.3;
  c *= 1.+.35*golpe;
  c = c/(1.+.18*c);
  sale = vec4(pow(c,vec3(.80))*a, a);
}`;

  const compilar = (gl, tipo, fuente) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fuente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'sombreador');
    return s;
  };

  async function crear(lienzo, archivo, opciones = {}) {
    const gl = lienzo.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: !!opciones.conservar, failIfMajorPerformanceCaveat: !opciones.conservar });
    if (!gl) throw new Error('Sin WebGL 2');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (!opciones.conservar && /swiftshader|llvmpipe|software|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '')) throw new Error('Sin tarjeta gráfica');
    const r = await fetch(archivo);
    if (!r.ok) throw new Error(`liquid.bin: ${r.status}`);
    const datos = await r.arrayBuffer();
    const [w, h] = new Uint16Array(datos, 0, 2);
    const campo = Float32Array.from(new Int16Array(datos, 4), (v) => v / 32767);
    const prog = gl.createProgram();
    gl.attachShader(prog, compilar(gl, gl.VERTEX_SHADER, VERTICE));
    gl.attachShader(prog, compilar(gl, gl.FRAGMENT_SHADER, FRAGMENTO));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'enlace');
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, campo);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const U = {};
    for (const n of ['res', 'tam', 'centro', 'cursor', 't', 'golpe', 'derretir', 'ancho', 'letras', 'luz']) U[n] = gl.getUniformLocation(prog, n);
    gl.uniform2f(U.tam, w, h);
    return {
      // ancho: cuántas «alturas de palabra» caben a lo ancho del lienzo (la palabra mide ~3,1)
      pintar({ t = 0, golpe = 0, derretir = 0, cursor = [0, 0, 0], centro = [0, 0], ancho = 3.4, letras = 1, luz = 1 } = {}) {
        gl.viewport(0, 0, lienzo.width, lienzo.height);
        gl.uniform2f(U.res, lienzo.width, lienzo.height);
        gl.uniform2f(U.centro, centro[0], centro[1]);
        gl.uniform3f(U.cursor, cursor[0], cursor[1], cursor[2]);
        for (const [n, v] of Object.entries({ t, golpe, derretir, ancho, letras, luz })) gl.uniform1f(U[n], v);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }
  return { crear };
})();
