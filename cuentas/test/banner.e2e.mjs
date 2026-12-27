// Banner del perfil, estado y buzón de canciones (v128, Worker 1.10.0). Se lanza como amigos.e2e.mjs.
import { readFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import assert from 'node:assert/strict';

const BASE = process.env.CUENTAS_URL || 'http://127.0.0.1:8787';
const ADMIN = /^ADMIN=(.+)$/m.exec(readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8'))?.[1].trim();
let ipN = 0;
const pedir = (ruta, { metodo = 'GET', cuerpo, bytes, pase, cab = {} } = {}) => fetch(`${BASE}${ruta}`, {
  method: metodo,
  headers: { 'X-Admin': ADMIN, 'CF-Connecting-IP': `10.8.${Math.floor(Math.random() * 250)}.${(ipN++ % 200) + 1}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(pase ? { Authorization: `Bearer ${pase}` } : {}), ...cab },
  body: bytes || (cuerpo ? JSON.stringify(cuerpo) : undefined)
});
const api = async (ruta, o) => { const r = await pedir(ruta, o); return { estado: r.status, ...(await r.json()) }; };
async function cuenta(nombre) {
  const clave = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const correo = `${nombre}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@ejemplo.test`;
  const alta = await api('/alta', { metodo: 'POST', cuerpo: { correo, clave, nombre } });
  return (await api('/alta/confirmar', { metodo: 'POST', cuerpo: { correo, codigo: alta.codigoPrueba } })).sesion.pase;
}
const suf = Date.now().toString(36).slice(-5);
const [ana, beto, caro] = await Promise.all([cuenta('ana'), cuenta('beto'), cuenta('caro')]);
const [A, B, C] = [`ana_${suf}`, `beto_${suf}`, `caro_${suf}`];
assert.equal((await api('/social/banner/foto', { metodo: 'PUT', pase: ana, bytes: Buffer.from([255, 216, 255, 1]) })).error, 'sin_alias');
for (const [pase, alias] of [[ana, A], [beto, B], [caro, C]]) await api('/social/yo', { metodo: 'PUT', pase, cuerpo: { alias } });

// Estado
let r = await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { estado: 'Solo <b>reguetón</b> viejo' } });
assert.equal(r.perfil.estado, 'Solo breguetón/b viejo', 'sin etiquetas');
r = await api('/social/yo', { metodo: 'PUT', pase: ana, cuerpo: { privacidad: { escuchando: 'amigos' } } });
assert.ok(r.perfil.estado, 'otros cambios no lo borran');

// Banner
const jpg = Buffer.concat([Buffer.from([255, 216, 255, 224]), Buffer.alloc(500, 7)]);
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.from(Array.from({ length: 990 }, (_, i) => i % 251))]);
assert.equal((await api('/social/banner/video', { metodo: 'PUT', pase: ana, bytes: mp4 })).error, 'falta_foto');
assert.equal((await api('/social/banner/foto', { metodo: 'PUT', pase: ana, bytes: Buffer.from('<svg onload=alert(1)>') })).error, 'formato_no_valido');
assert.equal((await api('/social/banner/foto', { metodo: 'PUT', pase: ana, bytes: mp4 })).error, 'formato_no_valido');
assert.equal((await api('/social/banner/foto', { metodo: 'PUT', bytes: jpg })).estado, 401);
assert.equal((await api('/social/banner/foto', { metodo: 'PUT', pase: ana, bytes: Buffer.concat([jpg, Buffer.alloc(3 * 1024 * 1024)]) })).estado, 413);
await api('/social/banner/foto', { metodo: 'PUT', pase: ana, bytes: jpg });
r = await api('/social/banner/video', { metodo: 'PUT', pase: ana, bytes: mp4 });
assert.ok(r.banner.f && r.banner.v);
r = (await api(`/social/perfil/${A}`)).perfil.banner;
let v = await pedir(`/social/banner/${A}/video/${r.v}`, { cab: { Range: 'bytes=4-11' } });
assert.equal(v.status, 206);
assert.equal(v.headers.get('content-range'), `bytes 4-11/${mp4.length}`);
assert.equal(await v.text(), 'ftypisom');
v = await pedir(`/social/banner/${A}/video/${r.v}`, { cab: { Range: 'bytes=0-1' } });
assert.equal((await v.arrayBuffer()).byteLength, 2, 'lo que pregunta Safari primero');
v = await pedir(`/social/banner/${A}/video/${r.v}`, { cab: { Range: 'bytes=99999-' } });
assert.equal(v.status, 416);
v = await pedir(`/social/banner/${A}/foto/${r.f}`);
assert.equal(v.headers.get('content-type'), 'image/jpeg');
assert.equal((await v.arrayBuffer()).byteLength, jpg.length);
const vieja = r.f;
await api('/social/banner/foto', { metodo: 'PUT', pase: ana, bytes: jpg });
assert.equal((await pedir(`/social/banner/${A}/foto/${vieja}`)).status, 404, 'la dirección vieja ya no vale');
assert.equal((await api(`/social/perfil/${A}`)).perfil.banner.v, undefined, 'foto nueva: sin el video viejo');
await api('/social/banner', { metodo: 'DELETE', pase: ana });
assert.equal((await api(`/social/perfil/${A}`)).perfil.banner, null);

// Buzón: solo entre amigos
const cancion = { i: 'db6:x1', ti: 'Despechá', ar: 'Rosalía', c: 'https://img.test/a.jpg' };
assert.equal((await api('/social/buzon', { metodo: 'POST', pase: ana, cuerpo: { alias: B, cancion } })).estado, 404, 'aún no son amigos');
await api('/social/amigos', { metodo: 'POST', pase: ana, cuerpo: { alias: B } });
await api(`/social/amigos/${A}/aceptar`, { metodo: 'POST', pase: beto });
assert.equal((await api('/social/buzon', { metodo: 'POST', pase: ana, cuerpo: { alias: B, cancion: { i: 'x x', ti: '' } } })).error, 'cancion_invalida');
const { id } = await api('/social/buzon', { metodo: 'POST', pase: ana, cuerpo: { alias: B, cancion, nota: 'Escúchala ya' } });
assert.equal((await api('/social/amigos', { pase: beto })).buzon, 1);
r = await api('/social/buzon', { pase: beto });
assert.equal(r.recibidas[0].nota, 'Escúchala ya');
assert.equal(r.recibidas[0].alias, A);
assert.equal((await api('/social/amigos', { pase: beto })).buzon, 0, 'al abrirlo quedan vistas');
assert.equal((await api(`/social/buzon/${id}`, { metodo: 'PUT', pase: ana, cuerpo: { reaccion: '🔥' } })).estado, 404, 'no reacciona quien la mandó');
assert.equal((await api(`/social/buzon/${id}`, { metodo: 'PUT', pase: beto, cuerpo: { reaccion: 'x' } })).error, 'reaccion_invalida');
await api(`/social/buzon/${id}`, { metodo: 'PUT', pase: beto, cuerpo: { reaccion: '🔥' } });
assert.equal((await api('/social/buzon', { pase: ana })).enviadas[0].reaccion, '🔥');
assert.equal((await api(`/social/buzon/${id}`, { metodo: 'DELETE', pase: caro })).estado, 404, 'nadie más la toca');
await api(`/social/buzon/${id}`, { metodo: 'DELETE', pase: beto });
assert.equal((await api('/social/buzon', { pase: ana })).enviadas.length, 0);

// «Escuchar con»: el segundo por el que va
await api('/social/escuchando', { metodo: 'PUT', pase: ana, cuerpo: { ...cancion, s: true, p: 42.7 } });
assert.equal((await api('/social/amigos', { pase: beto })).amigos[0].escuchando.p, 42);
assert.equal((await api('/yo', { metodo: 'PATCH', pase: ana, cuerpo: { avatar: 'foto:17' } })).estado, 200);
console.log('OK · banner, estado, buzón y escuchar con');
