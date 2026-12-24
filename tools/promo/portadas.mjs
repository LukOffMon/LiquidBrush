/* global document */
// Portadas originales para la web y el video de Liquid: cromo líquido sobre color. Nada de terceros.
//     CANAL=msedge node tools/promo/portadas.mjs
import fs from 'node:fs';
import { chromium } from '@playwright/test';
const FS = `#version 300 es
precision highp float; uniform float s; uniform int modo; uniform vec3 A,B,C; out vec4 o;
float h(float n){return fract(sin(n*91.345+s*13.7)*47453.5453);}
float une(float a,float b,float k){float x=max(k-abs(a-b),0.)/k;return max(a,b)+x*x*k*.25;}
float F(vec2 p){
  float f=-1.;
  if(modo==0){for(int i=0;i<9;i++){float n=float(i);vec2 c=(vec2(h(n),h(n+20.))-.5)*1.35;float r=.10+.24*h(n+40.)*h(n+60.);f=une(f,r*r-dot(p-c,p-c),.09);}}
  if(modo==1){float a=atan(p.y,p.x),l=length(p);float r=.52+.07*sin(a*3.+s)+.05*sin(a*5.-s*2.);float g=.15+.05*sin(a*2.+s);f=g*g-(l-r)*(l-r);f=une(f,.026-dot(p,p),.03);}
  if(modo==2){for(int i=0;i<7;i++){float n=float(i);float x=-.72+.24*n+.05*(h(n)-.5);float b=.15-1.0*h(n+7.);float y=max(b-p.y,0.);float r=.085+.03*h(n+3.);float v=r*r-(p.x-x)*(p.x-x)-y*y;f=une(f,v,.05);f=une(f,r*r*1.7-dot(p-vec2(x,b),p-vec2(x,b)),.03);} f=une(f,(p.y-.62)*.35,.1);}
  if(modo==3){float w=.5+.5*sin(length(p-vec2(.3*sin(s),.25*cos(s)))*17.+s)+.35*sin(p.x*5.+s*2.)*cos(p.y*4.-s);f=.06+.05*w;}
  return f;}
vec3 est(vec3 r){float y=r.y+.12*sin(r.x*2.4+s)+.05*sin(r.x*6.);
  vec3 c=mix(C*.05,B*.55,smoothstep(-1.,-.2,y)*(1.-smoothstep(-.2,.1,y)));
  c+=vec3(1.)*smoothstep(.14,.22,y)*(1.-smoothstep(.4,.7,y)); c+=A*.8*smoothstep(-.46,-.36,y)*(1.-smoothstep(-.34,-.18,y));
  c+=vec3(1.2)*smoothstep(.8,.9,y)*(1.-smoothstep(.93,1.,y)); return c;}
void main(){vec2 p=(gl_FragCoord.xy-300.)/300.; float e=.0033,f=F(p);
  vec2 g=vec2(F(p+vec2(e,0.))-F(p-vec2(e,0.)),F(p+vec2(0.,e))-F(p-vec2(0.,e)))/(2.*e);
  float a=smoothstep(-.8,.8,f/max(length(g)*e,1e-6));
  vec3 fondo=mix(C,B,smoothstep(-1.1,1.2,p.y+.35*sin(p.x*1.7+s))); fondo=mix(fondo,A,.55*exp(-3.*dot(p-vec2(.4*sin(s),.4),p-vec2(.4*sin(s),.4))));
  fondo*=1.-.35*exp(min(F(p+vec2(-.05,.07)),0.)*14.);
  vec3 N=normalize(vec3(-g*(modo==3?1.6:.5),sqrt(max(f,0.))*.9+.004)); vec3 c=est(reflect(vec3(0.,0.,-1.),N)); float fr=pow(1.-N.z,2.);
  c=mix(c,c*.5+(.5+.5*cos(6.2831*(vec3(0.,.33,.62)+fr*1.2+p.x*.2+s)))*mix(A,vec3(1.),.35)*.8,fr*.6);
  c=mix(fondo,pow(c,vec3(.85)),a); float gr=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5; o=vec4(c+gr*.035,1.);}`;
// [modo, semilla, claro, medio, oscuro]
const P = [[0, 1.2, 'ff9ad5', 'e4442f', '40091c'], [1, 2.4, 'fff1b8', 'f2a03d', '7a2410'], [2, 3.1, 'c9f4ff', '3f7bff', '0b1550'], [3, 4.4, 'd9c8ff', '7b4dff', '140a3a'],
  [1, 5.2, 'ffffff', 'b9b6c9', '4a4659'], [0, 6.7, 'd6ffe9', '1fae86', '04302e'], [3, 7.9, 'ffd0c2', 'ff5b4d', '3a0713'], [2, 8.3, 'ffe3f3', 'e85fa9', '4d0f45'],
  [0, 9.6, 'ffe9a8', 'e2b714', '4a3503'], [1, 10.1, 'b9a0ff', '3a1d8a', '08030f'], [2, 11.4, 'e9e4ff', '8d80b8', '1d1730'], [3, 12.7, 'c4fff6', '2aa7b8', '06222e'],
  [0, 13.5, 'ffffff', '6f7dff', '10104a'], [1, 14.8, 'ffc4a3', 'd9482b', '2b0a1e'], [2, 15.3, 'eaffc2', '6fb53a', '12300f'], [0, 16.9, 'ffb3f0', '8a2be2', '12001f']];
const b = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});
const p = await b.newPage();
for (const [i, c] of P.entries()) {
  const url = await p.evaluate(([fs_, [modo, s, ...col]]) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 600; const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true });
    const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, fs_]]) { const h = gl.createShader(t); gl.shaderSource(h, x); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(g, h); }
    gl.linkProgram(g); gl.useProgram(g); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = (n) => gl.getUniformLocation(g, n); gl.uniform1f(u('s'), s); gl.uniform1i(u('modo'), modo); ['A', 'B', 'C'].forEach((n, k) => gl.uniform3f(u(n), ...[0, 2, 4].map((q) => parseInt(col[k].slice(q, q + 2), 16) / 255)));
    gl.viewport(0, 0, 600, 600); gl.drawArrays(gl.TRIANGLES, 0, 3); return cv.toDataURL('image/jpeg', 0.86);
  }, [FS, c]);
  fs.writeFileSync(new URL(`./portadas/${String(i + 1).padStart(2, '0')}.jpg`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
}
await b.close();
console.log('16 portadas en tools/promo/portadas');
