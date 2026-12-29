import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const fuente = readFileSync('partitura.js', 'utf8');
const contexto = vm.createContext({});
vm.runInContext(fuente, contexto);
const { analizar } = contexto.LiquidPartitura;
const RATE = 22050;

test.beforeEach(() => {
  test.skip(test.info().project.name === 'escritorio', 'El análisis solo depende de Node');
});

function ruidoBlanco(n) {
  let semilla = 123;
  return Float32Array.from({ length: n }, () => {
    semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0;
    return semilla / 2147483648 - 1;
  });
}

function bombo(canal, rate, t, fuerza) {
  const inicio = Math.round(t * rate);
  for (let i = 0; i < 0.16 * rate && i + inicio < canal.length; i++) {
    const s = i / rate;
    const ciclos = 55 * s + 0.8 * (1 - Math.exp(-70 * s));
    canal[inicio + i] += fuerza * Math.exp(-24 * s) * Math.sin(2 * Math.PI * ciclos);
  }
}

function tema({ bpm, dur, fase, rate = RATE, subdividir = false, fluctuar = false }) {
  const canal = ruidoBlanco(rate * dur);
  for (let i = 0; i < canal.length; i++) {
    const t = i / rate;
    // Los cambios de nota siguen un reloj independiente del bombo.
    const hz = 330 + 55 * (Math.floor(t * 2.7) % 3);
    const melodia = Math.sin(2 * Math.PI * hz * t) + 0.5 * Math.sin(2 * Math.PI * 660 * t);
    canal[i] = canal[i] * 0.035 + 0.15 * melodia;
  }
  const ataques = [];
  for (let t = fase; t < dur; t += (60 / bpm) * (fluctuar ? 1 + 0.05 * Math.sin(0.8 * t) : 1)) {
    ataques.push(t);
    bombo(canal, rate, t, 0.85);
    if (subdividir) bombo(canal, rate, t + 30 / bpm, 0.33);
  }
  return { canal, ataques };
}

function comprobarRejilla(p, bpm, ataques) {
  expect(p.confianza).toBeGreaterThan(0.8);
  expect(p.confianza).toBeLessThanOrEqual(1);
  expect(Math.abs(p.bpm / bpm - 1)).toBeLessThan(0.0005);
  expect(p.fase).toBeGreaterThanOrEqual(0);
  expect(p.fase).toBeLessThan(60 / p.bpm);
  expect(Math.abs(p.fase - ataques[0])).toBeLessThan(0.015);
  const ultimo = p.fase + (ataques.length - 1) * 60 / p.bpm;
  expect(Math.abs(ultimo - ataques.at(-1))).toBeLessThan(0.025);
  expect(p.golpes.length).toBe(ataques.length);
  const errores = ataques.map((t, i) => Math.abs(p.golpes[i] - t));
  expect(Math.max(...errores)).toBeLessThanOrEqual(0.025);
  expect(p.golpes.every((t, i, golpes) => !i || t - golpes[i - 1] >= 0.12)).toBe(true);
}

for (const caso of [
  { bpm: 128, fase: 0.173, dur: 240 },
  { bpm: 93.7, fase: 0.371, dur: 210 },
  { bpm: 78, fase: 0.173, dur: 30, subdividir: true },
  { bpm: 156, fase: 0.173, dur: 30, rate: 44100 },
  { bpm: 120, fase: 0, dur: 30, rate: 48000 }
]) {
  test(`Rejilla hasta el último pulso a ${caso.bpm} BPM con melodía y ruido`, () => {
    const { canal, ataques } = tema(caso);
    const inicio = performance.now();
    const p = analizar(canal, caso.rate || RATE);
    expect(performance.now() - inicio).toBeLessThan(6000);
    expect(p.dur).toBe(caso.dur);
    expect(p.fps).toBeGreaterThanOrEqual(18);
    expect(p.fps).toBeLessThanOrEqual(25);
    expect(p.bandas.length).toBe(4 * Math.ceil(p.dur * p.fps));
    comprobarRejilla(p, caso.bpm, ataques);
  });
}

test('La batería fluctuante conserva los ataques sin prometer una rejilla estable', () => {
  const { canal, ataques } = tema({ bpm: 120, fase: 0.173, dur: 60, fluctuar: true });
  const p = analizar(canal, RATE);
  expect(p.golpes.length).toBe(ataques.length);
  expect(p.confianza).toBeLessThan(0.4);
});

function tono(hz, dur, rate = RATE) {
  return Float32Array.from({ length: dur * rate }, (_, i) => 0.3 * Math.sin(2 * Math.PI * hz * i / rate));
}

test('Detecta el cambio de timbre y recorta los silencios de los extremos', () => {
  const canal = new Float32Array(30 * RATE);
  canal.set(tono(80, 13), 2 * RATE);
  canal.set(tono(5300, 12), 15 * RATE);
  const p = analizar(canal, RATE);
  expect(Math.abs(p.inicio - 2)).toBeLessThan(0.03);
  expect(Math.abs(p.fin - 27)).toBeLessThan(0.06);
  expect(p.secciones).toHaveLength(1);
  expect(Math.abs(p.secciones[0] - 15)).toBeLessThan(0.6);
  expect(p.forma.length).toBe(400);
  expect(Math.max(...p.forma)).toBe(255);
  expect(p.forma[0] + p.forma[399]).toBe(0);
  expect(p.bandas.slice(0, p.fps * 4).every(x => x === 0)).toBe(true);
});

