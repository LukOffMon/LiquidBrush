import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame} from 'remotion';
import {COLOR, encaja, energia, mueve, SALE, tracking} from './tema';

/** Secuencia renderizada en Blender. `inicio` permite entrar a mitad de plano. */
export const Cgi: React.FC<{plano: string; ext: 'png' | 'jpg'; cuadros: number; inicio?: number; style?: React.CSSProperties}> = ({plano, ext, cuadros, inicio = 0, style}) => {
  const f = Math.min(cuadros, useCurrentFrame() + inicio + 1);
  return <Img src={staticFile(`cgi/${plano}/${String(f).padStart(4, '0')}.${ext}`)} style={{position: 'absolute', width: '100%', height: '100%', ...style}} />;
};

export const Fondo: React.FC<{color: string}> = ({color}) => <AbsoluteFill style={{backgroundColor: color}} />;

/**
 * Bloque monumental: cada fila ocupa el ancho entero y sube desde su propia máscara.
 * Con `absoluto`, el peso de la letra sigue al bajo en ese cuadro de la canción.
 */
export const Bloque: React.FC<{
  filas: string[]; y: number; color: string; ancho?: number; x?: number; entra?: number[]; sale?: number; absoluto?: number; peso?: number; interlinea?: number; hueco?: number; style?: React.CSSProperties;
}> = ({filas, y, color, ancho = 968, x = 56, entra = [], sale, absoluto, peso = 800, interlinea = 0.86, hueco = 0.06, style}) => {
  const f = useCurrentFrame();
  return (
    <div style={{position: 'absolute', left: x, top: y, width: ancho, color, ...style}}>
      {filas.map((t, i) => {
        const e0 = entra[i] ?? (entra[0] ?? 0) + i * 3;
        const w = absoluto === undefined ? peso : 420 + 480 * energia('grave', absoluto + f - i * 2);
        const talla = encaja(t, ancho, w);
        const sube = mueve(f, e0, e0 + 13, 140, 0) + (sale === undefined ? 0 : mueve(f, sale + i, sale + i + 7, 0, -140, SALE));
        return (
          <div key={t + i} style={{height: talla * interlinea, marginBottom: talla * (hueco - 0.2), overflow: 'hidden', paddingTop: talla * 0.12, marginTop: -talla * 0.12, paddingBottom: talla * 0.2, boxSizing: 'content-box'}}>
            <div style={{font: `${Math.round(w)} ${talla}px/${interlinea} Unbounded`, letterSpacing: tracking, whiteSpace: 'nowrap', translate: `0 ${sube}%`, marginLeft: -talla * 0.04}}>{t}</div>
          </div>
        );
      })}
    </div>
  );
};

/** Texto pequeño de dato, siempre en Onest y con la misma entrada. */
export const Dato: React.FC<{children: React.ReactNode; x?: number; y: number; color?: string; entra?: number; talla?: number; ancho?: number; style?: React.CSSProperties}> = ({children, x = 64, y, color = COLOR.plata, entra = 0, talla = 44, ancho = 900, style}) => {
  const f = useCurrentFrame();
  return (
    <div style={{position: 'absolute', left: x, top: y, width: ancho, overflow: 'hidden', color, font: `600 ${talla}px/1.16 Onest`, letterSpacing: '-.025em', ...style}}>
      <div style={{translate: `0 ${mueve(f, entra, entra + 12, 110, 0)}%`}}>{children}</div>
    </div>
  );
};

/** Grano muy fino que une CGI, interfaz y color plano, y evita bandas en los negros. */
export const Grano: React.FC = () => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{backgroundImage: `url(${staticFile('grano.png')})`, backgroundPosition: `${(f * 173) % 512}px ${(f * 311) % 512}px`, mixBlendMode: 'overlay', opacity: 0.09}} />;
};
