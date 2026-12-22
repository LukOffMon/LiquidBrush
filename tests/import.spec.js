// v103: importar playlists de otras apps (CSV de Exportify, M3U, lista pegada) con revisión antes de crear
import { test, expect } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const audiusTrack = (id, title, user, extra = {}) => ({
  id, title, duration: 200, genre: 'Electronic', is_streamable: true, access: { stream: true },
  play_count: 1000, favorite_count: 50, permalink: `/u/${id}`, license: 'All rights reserved',
  user: { name: user, is_verified: false }, ...extra
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
  });
  await page.route(/r2\.dev|lrclib\.net|archive\.org|hearthis\.at|api\.openverse\.org|api\.jamendo\.com/, (route) => route.abort());
  await page.route('https://liquid-cuentas.liquidbulletofficial.workers.dev/', (route) => route.fulfill({ json: { ok: true, servicio: 'liquid-cuentas', version: '1.4.0' } }));
  // Liquid ATK (siempre activo): Audius solo tiene «Nébula Prueba» de «Banda Prueba».
  // (Playwright prueba primero la última ruta: la general va antes que la de búsqueda)
  await page.route(/api\.audius\.co/, (route) => route.fulfill({ json: { data: [] } }));
  await page.route(/api\.audius\.co\/v1\/tracks\/search/, (route) => {
    const q = new URL(route.request().url()).searchParams.get('query')?.toLowerCase() || '';
    route.fulfill({ json: { data: /n[eé]bula/.test(q) ? [audiusTrack('au1', 'Nébula Prueba', 'Banda Prueba'), audiusTrack('au9', 'Nébula Prueba (Karaoke)', 'Otro')] : [] } });
  });
});

// Tres canciones reales de la biblioteca (título, artista y duración), escritas como lo haría otra app
async function deLaBiblioteca(page) {
  await page.goto('./?view=library');
  await expect(page.locator('#libCount')).not.toHaveText('0');
  return page.locator('#trackList .track').evaluateAll((rows) => rows.slice(10, 200)
    .map((li) => ({
      title: li.querySelector('.track-title')?.childNodes[0]?.textContent.trim() || '',
      artist: li.querySelector('.track-artist, .track-sub')?.textContent.split('·')[0].trim() || ''
    }))
    .filter((t) => t.title.length > 3 && t.artist && !/[,&]/.test(t.artist))
    .slice(0, 3));
}

function archivo(nombre, texto) {
  const dir = join(tmpdir(), 'liquid-import');
  mkdirSync(dir, { recursive: true });
  const ruta = join(dir, nombre);
  writeFileSync(ruta, texto);
  return ruta;
}

async function abrirImportar(page) {
  await page.goto('./?view=playlists');
  await page.locator('[data-action="import-playlist"]').click();
  await expect(page.locator('.import-sheet')).toBeVisible();
}

test('un CSV de Exportify: encuentra las de la biblioteca (con «Remaster» y «feat.»), busca en ATK las que faltan y crea la playlist', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const [a, b, c] = await deLaBiblioteca(page);
  const csv = [
    '"Track URI","Track Name","Artist Name(s)","Album Name","Duration (ms)","Added At"',
    `"spotify:track:1","${a.title} - 2011 Remaster","${a.artist}","Disco","0","2024-01-01"`,
    `"spotify:track:2","${b.title} (feat. Alguien Más)","${b.artist}, Alguien Más","Disco","0","2024-01-01"`,
    `"spotify:track:3","${c.title}","${c.artist}","Disco","0","2024-01-01"`,
    '"spotify:track:4","Nébula Prueba","Banda Prueba","Libre","200000","2024-01-01"',
    '"spotify:track:5","Canción Que No Existe En Ningún Sitio","Grupo Inventado Xyz","Nada","180000","2024-01-01"'
  ].join('\n');
  await abrirImportar(page);
  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-action="import-archivo"]').click();
  await (await chooser).setFiles(archivo('Mis Favoritas_2024.csv', csv));
  await expect(page.locator('.import-summary')).toContainText('4 encontradas (1 de fuera de Liquid)', { timeout: 15000 });
  await expect(page.locator('.import-summary')).toContainText('1 no están en Liquid');
  await expect(page.locator('.import-name')).toHaveValue('Mis Favoritas 2024');
  await expect(page.locator('.import-row.is-si', { hasText: 'Nébula Prueba' })).toContainText('fuera de Liquid');
  await expect(page.locator('.import-row.is-falta')).toContainText('No está en Liquid');
  // Las que faltan se piden de una vez
  await expect(page.locator('[data-action="import-pedir"]')).toContainText('Pedir las que faltan (1)');
  await page.locator('[data-action="import-crear"]').click();
  await expect(page.locator('.toast')).toContainText('«Mis Favoritas 2024» creada con 4 canciones');
  await expect(page.locator('#trackList .track')).toHaveCount(4);
  const pl = await page.evaluate(() => JSON.parse(localStorage.getItem('liquidbrush:playlists') || localStorage.getItem('liquidbrush:local-playlists') || '[]'));
  expect(JSON.stringify(pl)).toContain('atk:au:au1');
  expect(errors).toEqual([]);
});

test('un M3U con #EXTINF y nombres de archivo, y pedir las que faltan en una sola petición', async ({ page }) => {
  const [a, b] = await deLaBiblioteca(page);
  const m3u = ['#EXTM3U', `#EXTINF:0,${a.artist} - ${a.title}`, 'C:\\Música\\uno.mp3', `D:/Música/${b.artist} - ${b.title}.mp3`, '#EXTINF:210,Grupo Inventado Xyz - Otra Que No Está', 'x.mp3'].join('\r\n');
  await abrirImportar(page);
  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-action="import-archivo"]').click();
  await (await chooser).setFiles(archivo('viaje.m3u', m3u));
  await expect(page.locator('.import-summary')).toContainText('2 encontradas', { timeout: 15000 });
  await page.locator('[data-action="import-pedir"]').click();
  await expect(page.locator('#pedirDialog')).toBeVisible();
  await expect(page.locator('#pedirCancion')).toHaveValue('1 canciones de «viaje»');
  await expect(page.locator('#pedirMensaje')).toHaveValue(/Grupo Inventado Xyz - Otra Que No Está/);
});

test('pegar la lista: «Título - Artista» al revés también se encuentra; un enlace de Spotify explica cómo exportarlo', async ({ page }) => {
  const [a] = await deLaBiblioteca(page);
  await abrirImportar(page);
  const lista = page.locator('.import-textarea');
  await lista.fill('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M');
  await page.locator('.import-paste button[type="submit"]').click();
  await expect(page.locator('.import-hint')).toContainText('exportify');
  await lista.fill(`1. ${a.title} - ${a.artist}`);
  await page.locator('.import-paste input[name="nombre"]').fill('Pegada');
  await page.locator('.import-paste button[type="submit"]').click();
  await expect(page.locator('.import-summary')).toContainText(/^1 encontradas|^0 encontradas · 1 por revisar/, { timeout: 15000 });
  await expect(page.locator('.import-row').first()).toContainText(a.title);
});
