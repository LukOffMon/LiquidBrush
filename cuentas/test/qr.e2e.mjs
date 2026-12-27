// Prueba de punta a punta de «Entrar con QR» (v114) contra el Worker en local.
//   cd cuentas && npx wrangler d1 migrations apply liquid-cuentas-db --local && npx wrangler dev --local --port 8787
//   node test/qr.e2e.mjs
import { readFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import assert from 'node:assert/strict';

const BASE = process.env.CUENTAS_URL || 'http://127.0.0.1:8787';
const ORIGEN = 'http://localhost:4173';
const ADMIN = /^ADMIN=(.+)$/m.exec(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'))?.[1].trim();
const b64 = (b) => Buffer.from(b).toString('base64url');

async function api(ruta, { cuerpo = {}, pase, metodo = 'POST' } = {}) {
  const r = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: { Origin: ORIGEN, 'CF-Connecting-IP': `10.5.0.${Math.floor(Math.random() * 250)}`, 'Content-Type': 'application/json', ...(pase ? { Authorization: `Bearer ${pase}` } : {}) },
    body: metodo === 'GET' ? undefined : JSON.stringify(cuerpo)
  });
  return { estado: r.status, datos: await r.json().catch(() => ({})) };
}

async function cuenta(nombre) {
  const correo = `${nombre.toLowerCase()}-${Date.now()}@ejemplo.test`;
  const clave = b64(crypto.getRandomValues(new Uint8Array(32)));
  const h = { 'Content-Type': 'application/json', 'X-Admin': ADMIN, 'CF-Connecting-IP': '10.5.1.1' };
  const alta = await (await fetch(`${BASE}/alta`, { method: 'POST', headers: h, body: JSON.stringify({ correo, clave, nombre }) })).json();
  const ok = await (await fetch(`${BASE}/alta/confirmar`, { method: 'POST', headers: h, body: JSON.stringify({ correo, codigo: alta.codigoPrueba }) })).json();
  return { pase: ok.sesion.pase, correo };
}

const ana = await cuenta('Ana');

let r = await api('/', { metodo: 'GET' });
assert.match(r.datos.version, /^\d+\.\d+\.\d+$/);

// --- La compu pide un QR ---
r = await api('/qr', { cuerpo: { dispositivo: 'Windows · Chrome' } });
assert.equal(r.estado, 201, JSON.stringify(r.datos));
const qr = r.datos;
assert.match(qr.id, /^[\w-]{22}$/);
assert.match(qr.secreto, /^[\w-]{43}$/);
assert.match(qr.verif, /^\d{2}$/);

// Aún sin aprobar
r = await api('/qr/estado', { cuerpo: { id: qr.id, secreto: qr.secreto } });
assert.deepEqual([r.estado, r.datos.listo], [200, false]);
// Con otro secreto no se sabe ni si existe
r = await api('/qr/estado', { cuerpo: { id: qr.id, secreto: b64(crypto.getRandomValues(new Uint8Array(32))) } });
assert.equal(r.estado, 410);
// Ver y aprobar piden sesión
r = await api('/qr/ver', { cuerpo: { id: qr.id } });
assert.equal(r.estado, 401);
r = await api('/qr/aprobar', { cuerpo: { id: qr.id } });
assert.equal(r.estado, 401);

// --- El teléfono lo escanea: ve el dispositivo y el número ---
r = await api('/qr/ver', { pase: ana.pase, cuerpo: { id: qr.id } });
assert.equal(r.estado, 200, JSON.stringify(r.datos));
assert.equal(r.datos.dispositivo, 'Windows · Chrome');
assert.equal(r.datos.verif, qr.verif);

r = await api('/qr/aprobar', { pase: ana.pase, cuerpo: { id: qr.id } });
assert.equal(r.estado, 200, JSON.stringify(r.datos));
// Aprobar dos veces no vale
r = await api('/qr/aprobar', { pase: ana.pase, cuerpo: { id: qr.id } });
assert.equal(r.estado, 410);

// --- La compu recoge su sesión, una sola vez ---
r = await api('/qr/estado', { cuerpo: { id: qr.id, secreto: qr.secreto } });
assert.equal(r.estado, 200, JSON.stringify(r.datos));
assert.equal(r.datos.listo, true);
assert.equal(r.datos.perfil.correo, ana.correo);
const paseCompu = r.datos.sesion.pase;
assert.ok(r.datos.sesion.renovacion);
r = await api('/qr/estado', { cuerpo: { id: qr.id, secreto: qr.secreto } });
assert.equal(r.estado, 410, 'el QR ya se usó');

// La sesión nueva funciona y sale en «Dispositivos» con su nombre
r = await api('/yo', { pase: paseCompu, metodo: 'GET' });
assert.equal(r.estado, 200, JSON.stringify(r.datos));
r = await api('/yo/dispositivos', { pase: ana.pase, metodo: 'GET' });
assert.ok(JSON.stringify(r.datos).includes('Windows · Chrome'), JSON.stringify(r.datos));

// --- «No soy yo»: el QR rechazado ya no sirve ---
r = await api('/qr', { cuerpo: {} });
const qr2 = r.datos;
r = await api('/qr/rechazar', { pase: ana.pase, cuerpo: { id: qr2.id } });
assert.equal(r.estado, 200);
r = await api('/qr/estado', { cuerpo: { id: qr2.id, secreto: qr2.secreto } });
assert.equal(r.estado, 410);
r = await api('/qr/ver', { pase: ana.pase, cuerpo: { id: qr2.id } });
assert.equal(r.estado, 410);

// Ids raros
r = await api('/qr/ver', { pase: ana.pase, cuerpo: { id: 'nada' } });
assert.equal(r.estado, 410);
r = await api('/qr/estado', { cuerpo: { id: qr2.id, secreto: 'corto' } });
assert.equal(r.estado, 410);

console.log('qr.e2e: todo bien');
