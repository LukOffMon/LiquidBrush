import {Config} from '@remotion/cli/config';

Config.setEntryPoint('src/index.ts');
Config.setChromiumOpenGlRenderer('angle');
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(97);
Config.setConcurrency(6);
Config.setColorSpace('bt709');
