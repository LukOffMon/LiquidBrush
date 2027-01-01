import React, {useLayoutEffect, useMemo, useRef} from 'react';
import {encaja} from '../tema';

const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D t; uniform float f,derrite,golpe,calor,alto; uniform vec2 caja; uniform vec3 tinte; out vec4 sal;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
float r1(float x){float i=floor(x),u=fract(x);u=u*u*(3.-2.*u);return mix(h1(i),h1(i+1.),u);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float r2(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(h2(i),h2(i+vec2(1,0)),u.x),mix(h2(i+vec2(0,1)),h2(i+1.),u.x),u.y);}
// Lo de abajo se estira en goterones: el tercio alto de la letra se queda legible
vec3 lee(vec2 p){
  float H=caja.y-caja.x, c=pow(r1(p.x*.021+3.),3.2)*1.5+pow(r1(p.x*.055+40.),5.)*.9;
  float D=derrite*c*1150., m=caja.x+H*.5, y=p.y;
  y+=derrite*30.*(r2(vec2(p.x*.006,f*.02))-.5);
  if(y>m) y=m+(y-m)*(H*.5)/(H*.5+D);
  p.x+=derrite*14.*sin(p.y*.012+f*.09);
  return texture(t,vec2(p.x,y)/vec2(1080.,1920.)).rgb;
}
float alt(vec2 p){vec3 q=lee(p);return q.g*.45+q.b*.9;}
vec3 env(float x){
  x=fract(x*.5+.5);
  vec3 c=vec3(.01,.01,.02);
  c+=vec3(1.05)*smoothstep(.10,.0,abs(x-.60));
  c+=vec3(.62,.62,.70)*smoothstep(.16,.0,abs(x-.86));
  c+=mix(vec3(.34,.16,1.),vec3(1.,.16,.02),calor)*1.0*smoothstep(.13,.0,abs(x-.30));
  c+=mix(vec3(.10,.09,.16),vec3(.25,.04,.0),calor)*smoothstep(.2,.0,abs(x-.1));
  return c;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,1920.-gl_FragCoord.y); vec3 q=lee(p);
  float a=mix(q.r,smoothstep(.40,.56,q.g),smoothstep(0.,.05,derrite));
  if(a<.004){sal=vec4(0);return;}
  float e=alto*.022;
  vec2 g=vec2(alt(p+vec2(e,0))-alt(p-vec2(e,0)),alt(p+vec2(0,e))-alt(p-vec2(0,e)));
  vec3 n=normalize(vec3(-g*1.9,.62));
  float w=r2(p*.0042+vec2(f*.012,-f*.02))-.5;
  float x=n.y*.92+n.x*.42+w*.75+(p.y-caja.x)/(caja.y-caja.x)*.55+golpe*.35;
  vec3 c=env(x);
  c+=vec3(.9)*pow(max(0.,dot(n,normalize(vec3(-.45,-.62,.55)))),22.);
  c=mix(c,vec3(1),.10)*mix(vec3(1),tinte,.35);
  c+=.55*golpe*c;
  sal=vec4(min(c,1.)*a,a);
}`;

/** Texto de metal líquido. `derrite` 0…1 estira la mitad baja en goterones; `calor` 0 frío (violeta) … 1 fundido (rojo). */
export const Metal: React.FC<{filas: string[]; f: number; centro?: number; ancho?: number; maxTalla?: number; derrite?: number; golpe?: number; calor?: number; tinte?: [number, number, number]; interlinea?: number; estira?: number}> = ({filas, f, centro = 960, ancho = 990, maxTalla = 620, derrite = 0, golpe = 0, calor = 0, tinte = [1, 1, 1], interlinea = 0.9, estira = 1}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const gl = useRef<{g: WebGL2RenderingContext; p: WebGLProgram} | null>(null);
  const clave = filas.join('|');
  const texto = useMemo(() => {
    const tallas = filas.map((t) => Math.min(maxTalla, encaja(t, ancho, 900)));
    const total = tallas.reduce((s, t) => s + t * interlinea * estira, 0);
    const media = Math.min(...tallas);
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1920;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000'; x.fillRect(0, 0, 1080, 1920);
    x.globalCompositeOperation = 'lighter';
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const capas: [string, number][] = [['#f00', 0], ['#0f0', 0.022], ['#00f', 0.055]];
    for (const [color, k] of capas) {
      x.fillStyle = color;
      let y = centro - total / 2;
      filas.forEach((t, i) => {
        const s = tallas[i];
        x.font = `900 ${s}px Unbounded`;
        x.letterSpacing = `${-0.055 * s}px`;
        x.filter = k ? `blur(${Math.max(2, media * k)}px)` : 'none';
        x.setTransform(1, 0, 0, estira, 0, y);
        x.fillText(t, 540 - 0.0275 * s, s * (0.36 + interlinea / 2));
        y += s * interlinea * estira;
      });
      x.setTransform(1, 0, 0, 1, 0, 0);
    }
    return {c, caja: [centro - total / 2, centro + total / 2], alto: media};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, centro, ancho, maxTalla, interlinea, estira]);
  useLayoutEffect(() => {
    const g = ref.current!.getContext('webgl2', {preserveDrawingBuffer: true, premultipliedAlpha: true, antialias: false});
    if (!g) throw new Error('Sin WebGL2');
    const p = g.createProgram()!;
    for (const [tipo, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) {
      const s = g.createShader(tipo)!;
      g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? 'GLSL');
      g.attachShader(p, s);
    }
    g.linkProgram(p); g.useProgram(p);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    gl.current = {g, p};
    return () => { gl.current = null; };
  }, []);
  useLayoutEffect(() => {
    const {g} = gl.current!;
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, texto.c);
  }, [texto]);
  useLayoutEffect(() => {
    const {g, p} = gl.current!;
    const u = (n: string) => g.getUniformLocation(p, n);
    g.uniform1f(u('f'), f); g.uniform1f(u('derrite'), derrite); g.uniform1f(u('golpe'), golpe); g.uniform1f(u('calor'), calor); g.uniform1f(u('alto'), texto.alto);
    g.uniform2f(u('caja'), texto.caja[0], texto.caja[1]); g.uniform3f(u('tinte'), ...tinte);
    g.viewport(0, 0, 1080, 1920); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3); g.finish();
  });
  return <canvas ref={ref} width={1080} height={1920} style={{position: 'absolute', inset: 0}} />;
};
