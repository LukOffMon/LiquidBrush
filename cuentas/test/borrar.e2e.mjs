// Prueba de punta a punta de «Borrar mi cuenta» (Worker 1.12.0) contra el Worker en local:
//   cd cuentas && npx wrangler d1 migrations apply liquid-cuentas-db --local && npx wrangler dev --local --port 8787
//   node test/borrar.e2e.mjs
import { readFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import assert from 'node:assert/strict';

const BASE = process.env.CUENTAS_URL || 'http://127.0.0.1:8787';
const ADMIN = /^ADMIN=(.+)$/m.exec(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'))?.[1].trim();
const azar = () => Math.floor(Math.random() * 250);
async function api(ruta, { cuerpo, pase, metodo = 'POST' } = {}) {
  const r = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: { 'X-Admin': ADMIN, 'CF-Connecting-IP': `10.8.${azar()}.${azar()}`, 'Content-Type': 'application/json', ...(pase ? { Authorization: `Bearer ${pase}` } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  return { estado: r.status, datos: await r.json().catch(() => ({})) };
}
const nuevaClave = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');

const correo = `borrar-${Date.now()}@ejemplo.test`;
const clave = nuevaClave();
const alta = await api('/alta', { cuerpo: { correo, clave, nombre: 'Borrar' } });
const { sesion } = (await api('/alta/confirmar', { cuerpo: { correo, codigo: alta.datos.codigoPrueba } })).datos;

assert.equal((await api('/yo', { metodo: 'DELETE', cuerpo: { clave } })).estado, 401, 'sin sesión no se borra nada');
const mala = await api('/yo', { metodo: 'DELETE', cuerpo: { clave: nuevaClave() }, pase: sesion.pase });
assert.deepEqual([mala.estado, mala.datos.error], [403, 'credenciales']);
assert.equal((await api('/yo', { metodo: 'GET', pase: sesion.pase })).datos.perfil.borrarEl, null, 'con otra contraseña no se programa');

const ok = await api('/yo', { metodo: 'DELETE', cuerpo: { clave }, pase: sesion.pase });
assert.equal(ok.estado, 200);
assert.ok(Math.abs(ok.datos.borrarEl - Date.now() / 1000 - 7 * 86400) < 60, 'en 7 días');
assert.equal((await api('/renovar', { cuerpo: { renovacion: sesion.renovacion } })).estado, 401, 'la sesión quedó cerrada');

const vuelta = await api('/entrar', { cuerpo: { correo, clave } });
assert.equal(vuelta.datos.borradoCancelado, true, 'volver a entrar lo cancela');
assert.equal((await api('/yo', { metodo: 'GET', pase: vuelta.datos.sesion.pase })).datos.perfil.borrarEl, null);
console.log('Borrar cuenta: todo bien');
