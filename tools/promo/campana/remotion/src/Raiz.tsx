import React from 'react';
import {Composition, Still} from 'remotion';
import {Anuncio} from './Anuncio';
import {Portada} from './Portada';
import {Caza} from './corto/Caza';
import {Grito} from './corto/Grito';
import {FPS, TOTAL} from './tema';

export const Raiz: React.FC = () => (
  <>
    <Composition id="Anuncio" component={Anuncio} durationInFrames={TOTAL} fps={FPS} width={1080} height={1920} />
    <Composition id="Caza" component={Caza} durationInFrames={1320} fps={FPS} width={1080} height={1920} />
    <Composition id="Grito" component={Grito} durationInFrames={588} fps={FPS} width={1080} height={1920} />
    <Still id="Portada" component={Portada} width={1080} height={1920} />
  </>
);
