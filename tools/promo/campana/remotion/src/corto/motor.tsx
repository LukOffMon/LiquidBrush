import React from 'react';
import {AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {encaja, mueve, tracking} from '../tema';

export type Mapa = {cuadros: number; envolventes: Record<'grave' | 'medio' | 'agudo', number[]>};
export const nivel = (m: Mapa, b: 'grave' | 'medio' | 'agudo', f: number) => m.envolventes[b][Math.max(0, Math.min(m.cuadros - 1, Math.round(f)))];
export const azar = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
/** Fuerza 1→0 desde el último golpe de la lista. */
export const golpe = (f: number, golpes: number[], cae = 3.2) => { let k = 0; for (const g of golpes) if (f >= g) k = Math.exp(-(f - g) / cae); return k; };

export const Tramo: React.FC<{de: number; a: number; children: React.ReactNode}> = ({de, a, children}) => <Sequence from={de} durationInFrames={a - de} premountFor={20}>{children}</Sequence>;

/** Todo el cuadro encaja el golpe: empujón, sacudida y separación de color. */
export const Impacto: React.FC<{f: number; k: number; fuerza?: number; children: React.ReactNode}> = ({f, k, fuerza = 1, children}) => {
  const q = k * fuerza;
  const d = Math.round(q * 26);
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#000'}}>
      <svg width="0" height="0" style={{position: 'absolute'}}>
        <filter id="rgb" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
          <feOffset in="r" dx={-d} result="r2" />
          <feColorMatrix in="SourceGraphic" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
          <feColorMatrix in="SourceGraphic" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
          <feOffset in="b" dx={d} result="b2" />
          <feBlend in="r2" in2="g" mode="screen" result="rg" />
          <feBlend in="rg" in2="b2" mode="screen" />
        </filter>
      </svg>
      <AbsoluteFill style={{backgroundColor: '#000', filter: d > 2 ? 'url(#rgb)' : undefined, transform: `translate(${(azar(f) - 0.5) * 54 * q}px, ${(azar(f + 9) - 0.5) * 70 * q}px) rotate(${(azar(f + 5) - 0.5) * 2.4 * q}deg) scale(${1.012 + 0.075 * q})`}}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Pantalla real de la app a sangre. `largo` > 1: secuencia a 30 por segundo. foco en % de la captura; z de→a. */
export const App: React.FC<{n: string; largo?: number; ini?: number; vel?: number; foco?: [number, number]; z?: [number, number]; dura?: number; giro?: number; filtro?: string}> = ({n, largo = 1, ini = 0, vel = 1, foco = [50, 40], z = [1.0, 1.12], dura = 30, giro = 0, filtro}) => {
  const f = useCurrentFrame();
  const i = Math.max(0, Math.min(largo - 1, Math.floor(ini + Math.max(0, f) * vel)));
  const entra = mueve(f, 0, 7, 0.34, 0);
  const s = z[0] + (z[1] - z[0]) * Math.min(1, Math.max(0, f) / dura) + entra;
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#000', perspective: 1700}}>
      <Img src={staticFile(`ui2/${n}/${String(i).padStart(3, '0')}.jpg`)} style={{position: 'absolute', width: '100%', top: 0, transformOrigin: `${foco[0]}% ${foco[1]}%`, transform: `translateY(${(960 - foco[1] * 23.37) * Math.min(1, Math.max(0, z[0] - 1) * 2.2)}px) rotateZ(${giro * (1 - f / dura / 2)}deg) rotateY(${giro * 2.4}deg) scale(${s})`, filter: filtro}} />
    </AbsoluteFill>
  );
};

/** Color que sube desde abajo: da base al rótulo y a cada verbo su propio mundo. */
export const Velo: React.FC<{c: string}> = ({c}) => <AbsoluteFill style={{background: `linear-gradient(180deg, rgba(${c},0) 44%, rgba(${c},.55) 58%, rgba(${c},.93) 74%, rgb(${c}))`}} />;

/** Rótulo: filas a todo el ancho que entran de golpe. Sombra propia para leerse sobre cualquier pantalla. */
export const Rotulo: React.FC<{filas: string[]; abajo?: number; color?: string; max?: number; ancho?: number; velo?: string | null; paso?: number; estira?: number}> = ({filas, abajo = 250, color = '#fff', max = 250, ancho = 950, velo = '0,0,0', paso = 2, estira = 1.45}) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      {velo ? <Velo c={velo} /> : null}
      <div style={{position: 'absolute', left: 65, bottom: abajo, width: ancho, transform: `scaleY(${estira})`, transformOrigin: '0 100%'}}>
        {filas.map((t, i) => {
          const s = Math.min(max, encaja(t, ancho, 900));
          const g = f - i * paso;
          return <div key={t} style={{font: `900 ${s}px/.9 Unbounded`, letterSpacing: tracking, color, whiteSpace: 'nowrap', opacity: g < 0 ? 0 : 1, transformOrigin: '0 60%', scale: String(mueve(g, 0, 5, 1.5, 1)), filter: g < 3 ? `blur(${(3 - g) * 5}px)` : undefined}}>{t}</div>;
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Una palabra ocupa el cuadro entero, plana. */
export const Palabra: React.FC<{t: string[]; color?: string; fondo?: string; ancho?: number; max?: number; alto?: number; ver?: number}> = ({t, color = '#fff', fondo = 'transparent', ancho = 980, max = 560, alto, ver = 99}) => {
  const f = useCurrentFrame();
  // `alto`: las filas se estiran hasta medir eso (el grito llena el cuadro)
  const y = alto ? alto / t.reduce((s, x) => s + Math.min(max, encaja(x, ancho, 900)) * 0.8, 0) : 1;
  return (
    <AbsoluteFill style={{backgroundColor: fondo, justifyContent: 'center', alignItems: 'center'}}>
      <div style={{scale: `${mueve(f, 0, 5, 1.7, 1) + Math.min(f, 12) * 0.003} ${(mueve(f, 0, 5, 1.7, 1) + Math.min(f, 12) * 0.003) * y}`, filter: f < 3 ? `blur(${(3 - f) * 7}px)` : undefined, textAlign: 'center'}}>
        {t.map((x, i) => <div key={x} style={{opacity: i < ver ? 1 : 0, marginTop: i && /[ÁÉÍÓÚ]/.test(x) ? '.14em' : 0, font: `900 ${Math.min(max, encaja(x, ancho, 900))}px/${alto ? 0.8 : 0.95} Unbounded`, letterSpacing: tracking, color, whiteSpace: 'nowrap'}}>{x}</div>)}
      </div>
    </AbsoluteFill>
  );
};

/** Fotograma de un plano 3D con zoom y nivel de luz. */
export const Plano: React.FC<{n: 'OJO' | 'FAUCES'; i: number; z?: number; luz?: number; x?: number; y?: number; filtro?: string}> = ({n, i, z = 1, luz = 1, x = 0, y = 0, filtro = ''}) => (
  <AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#000'}}>
    <Img src={staticFile(`cgi/${n}/${String(Math.max(1, Math.min(n === 'OJO' ? 100 : 48, Math.round(i)))).padStart(4, '0')}.jpg`)} style={{position: 'absolute', width: '100%', height: '100%', transform: `translate(${x}px, ${y}px) scale(${z})`, filter: `brightness(${luz}) ${filtro}`}} />
  </AbsoluteFill>
);

/** Barrotes que caen a golpes (cada uno en su cuadro) y salen disparados en `rompe`. */
export const Jaula: React.FC<{f: number; caen: number[]; rompe: number}> = ({f, caen, rompe}) => (
  <AbsoluteFill>
    {caen.map((c, i) => {
      if (f < c) return null;
      const x = [540, 180, 900, 360, 720, 20, 1060, 270, 810, 450, 630][i];
      const r = Math.max(0, f - rompe);
      const lado = x === 540 ? 1 : Math.sign(x - 540);
      return <div key={c + x} style={{position: 'absolute', left: x - 27, top: -260, width: 54, height: 2440, borderRadius: 27, background: 'linear-gradient(90deg,#000 0,#15131c 14%,#d9d9e4 26%,#4b4a58 38%,#07060a 58%,#2a2350 82%,#000 100%)', boxShadow: '0 0 40px 12px rgba(0,0,0,.55)', transform: `translate(${lado * r * r * 5 + (azar(f + i) - 0.5) * 5}px, ${mueve(f, c, c + 4, -2300, 0) + r * r * 3}px) rotate(${lado * r * (5 + i)}deg) scale(${1 + r * 0.12})`}} />;
    })}
  </AbsoluteFill>
);

const TUNEL = ['f-sonando', 'tema-lava', 'f-radio', 'mp3-ambar', 'f-inicio', 'tema-chicle', 'lab-mezcla', 'f-perfil', 'onda', 'tema-selva', 'f-artists', 'mp3-oceano', 'f-cola', 'anio-forma', 'f-playlists', 'reloj', 'tema-hielo', 'f-compartir', 'mp3-cereza', 'f-stats', 'letra', 'f-dormir', 'mp3-arcade', 'f-lista', 'f-buscar', 'anio-genero', 'mp3-casete', 'lab-adn'];
/** Vuelo entre todas las pantallas reales a la vez. `p` es la distancia recorrida. */
export const Tunel: React.FC<{p: number; giro?: number; filtro?: string}> = ({p, giro = 0, filtro}) => (
  <AbsoluteFill style={{backgroundColor: '#000', perspective: 900, overflow: 'hidden', filter: filtro}}>
    <AbsoluteFill style={{transformStyle: 'preserve-3d', transform: `rotateZ(${giro}deg)`}}>
      {Array.from({length: 90}, (_, i) => {
        const z = -i * 215 + p;
        if (z > 860 || z < -5200) return null;
        const a = i * 2.39996;
        const r = 400 + 150 * azar(i);
        const n = TUNEL[i % TUNEL.length];
        return <Img key={i} src={staticFile(`ui2/${n}/${n.includes('-') && !n.startsWith('mp3') && !n.startsWith('anio') ? '000' : '060'}.jpg`)} style={{position: 'absolute', left: 540 - 235, top: 960 - 508, width: 470, height: 1017, borderRadius: 62, transform: `translate3d(${Math.cos(a) * r}px, ${Math.sin(a) * r * 1.45}px, ${z}px) rotateY(${-Math.cos(a) * 34}deg) rotateX(${Math.sin(a) * 26}deg)`, filter: `brightness(${Math.max(0, Math.min(1.2, 1.25 + z / 4600))})`, boxShadow: '0 0 0 3px rgba(255,255,255,.22)'}} />;
      })}
    </AbsoluteFill>
  </AbsoluteFill>
);

/** Muro de portadas en movimiento. */
export const Muro: React.FC<{filtro?: string}> = ({filtro}) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: '#000', overflow: 'hidden', filter: filtro}}>
      <div style={{position: 'absolute', left: -360, top: -380, width: 1800, display: 'flex', flexWrap: 'wrap', gap: 18, transform: `rotate(-14deg) scale(${1.5 - 0.35 * mueve(f, 0, 12, 0, 1) + f * 0.004})`}}>
        {Array.from({length: 48}, (_, i) => <Img key={i} src={staticFile(`portadas/${String(1 + ((i * 7) % 16)).padStart(2, '0')}.jpg`)} style={{width: 282, height: 282, borderRadius: 22, translate: `0 ${(i % 6 % 2 ? -1 : 1) * f * 5}px`}} />)}
      </div>
    </AbsoluteFill>
  );
};

