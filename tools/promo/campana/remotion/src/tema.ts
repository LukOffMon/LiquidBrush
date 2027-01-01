import {continueRender, delayRender, Easing, interpolate, staticFile} from 'remotion';
import mapa from '../../AUDIO_MAP.json';

export const COLOR = {
  negro: '#000000', plata: '#f4f4f5', lila: '#b9a0ff', violeta: '#2a0a78', rojo: '#ff2a1f', rosa: '#ff3d9a', verde: '#00803c', azul: '#1230ff', ambar: '#e0a526', tinta: '#0b0716',
};
export const ENTRA = Easing.bezier(0.16, 1, 0.3, 1);
export const SALE = Easing.bezier(0.7, 0, 0.84, 0);
export const FPS = 30;
export const TOTAL = 1800;

const PULSO = mapa.pulso_s * FPS;
/** Cuadro absoluto del pulso n (el compás son 4). Todos los cortes salen de aquí. */
export const pulso = (n: number) => Math.round(n * PULSO);
/** Energía 0..1 de una banda en un cuadro absoluto, con la caída de un líquido denso. */
export const energia = (banda: 'grave' | 'medio' | 'agudo', cuadro: number, caida = 0.86) => {
  const e = mapa.envolventes[banda];
  let g = 0;
  for (let i = 12; i >= 0; i--) g = Math.max(e[Math.min(TOTAL - 1, Math.max(0, cuadro - i))], g * caida);
  return g;
};
export const mueve = (f: number, a: number, b: number, de: number, hasta: number, easing = ENTRA) =>
  interpolate(f, [a, b], [de, hasta], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing});

const fuentes = delayRender('fuentes');
Promise.all([
  new FontFace('Unbounded', `url(${staticFile('fuentes/Unbounded.ttf')})`, {weight: '200 900'}).load(),
  new FontFace('Onest', `url(${staticFile('fuentes/Onest.ttf')})`, {weight: '100 900'}).load(),
]).then((fs) => {
  fs.forEach((f) => document.fonts.add(f));
  continueRender(fuentes);
});

let lienzo: CanvasRenderingContext2D | null = null;
const TRACK = -0.055;
/** Tamaño de letra para que `texto` mida justo `ancho`. */
export const encaja = (texto: string, ancho: number, peso: number) => {
  lienzo ??= document.createElement('canvas').getContext('2d')!;
  lienzo.font = `${Math.round(peso)} 100px Unbounded`;
  return (ancho / (lienzo.measureText(texto).width + (texto.length - 1) * 100 * TRACK)) * 100;
};
export const tracking = `${TRACK}em`;
