// Auditoría del 30-dic-2026, primer lote: docs/AUDITORIA-2026-12-30.md (cada prueba lleva su LB)
import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

const irA = async (page, vista) => {
  await page.locator('.track, .home-card, #viewHead h2').first().waitFor({ state: 'attached' });
  await page.evaluate((v) => document.querySelector(`.tab[data-view="${v}"]`).click(), vista);
};

async function abrir(page, { guardado = {}, ruta = 'index.html', vista = '' } = {}) {
  await page.addInitScript((datos) => {
    if (sessionStorage.getItem('preparado')) return;
    sessionStorage.setItem('preparado', '1');
    ['tour', 'cuenta-ofrecida', 'pantalla-preguntada'].forEach((k) => localStorage.setItem(`liquidbrush:${k}`, 'true'));
    Object.entries(datos).forEach(([k, v]) => localStorage.setItem(`liquidbrush:${k}`, JSON.stringify(v)));
  }, guardado);
  await page.route(/lrclib\.net|audius|archive\.org|jamendo|hearthis|openverse|workers\.dev|r2\.dev/, (r) => r.abort());
  await page.goto(ruta);
  if (vista) await irA(page, vista);
}
const respaldo = (datos, name = 'copia.json') => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(datos)) });
const elegirRespaldo = async (page, archivo) => {
  await irA(page, 'playlists');
  await page.locator('#importInput').setInputFiles(archivo);
  if (archivo.name === 'copia.json') await page.getByRole('button', { name: 'Importar', exact: true }).click();
};

test('LB-01: las versiones distintas salen en la Biblioteca', async ({ page }) => {
  await abrir(page);
  for (const [busca, version] of [['mrs magic', 'Strings'], ['no one noticed', 'Extended Spanish'], ['shut up my moms calling', 'Sped up']]) {
    await page.locator('#searchInput').fill(busca);
    await expect(page.locator('.track', { hasText: new RegExp(version, 'i') }).first()).toBeVisible();
  }
});

test('LB-02: una favorita que no se pudo guardar no se anuncia como guardada', async ({ page }) => {
  await abrir(page, { vista: 'library' });
  await page.locator('.track .fav-btn').first().waitFor({ state: 'attached' });
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('no', 'SecurityError'); }; });
  await page.locator('.track .fav-btn').first().dispatchEvent('click');
  await expect(page.getByText('El cambio solo vale en esta sesión')).toBeVisible();
});

test('LB-03: el respaldo devuelve las canciones de fuera, sin direcciones peligrosas', async ({ page }) => {
  await abrir(page);
  await page.locator('#searchInput').waitFor();
  await elegirRespaldo(page, respaldo({
    playlists: [{ id: 'p1', name: 'De fuera', trackIds: ['atk:ht:1', 'atk:ht:2'] }],
    externas: {
      'atk:ht:1': { t: 'Tema de prueba', a: 'Nadie', s: 100, u: 'https://hearthis.at/x.mp3', c: { link: 'javascript:alert(1)' } },
      'atk:ht:2': { t: 'Mala', a: 'Nadie', s: 100, u: 'javascript:alert(1)' }
    }
  }));
  await expect(page.getByText('Importadas 1 playlist')).toBeVisible();
  const guardadas = await page.evaluate(() => Object.values(localStorage).filter((v) => v.includes('Tema de prueba')).join());
  expect(guardadas).toContain('https://hearthis.at/x.mp3');
  expect(guardadas).not.toContain('javascript:');
});

test('LB-19: un respaldo enorme se rechaza antes de leerlo', async ({ page }) => {
  await abrir(page);
  await page.locator('#searchInput').waitFor();
  await elegirRespaldo(page, { name: 'grande.json', mimeType: 'application/json', buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 32) });
  await expect(page.getByText('demasiado grande')).toBeVisible();
});

test('LB-04: una lista caída conserva sus canciones de la última visita', async ({ page }) => {
  await abrir(page, { vista: 'library' });
  await page.locator('.track').first().waitFor();
  const filas = () => page.evaluate(() => new Promise((resolve) => {
    const abierta = indexedDB.databases().then((dbs) => Promise.all(dbs.map(({ name }) => new Promise((ok) => {
      const r = indexedDB.open(name);
      r.onsuccess = () => {
        const db = r.result;
        const almacenes = [...db.objectStoreNames];
        if (!almacenes.length) { db.close(); ok(0); return; }
        const tx = db.transaction(almacenes);
        let n = 0;
        almacenes.forEach((a) => { tx.objectStore(a).getAll().onsuccess = (e) => e.target.result.forEach((v) => { const f = v?.rows || v?.value?.rows; if (f) n = f.length; }); });
        tx.oncomplete = () => { db.close(); ok(n); };
      };
      r.onerror = () => ok(0);
    }))));
    abierta.then((n) => resolve(Math.max(0, ...n)));
  }));
  await expect.poll(filas, { timeout: 20000 }).toBeGreaterThan(4000);
  const antes = await filas();
  await page.route(/musica\/salt\.json/, (r) => r.abort());
  const caida = page.waitForEvent('console', { predicate: (m) => m.text().includes('"') && m.text().includes('no disponible'), timeout: 20000 });
  await page.reload();
  await caida;
  await page.waitForTimeout(1500);
  expect(await filas()).toBe(antes);
});

