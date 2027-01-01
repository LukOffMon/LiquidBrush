import React from 'react';
import {AbsoluteFill, Audio, Img, staticFile, useCurrentFrame} from 'remotion';
import mapa from '../../../MAPA_CAZA.json';
import {Grano} from '../piezas';
import {encaja, mueve} from '../tema';
import {App, Firma, golpe, Impacto, Jaula, Movil, Muro, nivel, Palabra, Plano, Rotulo, Tramo, Tunel, Velo} from './motor';
import {Metal} from './Metal';

// Cuadros de los golpes de la canción (MAPA_CAZA.json). Todo lo que pasa en pantalla pasa en uno de ellos.
const FUERTES = [14, 23, 43, 47, 57, 90, 99, 118, 123, 133, 166, 175, 199, 208, 227, 241, 251, 265, 289, 294, 298, 303, 341, 350, 360, 393, 426, 435, 468, 502, 511, 544, 577, 587, 620, 653, 663, 696, 729, 739, 772, 805, 815, 848, 880, 895, 900, 904, 909, 956, 966, 999, 1032, 1042, 1075, 1108, 1117, 1134, 1151, 1197, 1202, 1207, 1212];
const DROP = 303, FIN = 1212;

/** Pantalla apaisada (ordenador, tele) suelta en el espacio. */
const Lamina: React.FC<{n: string; i: number; w: number; x: number; y: number; ry: number; prop: number; de: number}> = ({n, i, w, x, y, ry, prop, de}) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{perspective: 1500}}>
      <Img src={staticFile(`ui2/${n}/${String(i + Math.max(0, f)).padStart(3, '0')}.jpg`)} style={{position: 'absolute', left: 540 - w / 2, top: 960 - w / prop / 2, width: w, height: w / prop, borderRadius: 26, boxShadow: '0 0 0 9px #0a0a0e, 0 0 0 13px #8d8d9b, 0 50px 90px rgba(0,0,0,.7)', transform: `translate(${x + mueve(f, 0, 8, de, 0)}px, ${y}px) rotateY(${ry - f * 0.2 * Math.sign(ry)}deg)`}} />
    </AbsoluteFill>
  );
};

const Palabras: React.FC<{f: number; t: [number, number, string[]][]}> = ({f, t}) => <>{t.map(([a, b, x]) => (f >= a - 20 && f < b ? <Tramo key={a} de={a} a={b}><Palabra t={x} alto={x.length > 1 ? 1050 : a > 280 ? 560 : 760} /></Tramo> : null))}</>;

const Lista: React.FC<{filas: [number, string][]}> = ({filas}) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{justifyContent: 'center', paddingLeft: 50}}>
      {filas.map(([d, t]) => <div key={t} style={{height: 262, display: 'flex', alignItems: 'center', opacity: f < d ? 0 : 1, scale: `${mueve(f, d, d + 5, 1.6, 1)} ${1.7 * mueve(f, d, d + 5, 1.6, 1)}`, transformOrigin: '0 50%'}}><Encaje t={t} /></div>)}
    </AbsoluteFill>
  );
};
const Encaje: React.FC<{t: string}> = ({t}) => <div style={{font: `900 ${encaja(t, 970, 900)}px/1 Unbounded`, letterSpacing: '-.055em', color: '#fff', whiteSpace: 'nowrap'}}>{t}</div>;

