// v118: playlists base y de la comunidad. Quitarlas solo cambia para quien las quita: 30 días en la Papelera, y después
// vuelven al restablecer o con un enlace. La música de la laptop se reparte en las base sin tocar el catálogo.
import { test, expect } from '@playwright/test';
import { pulsar, aceptarPreguntas } from './ayuda.js';
import fs from 'node:fs';

const catalogo = JSON.parse(fs.readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'));
const [BASE, OTRA] = catalogo.playlists;
const guardado = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(`liquidbrush:${k}`) || 'null'), clave);
const tarjeta = (page, key) => page.locator(`#playlistGrid .pl-card[data-key="${key}"]`);
const verPlaylists = (page) => page.evaluate(() => document.querySelector('.tab[data-view="playlists"]').click());

async function abrir(page, { url = './', laptop = null, antes = null } = {}) {
  await page.addInitScript(({ laptop, antes }) => {
    localStorage.setItem('liquidbrush:tour', 'true');
    localStorage.setItem('liquidbrush:cuenta-ofrecida', 'true');
    if (sessionStorage.getItem('puesto')) return;
    sessionStorage.setItem('puesto', '1');
    if (laptop) localStorage.setItem('liquidbrush:laptop', JSON.stringify({ url: 'https://laptop.prueba.test', pase: 'p' }));
    Object.entries(antes || {}).forEach(([k, v]) => localStorage.setItem(`liquidbrush:${k}`, JSON.stringify(v)));
  }, { laptop: Boolean(laptop), antes });
  await page.route(/lrclib\.net|api\.audius\.co|archive\.org|api\.jamendo\.com|fonts\.(googleapis|gstatic)\.com|r2\.dev/, (r) => r.abort());
  await page.route('**/comunidad.json', (r) => r.fulfill({ json: { version: 1, playlists: [{ id: 'c-1', nombre: 'De todos', canciones: [
    ['Loser', 'Tame Impala', '', '3:00'], ['No existe esta canción', 'Nadie Conocido', '', '2:00']] }] } }));
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('https://laptop.prueba.test/**', (r) => {
    const { pathname } = new URL(r.request().url());
    if (pathname === '/api/biblioteca') return r.fulfill({ json: laptop, headers });
    return r.fulfill({ json: pathname === '/api/listas' ? { listas: [] } : { trabajos: [] }, headers });
  });
  await page.goto(url);
  await expect(page.locator('#libCount')).not.toHaveText('0', { timeout: 15000 });
}

test('quitar una playlist base va a la Papelera y se recupera', async ({ page }) => {
  await abrir(page);
  await verPlaylists(page);
  await tarjeta(page, `sys:${BASE.id}`).click();
  await pulsar(page, '[data-action="delete-playlist"]');
  await expect(tarjeta(page, `sys:${OTRA.id}`)).toBeVisible();
  await expect(tarjeta(page, `sys:${BASE.id}`)).toHaveCount(0);
  expect(await guardado(page, 'hidden-playlists')).toEqual([`x:sys:${BASE.id}`]);
  await page.reload();
  await expect(page.locator('#libCount')).not.toHaveText('0', { timeout: 15000 });
  await verPlaylists(page);
  await expect(tarjeta(page, `sys:${BASE.id}`)).toHaveCount(0);
  await page.evaluate(() => document.querySelector('[data-action="open-trash"]').click());
  await page.locator('#trashList .trash-restore').click();
  await expect(tarjeta(page, `sys:${BASE.id}`)).toHaveCount(1);
  expect(await guardado(page, 'trash')).toEqual([]);
});

test('pasados 30 días no está en la Papelera; vuelve al restablecer o con un enlace', async ({ page }) => {
  const hace31 = Date.now() - 31 * 86400000;
  const antes = { 'hidden-playlists': [`x:sys:${BASE.id}`, `x:sys:${OTRA.id}`], trash: [{ id: `sys:${BASE.id}`, base: true, name: BASE.name, trackIds: [], n: 5, deletedAt: hace31 }] };
  await abrir(page, { url: `./?p=${OTRA.id}`, antes });
  await expect.poll(() => guardado(page, 'hidden-playlists')).toEqual([`x:sys:${BASE.id}`]);
  await verPlaylists(page);
  await expect(tarjeta(page, `sys:${OTRA.id}`)).toHaveCount(1);
  await expect(tarjeta(page, `sys:${BASE.id}`)).toHaveCount(0);
  // Papelera vacía: ni siquiera sale su botón
  await expect(page.locator('[data-action="open-trash"]')).toHaveCount(0);
  await page.evaluate(() => document.getElementById('baseRestablecer').click());
  await expect(tarjeta(page, `sys:${BASE.id}`)).toHaveCount(1);
});

test('quitar todas las base deja las tuyas y las de la comunidad', async ({ page }) => {
  await abrir(page);
  await verPlaylists(page);
  await aceptarPreguntas(page);
  await page.evaluate(() => document.getElementById('baseQuitar').click());
  await expect(page.locator('#playlistGrid .pl-card-system')).toHaveCount(0);
  await expect(tarjeta(page, 'com:c-1')).toHaveCount(1);
  expect(await guardado(page, 'trash')).toHaveLength(catalogo.playlists.length);
});

test('la comunidad enseña lo que tienes y lo que te falta', async ({ page }) => {
  const laptop = [{ id: 'c1', title: 'Loser', artist: 'Tame Impala', album: '', duration: '3:00', src: 'x/1.m4a' }];
  await abrir(page, { url: './?p=c-1', laptop });
  await expect(page.locator('.pl-hero-name')).toHaveText('De todos');
  await expect(page.locator('#trackList .track')).toHaveCount(1);
  await expect(page.locator('.pl-faltan summary')).toHaveText('1 canción que aún no tienes');
});

test('la música de la laptop entra en la playlist base de su artista', async ({ page }) => {
  const laptop = [{ id: 'n1', title: 'Una canción inédita de prueba', artist: 'Tame Impala, Otro', album: '', duration: '3:00', src: 'x/1.m4a' }];
  await abrir(page, { url: './?p=cosmos-acido', laptop });
  const deBase = catalogo.playlists.find((p) => p.id === 'cosmos-acido').trackIds.length;
  await expect(page.locator('.playlist-meta')).toContainText(`${deBase + 1} canciones`);
});
