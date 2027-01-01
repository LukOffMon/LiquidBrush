// Fotogramas sueltos para revisar: node ver.mjs <carpeta> 30,120,500 [carpeta public] [composición]
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import path from 'node:path';

const [dir, lista, pub = 'public', id = 'Anuncio'] = process.argv.slice(2);
const serveUrl = await bundle({entryPoint: path.resolve('src/index.ts'), publicDir: path.resolve(pub)});
const chromiumOptions = {gl: 'angle'};
const puppeteerInstance = await openBrowser('chrome', {chromiumOptions});
const composition = await selectComposition({serveUrl, id, chromiumOptions, puppeteerInstance});
const cola = lista.split(',').map(Number);
await Promise.all([0, 1, 2].map(async () => {
  while (cola.length) {
    const frame = cola.shift();
    await renderStill({serveUrl, composition, frame, chromiumOptions, puppeteerInstance, imageFormat: 'jpeg', jpegQuality: 88, scale: 0.5, output: path.join(dir, `${String(frame).padStart(4, '0')}.jpg`)});
  }
}));
await puppeteerInstance.close({silent: true});
process.exit(0);
