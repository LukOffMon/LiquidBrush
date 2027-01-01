import React from 'react';
import {AbsoluteFill, Img, interpolateColors, staticFile, useCurrentFrame} from 'remotion';
import {Dendrita, Onda} from './Dendrita';
import {Bloque, Cgi, Dato, Fondo} from './piezas';
import {COLOR, ENTRA, energia, mueve, pulso, SALE, tracking} from './tema';

const {negro, plata, lila, violeta, rojo, rosa, verde, azul, tinta, ambar} = COLOR;
const B = 29.756; // un compás, en cuadros
const compas = (n: number) => Math.round(n * B);

// ---------- Acto 1 · el sonido da forma al metal ----------
export const Cimatica: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: negro}}>
      <Cgi plano="P01" ext="jpg" cuadros={119} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,.0) 45%, rgba(0,0,0,.82) 74%, #000 100%)'}} />
      <Bloque filas={['Esto es una']} y={1196} color={plata} entra={[4]} ancho={800} peso={600} />
      <Bloque filas={['canción.']} y={1340} color={plata} entra={[15]} peso={800} />
    </AbsoluteFill>
  );
};

// Gotas de la palabra: posición (0-1 del ancho), grosor, largo y cuadro en que empiezan.
// Cuelgan del cuerpo redondo de la letra: bajo el asta, la «d» se leería «q».
const GOTAS = [[0.045, 18, 150, 30], [0.333, 18, 330, 36], [0.5, 15, 80, 54], [0.785, 18, 220, 42]];
/** La palabra gotea: cada gota nace con hombros curvos en la base de la letra, se estira y suelta una bola. */
const Derretida: React.FC = () => {
  const f = useCurrentFrame();
  const y = 1330;
  const base = y + 84;
  return (
    <>
      <Bloque filas={['derritiéndose.']} y={y} color={plata} entra={[2]} />
      <svg width="1080" height="1920" style={{position: 'absolute'}} fill={plata}>
        {GOTAS.map(([u, w, largo, ini]) => {
          const x = 56 + 968 * u;
          const r = w / 2;
          const punta = mueve(f, ini, ini + 60, 0, largo);
          const l = punta * (1 - 0.6 * mueve(f, ini + 44, ini + 62, 0, 1)); // al soltar la bola, el hilo se recoge
          const n = mueve(f, ini, ini + 14, 0, 1);
          if (punta <= 0) return null;
          const cae = mueve(f, ini + 38, ini + 64, 0, 460, (t) => t * t * t);
          const fino = r * (1 - 0.45 * mueve(f, ini + 20, ini + 60, 0, 1));
          const c = base + l;
          const bola = r * 1.45 * n;
          return (
            <g key={u}>
              <path d={`M${x - r * 2.4 * n} ${base - 7} C${x - r} ${base - 3} ${x - fino} ${base + 4} ${x - fino} ${base + Math.min(l, 26)} L${x - fino} ${c} A${fino} ${fino} 0 0 0 ${x + fino} ${c} L${x + fino} ${base + Math.min(l, 26)} C${x + fino} ${base + 4} ${x + r} ${base - 3} ${x + r * 2.4 * n} ${base - 7} Z`} />
              <ellipse cx={x} cy={base + punta + cae} rx={bola * (1 - Math.min(0.15, cae / 1500))} ry={bola * (1.12 + Math.min(0.5, cae / 500))} />
            </g>
          );
        })}
      </svg>
    </>
  );
};

export const Escultura: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: negro}}>
    <Cgi plano="P02" ext="png" cuadros={119} />
    <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0) 52%, rgba(0,0,0,.9) 69%, #000 100%)'}} />
    <Derretida />
  </AbsoluteFill>
);

export const Nombre: React.FC = () => {
  const f = useCurrentFrame();
  return (
  <AbsoluteFill style={{backgroundColor: negro}}>
    <Cgi plano="P03" ext="png" cuadros={119} style={{scale: String(mueve(f, 40, 72, 1, 0.82) + mueve(f, 104, 119, 0, 0.18, SALE)), translate: `0 ${mueve(f, 40, 72, 0, -64) + mueve(f, 104, 119, 0, 64, SALE)}px`}} />
  </AbsoluteFill>
  );
};