/** Últimas palabras legales y dirección, compartidas por los dos anuncios. */
export const Firma: React.FC<{de: number; lema: string; color?: string}> = ({de, lema, color = '#fff'}) => {
  const f = useCurrentFrame();
  const g = (n: number) => ({opacity: mueve(f, de + n, de + n + 9, 0, 1), translate: `0 ${mueve(f, de + n, de + n + 12, 34, 0)}px`});
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: 1240, textAlign: 'center', color}}>
      <div style={{font: '800 70px/1.1 Unbounded', letterSpacing: tracking, ...g(0)}}>{lema}</div>
      <div style={{font: '600 54px/1.2 Onest', marginTop: 70, ...g(8)}}>Ábrelo gratis en tu navegador</div>
      <div style={{font: '700 50px/1.2 Onest', marginTop: 20, color: '#c9b8ff', ...g(12)}}>lukoffmon.github.io/LiquidBrush</div>
    </div>
  );
};

/** Móvil suelto en el espacio, con la captura real. x, y en píxeles desde el centro. */
export const Movil: React.FC<{n: string; i?: number; x?: number; y?: number; rx?: number; ry?: number; rz?: number; s?: number; de?: [number, number]}> = ({n, i = 0, x = 0, y = 0, rx = 0, ry = 0, rz = 0, s = 1, de = [0, 900]}) => {
  const f = useCurrentFrame();
  const e = mueve(f, 0, 8, 1, 0);
  return (
    <AbsoluteFill style={{perspective: 1500}}>
      <Img src={staticFile(`ui2/${n}/${String(i).padStart(3, '0')}.jpg`)} style={{position: 'absolute', left: 540 - 310, top: 960 - 671, width: 620, height: 1342, borderRadius: 88, border: '9px solid #0a0a0e', boxShadow: '0 0 0 4px #8d8d9b, 0 60px 120px rgba(0,0,0,.8)', transform: `translate3d(${x + de[0] * e}px, ${y + de[1] * e}px, 0) rotateX(${rx + e * 30}deg) rotateY(${ry + f * 0.35 * Math.sign(ry || 1)}deg) rotateZ(${rz + e * 14}deg) scale(${s + f * 0.003})`}} />
    </AbsoluteFill>
  );
};
