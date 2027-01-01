import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {Dato, Grano} from './piezas';
import {COLOR} from './tema';

/** Portada promocional: la palabra en metal, el eslogan y la dirección. */
export const Portada: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: COLOR.negro}}>
    <Img src={staticFile('portada-cgi.png')} style={{position: 'absolute', width: 900, height: 1600, left: 90, top: 40}} />
    <Dato x={204} y={1620} talla={60} entra={-20}>Música que se derrite.</Dato>
    <Dato x={204} y={1702} talla={44} entra={-20} color={COLOR.lila}>lukoffmon.github.io/LiquidBrush</Dato>
    <Grano />
  </AbsoluteFill>
);
