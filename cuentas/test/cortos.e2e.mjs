// Prueba de punta a punta de los enlaces cortos (v122) contra el Worker en local.
//   cd cuentas && npx wrangler d1 migrations apply liquid-cuentas-db --local && npx wrangler dev --local --port 8787
//   node test/cortos.e2e.mjs
import assert from 'node:assert/strict';

const BASE = process.env.CUENTAS_URL || 'http://127.0.0.1:8787';
const pedir = async (ruta, cuerpo) => {
  const r = await fetch(BASE + ruta, {
    method: cuerpo ? 'POST' : 'GET',
    headers: { Origin: 'http://localhost:4173', 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.9.0.${Math.floor(Math.random() * 250)}` },
    body: cuerpo && JSON.stringify(cuerpo)
  });
  return { estado: r.status, ...(await r.json()) };
};

const lista = { nombre: 'Verano ☀', canciones: ['p445d14', 'pf0ffe3', '~laptop:mi-cancion-mp3-abc123'] };
const a = await pedir('/corto', lista);
assert.equal(a.estado, 201, JSON.stringify(a));
assert.match(a.id, /^[\w-]{8}$/);
assert.equal((await pedir('/corto', lista)).id, a.id, 'la misma lista da el mismo enlace');
assert.notEqual((await pedir('/corto', { ...lista, nombre: 'Otra' })).id, a.id);

const b = await pedir(`/corto/${a.id}`);
assert.deepEqual([b.nombre, b.canciones], [lista.nombre, lista.canciones]);
assert.equal((await pedir('/corto/zzzzzzzz')).estado, 404);
for (const mala of [{ nombre: '', canciones: ['p445d14'] }, { nombre: 'x', canciones: [] }, { nombre: 'x', canciones: ['<b>'] }, { nombre: 'x', canciones: Array.from({ length: 501 }, (_, i) => `p${i.toString(16).padStart(6, '0')}`) }]) {
  assert.equal((await pedir('/corto', mala)).estado, 400);
}
console.log('Enlaces cortos: bien');
