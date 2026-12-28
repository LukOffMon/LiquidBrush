// v133: la sala de la tele contra el Worker en local (cd cuentas && npx wrangler dev --local --port 8787).
import assert from 'node:assert/strict';

const BASE = process.env.CUENTAS_URL || 'http://127.0.0.1:8787';
const h = { 'CF-Connecting-IP': '10.9.0.1' };
const nueva = async () => (await fetch(`${BASE}/tele`, { method: 'POST', headers: h })).json();
function entrar(codigo, papel) {
  const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/salas/tele/${codigo}?papel=${papel}`, ['liquid', 'invitado']);
  const llegados = [];
  ws.onmessage = (e) => llegados.push(JSON.parse(e.data));
  return {
    ws, llegados, enviar: (m) => ws.send(JSON.stringify(m)),
    abierto: new Promise((ok) => { ws.onopen = () => ok(true); ws.onerror = () => ok(false); }),
    async espera(t) { for (let i = 0; i < 60; i++) { const k = llegados.findIndex((m) => m.t === t); if (k >= 0) return llegados.splice(k, 1)[0]; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`sin «${t}»`); }
  };
}
const { codigo } = await nueva();
assert.match(codigo, /^[A-Z2-9]{6}$/);
const tele = entrar(codigo, 'tele');
assert.ok(await tele.abierto);
await tele.espera('bienvenida');
const mando = entrar(codigo, 'mando');
assert.ok(await mando.abierto);
assert.ok((await mando.espera('bienvenida')).miembros.some((m) => m.papel === 'tele'));
mando.enviar({ t: 'estado', track: 'salt:x', pos: 3, sonando: true, cola: ['salt:y'] });
assert.deepEqual((await tele.espera('estado')).cola, ['salt:y']);
// La tele no puede hacerse pasar por el mando, y solo pasan mensajes conocidos y limpios
tele.enviar({ t: 'estado', track: 'salt:z', pos: 0, sonando: true });
tele.enviar({ t: 'tv', tv: 'borrar' });
tele.enviar({ t: 'tv', tv: 'voy', i: 'salt:y', p: 7, s: true, otra: '<b>' });
assert.deepEqual(await mando.espera('tv'), { t: 'tv', tv: 'voy', i: 'salt:y', l: '', p: 7, s: true });
assert.ok(!mando.llegados.some((m) => m.t === 'estado'));
assert.equal(await entrar('ZZZZZZ', 'mando').abierto, false, 'un código que no existe no entra');
tele.ws.close();
assert.ok(!(await (await mando.espera('miembros'))).miembros.some((m) => m.papel === 'tele'));
mando.ws.close();
console.log('✓ tele: código sin cuenta, mando, mensajes limpios y salida');
process.exit(0);