export const Caza: React.FC = () => {
  const f = useCurrentFrame();
  const k = golpe(f, FUERTES);
  const grave = nivel(mapa, 'grave', f);
  const fuerza = f < 199 ? 0.55 : f < 300 ? 0.8 : f > FIN + 30 ? 0 : 1;
  // El ojo: respira en la oscuridad, se abre en 166 y espera detrás de los barrotes
  const ojo = f < 90 ? 1 + f / 14 : f < 118 ? 12 + (f - 90) * 0.85 : f < 166 ? 34 : f < 199 ? 38 + (f - 166) * 0.62 : f < 284 ? 59 + (f - 199) * 0.30 : 88;
  return (
    <Impacto f={f} k={k} fuerza={fuerza}>
      {/* ---------- 1 · acecho ---------- */}
      {f < 289 ? (
        <>
          <Plano n="OJO" i={ojo} luz={f < 14 ? 0.10 + 0.10 * Math.sin(f / 4) : f < 90 ? 0.12 + 0.95 * golpe(f, [14, 23, 43, 47, 57], 5) : f < 118 ? 0.25 + 0.8 * golpe(f, [90, 99], 9) : f < 166 ? 0.10 : f >= 284 ? 0 : 1} z={f < 90 ? 1.9 - f * 0.004 : f < 166 ? 1.25 : f < 199 ? 1.02 + (f - 166) * 0.004 : 1.15 + (f - 199) * 0.0032} x={f < 90 ? 120 : 0} y={f < 90 ? -180 : 0} />
          <Palabras f={f} t={[[14, 23, ['ALGO']], [23, 40, ['VIVE']], [43, 47, ['DENTRO']], [47, 57, ['DENTRO', 'DE']], [57, 74, ['DENTRO', 'DE TI']], [118, 123, ['ES']], [123, 133, ['ES TU']], [133, 156, ['ES TU', 'MÚSICA']]]} />
          <Jaula f={f} caen={[199, 208, 208, 227, 227, 241, 241, 251, 251, 265, 265]} rompe={9999} />
          {f >= 199 && f < 284 ? (
            <Tramo de={199} a={284}><AbsoluteFill style={{background: 'linear-gradient(180deg,transparent 52%,rgba(0,0,0,.9) 78%)'}} /></Tramo>
          ) : null}
          {([[199, 208, ['LA TIENEN']], [208, 227, ['LA TIENEN', 'ENJAULADA']], [227, 241, ['ANUNCIOS']], [241, 251, ['PLANES']], [251, 265, ['PERMISOS']], [265, 284, ['LÍMITES']]] as [number, number, string[]][]).map(([a, b, t]) => <Tramo key={a} de={a} a={b}><Rotulo filas={t} velo={null} max={210} /></Tramo>)}
        </>
      ) : null}
      {f >= 284 && f < DROP ? <Palabras f={f} t={[[289, 303, ['SUÉLTALA']]]} /> : null}

      {/* ---------- 2 · ataque ---------- */}
      {f >= DROP && f < 360 ? (
        <>
          <Plano n="FAUCES" i={f < 316 ? f - DROP + 3 : f < 330 ? 16 + (f - 316) * 0.5 : 23 + (f - 330) * 0.5} z={1.02 + 0.03 * k} />
          <Jaula f={f} caen={[290, 290, 290, 290, 290, 290, 290, 290, 290]} rompe={DROP} />
          {f >= 341 ? <Metal filas={['LI', 'QU', 'ID']} f={f} golpe={k} ancho={1000} maxTalla={760} interlinea={0.8} derrite={mueve(f, 341, 346, 0.5, 0.06)} /> : null}
        </>
      ) : null}
      <Tramo de={360} a={393}><App n="sonando" largo={120} z={[1.02, 1.12]} foco={[50, 22]} /><Rotulo filas={['ABRES.', 'YA SUENA.']} velo="12,3,34" /></Tramo>
      <Tramo de={393} a={426}><Muro /><Rotulo filas={['MILLONES DE', 'CANCIONES']} velo="12,3,34" /></Tramo>
      <Tramo de={426} a={435}><Plano n="OJO" i={44 + (f - 426)} z={1.1 + (f - 426) * 0.03} /></Tramo>

      <Tramo de={435} a={468}><App n="letra4" largo={126} ini={20} z={[1.12, 1.2]} foco={[50, 47]} filtro="brightness(1.7)" /><Rotulo filas={['CANTA CADA', 'PALABRA']} velo="42,10,120" /></Tramo>
      <Tramo de={468} a={478}><App n="carrusel" largo={150} ini={20} foco={[50, 30]} z={[1.15, 1.2]} /></Tramo>
      <Tramo de={478} a={487}><App n="onda" largo={150} ini={30} foco={[50, 25]} z={[1.3, 1.35]} /></Tramo>
      <Tramo de={487} a={502}><App n="reloj" largo={150} ini={35} foco={[50, 25]} z={[1.3, 1.35]} /></Tramo>
      <Tramo de={468} a={502}><Rotulo filas={['MÍRALA', 'A TU MODO']} velo="42,10,120" /></Tramo>
      <Tramo de={502} a={511}><Plano n="FAUCES" i={6 + (f - 502) * 1.1} z={1.05} /></Tramo>

      {f >= 511 && f < 544 ? <Plano n="OJO" i={3} luz={0.75} z={1.7 + (f - 511) * 0.006} /> : null}
      <Tramo de={511} a={544}>
        <Movil n="tema-hielo" x={-400} y={-350} ry={30} rz={-9} s={0.82} de={[-900, 0]} />
        <Movil n="tema-chicle" x={400} y={-350} ry={-30} rz={9} s={0.82} de={[900, 0]} />
        <Movil n={f < 528 ? 'tema-selva' : 'tema-lava'} y={-300} ry={5} s={0.86} de={[0, 1400]} />
        <Velo c="70,0,120" />
      </Tramo>
      <Tramo de={511} a={544}><Rotulo filas={['HAZLA', 'TUYA']} velo={null} /></Tramo>
      {(['ambar', 'cereza', 'oceano', 'casete'] as const).map((t, i) => <Tramo key={t} de={544 + i * 8} a={552 + i * 8 + (i === 3 ? 1 : 0)}><App n={`mp3-${t}`} largo={90} ini={i * 9} foco={[50, 26]} z={[1.08, 1.14]} giro={i % 2 ? -3 : 3} /><Velo c={['120,62,0', '130,0,22', '12,40,165', '176,112,0'][i]} /></Tramo>)}
      <Tramo de={544} a={577}><Rotulo filas={['MODO', 'MP3']} velo={null} /></Tramo>
      <Tramo de={577} a={587}><App n="mp3-juego" largo={150} ini={45} foco={[50, 18]} z={[1.35, 1.42]} /></Tramo>

      <Tramo de={587} a={604}><App n="f-lab" foco={[50, 45]} z={[1.1, 1.16]} giro={3} /></Tramo>
      <Tramo de={604} a={620}><App n="lab-mezcla" foco={[50, 40]} z={[1.15, 1.25]} giro={-3} /></Tramo>
      <Tramo de={587} a={620}><Rotulo filas={['INVENTA', 'TU MEZCLA']} velo="0,74,52" /></Tramo>
      <Tramo de={620} a={637}><App n="f-dj" foco={[50, 70]} z={[1.75, 1.9]} /><Rotulo filas={['TRANSICIONES', 'DE DJ']} abajo={190} velo="0,74,52" /></Tramo>
      <Tramo de={637} a={663}><App n="f-radio" foco={[50, 45]} z={[1.1, 1.3]} /><Rotulo filas={['LA RADIO', 'DEL MUNDO']} velo="0,74,52" /></Tramo>

      <Tramo de={663} a={696}><AbsoluteFill style={{background: 'radial-gradient(circle at 50% 36%, #ff2a9a, #4a0030 70%)'}} /><Movil n="jam" i={Math.min(179, Math.max(0, 40 + Math.round((f - 663) * 1.6)))} x={-262} y={-250} ry={34} rz={-3} s={0.95} de={[-1000, 0]} /><Movil n="jam" i={Math.min(179, Math.max(0, 40 + Math.round((f - 663) * 1.6)))} x={262} y={-250} ry={-34} rz={3} s={0.95} de={[1000, 0]} /><Rotulo filas={['JUNTOS, AL', 'MISMO TIEMPO']} velo="176,0,92" /></Tramo>
      <Tramo de={696} a={713}><App n="f-perfil" foco={[50, 45]} z={[1.1, 1.2]} /><Rotulo filas={['93 %', 'IGUALES']} velo="176,0,92" /></Tramo>
      <Tramo de={713} a={729}><App n="buzon" largo={120} ini={20} foco={[50, 40]} z={[1.15, 1.25]} /><Rotulo filas={['MÁNDALES', 'LA TUYA']} velo="176,0,92" /></Tramo>
      <Tramo de={729} a={739}><Plano n="FAUCES" i={13 + (f - 729) * 1.9} z={1.05} /></Tramo>

      <Tramo de={739} a={772}><App n="importar" largo={120} ini={32} vel={1.2} foco={[50, 55]} z={[1.1, 1.2]} /><Rotulo filas={['TRÁETE TUS', 'PLAYLISTS']} velo="8,44,170" /></Tramo>
      <Tramo de={772} a={796}><App n="descargas" largo={120} ini={50} foco={[50, 50]} z={[1.1, 1.2]} /><Rotulo filas={['SUENA SIN', 'CONEXIÓN']} velo="8,44,170" /></Tramo>
      <Tramo de={796} a={815}>
        <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 34%, #2f7bff, #06123f 72%)'}} />
        <Lamina n="tele" i={180} w={980} y={-560} x={40} ry={-14} prop={1.78} de={700} />
        <Lamina n="pc" i={70} w={900} y={-60} x={-40} ry={14} prop={1.6} de={-700} />
        <Rotulo filas={['EN PC', 'Y EN LA TELE']} velo="8,44,170" />
      </Tramo>

      <Tramo de={815} a={823}><Plano n="OJO" i={58 + (f - 815) * 0.4} z={1.05} /></Tramo>
      <Tramo de={823} a={848}><App n="anio-forma" largo={120} ini={20} foco={[50, 45]} z={[1.1, 1.3]} /><Rotulo filas={['TU AÑO', 'HECHO METAL']} velo="16,2,50" /></Tramo>
      <Tramo de={848} a={864}><App n="anio-artista" largo={120} ini={40} foco={[50, 42]} z={[1.15, 1.3]} /></Tramo>
      <Tramo de={864} a={880}><App n="anio-genero" largo={120} ini={40} foco={[50, 42]} z={[1.15, 1.3]} /></Tramo>

      {/* ---------- 3 · el precio ---------- */}
      <Tramo de={884} a={909}><AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}><div style={{font: '700 84px/1 Unbounded', letterSpacing: '-.05em', color: '#c9b8ff', scale: String(1 + Math.max(0, f - 884) * 0.004)}}>¿Y el precio?</div></AbsoluteFill></Tramo>
      {f >= 909 && f < 956 ? (
        <>
          <Plano n="FAUCES" i={8 + (f - 909) * 0.35} luz={0.55} z={1.08} />
          <Metal filas={['CERO']} f={f} golpe={k} ancho={1030} interlinea={0.8} estira={4.2} calor={0.0} derrite={mueve(f, 909, 916, 0.8, 0.05) + Math.max(0, (f - 940) / 16) * 0.6} />
        </>
      ) : null}
      <Tramo de={956} a={1042}><AbsoluteFill style={{backgroundColor: '#2a0a78'}} /><Plano n="OJO" i={62 + Math.max(0, f - 956) * 0.2} luz={0.42} z={1.2} /><Lista filas={[[0, 'SIN ANUNCIOS'], [10, 'SIN PAGAR'], [19, 'SIN CUENTA'], [28, 'SIN RASTREO'], [38, 'SIN INSTALAR'], [47, 'CÓDIGO ABIERTO']]} /></Tramo>

      {/* ---------- 4 · libertad ---------- */}
      {f >= 1042 && f < 1181 ? (
        <>
          <Tunel p={300 + (f - 1042) ** 1.72 * 2.9} giro={(f - 1042) * 0.32} />
          <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 50%, rgba(0,0,0,.6), rgba(0,0,0,0) 72%)', backgroundColor: `rgba(0,0,0,${mueve(f, 1090, 1104, 0, 0.3)})`}} />
          {f < 1099 ? <Tramo de={1042} a={1099}><Palabra t={['HAZ LO', 'QUE', 'QUIERAS']} ver={f < 1058 ? 1 : f < 1066 ? 2 : 3} max={420} alto={1500} /></Tramo> : null}
          <Palabras f={f} t={[[1099, 1117, ['EXPRESA']], [1117, 1134, ['ESCUCHA']], [1134, 1151, ['FLUYE']]]} />
          {f >= 1151 ? <Metal filas={['DERRÍ', 'TETE']} f={f} golpe={k} ancho={980} interlinea={0.8} estira={2.4} derrite={mueve(f, 1151, 1181, 0.02, 0.8, (t) => t * t)} /> : null}
        </>
      ) : null}
      {f >= 1181 && f < FIN ? (
        <>
          <Plano n="OJO" i={84 + (f - 1181) * 0.5} luz={mueve(f, 1181, 1190, 0, 0.8)} z={1.05 + (f - 1181) * 0.012} />
          <Tramo de={1188} a={1212}><AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}><div style={{font: '800 92px/1.02 Unbounded', textAlign: 'center', letterSpacing: '-.05em', color: '#fff', scale: String(1 + Math.max(0, f - 1188) * 0.006)}}>Ahora<br />te toca<br />a ti.</div></AbsoluteFill></Tramo>
        </>
      ) : null}
      {f >= FIN ? (
        <>
          <Plano n="OJO" i={100} luz={mueve(f, FIN, FIN + 46, 0.45, 0.0)} z={1.5} />
          <Metal filas={['LIQUID']} f={f} centro={800} ancho={1020} interlinea={0.8} estira={2.3} golpe={k} derrite={mueve(f, FIN, FIN + 26, 1.0, 0.10) + 0.05 * Math.sin((f - FIN) / 14)} />
          <Firma de={FIN + 14} lema="Música que se derrite." />
        </>
      ) : null}
      <AbsoluteFill style={{boxShadow: `inset 0 0 ${220 + 160 * grave}px rgba(0,0,0,.6)`}} />
      <Grano />
      <Audio src={staticFile('caza.wav')} />
    </Impacto>
  );
};
