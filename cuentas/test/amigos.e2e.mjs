// Prueba de punta a punta de amigos, «escuchando ahora» y perfil con privacidad (v106, Worker 1.6.0):
//   cd cuentas && npx wrangler d1 migrations apply liquid-cuentas-db --local && npx wrangler dev --local --port 8787
//   node test/amigos.e2e.mjs
import { readFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import assert from 'node:assert/strict';

const BASE = process.env.CUENTAS_URL || 'http://127.0.0.1:8787';
const ADMIN = /^ADMIN=(.+)$/m.exec(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'))?.[1].trim();
assert.ok(ADMIN, 'Falta ADMIN en cuentas/.dev.vars');

let ipN = 0;
async function api(ruta, { metodo = 'GET', cuerpo, pase, ip } = {}) {
  const r = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: {
      'X-Admin': ADMIN, 'CF-Connecting-IP': ip || `10.6.${Math.floor(ipN / 200)}.${(ipN++ % 200) + 1}`,
      ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
      ...(pase ? { Authorization: `Bearer ${pase}` } : {})
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  return { estado: r.status, ...(await r.json()) };
}

async function cuenta(nombre) {
  const correo = `${nombre.toLowerCase()}-${Date.now()}@ejemplo.test`;
  const clave = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const alta = await api('/alta', { metodo: 'POST', cuerpo: { correo, clave, nombre } });
  const ok = await api('/alta/confirmar', { metodo: 'POST', cuerpo: { correo, codigo: alta.codigoPrueba } });
  return ok.sesion.pase;
}

const sufijo = Date.now().toString(36).slice(-5);
const [ana, beto, caro] = await Promise.all([cuenta('Ana'), cuenta('Beto'), cuenta('Caro')]);
const A = `ana_${sufijo}`;
const B = `beto.${sufijo}`;
const C = `caro${sufijo}`;

// --- Alias ---
let r = await api('/social/yo', { pase: ana });
assert.equal(r.perfil, null, 'sin perfil todavía');
assert.equal(r.privacidad.escuchando, 'nadie', '«escuchando ahora» empieza apagado');
assert.equal((await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { alias: 'a' } })).error, 'alias_invalido');
assert.equal((await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { alias: 'admin' } })).error, 'alias_invalido');
assert.equal((await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { alias: '.ana' } })).error, 'alias_invalido');
r = await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { alias: `@${A.toUpperCase()}`, escaparate: { a: ['Rosalía', 'Bad Bunny'], t: [{ i: 'db6:x1', ti: 'Despechá', ar: 'Rosalía', c: 'javascript:alert(1)' }], h: 12, m: 3400 } } });
assert.equal(r.perfil.alias, A, 'el alias se guarda en minúsculas y sin @');
assert.equal(r.perfil.gusto.t[0].c, '', 'una portada que no es https se descarta');
assert.equal((await api('/social/yo', { metodo: 'PUT', pase: beto, cuerpo: { alias: A } })).estado, 409, 'alias ocupado');
await api('/social/yo', { metodo: 'PUT', pase: beto, cuerpo: { alias: B } });
await api('/social/yo', { metodo: 'PUT', pase: caro, cuerpo: { alias: C, privacidad: { gusto: 'todos' }, escaparate: { a: ['Karol G'] } } });

// --- Escuchando: apagado no guarda nada ---
assert.equal((await api('/social/escuchando', { metodo: 'PUT', pase: ana, cuerpo: { i: 'db6:x1', ti: 'Despechá', ar: 'Rosalía' } })).guardado, false);
await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { privacidad: { escuchando: 'amigos' } } });
assert.equal((await api('/social/escuchando', { metodo: 'PUT', pase: ana, cuerpo: { i: 'db6:x1', ti: 'Despechá', ar: 'Rosalía', c: 'https://img.test/a.jpg' } })).guardado, true);
assert.equal((await api('/social/escuchando', { metodo: 'PUT', pase: ana, cuerpo: { i: 'no vale', ti: 'x' } })).guardado, false, 'id raro: se borra');
await api('/social/escuchando', { metodo: 'PUT', pase: ana, cuerpo: { i: 'db6:x1', ti: 'Despechá', ar: 'Rosalía', c: 'https://img.test/a.jpg' } });