// ---------- Acto 2 · el producto ----------
export const Macro: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: negro}}>
      <Cgi plano="P04" ext="jpg" cuadros={119} />
      <AbsoluteFill style={{opacity: mueve(f, compas(1), compas(1) + 12, 0, 1) - mueve(f, compas(3) + 4, compas(3) + 14, 0, 1), background: 'linear-gradient(180deg, rgba(0,0,0,.78) 0%, rgba(0,0,0,.62) 22%, rgba(0,0,0,0) 36%)'}} />
      <Bloque filas={['Un reproductor', 'de música.']} y={226} color={plata} entra={[compas(1), compas(1) + 6]} sale={compas(3) + 4} ancho={880} x={64} hueco={0.2} />
      {f >= 103 ? <Onda frame={f} desde={lila} progreso={mueve(f, 103, 119, 0, 1, (x) => x)} /> : null}
    </AbsoluteFill>
  );
};

export const Abres: React.FC = () => {
  const f = useCurrentFrame();
  return (
  <AbsoluteFill>
    <Fondo color={lila} />
    <Bloque filas={['Abres.']} y={232} color={tinta} entra={[2]} sale={compas(1) - 7} absoluto={pulso(32)} />
    <Bloque filas={['Suena.']} y={232} color={tinta} entra={[compas(1)]} absoluto={pulso(32)} />
    <Cgi plano="P05" ext="png" cuadros={119} style={{translate: `0 ${mueve(f, 5, 17, 0, 74)}px`}} />
  </AbsoluteFill>
  );
};

