import React from 'react';
import {AbsoluteFill, Audio, staticFile, useCurrentFrame} from 'remotion';
import mapa from '../../../MAPA_GRITO.json';
import {Grano} from '../piezas';
import {mueve} from '../tema';
import {App, Firma, golpe, Impacto, Muro, nivel, Palabra, Plano, Tramo, Tunel} from './motor';
import {Metal} from './Metal';

// Pulso de 14,38 cuadros. Frío = blanco y negro; calor = un solo rojo. El eslogan se grita tres veces, cada vez más fuerte.
const B = [0, 14, 36, 50, 64, 79, 93, 107, 122, 136, 151, 165, 179, 194, 208, 222, 237, 251, 266, 280, 295, 309, 323, 338, 352, 367, 381, 395, 410, 460, 475, 489, 503, 518];
const ROJO = '#ff2412';
const BN = 'grayscale(1) contrast(1.75) brightness(1.05)';

const Quema: React.FC = () => <AbsoluteFill style={{backgroundColor: ROJO, mixBlendMode: 'lighten'}} />;

export const Grito: React.FC = () => {
  const f = useCurrentFrame();
  const k = golpe(f, B, 3.4);
  const grave = nivel(mapa, 'grave', f);
  // Vuelta 2: una pantalla y una palabra por pulso. Las palabras van sobre rojo, blanco o negro; nunca dos fondos claros seguidos.
  const ui: [number, string, number, [number, number]][] = [[237, 'jam', 60, [50, 30]], [266, 'carrusel', 20, [50, 42]], [295, 'mp3-juego', 40, [50, 18]], [323, 'onda', 30, [50, 25]], [352, 'anio-forma', 30, [50, 45]], [381, 'sonando', 10, [50, 25]]];
  const voz: [number, number, string[]][] = [[251, 266, ['USA']], [280, 295, ['LIQUID']], [309, 323, ['DERRÍ', 'TETE']], [338, 352, ['EN EL']], [367, 381, ['SONIDO']]];
  return (
    <Impacto f={f} k={k} fuerza={f > 530 ? 0 : f < 136 ? 0.8 : 1.15}>
      {/* ---------- frío ---------- */}
      <Tramo de={0} a={14}><Palabra t={['USA']} color="#000" fondo="#fff" alto={1500} max={900} /></Tramo>
      {f >= 14 && f < 36 ? <Metal filas={['LI', 'QU', 'ID']} f={f} golpe={k} ancho={1000} maxTalla={760} interlinea={0.8} derrite={0.02} /> : null}
      {f >= 36 && f < 50 ? <Plano n="OJO" i={26 + (f - 36)} filtro={BN} z={1.15} /> : null}
      <Tramo de={50} a={64}><Palabra t={['ERES']} alto={1500} max={900} /></Tramo>
      <Tramo de={64} a={79}><Palabra t={['HIELO.']} color="#000" fondo="#fff" alto={1500} max={900} /></Tramo>
      {f >= 79 && f < 93 ? <Plano n="OJO" i={44 + (f - 79)} filtro={BN} z={1.05} /> : null}
      <Tramo de={93} a={107}><Palabra t={['EL', 'SONIDO']} alto={1500} max={900} /></Tramo>
      <Tramo de={107} a={122}><Palabra t={['ES']} alto={1500} max={900} /></Tramo>
      <Tramo de={122} a={136}><Palabra t={['FUEGO.']} color="#000" fondo={ROJO} alto={1500} max={900} /></Tramo>
      {/* ---------- muerde ---------- */}
      {f >= 136 && f < 165 ? <Plano n="FAUCES" i={3 + (f - 136) * 0.75} z={1.04} filtro="contrast(1.25) saturate(1.3)" /> : null}
      {f >= 165 && f < 208 ? (
        <>
          <Plano n="FAUCES" i={25 + (f - 165) * 0.4} luz={0.8} />
          <Metal filas={['DERRÍ', 'TETE']} f={f} golpe={k} calor={1} ancho={950} interlinea={0.8} estira={2.3} derrite={mueve(f, 172, 208, 0.03, 1, (t) => t * t)} />
        </>
      ) : null}
      <Tramo de={208} a={222}><Palabra t={['EN EL']} alto={1500} max={900} /></Tramo>
      <Tramo de={222} a={237}><Palabra t={['SONIDO']} color="#000" fondo={ROJO} alto={1500} max={900} /></Tramo>
      {/* ---------- la app arde ---------- */}
      {ui.map(([d, n, ini, foco], i) => <Tramo key={d} de={d} a={d + 14 + (i === 5 ? 15 : 1)}><App n={n} largo={n === 'sonando' ? 120 : n === 'anio-forma' ? 120 : 150} ini={ini} vel={1.6} foco={foco} z={[1.25, 1.45]} dura={14} giro={i % 2 ? 4 : -4} filtro={i % 2 ? `${BN} brightness(1.3)` : BN} />{i % 2 ? <Quema /> : null}</Tramo>)}
      {voz.map(([a, b, t], i) => <Tramo key={a} de={a} a={b}><Palabra t={t} color={i % 2 ? '#fff' : '#000'} fondo={i % 2 ? '#000' : ROJO} alto={1500} max={900} /></Tramo>)}
      <Tramo de={395} a={410}><Muro filtro={BN} /><Quema /></Tramo>
      {/* ---------- aire antes del golpe ---------- */}
      {f >= 410 && f < 460 ? (
        <>
          <Plano n="OJO" i={60 + (f - 410) * 0.8} filtro={BN} luz={mueve(f, 452, 459, 0.9, 0)} z={1.0 + (f - 410) * 0.009} />
          <Tramo de={424} a={453}><AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 330}}><div style={{font: '800 110px/1.1 Unbounded', letterSpacing: '-.05em', color: '#fff'}}>¿Lo oyes?</div></AbsoluteFill></Tramo>
        </>
      ) : null}
      {/* ---------- grito ---------- */}
      {f >= 460 && f < 503 ? (
        <>
          {f >= 489 ? <AbsoluteFill style={{backgroundColor: ROJO}} /> : <Tunel p={500 + (f - 460) ** 1.8 * 5} giro={(f - 460) * -0.9} filtro={BN} />}
          <AbsoluteFill style={{background: f >= 489 ? undefined : 'radial-gradient(circle, rgba(0,0,0,.8), rgba(0,0,0,.1) 70%)'}} />
          <Metal filas={f < 475 ? ['USA'] : f < 489 ? ['LIQUID'] : ['DERRÍ', 'TETE']} interlinea={0.8} estira={f < 475 ? 3.6 : f < 489 ? 6 : 2.7} f={f} golpe={k} calor={0} ancho={960} maxTalla={760} derrite={f < 489 ? 0.02 : 0.02 + ((f - 489) / 14) * 0.2} />
        </>
      ) : null}
      <Tramo de={503} a={518}><Palabra t={['EN EL', 'SONIDO']} color="#000" fondo="#fff" alto={1500} max={900} /></Tramo>
      {f >= 518 ? (
        <>
          <AbsoluteFill style={{background: `radial-gradient(circle at 50% 44%, rgba(255,36,18,${mueve(f, 518, 560, 0.75, 0.16)}), #000 62%)`}} />
          <Metal filas={['LIQUID']} f={f} centro={800} ancho={1020} interlinea={0.8} estira={2.3} golpe={k} calor={mueve(f, 518, 575, 1, 0.1)} derrite={mueve(f, 518, 542, 1, 0.12) + 0.04 * Math.sin((f - 518) / 12)} />
          <Firma de={524} lema="Derrítete en el sonido." />
        </>
      ) : null}
      <AbsoluteFill style={{boxShadow: `inset 0 0 ${120 + 140 * grave}px rgba(0,0,0,.45)`}} />
      <Grano />
      <Audio src={staticFile('grito.wav')} />
    </Impacto>
  );
};
