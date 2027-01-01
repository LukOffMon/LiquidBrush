import {Audio} from '@remotion/media';
import React from 'react';
import {AbsoluteFill, Sequence, staticFile} from 'remotion';
import * as E from './escenas';
import {Grano} from './piezas';
import {pulso, TOTAL} from './tema';

/** Guion: [escena, pulso en que entra]. 16 pulsos son una frase de la canción. */
export const GUION: Array<[string, React.FC, number]> = [
  ['01 Cimática', E.Cimatica, 0], ['02 Escultura', E.Escultura, 8], ['03 Li-qu-id', E.Nombre, 16], ['04 Macro', E.Macro, 24],
  ['05 Abres, suena', E.Abres, 32], ['06 Letra', E.Letra, 40], ['07 Modo MP3', E.ModoMp3, 48], ['08 Juntos y tele', E.Juntos, 56],
  ['09 Materias', E.Materias, 64], ['10 Carteles', E.Carteles, 72], ['11 Tu Año Líquido', E.TuAnio, 80], ['12 Portadas', E.Portadas, 88],
  ['13 Calma', E.Calma, 96], ['14 Cierre', E.Cierre, 112],
];

export const Anuncio: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#000'}}>
    <Audio src={staticFile('musica.wav')} />
    {GUION.map(([nombre, Escena, p], i) => {
      const de = pulso(p);
      return <Sequence key={nombre} name={nombre} from={de} durationInFrames={(i + 1 < GUION.length ? pulso(GUION[i + 1][2]) : TOTAL) - de}><Escena /></Sequence>;
    })}
    <Grano />
  </AbsoluteFill>
);