export const Letra: React.FC = () => {
  const f = useCurrentFrame();
  const palabras = ['La letra,', 'palabra', 'por', 'palabra.'];
  const y = [0, 1, 2, 2];
  return (
    <AbsoluteFill style={{backgroundColor: negro}}>
      <Cgi plano="P06" ext="jpg" cuadros={119} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, #000 22%, rgba(0,0,0,0) 36%)'}} />
      <div style={{position: 'absolute', left: 60, top: 214, font: '700 112px/1.08 Unbounded', letterSpacing: tracking}}>
        {[0, 1, 2].map((fila) => (
          <div key={fila} style={{display: 'flex', gap: 34}}>
            {palabras.map((p, i) => y[i] === fila ? (
              <span key={i} style={{position: 'relative', color: '#786b99'}}>
                {p}
                <span style={{position: 'absolute', left: 0, top: 0, color: plata, whiteSpace: 'nowrap', clipPath: `inset(-20% ${100 - mueve(f, pulso(i * 2), pulso(i * 2) + 12, 0, 100)}% -20% 0)`}}>{p}</span>
              </span>
            ) : null)}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const ModoMp3: React.FC = () => {
  const f = useCurrentFrame();
  const mundos = [[verde, lila], [rojo, tinta], [rosa, azul], [lila, '#a00d22']];
  const n = Math.min(3, Math.floor((f + 0.5) / B));
  const [bg, letra] = mundos[n];
  // el color nuevo barre en la dirección en que gira el carrusel
  const k = n ? mueve(f, compas(n), compas(n) + 9, 100, 0) : 0;
  return (
    <AbsoluteFill>
      <Fondo color={mundos[Math.max(0, n - 1)][0]} />
      <AbsoluteFill style={{backgroundColor: bg, clipPath: `inset(0 0 0 ${k}%)`}} />
      <Dato y={212} talla={60} color={letra}>Modo</Dato>
      <Bloque filas={['MP3']} y={274} color={letra} absoluto={pulso(48)} entra={[2]} />
      <Cgi plano="P07" ext="png" cuadros={119} />
    </AbsoluteFill>
  );
};

export const Juntos: React.FC = () => {
  const f = useCurrentFrame();
  const tele = f >= compas(2);
  return (
    <AbsoluteFill>
      <Fondo color={azul} />
      {tele ? <AbsoluteFill style={{backgroundColor: rojo, clipPath: `inset(${mueve(f, compas(2), compas(2) + 10, 100, 0)}% 0 0 0)`}} /> : null}
      {tele ? null : <Bloque filas={['Juntos,', 'aunque estén lejos.']} y={222} color={plata} entra={[2, compas(1)]} />}
      <Cgi plano="P08" ext="png" cuadros={119} style={{top: mueve(f, compas(2) - 6, compas(2) + 6, 110, 0)}} />
      {tele
        ? <Bloque filas={['Y en la tele.']} y={236} color={tinta} entra={[compas(2) + 2]} />
        : null}
    </AbsoluteFill>
  );
};

// ---------- Acto 3 · clímax ----------
export const Materias: React.FC = () => {
  const f = useCurrentFrame();
  const n = Math.min(3, Math.floor((f + 0.5) / B));
  const l = f - compas(n);
  const mundos: Array<{bg: React.ReactNode; filas: string[]; color: string}> = [
    {bg: <Fondo color={rojo} />, filas: ['Se', 'estira.'], color: tinta},
    {bg: <Fondo color={tinta} />, filas: ['Se', 'dobla.'], color: rosa},
    {bg: <Fondo color={azul} />, filas: ['Se', 'funde.'], color: plata},
    {bg: <Fondo color={lila} />, filas: ['Y', 'suena.'], color: tinta},
  ];
  const m = mundos[n];
  return (
    <AbsoluteFill>
      {m.bg}
      <Bloque key={n} filas={[m.filas[0]]} ancho={n === 3 ? 330 : 520} y={226} color={m.color} entra={[compas(n)]} absoluto={pulso(64)} />
      <Cgi plano="P09" ext="png" cuadros={119} style={{scale: String(0.93 + 0.06 * (1 - mueve(l, 0, 12, 0, 1)))}} />
      <Bloque key={`${n}b`} filas={[m.filas[1]]} y={1330} color={m.color} entra={[compas(n) + 3]} absoluto={pulso(64)} />
    </AbsoluteFill>
  );
};

/** Cartel partido: letra y app se reparten el cuadro y se cambian de sitio en cada compás. */
export const Carteles: React.FC = () => {
  const f = useCurrentFrame();
  const n = Math.min(3, Math.floor((f + 0.5) / B));
  const l = f - compas(n);
  const g = energia('grave', pulso(72) + f);
  const ui = (toma: string, i: number) => staticFile(`ui/${toma}/${String(Math.min(239, i)).padStart(3, '0')}.jpg`);
  const c = [
    {t: ['Radio', 'en directo'], s: 21, bg: rosa, tintas: [azul, violeta, rojo], src: ui('f-radio', 0), alto: 1000, top: 700},
    {t: ['Importa', 'tus playlists'], s: 34, bg: verde, tintas: [azul, '#00a0ff', lila], src: ui('importar', 130 + l), alto: 860, top: 745},
    {t: ['Sin', 'conexión'], s: 52, bg: rojo, tintas: [rosa, rojo, ambar], src: ui('descargas', 90 + l * 2), alto: 960, top: 380},
    {t: ['Manda', 'canciones'], s: 77, bg: azul, tintas: [lila, azul, rosa], src: ui('buzon', 60 + l * 3), alto: 860, top: 610},
  ][n];
  const arriba = n % 2 === 1;
  const fuera = mueve(l, 0, 8, c.alto, 0);
  return (
    <AbsoluteFill style={{backgroundColor: c.bg}}>
      <AbsoluteFill style={{translate: ['0', '0 560px', '0', '0 900px'][n]}}><Dendrita frame={14 + l * 1.7} semilla={c.s} fondo={c.bg} colores={c.tintas as [string, string, string]} empuje={g} /></AbsoluteFill>
      <Bloque key={n} filas={c.t} y={arriba ? c.alto + 76 : 226} color={plata} entra={[compas(n) - 4, compas(n) - 2]} hueco={0.12} />
      <div style={{position: 'absolute', left: 0, right: 0, top: arriba ? -fuera : 1920 - c.alto + fuera, height: c.alto, overflow: 'hidden', backgroundColor: '#0a0a0b'}}>
        <Img src={c.src} style={{position: 'absolute', width: 1080, top: -c.top}} />
      </div>
    </AbsoluteFill>
  );
};

export const TuAnio: React.FC = () => {
  const f = useCurrentFrame();
  const giro = mueve(f, compas(2), compas(2) + 10, 100, 0);
  return (
    <AbsoluteFill>
      <Fondo color={rosa} />
      <AbsoluteFill style={{backgroundColor: lila, clipPath: `inset(0 ${giro}% 0 0)`}} />
      <Bloque filas={['Tu año', 'líquido.']} y={222} color={tinta} entra={[0, compas(1)]} />
      <Cgi plano="P10" ext="png" cuadros={119} />
    </AbsoluteFill>
  );
};

const LADOS = [1, 1, 2, 2, 3, 4, 6, 6];
const ORDEN = [10, 5, 3, 7, 12, 1, 14, 9, 2, 16, 6, 8, 4, 13, 11, 15];
const Rejilla: React.FC<{n: number; l: number}> = ({n, l}) => {
  const lado = LADOS[n];
  const t = 1080 / lado;
  const filas = Math.ceil(1920 / t);
  return <>{Array.from({length: lado * filas}, (_, i) => {
    const px = i % lado;
    const py = Math.floor(i / lado);
    const ret = lado > 1 ? (px + py) % 4 : 0;
    return (
      <div key={i} style={{position: 'absolute', left: px * t, top: py * t - (filas * t - 1920) / 2, width: t + 1, height: t + 1, overflow: 'hidden', clipPath: `inset(${mueve(l, ret, ret + 6, 100, 0)}% 0 0 0)`}}>
        <Img src={staticFile(`portadas/${String(ORDEN[(i * 5 + n * 3) % 16]).padStart(2, '0')}.jpg`)} style={{width: '100%', height: '100%', scale: String(1.18 - 0.18 * mueve(l, 0, 14, 0, 1))}} />
      </div>
    );
  })}</>;
};

/** Las portadas de la app se multiplican con cada pulso, cada rejilla encima de la anterior, y se cierran en un círculo. */
export const Portadas: React.FC = () => {
  const f = useCurrentFrame();
  let n = 0;
  while (n < 7 && f >= pulso(n + 1)) n++;
  return (
    <AbsoluteFill style={{backgroundColor: negro}}>
      <AbsoluteFill style={{clipPath: `circle(${mueve(f, pulso(6), 118, 1250, 0, SALE)}px at 50% 50%)`, backgroundColor: lila}}>
        {n ? <Rejilla n={n - 1} l={99} /> : null}
        <Rejilla key={n} n={n} l={f - pulso(n)} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- Acto 4 · calma y cierre ----------
export const Calma: React.FC = () => {
  const f = useCurrentFrame();
  const frases = ['Gratis.', 'Sin anuncios.', 'Código abierto.', 'Toda tuya.'];
  return (
    <AbsoluteFill style={{backgroundColor: negro}}>
      <Cgi plano="P11" ext="jpg" cuadros={238} style={{opacity: mueve(f, 0, 14, 0, 1)}} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, #000 8%, rgba(0,0,0,0) 30%)'}} />
      {frases.map((t, i) => {
        const de = Math.round(i * 2 * B);
        const a = Math.round((i + 1) * 2 * B);
        return f >= de && f < a ? <Bloque key={t} filas={[t]} y={232} color={plata} entra={[de + 2]} sale={a - 8} ancho={i === 0 ? 700 : 952} x={64} peso={700} /> : null;
      })}
    </AbsoluteFill>
  );
};

export const Cierre: React.FC = () => {
  const f = useCurrentFrame();
  const g = energia('grave', pulso(112) + f);
  return (
    <AbsoluteFill style={{backgroundColor: negro}}>
      <Cgi plano="P12" ext="png" cuadros={134} style={{top: 40}} />
      <Img src={staticFile('logo.png')} style={{position: 'absolute', left: 260, top: 220, width: 560, height: 560, mixBlendMode: 'screen', opacity: mueve(f, pulso(1), pulso(1) + 16, 0, 1), scale: String(mueve(f, pulso(1), pulso(1) + 26, 0.92, 1) + 0.012 * g)}} />
      <div style={{position: 'absolute', left: 0, right: 0, top: 1160, overflow: 'hidden', textAlign: 'center', color: plata, font: '600 66px/1.3 Unbounded', letterSpacing: tracking}}>
        <div style={{translate: `0 ${mueve(f, pulso(2), pulso(2) + 14, 110, 0)}%`}}>Música que se derrite.</div>
      </div>
      <div style={{position: 'absolute', left: 64, right: 64, top: 1312, height: 124, backgroundColor: interpolateColors(mueve(f, pulso(2) + 6, pulso(2) + 6 + 12, 0, 1, ENTRA), [0, 1], [negro, lila]), clipPath: `inset(0 ${50 - mueve(f, pulso(2) + 6, pulso(2) + 6 + 14, 0, 50)}%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', font: '700 55px/1 Onest', letterSpacing: '-.03em', color: tinta}}>
        lukoffmon.github.io/LiquidBrush
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, top: 1462, overflow: 'hidden', textAlign: 'center', color: plata, font: '600 46px/1.25 Onest', letterSpacing: '-.025em'}}>
        <div style={{translate: `0 ${mueve(f, pulso(4), pulso(4) + 12, 110, 0)}%`}}>Ábrelo gratis en tu navegador.</div>
      </div>
    </AbsoluteFill>
  );
};