test('Los cortes se ordenan por tiempo y respetan la separación y el límite', () => {
  const rate = 11025;
  const canal = new Float32Array(200 * rate);
  const tonos = [tono(80, 5, rate), tono(4200, 5, rate)];
  for (let i = 0; i < 40; i++) canal.set(tonos[i % 2], 5 * i * rate);
  const { secciones } = analizar(canal, rate);
  expect(secciones.length).toBeGreaterThan(1);
  expect(secciones.length).toBeLessThanOrEqual(16);
  expect(secciones.every((t, i) => t > 0 && t < 200 && (!i || t - secciones[i - 1] >= 8))).toBe(true);
});

test('Separa graves, medios y agudos incluso en una grabación débil', () => {
  for (const [b, hz] of [70, 550, 5800].entries()) {
    const canal = tono(hz, 5).map(x => x * 0.002);
    const p = analizar(canal, RATE);
    const centro = p.bandas.slice(8 * p.fps, 8 * p.fps + 4);
    expect(centro[b]).toBeGreaterThan(200);
    expect(centro[3]).toBeGreaterThan(200);
    expect(centro[(b + 1) % 3] + centro[(b + 2) % 3]).toBeLessThan(15);
    expect(p.bpm).toBe(0);
  }
});

test('El máximo conserva un transitorio breve y dos ataques cercanos cuentan una vez', () => {
  const canal = new Float32Array(RATE * 3);
  // Una ráfaga de 5 ms en un cuadro de 50 ms. Promediar diluiría su nivel.
  canal.set(tono(5000, 0.005).map(x => x * 2), 12500);
  bombo(canal, RATE, 1, 0.9);
  bombo(canal, RATE, 1.09, 0.8);
  const p = analizar(canal, RATE);
  const cuadro = Math.floor(12500 * p.fps / RATE);
  expect(p.bandas[cuadro * 4 + 3]).toBeGreaterThan(150);
  expect(p.golpes).toHaveLength(1);
});

test('Los ataques de medios no se etiquetan como bombos', () => {
  const canal = tono(440, 12);
  for (let i = 0; i < canal.length; i++) canal[i] *= Math.exp(-16 * ((i / RATE) % 0.5));
  const p = analizar(canal, RATE);
  expect(p.golpes).toHaveLength(0);
  expect(Math.abs(p.bpm - 120)).toBeLessThan(0.1);
});

test('Vacío, silencio, continua, muestras no finitas y clips breves', () => {
  for (const canal of [new Float32Array(), new Float32Array(1), new Float32Array(3 * RATE),
    new Float32Array(2 * RATE).fill(0.25), Float32Array.of(NaN, Infinity, -Infinity)]) {
    const p = analizar(canal, RATE);
    expect(p.v).toBe(1);
    expect(p.bpm + p.fase + p.confianza + p.inicio + p.fin).toBe(0);
    expect(p.golpes.length + p.secciones.length).toBe(0);
    expect(p.forma.length).toBe(400);
    expect(p.forma.some(Boolean) || p.bandas.some(Boolean)).toBe(false);
  }
  const corto = tono(120, 1.5);
  corto[512] = NaN;
  const p = analizar(corto, RATE);
  expect(p.bpm).toBe(0);
  expect(p.fin).toBe(1.5);
  expect(p.forma.at(-1)).toBeGreaterThan(200);
});

test('El ruido de fondo no simula música', () => {
  const canal = ruidoBlanco(20 * RATE).map(x => x * 0.001);
  const p = analizar(canal, RATE);
  expect(p.bpm).toBe(0);
  expect(p.golpes).toHaveLength(0);
  expect(p.bandas.reduce((a, b) => a + b, 0) / p.bandas.length).toBeLessThan(5);
});

test('El script respeta la página y el Worker transfiere los tres buffers o devuelve error', () => {
  const pagina = { onmessage: () => {}, postMessage: () => {} };
  const anterior = pagina.onmessage;
  vm.runInNewContext(fuente, pagina);
  expect(pagina.onmessage).toBe(anterior);

  let respuesta, buffers;
  const worker = vm.createContext({
    postMessage(mensaje, transfer = []) {
      buffers = transfer;
      respuesta = structuredClone(mensaje, { transfer });
    }
  });
  vm.runInContext(`
    globalThis.WorkerGlobalScope = class {};
    Object.setPrototypeOf(globalThis, WorkerGlobalScope.prototype);
    ${fuente}
  `, worker);
  const canal = new Float32Array(RATE);
  bombo(canal, RATE, 0.1, 1);
  worker.onmessage({ data: { id: 42, canal, rate: RATE } });
  expect(respuesta.id).toBe(42);
  expect(respuesta.partitura.bandas).toBeInstanceOf(Uint8Array);
  expect(respuesta.partitura.forma).toBeInstanceOf(Uint8Array);
  expect(respuesta.partitura.golpes).toBeInstanceOf(Float32Array);
  expect(respuesta.partitura.golpes).toHaveLength(1);
  expect(buffers).toHaveLength(3);
  expect(buffers.every(b => b.byteLength === 0)).toBe(true);
  worker.onmessage({ data: { id: 43, canal, rate: 0 } });
  expect(respuesta).toEqual({ id: 43, error: expect.any(String) });
});