// --- Solicitudes ---
assert.equal((await api('/social/amigos', { metodo: 'POST', pase: ana, cuerpo: { alias: A } })).error, 'eres_tu');
assert.equal((await api('/social/amigos', { metodo: 'POST', pase: ana, cuerpo: { alias: 'nadie_existe_xx' } })).estado, 404);
r = await api('/social/amigos', { metodo: 'POST', pase: ana, cuerpo: { alias: B } });
assert.equal(r.relacion, 'enviada');
r = await api('/social/amigos', { pase: beto });
assert.deepEqual(r.recibidas.map((x) => x.alias), [A], 'Beto ve la solicitud de Ana');
assert.equal(r.amigos.length, 0);
assert.ok(!JSON.stringify(r).includes('@ejemplo.test'), 'nunca sale un correo');

// Antes de aceptar, Beto no ve lo que escucha Ana (es solo para amigos)
r = await api(`/social/perfil/${A}`, { pase: beto });
assert.equal(r.perfil.relacion, 'recibida');
assert.equal(r.perfil.escuchando, undefined);
assert.equal(r.perfil.gusto, undefined);

assert.equal((await api(`/social/amigos/${A}/aceptar`, { metodo: 'POST', pase: beto })).relacion, 'amigos');
r = await api('/social/amigos', { pase: beto });
assert.equal(r.amigos.length, 1);
assert.equal(r.amigos[0].alias, A);
assert.equal(r.amigos[0].escuchando.ti, 'Despechá');
assert.equal(r.amigos[0].escuchando.s, true, 'suena ahora');
assert.ok(r.amigos[0].escuchando.hace < 30);

// Pedir de vuelta una solicitud recibida es aceptarla
await api('/social/amigos', { metodo: 'POST', pase: caro, cuerpo: { alias: A } });
assert.equal((await api('/social/amigos', { metodo: 'POST', pase: ana, cuerpo: { alias: C } })).relacion, 'amigos');

// --- Perfil y privacidad por módulo ---
r = await api(`/social/perfil/${A}`, { pase: beto });
assert.equal(r.perfil.relacion, 'amigos');
assert.deepEqual(r.perfil.gusto.a, ['Rosalía', 'Bad Bunny']);
assert.equal(r.perfil.hitos, 12);
r = await api(`/social/perfil/${A}`);
assert.equal(r.perfil.relacion, 'nadie');
assert.equal(r.perfil.gusto, undefined, 'sin sesión no se ve lo que es para amigos');
r = await api(`/social/perfil/${C}`);
assert.deepEqual(r.perfil.gusto.a, ['Karol G'], 'lo que es para todos se ve sin sesión');
assert.equal(r.perfil.escuchando, undefined);

// Ana apaga «escuchando ahora»: se borra en el acto
await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { privacidad: { escuchando: 'nadie' } } });
r = await api('/social/amigos', { pase: beto });
assert.equal(r.amigos[0].escuchando, null);
await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { privacidad: { escuchando: 'amigos' } } });
r = await api('/social/amigos', { pase: beto });
assert.equal(r.amigos[0].escuchando, null, 'al encenderlo otra vez no reaparece lo viejo');

// --- Cambiar de alias ---
const A2 = `${A}_2`;
await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { alias: A2 } });
assert.equal((await api(`/social/perfil/${A}`)).estado, 404);
assert.equal((await api('/social/amigos', { pase: beto })).amigos[0].alias, A2, 'los amigos siguen');

// --- Dejar de ser amigos ---
await api(`/social/amigos/${A2}`, { metodo: 'DELETE', pase: beto });
assert.equal((await api('/social/amigos', { pase: beto })).amigos.length, 0);
assert.equal((await api('/social/amigos', { pase: ana })).amigos.length, 1, 'Ana sigue siendo amiga de Caro');

// --- Sin sesión, nada de lo privado ---
assert.equal((await api('/social/amigos')).estado, 401);
assert.equal((await api('/social/escuchando', { metodo: 'PUT', cuerpo: { i: 'db6:x', ti: 'x' } })).estado, 401);

console.log('✔ amigos, escuchando ahora y perfil: todo bien');