test('LB-06: cada icono y color de una playlist tiene nombre propio', async ({ page }) => {
  await abrir(page, { vista: 'playlists' });
  await page.locator('[data-action="new-playlist"]').first().click();
  for (const grupo of ['plEmoji', 'plColor']) {
    const nombres = await page.locator(`input[name="${grupo}"]`).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    expect(nombres.length).toBeGreaterThan(7);
    expect(nombres.every(Boolean)).toBe(true);
    expect(new Set(nombres).size).toBe(nombres.length);
  }
});

test('LB-07: los atajos de letras se pueden apagar y sigue así al recargar', async ({ page }) => {
  await abrir(page);
  await page.locator('#searchInput').waitFor();
  const ayuda = page.locator('#shortcutsDialog');
  await page.keyboard.press('?');
  await ayuda.locator('.shortcuts-off input').uncheck();
  await ayuda.getByRole('button', { name: 'Cerrar' }).click();
  await page.keyboard.press('?');
  await expect(ayuda).toBeHidden();
  await page.reload();
  await page.locator('#searchInput').waitFor();
  await page.keyboard.press('/');
  await expect(page.locator('#searchInput')).not.toBeFocused();
});

test('LB-08: en Lab, «Saltar al contenido» lleva a algo visible', async ({ page }) => {
  await abrir(page, { ruta: 'lab.html' });
  await page.locator('#labHeroTitle').waitFor();
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#labHeroTitle')).toBeFocused();
});

test('LB-13: Favoritas vacía no ofrece reproducir nada', async ({ page }) => {
  await abrir(page, { vista: 'favorites' });
  await expect(page.locator('#viewHead')).toContainText('Favoritas');
  await expect(page.locator('#viewHead [data-action="play-view"]')).toHaveCount(0);
});

