import React, {useLayoutEffect, useRef} from 'react';

const vertice = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0., 1.);
}`;

const base = `#version 300 es
precision highp float;
precision highp int;
uniform float frame, energia;
uniform vec3 a, b;
out vec4 tinta;

vec2 punto() {
  return vec2(gl_FragCoord.x, 1920.-gl_FragCoord.y)/1080.;
}
float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x+q.y)*q.z);
}
`;

const cartel = base + `
uniform vec3 fondo, c;
uniform uint semilla;

float azar(uint i) {
  uint x = semilla + i * 2654435769u;
  x = (x ^ (x >> 16)) * 0x7feb352du;
  x = (x ^ (x >> 15)) * 0x846ca68bu;
  return float(x ^ (x >> 16)) / 4294967296.;
}
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return 2.*mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-1.;
}
const mat2 giro = mat2(.8,.6,-.6,.8);
float fbm(vec2 p) {
  float s = 0., peso = .55;
  for(int i=0;i<4;i++) {
    s += peso*ruido(p);
    p = giro*p*2.11+13.;
    peso *= .49;
  }
  return s;
}
float crestas(vec2 p) {
  float s = 0., peso = .51, puerta = 1.;
  for(int i=0;i<5;i++) {
    float r = 1.-abs(ruido(p));
    r *= r*puerta;
    s += peso*r;
    puerta = min(1.,r*2.6);
    p = giro*p*2.07+7.;
    peso *= .53;
  }
  return s;
}
vec3 disco(vec3 papel, vec2 p, float radio, vec3 color, vec3 extremo) {
  if(length(p)>radio) return papel;
  return mix(color,extremo,.47*smoothstep(-.54,1.,p.y/radio));
}
void main() {
  vec2 p = punto();
  float e = clamp(energia,0.,1.);
  float ang = azar(1u)*6.2831853;
  vec2 eje = vec2(cos(ang),sin(ang));
  mat2 rot = mat2(eje,vec2(-eje.y,eje.x));
  vec2 uno = vec2(azar(2u),.18+.44*azar(3u)) + eje*.11*e;
  vec2 dos = vec2(1.-azar(2u),1.14+.53*azar(4u)) - eje*.15*e;
  vec3 col = disco(fondo,(p-uno)*rot,.61+.23*azar(5u),a,b);
  col = disco(col,(dos-p)*rot,.65+.19*azar(6u),b,c);
  if(azar(7u)>.5)
    col = disco(col,(p-vec2(azar(8u),.89))*rot-e*vec2(.09,0),.39,a,fondo);

  vec2 origen = vec2(.34,.51)+vec2(.32,.76)*vec2(azar(9u),azar(10u));
  vec2 q = (p-origen)*rot;
  float t = clamp(frame/60.,0.,1.);
  float radio = .009+.455*t*(1.45-.45*t);
  float dist = length(q*vec2(.91,1.08));
  if(dist<radio*1.27) {
    vec2 u = q*4.7 + 52.*vec2(azar(11u),azar(12u));
    vec2 warp = vec2(fbm(u),fbm(u+25.));
    float r = crestas(2.3*(u+.69*warp));
    float x = dist/radio;
    float valor = r+.13*warp.y+.105*e-.21*x-.78*smoothstep(.78,1.27,x);
    valor = max(valor,.83-dist/.012);
    if(valor>.14) {
      vec3 borde = distance(col,c)<.38 ? a : c;
      col = valor<.36 ? borde : (valor<.53 ? b : (valor<.69 ? a : fondo));
    }
  }
  tinta = vec4(col+(hash(gl_FragCoord.xy)-.5)*.056,1.);
}`;

const cortina = base + `
float unionSuave(float x,float y,float k) {
  float h = max(k-abs(x-y),0.)/k;
  return min(x,y)-k*h*h*.25;
}
void main() {
  vec2 p = punto();
  float t = clamp(energia,0.,2.);
  bool sale = t>1.;
  float f = sale ? t-1. : t;
  float frente = mix(-.39,2.17,f*(1.35-.35*f));
  float sdf = p.y-frente;
  for(int i=0;i<13;i++) {
    float j = float(i);
    float fase = frame*.135+j*4.12;
    float x = (j-.5+.42*sin(j*17.))/11.;
    float largo = .105+.085*sin(fase)+.04*cos(3.*j);
    float radio = .056+.046*hash(vec2(j,9.));
    vec2 v = p-vec2(x,frente+largo);
    sdf = unionSuave(sdf,length(v)-radio,.052);
    v.y += largo*.69;
    sdf = unionSuave(sdf,length(v)-radio*.72,.044);
  }
  float alfa = 1.-smoothstep(-.00055,.00055,sdf);
  if(sale) alfa = 1.-alfa;
  tinta = vec4(mix(a,b,smoothstep(0.,1.,t))*alfa,alfa);
}`;

type GL = WebGL2RenderingContext;
type Pintar = (gl: GL, programa: WebGLProgram) => void;

function compilar(gl: GL, tipo: number, fuente: string) {
  const shader = gl.createShader(tipo);
  if (!shader) throw new Error('No se pudo crear el shader GL ' + gl.getError());
  gl.shaderSource(shader, fuente);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('Error de compilación GLSL\n' + log);
  }
  return shader;
}

function useLienzo(fuente: string, pintar: Pintar) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const recursos = useRef<{gl: GL; programa: WebGLProgram} | null>(null);
  useLayoutEffect(() => {
    const nodo = canvas.current!;
    let log = 'El navegador no proporcionó diagnóstico';
    const fallo = (ev: Event) => {log = (ev as WebGLContextEvent).statusMessage || log;};
    nodo.addEventListener('webglcontextcreationerror', fallo);
    const gl = nodo.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true,
      antialias: false, depth: false,
    });
    nodo.removeEventListener('webglcontextcreationerror', fallo);
    if (!gl) throw new Error('WebGL2 no disponible\n' + log);
    const programa = gl.createProgram();
    if (!programa) throw new Error('Error al crear programa GL ' + gl.getError());
    try {
      for (const [tipo, codigo] of [[gl.VERTEX_SHADER, vertice], [gl.FRAGMENT_SHADER, fuente]] as const) {
        const shader = compilar(gl, tipo, codigo);
        gl.attachShader(programa, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(programa);
      if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
        throw new Error('Error de enlace GLSL\n' + gl.getProgramInfoLog(programa));
      }
    } catch (error) {
      gl.deleteProgram(programa);
      throw error;
    }
    gl.disable(gl.DITHER);
    recursos.current = {gl, programa};
    return () => {
      gl.useProgram(null);
      gl.deleteProgram(programa);
      recursos.current = null;
    };
  }, [fuente]);

  useLayoutEffect(() => {
    const {gl, programa} = recursos.current!;
    gl.useProgram(programa);
    pintar(gl, programa);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
  });
  return <canvas ref={canvas} width={1080} height={1920}
    style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />;
}

function color(gl: GL, programa: WebGLProgram, nombre: string, hex: string) {
  if (!/^#([\da-f]{3}|[\da-f]{6})$/i.test(hex)) throw new Error('Color hexadecimal inválido ' + hex);
  const n = parseInt(hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1), 16);
  gl.uniform3f(gl.getUniformLocation(programa, nombre), (n >> 16)/255, ((n >> 8)&255)/255, (n&255)/255);
}

export const Dendrita: React.FC<{
  frame: number; semilla: number; fondo: string; colores: [string,string,string]; empuje: number;
}> = ({frame, semilla, fondo, colores, empuje}) => useLienzo(cartel, (gl, programa) => {
  gl.uniform1f(gl.getUniformLocation(programa, 'frame'), frame);
  gl.uniform1f(gl.getUniformLocation(programa, 'energia'), empuje);
  const bits = new Uint32Array(new Float64Array([semilla]).buffer);
  gl.uniform1ui(gl.getUniformLocation(programa, 'semilla'), bits[0] ^ bits[1]);
  color(gl, programa, 'fondo', fondo);
  colores.forEach((hex, i) => color(gl, programa, 'abc'[i], hex));
});

export const Onda: React.FC<{
  frame: number; desde: string; hasta?: string; progreso: number;
}> = ({frame, desde, hasta = desde, progreso}) => useLienzo(cortina, (gl, programa) => {
  gl.uniform1f(gl.getUniformLocation(programa, 'frame'), frame);
  gl.uniform1f(gl.getUniformLocation(programa, 'energia'), progreso);
  color(gl, programa, 'a', desde);
  color(gl, programa, 'b', hasta);
});
