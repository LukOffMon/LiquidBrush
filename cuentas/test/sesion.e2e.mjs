// Prueba de punta a punta de la renovación de la sesión (v134) contra el Worker en local. Tarda algo más de un
// minuto: espera de verdad los 30 s de «otra pestaña» y el minuto de gracia.
//   cd cuentas && npx wrangler d1 migrations apply liquid-cuentas-db --local && npx wrangler dev --local --port 8787
//   node test/sesion.e2e.mjs
import { readFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import assert from 'node:assert/strict';

const BASE = process.env.CUENTAS_URL || 'http://127.0.0.1:8787';
const ADMIN = /^ADMIN=(.+)$/m.exec(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'))?.[1].trim();
const azar = () => Math.floor(Math.random() * 250);

async function api(ruta, { cuerpo = {}, pase, metodo = 'POST', admin = false } = {}) {
  const r = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: { 'CF-Connecting-IP': `10.9.${azar()}.${azar()}`, 'Content-Type': 'application/json', ...(admin ? { 'X-Admin': ADMIN } : {}), ...(pase ? { Authorization: `Bearer ${pase}` } : {}) },
    body: metodo === 'GET' ? undefined : JSON.stringify(cuerpo)
  });
  return { estado: r.status, datos: await r.json().catch(() => ({})) };
}
async function entrar(nombre) {
  const correo = `${nombre}-${Date.now()}@ejemplo.test`;
  const clave = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const alta = await api('/alta', { cuerpo: { correo, clave, nombre }, admin: true });
  const r = await api('/alta/confirmar', { cuerpo: { correo, codigo: alta.datos.codigoPrueba }, admin: true });
  assert.equal(r.estado, 200, JSON.stringify(r.datos));
  return r.datos.sesion;
}
const renovar = (s) => api('/renovar', { cuerpo: { renovacion: s.renovacion } });
const vive = async (s) => (await api('/datos', { metodo: 'GET', pase: s.pase })).estado === 200;

const perdida = await entrar('perdida');
const robada = await entrar('robada');
const doble = await entrar('doble');

// Dos renovaciones a la vez: una gana y la otra sabe que perdió (antes recibía un token que no valía)
const dos = await Promise.all([renovar(doble), renovar(doble)]);
assert.deepEqual(dos.map((r) => r.estado).sort(), [200, 409]);

// La respuesta se pierde: el dispositivo sigue con el token viejo
assert.equal((await renovar(perdida)).estado, 200);
const nueva = (await renovar(robada)).datos.sesion;
assert.equal((await renovar(perdida)).estado, 409, 'en los primeros 30 s puede ser otra pestaña');
await esperar(62000);
const otra = await renovar(perdida);
assert.equal(otra.estado, 200, 'con la respuesta perdida la sesión no se cierra');
assert.ok(await vive(otra.datos.sesion));

// El token nuevo ya se usó: quien llegue con el viejo no es el dispositivo → se cierra todo
assert.ok(await vive(nueva));
assert.equal((await renovar(robada)).estado, 401);
assert.equal(await vive(nueva), false);

// Una sesión cerrada a mano no vuelve con el token anterior
assert.equal((await api('/salir', { pase: otra.datos.sesion.pase })).estado, 200);
assert.equal((await renovar(perdida)).estado, 401);

console.log('Sesión: todo bien');