test('LB-20: la cola se reordena con botones y el foco sigue a la canción', async ({ page }) => {
  await abrir(page, { vista: 'library' });
  // El audio se queda cargando: si falla, la app salta de canción y la cola cambia a mitad de la prueba
  await page.route(/r2\.dev/, () => {});
  await page.locator('.track').first().waitFor();
  await page.locator('[data-action="play-view"]').first().click();
  await page.keyboard.press('q');
  await page.locator('#queueEdit').click();
  const filas = page.locator('.queue-item.is-upcoming');
  const id = await filas.nth(0).getAttribute('data-id');
  await expect(filas.nth(0).locator('[data-mover="-1"]')).toBeDisabled();
  await filas.nth(0).locator('[data-mover="1"]').click();
  await expect(filas.nth(1)).toHaveAttribute('data-id', id);
  await expect(filas.nth(1).locator('[data-mover="1"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(filas.nth(2)).toHaveAttribute('data-id', id);
});

test('LB-09: Lab en inglés está en inglés', async ({ page }) => {
  await abrir(page, { ruta: 'lab.html', guardado: { settings: { idioma: 'en' } } });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#labHeroTitle')).toHaveText('Your mix lab');
});

test('LB-10: una mezcla sin guardar y la vista sobreviven a cambiar el idioma', async ({ page }) => {
  await abrir(page, { vista: 'lab' });
  await page.locator('[data-lab-action="recipe"][data-value="variety"]').click();
  const canciones = page.locator('.lab-result:not(.lab-seeds) .lab-track');
  await expect(canciones).toHaveCount(60);
  const primera = await canciones.first().locator('[data-value]').first().getAttribute('data-value');
  await page.evaluate(() => { const s = document.getElementById('idiomaSelect'); s.value = 'en'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(canciones).toHaveCount(60);
  expect(await canciones.first().locator('[data-value]').first().getAttribute('data-value')).toBe(primera);
});

test('LB-11: entrar y salir de Lab no cambia de página', async ({ page }) => {
  await abrir(page, { vista: 'library' });
  await page.evaluate(() => { window.mismaPagina = true; });
  await irA(page, 'lab');
  await expect(page.locator('[data-lab-action="recipe"]').first()).toBeVisible();
  await irA(page, 'library');
  await expect(page.locator('.track').first()).toBeVisible();
  expect(await page.evaluate(() => window.mismaPagina)).toBe(true);
});

test('LB-12: tus playlists salen antes que las de base', async ({ page }) => {
  await abrir(page, { vista: 'playlists' });
  await expect(page.locator('#playlistGrid .pl-section-title').first()).toContainText('Mis playlists');
});

test('LB-03: una playlist dice cuántas canciones no están disponibles', async ({ page }) => {
  await abrir(page, { vista: 'playlists', guardado: { playlists: [{ id: 'x', name: 'Con huecos', trackIds: ['atk:ht:9'], createdAt: 1 }] } });
  await page.locator('.pl-card', { hasText: 'Con huecos' }).first().click();
  await expect(page.getByText('no disponibles ahora')).toBeVisible();
});

test('LB-24: en el teléfono hay cinco destinos y «Agregar» está en tu música', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Solo teléfono');
  await abrir(page, { vista: 'library' });
  await expect(page.locator('#bottomNav .nav-btn')).toHaveCount(5);
  await page.locator('.tab[data-view="copiar"]').click();
  await expect(page.locator('#copiarPanel')).toBeVisible();
  await expect(page.locator('#bottomNav .nav-btn.is-active')).toHaveAttribute('data-nav', 'library');
});

test('LB-26: la gota no pasea si nadie lo pidió', async ({ page }) => {
  await abrir(page, { vista: 'library' });
  await expect(page.locator('#gotaPaseaToggle')).not.toBeChecked();
  // Descansa en la cabecera, sin tapar ningún botón
  await expect(page.locator('.gota')).toHaveClass(/is-nido/);
  const tapados = await page.evaluate(() => {
    const g = document.querySelector('.gota-toque').getBoundingClientRect();
    return [...document.querySelectorAll('button, a, input')].filter((n) => n.checkVisibility()).map((n) => [n, n.getBoundingClientRect()])
      .filter(([, r]) => r.width && r.left < g.right && r.right > g.left && r.top < g.bottom && r.bottom > g.top).map(([n]) => n.outerHTML.slice(0, 80));
  });
  expect(tapados).toEqual([]);
});

test('LB-27: un artista sin foto propia lleva sus iniciales', async ({ page }) => {
  await abrir(page, { vista: 'artists' });
  const iniciales = page.locator('#libraryView .artist-initials').first();
  await expect(iniciales).toBeVisible();
  expect((await iniciales.textContent()).length).toBeLessThanOrEqual(2);
  await expect(page.locator('#libraryView img.artist-photo[src*="covers/songs/song-"]')).toHaveCount(0);
});

for (const vista of ['library', 'playlists', 'favorites', 'lab']) {
  test(`LB-37: en ${vista} cada botón visible tiene nombre y mide al menos 24 px`, async ({ page }) => {
    await abrir(page, { vista });
    await page.waitForTimeout(500);
    const malos = await page.evaluate(() => [...document.querySelectorAll('button, [role="button"], input:not([type="hidden"]), select')].filter((n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((n) => {
      const r = (n.closest('label') || n).getBoundingClientRect();
      const nombre = n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || n.title || n.textContent.trim() || [...(n.labels || [])].map((l) => l.textContent.trim()).join('');
      if (!r.width || !r.height) return '';
      return !nombre ? `sin nombre: ${n.outerHTML.slice(0, 120)}` : Math.min(r.width, r.height) < 23.5 ? `${Math.round(r.width)}×${Math.round(r.height)}: ${nombre.slice(0, 40)} .${n.className}` : '';
    }).filter(Boolean));
    expect(malos).toEqual([]);
  });
}

test('LB-10: la vista de antes solo vuelve en la carga siguiente, no en una visita posterior', async ({ page }) => {
  await abrir(page, { vista: 'library' });
  // Nota pendiente y una carga que se corta antes de usarla
  await page.evaluate(() => sessionStorage.setItem('liquidbrush:volver', JSON.stringify({ vista: 'stats' })));
  await page.goto('./?view=home', { waitUntil: 'commit' });
  await page.waitForFunction(() => sessionStorage.getItem('liquidbrush:volver') === null);
  await page.goto('./?view=library');
  await page.waitForFunction(() => window.liquidEstado?.tracks.length > 100);
  await expect(page.locator('#trackList .track').first()).toBeVisible();
});
