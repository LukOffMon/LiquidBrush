// Liquid Bullet · Worker de cuentas (liquid-cuentas)
// Solo Cloudflare: D1 (cuentas, sesiones, códigos), R2 privado (datos de música), Turnstile, Rate Limiting y Cron.
// Plan completo: docs/Liquid-Bullet-Cuentas-Plan.pdf
import {
  aB64url, deB64url, bytesAleatorios, sha256, iguales, hashClave, codigoSeisDigitos, hashCodigo,
  firmarPase, leerPase, VERSION_CLAVE
} from './cripto.js';
import {
  enviarCorreo, correoCodigo, correoYaRegistrado, correoBienvenida, correoClaveCambiada, correoPeticionAdmin, correoPeticionRecibida
} from './correo.js';
// v98: Liquid Connect y Jam
export { Sala } from './sala.js';
// v98: passkeys
import { nuevoReto, verificarAlta, verificarEntrada } from './passkeys.js';

const VERSION = '1.12.0';
const MIN = 60;
const HORA = 3600;
const DIA = 86400;
const PASE_SEG = 15 * MIN;          // pase de acceso
const SESION_SEG = 60 * DIA;        // token de renovación
const GRACIA_SEG = MIN;             // tras renovar, lo que se espera antes de dar el token anterior por jubilado
const CODIGO_SEG = 10 * MIN;        // validez de un código
const INTENTOS_CODIGO = 10;        // intentos por correo y motivo en la ventana de 1 hora (pedir otro código no los repone)
const ENVIOS_HORA = 5;              // códigos por correo y hora
const CORREOS_DIA = 400;            // tope propio (Gmail permite ~500)
const FALLOS_ENTRAR = 5;            // fallos antes de esperar
const DATOS_MAX = 2 * 1024 * 1024;  // 2 MB por archivo en R2
const PETICIONES_CORREO_DIA = 5;    // peticiones de canciones por correo y día
const PETICIONES_DIA = 120;         // y en total al día (el resto del cupo de Gmail es para los códigos)

const ahora = () => Math.floor(Date.now() / 1000);
const hoy = () => new Date().toISOString().slice(0, 10);

/* ---------- Respuestas ---------- */
function origenPermitido(env, origen) {
  if (!origen) return null;
  const lista = String(env.ORIGENES || '').split(',').map((o) => o.trim()).filter(Boolean);
  if (lista.includes(origen)) return origen;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origen)) return origen;
  return null;
}

function cabeceras(env, request, extra = {}) {
  const h = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...extra
  };
  const origen = origenPermitido(env, request.headers.get('Origin'));
  if (origen) {
    h['Access-Control-Allow-Origin'] = origen;
    h['Access-Control-Allow-Credentials'] = 'false';
    h.Vary = 'Origin';
    h['Access-Control-Expose-Headers'] = 'ETag';
  }
  return h;
}

const json = (env, request, datos, estado = 200, extra = {}) =>
  new Response(JSON.stringify(datos), { status: estado, headers: cabeceras(env, request, extra) });
const fallo = (env, request, error, estado = 400, extra = {}) => json(env, request, { ok: false, error, ...extra }, estado);

class ErrorApi extends Error {
  constructor(error, estado = 400, extra = {}) {
    super(error);
    this.error = error;
    this.estado = estado;
    this.extra = extra;
  }
}

/* ---------- Entradas ---------- */
async function cuerpo(request) {
  try {
    const datos = await request.json();
    return datos && typeof datos === 'object' ? datos : {};
  } catch {
    throw new ErrorApi('formato', 400);
  }
}

function correoValido(texto) {
  const correo = String(texto || '').trim().toLowerCase();
  if (correo.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) throw new ErrorApi('correo_invalido');
  return correo;
}

function claveValida(texto) {
  let bytes;
  try { bytes = deB64url(texto); } catch { bytes = null; }
  if (!bytes || bytes.length !== 32) throw new ErrorApi('clave_invalida');
  return bytes;
}

const nombreLimpio = (texto) => String(texto || '').replace(/\p{Cc}/gu, '').trim().slice(0, 40) || null;
const avatarLimpio = (texto) => {
  const a = String(texto || '').trim();
  // Avatares: una de las fotos de perfil (avatars/) o la inicial con color. Nada más.
  return /^(inicial:#[0-9a-f]{6}|foto:(0[1-9]|[1-3]\d))$/i.test(a) ? a : null;
};

function nombreDispositivo(request, propio) {
  if (propio) return String(propio).replace(/\p{Cc}/gu, '').slice(0, 60);
  const ua = request.headers.get('User-Agent') || '';
  const so = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Dispositivo';
  const nav = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox'
    : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  return `${so} · ${nav}`;
}

/* ---------- Frenos ---------- */
async function frenoIp(env, request, ruta) {
  if (!env.LIMITE) return;
  const ip = request.headers.get('CF-Connecting-IP') || 'sin-ip';
  const { success } = await env.LIMITE.limit({ key: `${ruta}:${ip}` });
  if (!success) throw new ErrorApi('demasiados_intentos', 429, { esperar: 60 });
}

// Modo de prueba: solo con la clave de administrador (secreto ADMIN). Salta Turnstile y devuelve el
// código en la respuesta en vez de enviarlo (para probar todo el recorrido sin llenar ningún buzón).
async function esPrueba(env, request) {
  const clave = request.headers.get('X-Admin');
  return Boolean(clave && env.ADMIN && iguales(await sha256(clave), await sha256(env.ADMIN)));
}

async function turnstile(env, request, token) {
  if (await esPrueba(env, request)) return;
  if (!env.TURNSTILE_SECRETO) throw new ErrorApi('robot', 503);
  if (!token) throw new ErrorApi('robot');
  const datos = new FormData();
  datos.append('secret', env.TURNSTILE_SECRETO);
  datos.append('response', String(token));
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) datos.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: datos });
  const resultado = await r.json().catch(() => ({}));
  if (!resultado.success) throw new ErrorApi('robot');
}

async function sumarContador(env, clave, duracion) {
  const fila = await env.DB.prepare(
    'INSERT INTO contadores (clave, valor, caduca) VALUES (?1, 1, ?2) ' +
    'ON CONFLICT(clave) DO UPDATE SET valor = CASE WHEN caduca < ?3 THEN 1 ELSE valor + 1 END, ' +
    'caduca = CASE WHEN caduca < ?3 THEN ?2 ELSE caduca END RETURNING valor'
  ).bind(clave, ahora() + duracion, ahora()).first();
  return fila?.valor ?? 1;
}

async function leerContador(env, clave) {
  const fila = await env.DB.prepare('SELECT valor, caduca FROM contadores WHERE clave = ?1').bind(clave).first();
  return fila && fila.caduca >= ahora() ? fila : null;
}

/* ---------- Códigos por correo ---------- */
// Crea o renueva el código de (correo, motivo) respetando los topes. Devuelve el código en claro (solo para enviarlo).
async function prepararCodigo(env, correo, motivo, datos = null) {
  const t = ahora();
  const fila = await env.DB.prepare('SELECT enviado, envios, ventana, datos FROM codigos WHERE correo = ?1 AND motivo = ?2')
    .bind(correo, motivo).first();
  if (fila && t - fila.enviado < MIN) throw new ErrorApi('espera_reenvio', 429, { esperar: MIN - (t - fila.enviado) });
  const nuevaVentana = !fila || t - fila.ventana >= HORA;
  const envios = nuevaVentana ? 1 : fila.envios + 1;
  if (envios > ENVIOS_HORA) throw new ErrorApi('demasiados_envios', 429, { esperar: HORA - (t - fila.ventana) });
  const enviadosHoy = await leerContador(env, `correos:${hoy()}`);
  if (enviadosHoy && enviadosHoy.valor >= CORREOS_DIA) throw new ErrorApi('envio_no_disponible', 503);

  const codigo = codigoSeisDigitos();
  const hash = await hashCodigo(env.PIMIENTA, codigo, correo, motivo);
  await env.DB.prepare(
    'INSERT INTO codigos (correo, motivo, codigo_hash, datos, intentos, enviado, envios, ventana, caduca) ' +
    'VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6, ?7, ?8) ON CONFLICT(correo, motivo) DO UPDATE SET ' +
    'codigo_hash = excluded.codigo_hash, datos = COALESCE(excluded.datos, codigos.datos), ' +
    // Los intentos fallidos solo vuelven a 0 al empezar una ventana nueva: antes cada reenvío daba 5 más (25 por hora)
    'intentos = CASE WHEN excluded.ventana <> codigos.ventana THEN 0 ELSE codigos.intentos END, ' +
    'enviado = excluded.enviado, envios = excluded.envios, ventana = excluded.ventana, caduca = excluded.caduca'
  ).bind(correo, motivo, hash, datos ?? fila?.datos ?? null, t, envios, nuevaVentana ? t : fila.ventana, t + CODIGO_SEG).run();
  return codigo;
}

// Comprueba un código; si es correcto lo consume y devuelve la fila
async function comprobarCodigo(env, correo, motivo, codigo) {
  if (!/^\d{6}$/.test(String(codigo || ''))) throw new ErrorApi('codigo_incorrecto', 400, { quedan: null });
  const fila = await env.DB.prepare('SELECT codigo_hash, datos, intentos, caduca, ventana FROM codigos WHERE correo = ?1 AND motivo = ?2')
    .bind(correo, motivo).first();
  if (!fila || fila.caduca < ahora()) throw new ErrorApi('codigo_caducado');
  // Agotados los intentos de la hora, ni un código nuevo los repone: se espera a que acabe la ventana
  if (fila.intentos >= INTENTOS_CODIGO) throw new ErrorApi('demasiados_intentos', 429, { esperar: Math.max(MIN, fila.ventana + HORA - ahora()) });
  const esperado = new Uint8Array(fila.codigo_hash);
  if (!iguales(esperado, await hashCodigo(env.PIMIENTA, codigo, correo, motivo))) {
    await env.DB.prepare('UPDATE codigos SET intentos = intentos + 1 WHERE correo = ?1 AND motivo = ?2').bind(correo, motivo).run();
    throw new ErrorApi('codigo_incorrecto', 400, { quedan: INTENTOS_CODIGO - fila.intentos - 1 });
  }
  return fila;
}

function enviarEnSegundoPlano(env, ctx, para, contenido) {
  if (ctx.prueba) return;
  ctx.waitUntil((async () => {
    try {
      await enviarCorreo(env, para, contenido);
      await sumarContador(env, `correos:${hoy()}`, 2 * DIA);
    } catch (error) {
      console.error('[correo]', para.replace(/^(.).*@/, '$1•••@'), error.message);
    }
  })());
}

/* ---------- Sesiones ---------- */
async function crearSesion(env, request, usuarioId, dispositivo, familia = null) {
  const t = ahora();
  const sesionId = bytesAleatorios(16);
  const renovacion = aB64url(bytesAleatorios(32));
  const sentencia = env.DB.prepare(
    'INSERT INTO sesiones (id, usuario, familia, token_hash, dispositivo, creada, vista, caduca) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?7)'
  ).bind(sesionId, usuarioId, familia || sesionId, await sha256(renovacion), nombreDispositivo(request, dispositivo), t, t + SESION_SEG);
  const pase = await firmarPase(env.FIRMA, { u: aB64url(usuarioId), s: aB64url(sesionId), e: t + PASE_SEG });
  return { sentencia, sesion: { pase, renovacion, caducaPase: t + PASE_SEG, caducaSesion: t + SESION_SEG } };
}

async function autenticar(env, request) {
  const pase = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const datos = await leerPase(env.FIRMA, pase);
  if (!datos) throw new ErrorApi('sesion_caducada', 401);
  const usuario = deB64url(datos.u);
  const sesion = deB64url(datos.s);
  // El pase firmado dura 15 min: sin esta consulta, «Cerrar sesión» o cerrar un dispositivo robado
  // dejaban leer y escribir los datos hasta que caducaba
  const t = ahora();
  const viva = await env.DB.prepare('SELECT vista, usada FROM sesiones WHERE id = ?1 AND usuario = ?2 AND revocada IS NULL AND caduca > ?3')
    .bind(sesion, usuario, t).first();
  if (!viva) throw new ErrorApi('sesion_caducada', 401);
  // El pase de la última renovación ya se usa: el dispositivo recibió y guardó el token nuevo (ver renovar)
  if (!viva.usada && datos.e >= viva.vista + PASE_SEG && t - viva.vista >= GRACIA_SEG) {
    await env.DB.prepare('UPDATE sesiones SET usada = 1 WHERE id = ?1 AND vista = ?2').bind(sesion, viva.vista).run();
  }
  return { usuario, sesion };
}

const actividad = (env, usuario, tipo, dispositivo = null) =>
  env.DB.prepare('INSERT INTO actividad (usuario, fecha, tipo, dispositivo) VALUES (?1, ?2, ?3, ?4)').bind(usuario, ahora(), tipo, dispositivo);

function perfil(fila) {
  return { correo: fila.correo, nombre: fila.nombre, avatar: fila.avatar, creado: fila.creado, borrarEl: fila.borrar_el || null };
}

/* ---------- Rutas ---------- */
async function alta(env, request, ctx) {
  await frenoIp(env, request, 'alta');
  const b = await cuerpo(request);
  const correo = correoValido(b.correo);
  const clave = claveValida(b.clave);
  await turnstile(env, request, b.turnstile);
  // El hash se calcula siempre (exista o no la cuenta): misma respuesta y mismo tiempo
  const sal = bytesAleatorios(16);
  const hash = await hashClave(env.PIMIENTA, clave, sal);
  const existe = await env.DB.prepare('SELECT 1 FROM usuarios WHERE correo = ?1').bind(correo).first();
  if (existe) {
    const avisos = await sumarContador(env, `aviso:${correo}`, HORA);
    if (avisos === 1) enviarEnSegundoPlano(env, ctx, correo, correoYaRegistrado());
    return json(env, request, { ok: true, enviado: true, caduca: CODIGO_SEG });
  }
  const datos = JSON.stringify({ h: aB64url(hash), s: aB64url(sal), n: nombreLimpio(b.nombre), a: avatarLimpio(b.avatar) });
  const codigo = await prepararCodigo(env, correo, 'alta', datos);
  enviarEnSegundoPlano(env, ctx, correo, correoCodigo('alta', codigo));
  return json(env, request, { ok: true, enviado: true, caduca: CODIGO_SEG, ...(ctx.prueba ? { codigoPrueba: codigo } : {}) });
}

async function altaConfirmar(env, request, ctx) {
  await frenoIp(env, request, 'confirmar');
  const b = await cuerpo(request);
  const correo = correoValido(b.correo);
  const fila = await comprobarCodigo(env, correo, 'alta', b.codigo);
  const pendiente = JSON.parse(fila.datos || '{}');
  if (!pendiente.h || !pendiente.s) throw new ErrorApi('codigo_caducado');
  if (await env.DB.prepare('SELECT 1 FROM usuarios WHERE correo = ?1').bind(correo).first()) throw new ErrorApi('ya_registrado', 409);
  const t = ahora();
  const id = bytesAleatorios(16);
  const dispositivo = nombreDispositivo(request, b.dispositivo);
  const { sentencia, sesion } = await crearSesion(env, request, id, b.dispositivo);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO usuarios (id, correo, confirmado, clave_hash, clave_sal, clave_ver, nombre, avatar, creado, actualizado) ' +
      'VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?3, ?3)')
      .bind(id, correo, t, deB64url(pendiente.h), deB64url(pendiente.s), VERSION_CLAVE, pendiente.n || null, pendiente.a || null),
    sentencia,
    actividad(env, id, 'alta', dispositivo),
    env.DB.prepare('DELETE FROM codigos WHERE correo = ?1 AND motivo = ?2').bind(correo, 'alta')
  ]);
  enviarEnSegundoPlano(env, ctx, correo, correoBienvenida(pendiente.n));
  return json(env, request, { ok: true, sesion, perfil: { correo, nombre: pendiente.n || null, avatar: pendiente.a || null, creado: t } });
}

const MOTIVOS_REENVIO = ['alta', 'recuperar'];

async function reenviar(env, request, ctx) {
  await frenoIp(env, request, 'reenviar');
  const b = await cuerpo(request);
  const correo = correoValido(b.correo);
  const motivo = MOTIVOS_REENVIO.includes(b.motivo) ? b.motivo : 'alta';
  const fila = await env.DB.prepare('SELECT datos FROM codigos WHERE correo = ?1 AND motivo = ?2').bind(correo, motivo).first();
  // Sin código previo no se envía nada, pero la respuesta es la misma
  if (!fila) return json(env, request, { ok: true, enviado: true, caduca: CODIGO_SEG });
  const codigo = await prepararCodigo(env, correo, motivo);
  enviarEnSegundoPlano(env, ctx, correo, correoCodigo(motivo, codigo));
  return json(env, request, { ok: true, enviado: true, caduca: CODIGO_SEG, ...(ctx.prueba ? { codigoPrueba: codigo } : {}) });
}

const SAL_FALSA = new Uint8Array(16);

async function entrar(env, request) {
  await frenoIp(env, request, 'entrar');
  const b = await cuerpo(request);
  const correo = correoValido(b.correo);
  const clave = claveValida(b.clave);
  await turnstile(env, request, b.turnstile);
  const fallos = await leerContador(env, `fallos:${correo}`);
  if (fallos && fallos.valor >= FALLOS_ENTRAR) throw new ErrorApi('demasiados_intentos', 429, { esperar: fallos.caduca - ahora() });
  const u = await env.DB.prepare('SELECT id, correo, clave_hash, clave_sal, nombre, avatar, creado, borrar_el FROM usuarios WHERE correo = ?1')
    .bind(correo).first();
  const hash = await hashClave(env.PIMIENTA, clave, u ? new Uint8Array(u.clave_sal) : SAL_FALSA);
  if (!u || !iguales(hash, new Uint8Array(u.clave_hash))) {
    await sumarContador(env, `fallos:${correo}`, 15 * MIN);
    throw new ErrorApi('credenciales', 401);
  }
  const id = new Uint8Array(u.id);
  const dispositivo = nombreDispositivo(request, b.dispositivo);
  const { sentencia, sesion } = await crearSesion(env, request, id, b.dispositivo);
  const lote = [sentencia, actividad(env, id, 'entrada', dispositivo)];
  if (fallos) lote.push(env.DB.prepare('DELETE FROM contadores WHERE clave = ?1').bind(`fallos:${correo}`));
  // Entrar cancela un borrado programado
  if (u.borrar_el) lote.push(env.DB.prepare('UPDATE usuarios SET borrar_el = NULL WHERE id = ?1').bind(id));
  await env.DB.batch(lote);
  return json(env, request, { ok: true, sesion, perfil: perfil({ ...u, borrar_el: null }), borradoCancelado: Boolean(u.borrar_el) });
}

async function renovar(env, request) {
  await frenoIp(env, request, 'renovar');
  const b = await cuerpo(request);
  if (!b.renovacion) throw new ErrorApi('sesion_caducada', 401);
  const hashViejo = await sha256(String(b.renovacion));
  const t = ahora();
  let s = await env.DB.prepare('SELECT id, usuario, token_hash, caduca, revocada FROM sesiones WHERE token_hash = ?1').bind(hashViejo).first();
  if (!s) {
    // ¿Un token ya rotado? Si fue hace segundos es otra pestaña. Si el nuevo no se llegó a usar, su respuesta se
    // perdió por el camino (teléfono dormido, app cerrada): se da otro. Si se usó, posible robo → se cierra la familia
    const previa = await env.DB.prepare('SELECT id, usuario, familia, token_hash, vista, usada, caduca, revocada FROM sesiones WHERE token_previo = ?1')
      .bind(hashViejo).first();
    if (!previa) throw new ErrorApi('sesion_caducada', 401);
    if (!previa.revocada && t - previa.vista < 30) throw new ErrorApi('renovado_en_otra_pestana', 409);
    if (previa.usada) {
      await env.DB.prepare('UPDATE sesiones SET revocada = ?1 WHERE familia = ?2 AND revocada IS NULL').bind(t, previa.familia).run();
      throw new ErrorApi('sesion_caducada', 401);
    }
    s = previa;
  }
  if (s.revocada || s.caduca < t) throw new ErrorApi('sesion_caducada', 401);
  const renovacion = aB64url(bytesAleatorios(32));
  // Solo si nadie renovó entre la lectura y esto: dos a la vez dejaban a una con un token que ya no valía
  const cambio = await env.DB.prepare('UPDATE sesiones SET token_previo = ?1, token_hash = ?2, vista = ?3, caduca = ?4, usada = NULL WHERE id = ?5 AND token_hash = ?6')
    .bind(hashViejo, await sha256(renovacion), t, t + SESION_SEG, s.id, s.token_hash).run();
  if (!cambio.meta.changes) throw new ErrorApi('renovado_en_otra_pestana', 409);
  const pase = await firmarPase(env.FIRMA, { u: aB64url(new Uint8Array(s.usuario)), s: aB64url(new Uint8Array(s.id)), e: t + PASE_SEG });
  return json(env, request, { ok: true, sesion: { pase, renovacion, caducaPase: t + PASE_SEG, caducaSesion: t + SESION_SEG } });
}

async function salir(env, request, todo = false) {
  const { usuario, sesion } = await autenticar(env, request);
  const t = ahora();
  if (todo) {
    await env.DB.prepare('UPDATE sesiones SET revocada = ?1 WHERE usuario = ?2 AND id <> ?3 AND revocada IS NULL').bind(t, usuario, sesion).run();
  } else {
    await env.DB.prepare('UPDATE sesiones SET revocada = ?1 WHERE id = ?2 AND usuario = ?3').bind(t, sesion, usuario).run();
  }
  return json(env, request, { ok: true });
}

async function recuperar(env, request, ctx) {
  await frenoIp(env, request, 'recuperar');
  const b = await cuerpo(request);
  const correo = correoValido(b.correo);
  await turnstile(env, request, b.turnstile);
  const existe = await env.DB.prepare('SELECT 1 FROM usuarios WHERE correo = ?1').bind(correo).first();
  let codigo = null;
  if (existe) {
    codigo = await prepararCodigo(env, correo, 'recuperar');
    enviarEnSegundoPlano(env, ctx, correo, correoCodigo('recuperar', codigo));
  }
  return json(env, request, { ok: true, enviado: true, caduca: CODIGO_SEG, ...(ctx.prueba && codigo ? { codigoPrueba: codigo } : {}) });
}

async function recuperarNueva(env, request, ctx) {
  await frenoIp(env, request, 'recuperar-nueva');
  const b = await cuerpo(request);
  const correo = correoValido(b.correo);
  const clave = claveValida(b.clave);
  await comprobarCodigo(env, correo, 'recuperar', b.codigo);
  const u = await env.DB.prepare('SELECT id, correo, clave_hash, clave_sal, nombre, avatar, creado FROM usuarios WHERE correo = ?1').bind(correo).first();
  if (!u) throw new ErrorApi('codigo_caducado');
  const id = new Uint8Array(u.id);
  if (iguales(await hashClave(env.PIMIENTA, clave, new Uint8Array(u.clave_sal)), new Uint8Array(u.clave_hash))) throw new ErrorApi('clave_repetida');
  const sal = bytesAleatorios(16);
  const hash = await hashClave(env.PIMIENTA, clave, sal);
  const t = ahora();
  const dispositivo = nombreDispositivo(request, b.dispositivo);
  const { sentencia, sesion } = await crearSesion(env, request, id, b.dispositivo);
  await env.DB.batch([
    env.DB.prepare('UPDATE usuarios SET clave_hash = ?1, clave_sal = ?2, clave_ver = ?3, actualizado = ?4 WHERE id = ?5').bind(hash, sal, VERSION_CLAVE, t, id),
    env.DB.prepare('UPDATE sesiones SET revocada = ?1 WHERE usuario = ?2 AND revocada IS NULL').bind(t, id),
    sentencia,
    actividad(env, id, 'clave', dispositivo),
    env.DB.prepare('DELETE FROM codigos WHERE correo = ?1 AND motivo = ?2').bind(correo, 'recuperar'),
    env.DB.prepare('DELETE FROM contadores WHERE clave = ?1').bind(`fallos:${correo}`)
  ]);
  enviarEnSegundoPlano(env, ctx, correo, correoClaveCambiada());
  return json(env, request, { ok: true, sesion, perfil: perfil(u) });
}

async function yo(env, request) {
  const { usuario } = await autenticar(env, request);
  if (request.method === 'PATCH') {
    const b = await cuerpo(request);
    const cambios = {};
    if ('nombre' in b) cambios.nombre = nombreLimpio(b.nombre);
    if ('avatar' in b) cambios.avatar = avatarLimpio(b.avatar);
    if (Object.keys(cambios).length) {
      await env.DB.prepare('UPDATE usuarios SET nombre = COALESCE(?1, nombre), avatar = COALESCE(?2, avatar), actualizado = ?3 WHERE id = ?4')
        .bind(cambios.nombre ?? null, cambios.avatar ?? null, ahora(), usuario).run();
    }
  }
  const u = await env.DB.prepare('SELECT correo, nombre, avatar, creado, borrar_el FROM usuarios WHERE id = ?1').bind(usuario).first();
  if (!u) throw new ErrorApi('sesion_caducada', 401);
  return json(env, request, { ok: true, perfil: perfil(u) });
}

// Borrado en 7 días: pide la contraseña otra vez y cierra todas las sesiones. Volver a entrar lo cancela
async function borrarCuenta(env, request) {
  const { usuario } = await autenticar(env, request);
  await frenoIp(env, request, 'borrar');
  const clave = claveValida((await cuerpo(request)).clave);
  const u = await env.DB.prepare('SELECT correo, clave_hash, clave_sal FROM usuarios WHERE id = ?1').bind(usuario).first();
  if (!u) throw new ErrorApi('sesion_caducada', 401);
  const fallos = await leerContador(env, `fallos:${u.correo}`);
  if (fallos && fallos.valor >= FALLOS_ENTRAR) throw new ErrorApi('demasiados_intentos', 429, { esperar: fallos.caduca - ahora() });
  if (!iguales(await hashClave(env.PIMIENTA, clave, new Uint8Array(u.clave_sal)), new Uint8Array(u.clave_hash))) {
    await sumarContador(env, `fallos:${u.correo}`, 15 * MIN);
    // 403 y no 401: la sesión vale, lo que falla es la contraseña
    throw new ErrorApi('credenciales', 403);
  }
  const t = ahora();
  await env.DB.batch([
    env.DB.prepare('UPDATE usuarios SET borrar_el = ?1 WHERE id = ?2').bind(t + 7 * DIA, usuario),
    env.DB.prepare('UPDATE sesiones SET revocada = ?1 WHERE usuario = ?2 AND revocada IS NULL').bind(t, usuario)
  ]);
  return json(env, request, { ok: true, borrarEl: t + 7 * DIA });
}

async function dispositivos(env, request) {
  const { usuario, sesion } = await autenticar(env, request);
  const { results } = await env.DB.prepare(
    'SELECT id, dispositivo, creada, vista FROM sesiones WHERE usuario = ?1 AND revocada IS NULL AND caduca > ?2 ORDER BY vista DESC LIMIT 20'
  ).bind(usuario, ahora()).all();
  const actual = aB64url(sesion);
  return json(env, request, {
    ok: true,
    dispositivos: results.map((s) => ({ id: aB64url(new Uint8Array(s.id)), nombre: s.dispositivo, creada: s.creada, vista: s.vista, actual: aB64url(new Uint8Array(s.id)) === actual }))
  });
}

async function cerrarDispositivo(env, request, idTexto) {
  const { usuario } = await autenticar(env, request);
  let id;
  try { id = deB64url(idTexto); } catch { throw new ErrorApi('no_encontrado', 404); }
  await env.DB.prepare('UPDATE sesiones SET revocada = ?1 WHERE id = ?2 AND usuario = ?3').bind(ahora(), id, usuario).run();
  return json(env, request, { ok: true });
}

// Datos de música en R2: cuentas/<usuario>/<archivo>, siempre derivado del pase (nunca de la petición)
// Lee el cuerpo por partes y corta en cuanto pasa del límite (sin Content-Length, arrayBuffer() lo leía entero)
async function leerHasta(request, limite) {
  if (!request.body) return new ArrayBuffer(0);
  const lector = request.body.getReader();
  const partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) {
      await lector.cancel().catch(() => {});
      throw new ErrorApi('demasiado_grande', 413);
    }
    partes.push(value);
  }
  const todo = new Uint8Array(total);
  let pos = 0;
  for (const parte of partes) { todo.set(parte, pos); pos += parte.byteLength; }
  return todo.buffer;
}

async function datos(env, request, archivo) {
  const { usuario } = await autenticar(env, request);
  if (!/^(datos|escucha-\d{4})$/.test(archivo)) throw new ErrorApi('no_encontrado', 404);
  const clave = `cuentas/${aB64url(usuario)}/${archivo}.json.gz`;
  if (request.method === 'GET') {
    const obj = await env.DATOS.get(clave);
    if (!obj) return json(env, request, { ok: true, vacio: true }, 200);
    return new Response(obj.body, { headers: cabeceras(env, request, { 'Content-Type': 'application/gzip', ETag: obj.httpEtag }) });
  }
  if (request.method !== 'PUT') throw new ErrorApi('metodo', 405);
  const tam = Number(request.headers.get('Content-Length') || 0);
  if (tam > DATOS_MAX) throw new ErrorApi('demasiado_grande', 413);
  const cuerpoBytes = await leerHasta(request, DATOS_MAX);
  const b = new Uint8Array(cuerpoBytes);
  if (b[0] !== 0x1f || b[1] !== 0x8b) throw new ErrorApi('formato', 415);
  const siCoincide = request.headers.get('If-Match');
  // R2 compara el ETag sin comillas ni prefijo débil
  const limpiarEtag = (e) => e.replace(/^W\//, '').replace(/"/g, '').trim();
  const condicion = siCoincide ? { etagMatches: limpiarEtag(siCoincide) }
    : (request.headers.get('If-None-Match') === '*' ? { etagDoesNotMatch: '*' } : undefined);
  const obj = await env.DATOS.put(clave, cuerpoBytes, { onlyIf: condicion, httpMetadata: { contentType: 'application/gzip' } });
  if (!obj) throw new ErrorApi('cambio_en_otro_dispositivo', 412);
  return json(env, request, { ok: true }, 200, { ETag: obj.httpEtag });
}

// Prueba de envío (solo el administrador, con la cabecera X-Admin)
/* ---------- Peticiones de canciones ---------- */
// «¿No encontraste lo que buscabas?»: el bot (el Gmail de Liquid) le reenvía la petición a Lukamon con
// «Responder a» = correo de quien pide, y él contesta desde su correo oficial. Si la persona tiene sesión,
// su correo ya está verificado: se salta Turnstile y además recibe un acuse con su número de ticket.
const textoLimpio = (t, max) => String(t || '').replace(/\p{Cc}/gu, (c) => (c === '\n' ? c : '')).replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

/* ---------- v110: buscar en YouTube por nombre (YouTube Data API v3, clave en el secreto YT_CLAVE) ----------
   La app no lleva la clave: pregunta aquí. Cada búsqueda nueva gasta 101 unidades del cupo diario de Google
   (10.000 gratis), así que lo ya buscado sale de la caché del borde durante 7 días y no gasta nada.
   Sin clave o sin cupo responde 503 y la app busca en MusicBrainz. */
const YT_API = 'https://www.googleapis.com/youtube/v3';
const ytSegundos = (iso) => {
  const m = String(iso || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? ((+m[1] || 0) * 86400) + ((+m[2] || 0) * 3600) + ((+m[3] || 0) * 60) + (+m[4] || 0) : 0;
};
async function ytBuscar(env, request, url, ctx) {
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (q.length < 2) throw new ErrorApi('falta_busqueda', 400);
  if (!env.YT_CLAVE) throw new ErrorApi('sin_clave', 503);
  const clave = new Request(`https://cache.liquid/yt/v1?q=${encodeURIComponent(q.toLowerCase())}`);
  const cache = caches.default;
  const guardada = await cache.match(clave);
  if (guardada) return json(env, request, await guardada.json());
  await frenoIp(env, request, '/yt/buscar');
  const pedir = async (ruta) => {
    const r = await fetch(`${YT_API}/${ruta}&key=${env.YT_CLAVE}`);
    // 403 = cupo del día agotado (o clave mal): la app tira de MusicBrainz
    if (r.status === 403 || r.status === 429) throw new ErrorApi('sin_cupo', 503);
    if (!r.ok) throw new ErrorApi('youtube_no_responde', 502);
    return r.json();
  };
  const busca = await pedir(`search?part=id&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=15&q=${encodeURIComponent(q)}`);
  const ids = (busca.items || []).map((i) => i.id?.videoId).filter((id) => /^[\w-]{11}$/.test(id || ''));
  let canciones = [];
  if (ids.length) {
    const v = await pedir(`videos?part=snippet,contentDetails&id=${ids.join(',')}`);
    const porId = new Map((v.items || []).map((i) => [i.id, i]));
    canciones = ids.map((id) => porId.get(id)).filter(Boolean).map((i) => ({
      id: i.id,
      title: i.snippet?.title || '',
      channel: i.snippet?.channelTitle || '',
      seconds: ytSegundos(i.contentDetails?.duration)
    })).filter((c) => c.title && c.seconds !== 0);
  }
  const datos = { canciones };
  ctx.waitUntil(cache.put(clave, new Response(JSON.stringify(datos), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=604800' }
  })));
  return json(env, request, datos);
}

async function peticion(env, request, ctx) {
  await frenoIp(env, request, 'peticion');
  const b = await cuerpo(request);
  let correo = null;
  let verificado = false;
  if (request.headers.get('Authorization')) {
    try {
      const { usuario } = await autenticar(env, request);
      const u = await env.DB.prepare('SELECT correo FROM usuarios WHERE id = ?1').bind(usuario).first();
      if (u) { correo = u.correo; verificado = true; }
    } catch { /* pase caducado: sigue como petición sin cuenta */ }
  }
  if (!verificado) {
    correo = correoValido(b.correo);
    await turnstile(env, request, b.turnstile);
  }
  const p = {
    correo, verificado,
    cancion: textoLimpio(b.cancion, 120),
    artista: textoLimpio(b.artista, 120),
    busqueda: textoLimpio(b.busqueda, 120),
    mensaje: textoLimpio(b.mensaje, 1000),
    dispositivo: nombreDispositivo(request, null)
  };
  if (!p.cancion && !p.artista && !p.busqueda) throw new ErrorApi('falta_cancion');
  if (await sumarContador(env, `peticiones:${correo}:${hoy()}`, 2 * DIA) > PETICIONES_CORREO_DIA) throw new ErrorApi('demasiadas_peticiones', 429, { esperar: DIA });
  if (await sumarContador(env, `peticiones:${hoy()}`, 2 * DIA) > PETICIONES_DIA) throw new ErrorApi('envio_no_disponible', 503);
  const enviadosHoy = await leerContador(env, `correos:${hoy()}`);
  if (enviadosHoy && enviadosHoy.valor >= CORREOS_DIA) throw new ErrorApi('envio_no_disponible', 503);
  // Ticket corto y fácil de dictar: LB- y 5 letras/cifras sin las que se confunden (0/O, 1/I)
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  p.ticket = 'LB-' + [...bytesAleatorios(5)].map((n) => abc[n % abc.length]).join('');
  const buzon = correoValido(env.BUZON_PETICIONES || 'officiallukamon@gmail.com');
  if (!ctx.prueba) {
    // El correo a Lukamon se envía antes de responder: si falla, la app ofrece mandarlo desde el correo de la persona
    try {
      await enviarCorreo(env, buzon, correoPeticionAdmin(p));
      await sumarContador(env, `correos:${hoy()}`, 2 * DIA);
    } catch (error) {
      console.error('[peticion]', error.message);
      throw new ErrorApi('envio_fallido', 502);
    }
    if (verificado) enviarEnSegundoPlano(env, ctx, correo, correoPeticionRecibida(p));
  }
  return json(env, request, { ok: true, ticket: p.ticket, acuse: verificado });
}

async function pruebaCorreo(env, request) {
  const clave = request.headers.get('X-Admin') || '';
  if (!env.ADMIN || !iguales(await sha256(clave), await sha256(env.ADMIN))) throw new ErrorApi('no_encontrado', 404);
  const b = await cuerpo(request);
  const para = correoValido(b.para || env.SMTP_USER);
  const inicio = Date.now();
  try {
    await enviarCorreo(env, para, correoCodigo('prueba', codigoSeisDigitos()));
    await sumarContador(env, `correos:${hoy()}`, 2 * DIA);
    return json(env, request, { ok: true, para, ms: Date.now() - inicio });
  } catch (error) {
    return fallo(env, request, 'envio_fallido', 502, { detalle: String(error.message).slice(0, 200) });
  }
}

/* ---------- v97: playlists colaborativas y Blends ----------
   Se entra con el enlace de invitación (el id). Solo los miembros leen o cambian una lista o un Blend.
   Las canciones se guardan por su id de Liquid; quien las añadió, por su nombre visible (nunca el correo). */
const COMPARTIDA_MAX_CANCIONES = 1000;
const COMPARTIDA_MAX_MIEMBROS = 50;
const COMPARTIDAS_POR_PERSONA = 100;
const BLEND_MAX_MIEMBROS = 10;
const BLENDS_POR_PERSONA = 20;
const GUSTO_MAX = 32 * 1024;

const idCancionValido = (id) => typeof id === 'string' && /^[\w:./~%-]{1,200}$/.test(id);
const idInvitacion = (texto) => {
  const id = String(texto || '');
  if (!/^[\w-]{16}$/.test(id)) throw new ErrorApi('no_encontrado', 404);
  return id;
};
const nuevoIdInvitacion = () => aB64url(bytesAleatorios(12));
const listaIds = (valor, max) => (Array.isArray(valor) ? [...new Set(valor.filter(idCancionValido))].slice(0, max) : []);

async function nombreVisible(env, usuario) {
  const u = await env.DB.prepare('SELECT nombre FROM usuarios WHERE id = ?1').bind(usuario).first();
  return u?.nombre || 'Alguien';
}

async function leerCompartida(env, id, usuario) {
  const lista = await env.DB.prepare('SELECT id, dueno, nombre, canciones, rev, actualizada FROM compartidas WHERE id = ?1').bind(id).first();
  if (!lista) throw new ErrorApi('no_encontrado', 404);
  const miembro = await env.DB.prepare('SELECT 1 FROM compartidas_miembros WHERE lista = ?1 AND usuario = ?2').bind(id, usuario).first();
  return { lista, miembro: Boolean(miembro) };
}

async function vistaCompartida(env, lista, usuario) {
  const { results } = await env.DB.prepare(
    // La dueña primero; luego por orden de llegada
    'SELECT u.nombre, m.usuario FROM compartidas_miembros m JOIN usuarios u ON u.id = m.usuario WHERE m.lista = ?1 ORDER BY m.usuario = ?2 DESC, m.unido'
  ).bind(lista.id, lista.dueno).all();
  return {
    id: lista.id,
    nombre: lista.nombre,
    rev: lista.rev,
    actualizada: lista.actualizada,
    soyDueno: iguales(new Uint8Array(lista.dueno), usuario),
    miembros: results.map((m) => m.nombre || 'Alguien'),
    canciones: JSON.parse(lista.canciones)
  };
}

async function compartidas(env, request) {
  const { usuario } = await autenticar(env, request);
  if (request.method === 'GET') {
    // Solo id, nombre y rev: la app pide el detalle de las que cambiaron
    const { results } = await env.DB.prepare(
      'SELECT c.id, c.nombre, c.rev FROM compartidas c JOIN compartidas_miembros m ON m.lista = c.id WHERE m.usuario = ?1 ORDER BY c.actualizada DESC LIMIT ?2'
    ).bind(usuario, COMPARTIDAS_POR_PERSONA).all();
    return json(env, request, { ok: true, listas: results });
  }
  // POST: convertir una playlist propia en colaborativa
  await frenoIp(env, request, 'compartidas');
  const b = await cuerpo(request);
  const nombre = nombreLimpio(b.nombre);
  if (!nombre) throw new ErrorApi('nombre_invalido');
  const cuantas = await env.DB.prepare('SELECT COUNT(*) AS n FROM compartidas_miembros WHERE usuario = ?1').bind(usuario).first();
  if ((cuantas?.n || 0) >= COMPARTIDAS_POR_PERSONA) throw new ErrorApi('demasiadas', 429);
  const t = ahora();
  const quien = await nombreVisible(env, usuario);
  const canciones = listaIds(b.canciones, COMPARTIDA_MAX_CANCIONES).map((i) => ({ i, p: quien, t }));
  const id = nuevoIdInvitacion();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO compartidas (id, dueno, nombre, canciones, rev, creada, actualizada) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)')
      .bind(id, usuario, nombre, JSON.stringify(canciones), t),
    env.DB.prepare('INSERT INTO compartidas_miembros (lista, usuario, unido) VALUES (?1, ?2, ?3)').bind(id, usuario, t)
  ]);
  const { lista } = await leerCompartida(env, id, usuario);
  return json(env, request, { ok: true, lista: await vistaCompartida(env, lista, usuario) }, 201);
}

async function compartida(env, request, id, accion) {
  const { usuario } = await autenticar(env, request);
  id = idInvitacion(id);
  const m = request.method;
  if (accion === 'unirse' && m === 'POST') {
    await frenoIp(env, request, 'unirse');
    const { lista, miembro } = await leerCompartida(env, id, usuario);
    if (!miembro) {
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM compartidas_miembros WHERE lista = ?1').bind(id).first();
      if ((n?.n || 0) >= COMPARTIDA_MAX_MIEMBROS) throw new ErrorApi('lista_llena', 409);
      await env.DB.prepare('INSERT OR IGNORE INTO compartidas_miembros (lista, usuario, unido) VALUES (?1, ?2, ?3)').bind(id, usuario, ahora()).run();
    }
    return json(env, request, { ok: true, lista: await vistaCompartida(env, lista, usuario) });
  }
  const { lista, miembro } = await leerCompartida(env, id, usuario);
  if (!miembro) throw new ErrorApi('no_encontrado', 404);
  const dueno = iguales(new Uint8Array(lista.dueno), usuario);
  if (!accion && m === 'GET') return json(env, request, { ok: true, lista: await vistaCompartida(env, lista, usuario) });
  if (!accion && m === 'DELETE') {
    // La dueña la borra para todos; cualquier otra persona sale de ella
    if (dueno) await env.DB.prepare('DELETE FROM compartidas WHERE id = ?1').bind(id).run();
    else await env.DB.prepare('DELETE FROM compartidas_miembros WHERE lista = ?1 AND usuario = ?2').bind(id, usuario).run();
    return json(env, request, { ok: true, borrada: dueno });
  }
  if (accion === 'canciones' && m === 'POST') {
    const b = await cuerpo(request);
    const anadir = listaIds(b.anadir, COMPARTIDA_MAX_CANCIONES);
    const quitar = new Set(listaIds(b.quitar, COMPARTIDA_MAX_CANCIONES));
    const nombre = 'nombre' in b && dueno ? nombreLimpio(b.nombre) : null;
    const quien = await nombreVisible(env, usuario);
    // Dos personas pueden cambiarla a la vez: se reintenta sobre la versión nueva (rev)
    for (let intento = 0; intento < 4; intento++) {
      const actual = intento ? (await leerCompartida(env, id, usuario)).lista : lista;
      const t = ahora();
      const canciones = JSON.parse(actual.canciones).filter((c) => !quitar.has(c.i));
      const ya = new Set(canciones.map((c) => c.i));
      anadir.forEach((i) => { if (!ya.has(i) && canciones.length < COMPARTIDA_MAX_CANCIONES) { canciones.push({ i, p: quien, t }); ya.add(i); } });
      const r = await env.DB.prepare(
        'UPDATE compartidas SET canciones = ?1, nombre = COALESCE(?2, nombre), rev = rev + 1, actualizada = ?3 WHERE id = ?4 AND rev = ?5'
      ).bind(JSON.stringify(canciones), nombre, t, id, actual.rev).run();
      if (r.meta?.changes) {
        const { lista: nueva } = await leerCompartida(env, id, usuario);
        return json(env, request, { ok: true, lista: await vistaCompartida(env, nueva, usuario) });
      }
    }
    throw new ErrorApi('ocupada', 409);
  }
  throw new ErrorApi('metodo', 405);
}

function gustoValido(valor) {
  const g = valor && typeof valor === 'object' ? valor : {};
  const gusto = {
    t: listaIds(g.t, 200),
    a: Array.isArray(g.a) ? [...new Set(g.a.filter((a) => typeof a === 'string' && a.length <= 80).map((a) => a.trim()).filter(Boolean))].slice(0, 50) : []
  };
  const texto = JSON.stringify(gusto);
  if (texto.length > GUSTO_MAX) throw new ErrorApi('demasiado_grande', 413);
  if (!gusto.t.length && !gusto.a.length) throw new ErrorApi('sin_gusto');
  return texto;
}

async function vistaBlend(env, id, usuario) {
  const { results } = await env.DB.prepare(
    'SELECT u.nombre, m.usuario, m.gusto, m.actualizado FROM blends_miembros m JOIN usuarios u ON u.id = m.usuario WHERE m.blend = ?1 ORDER BY m.unido'
  ).bind(id).all();
  if (!results.some((m) => iguales(new Uint8Array(m.usuario), usuario))) throw new ErrorApi('no_encontrado', 404);
  return {
    id,
    miembros: results.map((m) => ({ nombre: m.nombre || 'Alguien', yo: iguales(new Uint8Array(m.usuario), usuario), gusto: JSON.parse(m.gusto), actualizado: m.actualizado }))
  };
}

async function blends(env, request) {
  const { usuario } = await autenticar(env, request);
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT b.id, b.actualizado FROM blends b JOIN blends_miembros m ON m.blend = b.id WHERE m.usuario = ?1 ORDER BY b.actualizado DESC LIMIT ?2'
    ).bind(usuario, BLENDS_POR_PERSONA).all();
    return json(env, request, { ok: true, blends: results });
  }
  await frenoIp(env, request, 'blends');
  const b = await cuerpo(request);
  const gusto = gustoValido(b.gusto);
  const cuantos = await env.DB.prepare('SELECT COUNT(*) AS n FROM blends_miembros WHERE usuario = ?1').bind(usuario).first();
  if ((cuantos?.n || 0) >= BLENDS_POR_PERSONA) throw new ErrorApi('demasiados', 429);
  const id = nuevoIdInvitacion();
  const t = ahora();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO blends (id, creada, actualizado) VALUES (?1, ?2, ?2)').bind(id, t),
    env.DB.prepare('INSERT INTO blends_miembros (blend, usuario, gusto, unido, actualizado) VALUES (?1, ?2, ?3, ?4, ?4)').bind(id, usuario, gusto, t)
  ]);
  return json(env, request, { ok: true, blend: await vistaBlend(env, id, usuario) }, 201);
}

async function blend(env, request, id, accion) {
  const { usuario } = await autenticar(env, request);
  id = idInvitacion(id);
  const m = request.method;
  const existe = await env.DB.prepare('SELECT 1 FROM blends WHERE id = ?1').bind(id).first();
  if (!existe) throw new ErrorApi('no_encontrado', 404);
  const t = ahora();
  if ((accion === 'unirse' && m === 'POST') || (accion === 'gusto' && m === 'PUT')) {
    if (accion === 'unirse') await frenoIp(env, request, 'unirse');
    const gusto = gustoValido((await cuerpo(request)).gusto);
    const ya = await env.DB.prepare('SELECT 1 FROM blends_miembros WHERE blend = ?1 AND usuario = ?2').bind(id, usuario).first();
    if (!ya) {
      if (accion === 'gusto') throw new ErrorApi('no_encontrado', 404);
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM blends_miembros WHERE blend = ?1').bind(id).first();
      if ((n?.n || 0) >= BLEND_MAX_MIEMBROS) throw new ErrorApi('blend_lleno', 409);
    }
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO blends_miembros (blend, usuario, gusto, unido, actualizado) VALUES (?1, ?2, ?3, ?4, ?4) ON CONFLICT (blend, usuario) DO UPDATE SET gusto = excluded.gusto, actualizado = excluded.actualizado'
      ).bind(id, usuario, gusto, t),
      env.DB.prepare('UPDATE blends SET actualizado = ?1 WHERE id = ?2').bind(t, id)
    ]);
    return json(env, request, { ok: true, blend: await vistaBlend(env, id, usuario) });
  }
  if (!accion && m === 'GET') return json(env, request, { ok: true, blend: await vistaBlend(env, id, usuario) });
  if (!accion && m === 'DELETE') {
    await env.DB.prepare('DELETE FROM blends_miembros WHERE blend = ?1 AND usuario = ?2').bind(id, usuario).run();
    await env.DB.prepare('DELETE FROM blends WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM blends_miembros WHERE blend = ?1)').bind(id).run();
    return json(env, request, { ok: true });
  }
  throw new ErrorApi('metodo', 405);
}

/* ---------- v106: amigos, «escuchando ahora» y perfil con privacidad por módulo ----------
   Cada persona elige un alias (@nombre): con él la añaden y se abre su perfil. Nunca sale el correo.
   Privacidad por módulo ('nadie' | 'amigos' | 'todos'); «escuchando ahora» empieza apagado.
   Lo que se enseña del gusto (artistas, canciones, hitos) lo publica la propia app: el servidor no lee la música de nadie. */
const MODULOS = { escuchando: 'nadie', gusto: 'amigos', hitos: 'amigos' };
const NIVELES = ['nadie', 'amigos', 'todos'];
const AMIGOS_MAX = 300;
const PENDIENTES_MAX = 50;
const ESCAPARATE_MAX = 16 * 1024;
const ESCUCHA_VIVA = 12 * MIN;       // «escuchando ahora» si llegó hace menos de esto
const ESCUCHA_RECIENTE = 6 * HORA;   // después, «escuchó hace…» hasta este límite

const aliasLimpio = (texto) => String(texto || '').trim().replace(/^@/, '').toLowerCase();
const aliasValido = (alias) => /^[a-z0-9_.]{3,24}$/.test(alias) && !/^[._]|[._]$|\.\./.test(alias);
const RESERVADOS = new Set(['liquid', 'admin', 'soporte', 'support', 'ayuda', 'help', 'oficial', 'official', 'root', 'sistema']);
const textoCorto = (t, max) => String(t || '').replace(/[\p{Cc}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
const urlSegura = (u) => { const s = String(u || ''); return /^https:\/\/[^\s"'<>]{1,400}$/.test(s) ? s : ''; };

function privacidadLimpia(valor, base = MODULOS) {
  const p = { ...base };
  if (valor && typeof valor === 'object') Object.keys(MODULOS).forEach((k) => { if (NIVELES.includes(valor[k])) p[k] = valor[k]; });
  return p;
}

function cancionLimpia(c) {
  if (!c || typeof c !== 'object' || !idCancionValido(c.i)) return null;
  const ti = textoCorto(c.ti, 120);
  if (!ti) return null;
  return { i: c.i, ti, ar: textoCorto(c.ar, 120), c: urlSegura(c.c) };
}

function escaparateLimpio(valor) {
  const e = valor && typeof valor === 'object' ? valor : {};
  const limpio = {
    a: Array.isArray(e.a) ? e.a.map((a) => textoCorto(a, 80)).filter(Boolean).slice(0, 10) : [],
    t: Array.isArray(e.t) ? e.t.map(cancionLimpia).filter(Boolean).slice(0, 10) : [],
    h: Math.max(0, Math.min(10000, Math.floor(Number(e.h) || 0))),
    m: Math.max(0, Math.min(1e8, Math.floor(Number(e.m) || 0)))
  };
  const texto = JSON.stringify(limpio);
  if (texto.length > ESCAPARATE_MAX) throw new ErrorApi('demasiado_grande', 413);
  return texto;
}

// El pase es opcional en el perfil público: sin él se ve solo lo que es para «todos»
async function autenticarOpcional(env, request) {
  if (!/^Bearer\s+\S/i.test(request.headers.get('Authorization') || '')) return null;
  try { return (await autenticar(env, request)).usuario; } catch { return null; }
}

const leerPerfil = (env, usuario) => env.DB.prepare('SELECT * FROM perfiles WHERE usuario = ?1').bind(usuario).first();
const perfilPorAlias = (env, alias) =>
  env.DB.prepare('SELECT p.*, u.nombre, u.avatar FROM perfiles p JOIN usuarios u ON u.id = p.usuario WHERE p.alias = ?1').bind(alias).first();

async function relacion(env, a, b) {
  const fila = await env.DB.prepare('SELECT de, aceptada FROM amistades WHERE (de = ?1 AND para = ?2) OR (de = ?2 AND para = ?1)').bind(a, b).first();
  if (!fila) return 'ninguna';
  if (fila.aceptada) return 'amigos';
  return iguales(new Uint8Array(fila.de), a) ? 'enviada' : 'recibida';
}

function escuchaVisible(fila, t = ahora()) {
  if (!fila.escucha || !fila.escucha_fecha) return null;
  const hace = t - fila.escucha_fecha;
  if (hace > ESCUCHA_RECIENTE) return null;
  const e = JSON.parse(fila.escucha);
  return { ...e, s: Boolean(e.s) && hace <= ESCUCHA_VIVA, hace };
}

const puedeVer = (nivel, quien) => nivel === 'todos' || (nivel === 'amigos' && (quien === 'amigos' || quien === 'yo')) || quien === 'yo';

function vistaPerfil(fila, quien) {
  const p = privacidadLimpia(JSON.parse(fila.privacidad || '{}'));
  const e = JSON.parse(fila.escaparate || '{}');
  const vista = { alias: fila.alias, nombre: fila.nombre || fila.alias, avatar: fila.avatar || null, relacion: quien,
    banner: fila.banner ? JSON.parse(fila.banner) : null, estado: fila.estado || '' };
  if (puedeVer(p.escuchando, quien)) vista.escuchando = escuchaVisible(fila);
  if (puedeVer(p.gusto, quien)) vista.gusto = { a: e.a || [], t: e.t || [], m: e.m || 0 };
  if (puedeVer(p.hitos, quien)) vista.hitos = e.h || 0;
  return vista;
}

async function socialYo(env, request) {
  const { usuario } = await autenticar(env, request);
  if (request.method === 'PUT') {
    const b = await cuerpo(request);
    const actual = await leerPerfil(env, usuario);
    const t = ahora();
    let alias = actual?.alias || null;
    if ('alias' in b) {
      const nuevo = aliasLimpio(b.alias);
      if (!aliasValido(nuevo) || RESERVADOS.has(nuevo)) throw new ErrorApi('alias_invalido');
      if (nuevo !== alias) {
        const ocupado = await env.DB.prepare('SELECT 1 FROM perfiles WHERE alias = ?1').bind(nuevo).first();
        if (ocupado) throw new ErrorApi('alias_ocupado', 409);
        await frenoIp(env, request, 'alias');
      }
      alias = nuevo;
    }
    if (!alias) throw new ErrorApi('alias_invalido');
    const estado = 'estado' in b ? textoCorto(b.estado, 60) || null : actual?.estado || null;
    const privacidad = JSON.stringify(privacidadLimpia(b.privacidad, actual ? privacidadLimpia(JSON.parse(actual.privacidad || '{}')) : MODULOS));
    const escaparate = 'escaparate' in b ? escaparateLimpio(b.escaparate) : actual?.escaparate || '{}';
    // Si apagas «escuchando ahora», lo último que sonó se borra en el acto
    const apagado = JSON.parse(privacidad).escuchando === 'nadie';
    try {
      await env.DB.prepare(
        `INSERT INTO perfiles (usuario, alias, privacidad, escaparate, actualizado, estado) VALUES (?1, ?2, ?3, ?4, ?5, ?7)
         ON CONFLICT (usuario) DO UPDATE SET alias = excluded.alias, privacidad = excluded.privacidad, escaparate = excluded.escaparate,
           actualizado = excluded.actualizado, estado = excluded.estado, escucha = CASE WHEN ?6 THEN NULL ELSE escucha END, escucha_fecha = CASE WHEN ?6 THEN NULL ELSE escucha_fecha END`
      ).bind(usuario, alias, privacidad, escaparate, t, apagado ? 1 : 0, estado).run();
    } catch (error) {
      if (/UNIQUE/i.test(String(error?.message))) throw new ErrorApi('alias_ocupado', 409);
      throw error;
    }
  }
  const fila = await env.DB.prepare('SELECT p.*, u.nombre, u.avatar FROM perfiles p JOIN usuarios u ON u.id = p.usuario WHERE p.usuario = ?1').bind(usuario).first();
  if (!fila) return json(env, request, { ok: true, perfil: null, privacidad: MODULOS });
  return json(env, request, { ok: true, perfil: vistaPerfil(fila, 'yo'), privacidad: privacidadLimpia(JSON.parse(fila.privacidad || '{}')) });
}

async function socialEscuchando(env, request) {
  const { usuario } = await autenticar(env, request);
  const b = await cuerpo(request);
  const fila = await leerPerfil(env, usuario);
  if (!fila) return json(env, request, { ok: true, guardado: false });
  const p = privacidadLimpia(JSON.parse(fila.privacidad || '{}'));
  const c = cancionLimpia(b);
  // Apagado: no se guarda nada (y se borra lo que hubiera)
  if (p.escuchando === 'nadie' || !c) {
    await env.DB.prepare('UPDATE perfiles SET escucha = NULL, escucha_fecha = NULL WHERE usuario = ?1').bind(usuario).run();
    return json(env, request, { ok: true, guardado: false });
  }
  // p: por qué segundo va (para «Escuchar con»)
  const segundo = Math.max(0, Math.min(36000, Math.floor(Number(b.p) || 0)));
  await env.DB.prepare('UPDATE perfiles SET escucha = ?1, escucha_fecha = ?2 WHERE usuario = ?3')
    .bind(JSON.stringify({ ...c, s: b.s === false ? 0 : 1, p: segundo }), ahora(), usuario).run();
  return json(env, request, { ok: true, guardado: true });
}

async function socialAmigos(env, request) {
  const { usuario } = await autenticar(env, request);
  if (request.method === 'POST') {
    await frenoIp(env, request, 'amigos');
    const b = await cuerpo(request);
    const yo = await leerPerfil(env, usuario);
    if (!yo) throw new ErrorApi('sin_alias', 409);
    const otro = await perfilPorAlias(env, aliasLimpio(b.alias));
    if (!otro) throw new ErrorApi('no_encontrado', 404);
    const otroId = new Uint8Array(otro.usuario);
    if (iguales(otroId, usuario)) throw new ErrorApi('eres_tu');
    const r = await relacion(env, usuario, otroId);
    if (r === 'recibida') {
      // Te lo había pedido: pedirlo de vuelta es aceptarlo
      await env.DB.prepare('UPDATE amistades SET aceptada = ?1 WHERE de = ?2 AND para = ?3').bind(ahora(), otroId, usuario).run();
    } else if (r === 'ninguna') {
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM amistades WHERE de = ?1 AND aceptada IS NULL').bind(usuario).first();
      if ((n?.n || 0) >= PENDIENTES_MAX) throw new ErrorApi('demasiadas', 429);
      const m = await env.DB.prepare('SELECT COUNT(*) AS n FROM amistades WHERE (de = ?1 OR para = ?1) AND aceptada IS NOT NULL').bind(usuario).first();
      if ((m?.n || 0) >= AMIGOS_MAX) throw new ErrorApi('demasiados', 429);
      await env.DB.prepare('INSERT OR IGNORE INTO amistades (de, para, aceptada, creada) VALUES (?1, ?2, NULL, ?3)').bind(usuario, otroId, ahora()).run();
    }
    return json(env, request, { ok: true, relacion: await relacion(env, usuario, otroId) }, r === 'ninguna' ? 201 : 200);
  }
  const t = ahora();
  const { results } = await env.DB.prepare(
    `SELECT a.de, a.aceptada, p.*, u.nombre, u.avatar FROM amistades a
       JOIN perfiles p ON p.usuario = CASE WHEN a.de = ?1 THEN a.para ELSE a.de END
       JOIN usuarios u ON u.id = p.usuario
     WHERE a.de = ?1 OR a.para = ?1 LIMIT ?2`
  ).bind(usuario, AMIGOS_MAX + PENDIENTES_MAX * 2).all();
  const amigos = [];
  const recibidas = [];
  const enviadas = [];
  results.forEach((f) => {
    if (f.aceptada) {
      const v = vistaPerfil(f, 'amigos');
      amigos.push({ alias: v.alias, nombre: v.nombre, avatar: v.avatar, estado: v.estado, escuchando: v.escuchando ?? null });
    } else {
      const corto = { alias: f.alias, nombre: f.nombre || f.alias, avatar: f.avatar || null };
      (iguales(new Uint8Array(f.de), usuario) ? enviadas : recibidas).push(corto);
    }
  });
  // Primero quien suena ahora; luego quien sonó hace menos; luego por nombre
  const orden = (a) => (a.escuchando ? (a.escuchando.s ? 0 : 1) * 1e9 + a.escuchando.hace : 2e9);
  amigos.sort((a, b) => orden(a) - orden(b) || a.nombre.localeCompare(b.nombre, 'es'));
  const buzon = await env.DB.prepare('SELECT COUNT(*) AS n FROM envios WHERE para = ?1 AND visto IS NULL').bind(usuario).first();
  return json(env, request, { ok: true, amigos, recibidas, enviadas, buzon: buzon?.n || 0, t });
}

async function socialAmigo(env, request, aliasTexto, accion) {
  const { usuario } = await autenticar(env, request);
  const otro = await perfilPorAlias(env, aliasLimpio(decodeURIComponent(aliasTexto)));
  if (!otro) throw new ErrorApi('no_encontrado', 404);
  const otroId = new Uint8Array(otro.usuario);
  if (accion === 'aceptar' && request.method === 'POST') {
    const r = await env.DB.prepare('UPDATE amistades SET aceptada = ?1 WHERE de = ?2 AND para = ?3 AND aceptada IS NULL').bind(ahora(), otroId, usuario).run();
    if (!r.meta?.changes) throw new ErrorApi('no_encontrado', 404);
    return json(env, request, { ok: true, relacion: 'amigos' });
  }
  if (!accion && request.method === 'DELETE') {
    // Rechazar, cancelar o dejar de ser amigos: lo mismo para las dos direcciones
    await env.DB.prepare('DELETE FROM amistades WHERE (de = ?1 AND para = ?2) OR (de = ?2 AND para = ?1)').bind(usuario, otroId).run();
    return json(env, request, { ok: true, relacion: 'ninguna' });
  }
  throw new ErrorApi('metodo', 405);
}

async function socialPerfil(env, request, aliasTexto) {
  await frenoIp(env, request, 'perfil');
  const fila = await perfilPorAlias(env, aliasLimpio(decodeURIComponent(aliasTexto)));
  if (!fila) throw new ErrorApi('no_encontrado', 404);
  const yo = await autenticarOpcional(env, request);
  const otroId = new Uint8Array(fila.usuario);
  const quien = !yo ? 'nadie' : iguales(otroId, yo) ? 'yo' : await relacion(env, yo, otroId);
  return json(env, request, { ok: true, perfil: vistaPerfil(fila, quien) });
}

/* ---------- v128: banner del perfil ----------
   Solo una foto (desde la 1.10.1; antes también podía llevar un video, que se borra al cambiarla o quitarla).
   Se mira la firma del archivo, no lo que dice el navegador: nada de HTML ni SVG. */
const BANNER_MAX = 3 * 1024 * 1024;

function tipoDeArchivo(b) {
  const en = (i, texto) => [...texto].every((l, j) => b[i + j] === l.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (en(0, 'RIFF') && en(8, 'WEBP')) return 'image/webp';
  if (en(0, 'GIF8')) return 'image/gif';
  return '';
}

async function socialBanner(env, request, parte) {
  const { usuario } = await autenticar(env, request);
  const fila = await leerPerfil(env, usuario);
  if (!fila) throw new ErrorApi('sin_alias', 409);
  const carpeta = `cuentas/${aB64url(usuario)}/banner-`;
  const guardar = (banner) => env.DB.prepare('UPDATE perfiles SET banner = ?1, actualizado = ?2 WHERE usuario = ?3')
    .bind(banner ? JSON.stringify(banner) : null, ahora(), usuario).run();
  if (request.method === 'DELETE' && !parte) {
    await guardar(null);
    await env.DATOS.delete([`${carpeta}foto`, `${carpeta}video`]);
    return json(env, request, { ok: true, banner: null });
  }
  if (request.method !== 'PUT' || parte !== 'foto') throw new ErrorApi('metodo', 405);
  await frenoIp(env, request, 'banner');
  if (Number(request.headers.get('Content-Length') || 0) > BANNER_MAX) throw new ErrorApi('demasiado_grande', 413);
  const actual = fila.banner ? JSON.parse(fila.banner) : null;
  if (await sumarContador(env, `banner:${aB64url(usuario)}:${hoy()}`, DIA) > 40) throw new ErrorApi('demasiados_intentos', 429);
  const bytes = await leerHasta(request, BANNER_MAX);
  const tipo = tipoDeArchivo(new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, Math.min(16, bytes.byteLength)));
  if (!tipo) throw new ErrorApi('formato_no_valido', 415);
  const version = aB64url(bytesAleatorios(9));
  await env.DATOS.put(`${carpeta}foto`, bytes, { httpMetadata: { contentType: tipo }, customMetadata: { version } });
  const banner = { f: version };
  await guardar(banner);
  if (actual?.v) await env.DATOS.delete(`${carpeta}video`);
  return json(env, request, { ok: true, banner });
}

// Lo pide una etiqueta <img>, sin pase: como la foto de perfil, lo ve quien pueda abrir el perfil.
async function socialBannerVer(env, request, aliasTexto, version) {
  const fila = await perfilPorAlias(env, aliasLimpio(decodeURIComponent(aliasTexto)));
  const banner = fila?.banner ? JSON.parse(fila.banner) : null;
  if (!banner || banner.f !== version) throw new ErrorApi('no_encontrado', 404);
  const obj = await env.DATOS.get(`cuentas/${aB64url(new Uint8Array(fila.usuario))}/banner-foto`);
  if (!obj) throw new ErrorApi('no_encontrado', 404);
  return new Response(obj.body, {
    headers: cabeceras(env, request, {
      'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
      'Cache-Control': 'public, max-age=2592000, immutable',
      'Content-Length': String(obj.size),
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'cross-origin'
    })
  });
}

/* ---------- v128: buzón (canciones que se mandan los amigos) ---------- */
const REACCIONES = ['❤️', '🔥', '😭', '💃', '🤯', '😂'];
const ENVIOS_DIA = 60;

async function socialBuzon(env, request) {
  const { usuario } = await autenticar(env, request);
  if (request.method === 'POST') {
    const b = await cuerpo(request);
    const c = cancionLimpia(b.cancion);
    if (!c) throw new ErrorApi('cancion_invalida');
    const otro = await perfilPorAlias(env, aliasLimpio(b.alias));
    // Solo entre amigos: a quien no lo es se le contesta igual que si no existiera
    if (!otro || await relacion(env, usuario, new Uint8Array(otro.usuario)) !== 'amigos') throw new ErrorApi('no_encontrado', 404);
    if (await sumarContador(env, `buzon:${aB64url(usuario)}:${hoy()}`, DIA) > ENVIOS_DIA) throw new ErrorApi('demasiados_envios', 429);
    const id = aB64url(bytesAleatorios(16));
    await env.DB.prepare('INSERT INTO envios (id, de, para, cancion, nota, creado) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(id, usuario, new Uint8Array(otro.usuario), JSON.stringify(c), textoCorto(b.nota, 140) || null, ahora()).run();
    return json(env, request, { ok: true, id }, 201);
  }
  const t = ahora();
  const leer = (mio, suyo) => env.DB.prepare(
    `SELECT e.id, e.cancion, e.nota, e.reaccion, e.visto, e.creado, p.alias, u.nombre, u.avatar FROM envios e
       JOIN perfiles p ON p.usuario = e.${suyo} JOIN usuarios u ON u.id = e.${suyo}
     WHERE e.${mio} = ?1 ORDER BY e.creado DESC LIMIT 60`
  ).bind(usuario);
  const [recibidas, enviadas] = await env.DB.batch([leer('para', 'de'), leer('de', 'para')]);
  const vista = (f) => ({ id: f.id, alias: f.alias, nombre: f.nombre || f.alias, avatar: f.avatar || null, cancion: JSON.parse(f.cancion),
    nota: f.nota || '', reaccion: f.reaccion || '', visto: Boolean(f.visto), hace: t - f.creado });
  const salida = { ok: true, recibidas: recibidas.results.map(vista), enviadas: enviadas.results.map(vista) };
  if (salida.recibidas.some((e) => !e.visto)) {
    await env.DB.prepare('UPDATE envios SET visto = ?1 WHERE para = ?2 AND visto IS NULL').bind(t, usuario).run();
  }
  return json(env, request, salida);
}

async function socialEnvio(env, request, id) {
  const { usuario } = await autenticar(env, request);
  let r;
  if (request.method === 'PUT') {
    const { reaccion } = await cuerpo(request);
    if (reaccion && !REACCIONES.includes(reaccion)) throw new ErrorApi('reaccion_invalida');
    // Reacciona quien la recibió
    r = await env.DB.prepare('UPDATE envios SET reaccion = ?1 WHERE id = ?2 AND para = ?3').bind(reaccion || null, id, usuario).run();
  } else if (request.method === 'DELETE') {
    r = await env.DB.prepare('DELETE FROM envios WHERE id = ?1 AND (para = ?2 OR de = ?2)').bind(id, usuario).run();
  } else throw new ErrorApi('metodo', 405);
  if (!r.meta?.changes) throw new ErrorApi('no_encontrado', 404);
  return json(env, request, { ok: true });
}

/* ---------- v98: Liquid Connect y Jam (salas en tiempo real, src/sala.js) ----------
   El navegador no deja poner Authorization en un WebSocket: el pase viaja como subprotocolo
   («liquid, <pase>»). Dura 15 minutos y nunca va en la URL (no queda en ningún registro). */
const ALFABETO_JAM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codigoJam = () => [...bytesAleatorios(6)].map((b) => ALFABETO_JAM[b % ALFABETO_JAM.length]).join('');

async function crearJam(env, request) {
  const { usuario } = await autenticar(env, request);
  await frenoIp(env, request, 'jam');
  const codigo = codigoJam();
  const stub = env.SALAS.get(env.SALAS.idFromName(`jam:${codigo}`));
  await stub.fetch('https://sala/crear', { method: 'POST', headers: { 'X-Usuario': aB64url(usuario) } });
  return json(env, request, { ok: true, codigo }, 201);
}

/* v133 (1.11.0): la tele crea su propia sala y enseña el código y un QR. No hace falta cuenta en ningún lado: quien
   tiene el código (12 horas, 6 letras al azar, con freno por IP) puede mandar en esa tele y nada más. */
async function crearTele(env, request) {
  await frenoIp(env, request, 'tele');
  const codigo = codigoJam();
  await env.SALAS.get(env.SALAS.idFromName(`tele:${codigo}`)).fetch('https://sala/crear', { method: 'POST' });
  return json(env, request, { ok: true, codigo }, 201);
}
async function entrarTele(env, request, codigo, url) {
  const c = String(codigo || '').toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(c)) throw new ErrorApi('no_encontrado', 404);
  await frenoIp(env, request, 'tele-entrar');
  const cabeceras = new Headers(request.headers);
  cabeceras.set('X-Sala-Tipo', 'tele');
  cabeceras.set('X-Usuario', `invitado:${crypto.randomUUID()}`);
  cabeceras.set('X-Invitado', '1');
  const papel = url.searchParams.get('papel') === 'tele' ? 'tele' : 'mando';
  cabeceras.set('X-Papel', papel);
  cabeceras.set('X-Nombre', papel);
  cabeceras.set('X-Dispositivo', nombreDispositivo(request, url.searchParams.get('disp')));
  return env.SALAS.get(env.SALAS.idFromName(`tele:${c}`)).fetch(new Request('https://sala/entrar', { headers: cabeceras }));
}

async function entrarSala(env, request, tipo, codigo, url) {
  if (request.headers.get('Upgrade') !== 'websocket') throw new ErrorApi('websocket', 426);
  if (tipo === 'tele') return entrarTele(env, request, codigo, url);
  const protocolos = (request.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((p) => p.trim());
  if (protocolos[0] !== 'liquid' || !protocolos[1]) throw new ErrorApi('sesion_caducada', 401);
  // v102 (1.4.0): a un Jam se puede entrar sin cuenta, solo con un nombre («liquid, invitado»)
  if (protocolos[1] === 'invitado') return entrarJamInvitado(env, request, tipo, codigo, url);
  const conPase = new Request(request.url, { headers: { Authorization: `Bearer ${protocolos[1]}` } });
  const { usuario } = await autenticar(env, conPase);
  const u = await env.DB.prepare('SELECT nombre FROM usuarios WHERE id = ?1').bind(usuario).first();
  let nombreSala;
  if (tipo === 'cuenta') nombreSala = `cuenta:${aB64url(usuario)}`;
  else {
    const c = String(codigo || '').toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(c)) throw new ErrorApi('no_encontrado', 404);
    nombreSala = `jam:${c}`;
  }
  const stub = env.SALAS.get(env.SALAS.idFromName(nombreSala));
  const cabeceras = new Headers(request.headers);
  cabeceras.set('X-Sala-Tipo', tipo);
  cabeceras.set('X-Usuario', aB64url(usuario));
  cabeceras.set('X-Nombre', u?.nombre || 'Alguien');
  cabeceras.set('X-Dispositivo', nombreDispositivo(request, url.searchParams.get('disp')));
  return stub.fetch(new Request('https://sala/entrar', { headers: cabeceras }));
}

// Invitado sin cuenta: solo en un Jam, con el nombre que elija (sin datos personales) y freno por IP
const nombreInvitado = (texto) => String(texto || '').replace(/[\p{Cc}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24);
async function entrarJamInvitado(env, request, tipo, codigo, url) {
  if (tipo !== 'jam') throw new ErrorApi('sesion_caducada', 401);
  const c = String(codigo || '').toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(c)) throw new ErrorApi('no_encontrado', 404);
  await frenoIp(env, request, 'jam-invitado');
  const nombre = nombreInvitado(url.searchParams.get('nombre')) || 'Invitado';
  const stub = env.SALAS.get(env.SALAS.idFromName(`jam:${c}`));
  const cabeceras = new Headers(request.headers);
  cabeceras.set('X-Sala-Tipo', 'jam');
  cabeceras.set('X-Usuario', `invitado:${crypto.randomUUID()}`);
  cabeceras.set('X-Invitado', '1');
  cabeceras.set('X-Nombre', nombre);
  cabeceras.set('X-Dispositivo', nombreDispositivo(request, url.searchParams.get('disp')));
  return stub.fetch(new Request('https://sala/entrar', { headers: cabeceras }));
}

/* ---------- v98: passkeys (entrar con huella, cara o PIN; src/passkeys.js) ---------- */
const PASSKEYS_POR_PERSONA = 10;
const origenPasskey = (env) => (origen) => Boolean(origenPermitido(env, origen));
const rpDe = (env, request) => {
  const origen = origenPermitido(env, request.headers.get('Origin'));
  if (!origen) throw new ErrorApi('origen', 403);
  return new URL(origen).hostname;
};

async function passkeyOpcionesAlta(env, request) {
  const { usuario } = await autenticar(env, request);
  const u = await env.DB.prepare('SELECT correo, nombre FROM usuarios WHERE id = ?1').bind(usuario).first();
  const { results } = await env.DB.prepare('SELECT id FROM passkeys WHERE usuario = ?1').bind(usuario).all();
  if (results.length >= PASSKEYS_POR_PERSONA) throw new ErrorApi('demasiadas', 429);
  const { reto, token } = await nuevoReto(env, 'alta', { u: aB64url(usuario) });
  return json(env, request, {
    ok: true, token,
    opciones: {
      challenge: reto,
      rp: { id: rpDe(env, request), name: 'Liquid Bullet' },
      user: { id: aB64url(usuario), name: u.correo, displayName: u.nombre || u.correo },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
      excludeCredentials: results.map((r) => ({ type: 'public-key', id: aB64url(new Uint8Array(r.id)) })),
      attestation: 'none',
      timeout: 120000
    }
  });
}

async function passkeyAlta(env, request) {
  const { usuario } = await autenticar(env, request);
  const b = await cuerpo(request);
  let r;
  try { r = await verificarAlta(env, b, origenPasskey(env)); } catch { throw new ErrorApi('passkey_no_valida'); }
  if (r.usuario !== aB64url(usuario)) throw new ErrorApi('passkey_no_valida');
  const t = ahora();
  const nombre = nombreDispositivo(request, b.nombre);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO passkeys (id, usuario, clave_publica, contador, nombre, creada) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(r.credId, usuario, r.cose, r.contador, nombre, t),
    actividad(env, usuario, 'passkey', nombre)
  ]);
  return json(env, request, { ok: true, passkey: { id: aB64url(r.credId), nombre, creada: t } }, 201);
}

async function passkeyOpcionesEntrar(env, request) {
  await frenoIp(env, request, 'passkey');
  const { reto, token } = await nuevoReto(env, 'entrar');
  return json(env, request, { ok: true, token, opciones: { challenge: reto, rpId: rpDe(env, request), userVerification: 'preferred', timeout: 120000 } });
}

async function passkeyEntrar(env, request) {
  await frenoIp(env, request, 'passkey');
  const b = await cuerpo(request);
  let id;
  try { id = deB64url(b.id); } catch { throw new ErrorApi('passkey_no_valida', 401); }
  const guardada = await env.DB.prepare('SELECT id, usuario, clave_publica, contador FROM passkeys WHERE id = ?1').bind(id).first();
  if (!guardada) throw new ErrorApi('passkey_desconocida', 401);
  // La passkey guarda el id del usuario: si viene, tiene que ser el suyo
  if (b.userHandle && b.userHandle !== aB64url(new Uint8Array(guardada.usuario))) throw new ErrorApi('passkey_no_valida', 401);
  let r;
  try { r = await verificarEntrada(env, b, guardada, origenPasskey(env)); } catch { throw new ErrorApi('passkey_no_valida', 401); }
  const usuarioId = new Uint8Array(guardada.usuario);
  const u = await env.DB.prepare('SELECT id, correo, nombre, avatar, creado, borrar_el FROM usuarios WHERE id = ?1').bind(usuarioId).first();
  if (!u) throw new ErrorApi('passkey_desconocida', 401);
  const dispositivo = nombreDispositivo(request, b.dispositivo);
  const { sentencia, sesion } = await crearSesion(env, request, usuarioId, b.dispositivo);
  const lote = [
    sentencia,
    env.DB.prepare('UPDATE passkeys SET contador = ?1, usada = ?2 WHERE id = ?3').bind(r.contador, ahora(), id),
    actividad(env, usuarioId, 'entrada', dispositivo)
  ];
  if (u.borrar_el) lote.push(env.DB.prepare('UPDATE usuarios SET borrar_el = NULL WHERE id = ?1').bind(usuarioId));
  await env.DB.batch(lote);
  return json(env, request, { ok: true, sesion, perfil: perfil({ ...u, borrar_el: null }), borradoCancelado: Boolean(u.borrar_el) });
}

async function passkeysLista(env, request, idTexto) {
  const { usuario } = await autenticar(env, request);
  if (request.method === 'DELETE') {
    let id;
    try { id = deB64url(idTexto); } catch { throw new ErrorApi('no_encontrado', 404); }
    await env.DB.prepare('DELETE FROM passkeys WHERE id = ?1 AND usuario = ?2').bind(id, usuario).run();
    return json(env, request, { ok: true });
  }
  const { results } = await env.DB.prepare('SELECT id, nombre, creada, usada FROM passkeys WHERE usuario = ?1 ORDER BY creada DESC').bind(usuario).all();
  return json(env, request, { ok: true, passkeys: results.map((p) => ({ id: aB64url(new Uint8Array(p.id)), nombre: p.nombre, creada: p.creada, usada: p.usada })) });
}

/* ---------- v114: entrar con un QR desde el teléfono ---------- */
// El dispositivo nuevo pide un QR y pregunta con su secreto; el teléfono (con sesión) lo aprueba.
// Contra el phishing de QR: el teléfono enseña el nombre del dispositivo y un número que también sale
// en la otra pantalla, y solo se aprueba a mano. El id del QR no sirve de nada sin el secreto.
const QR_SEG = 3 * MIN;        // validez de un QR sin escanear
const QR_RECOGER_SEG = MIN;    // tras aprobarlo, el dispositivo tiene 1 minuto para recoger la sesión

function idQr(texto) {
  let id;
  try { id = deB64url(String(texto || '')); } catch { id = null; }
  if (!id || id.length !== 16) throw new ErrorApi('qr_caducado', 410);
  return id;
}

async function qrNuevo(env, request) {
  await frenoIp(env, request, 'qr');
  const b = await cuerpo(request);
  const t = ahora();
  const id = bytesAleatorios(16);
  const secreto = aB64url(bytesAleatorios(32));
  const verif = String(10 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90));
  await env.DB.prepare('INSERT INTO qr_entradas (id, secreto_hash, verif, dispositivo, creada, caduca) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(id, await sha256(secreto), verif, nombreDispositivo(request, b.dispositivo), t, t + QR_SEG).run();
  return json(env, request, { ok: true, id: aB64url(id), secreto, verif, caduca: QR_SEG }, 201);
}

// El teléfono: qué dispositivo pide entrar (antes de aprobar)
async function qrVer(env, request) {
  await frenoIp(env, request, 'qr-ver');
  await autenticar(env, request);
  const id = idQr((await cuerpo(request)).id);
  const fila = await env.DB.prepare('SELECT verif, dispositivo FROM qr_entradas WHERE id = ?1 AND usuario IS NULL AND caduca > ?2')
    .bind(id, ahora()).first();
  if (!fila) throw new ErrorApi('qr_caducado', 410);
  return json(env, request, { ok: true, verif: fila.verif, dispositivo: fila.dispositivo });
}

async function qrAprobar(env, request) {
  await frenoIp(env, request, 'qr-ver');
  const { usuario } = await autenticar(env, request);
  const id = idQr((await cuerpo(request)).id);
  const t = ahora();
  const r = await env.DB.prepare('UPDATE qr_entradas SET usuario = ?1, aprobada = ?2, caduca = ?3 WHERE id = ?4 AND usuario IS NULL AND caduca > ?2 RETURNING dispositivo')
    .bind(usuario, t, t + QR_RECOGER_SEG, id).first();
  if (!r) throw new ErrorApi('qr_caducado', 410);
  await actividad(env, usuario, 'qr', r.dispositivo).run();
  return json(env, request, { ok: true });
}

async function qrRechazar(env, request) {
  await autenticar(env, request);
  const id = idQr((await cuerpo(request)).id);
  await env.DB.prepare('DELETE FROM qr_entradas WHERE id = ?1 AND usuario IS NULL').bind(id).run();
  return json(env, request, { ok: true });
}

// El dispositivo nuevo pregunta cada pocos segundos. Sin freno por IP: sin el secreto (32 bytes) no hay nada que adivinar.
async function qrEstado(env, request) {
  const b = await cuerpo(request);
  const id = idQr(b.id);
  if (!/^[\w-]{43}$/.test(String(b.secreto || ''))) throw new ErrorApi('qr_caducado', 410);
  const t = ahora();
  const fila = await env.DB.prepare('SELECT secreto_hash, usuario, caduca FROM qr_entradas WHERE id = ?1').bind(id).first();
  if (!fila || fila.caduca < t || !iguales(new Uint8Array(fila.secreto_hash), await sha256(b.secreto))) throw new ErrorApi('qr_caducado', 410);
  if (!fila.usuario) return json(env, request, { ok: true, listo: false });
  // Se borra al recogerla: cada QR da una sola sesión aunque lleguen dos preguntas a la vez
  const usada = await env.DB.prepare('DELETE FROM qr_entradas WHERE id = ?1 AND usuario IS NOT NULL RETURNING usuario, dispositivo').bind(id).first();
  if (!usada) throw new ErrorApi('qr_caducado', 410);
  const usuarioId = new Uint8Array(usada.usuario);
  const u = await env.DB.prepare('SELECT id, correo, nombre, avatar, creado, borrar_el FROM usuarios WHERE id = ?1').bind(usuarioId).first();
  if (!u) throw new ErrorApi('qr_caducado', 410);
  const { sentencia, sesion } = await crearSesion(env, request, usuarioId, usada.dispositivo);
  const lote = [sentencia, actividad(env, usuarioId, 'entrada', usada.dispositivo)];
  if (u.borrar_el) lote.push(env.DB.prepare('UPDATE usuarios SET borrar_el = NULL WHERE id = ?1').bind(usuarioId));
  await env.DB.batch(lote);
  return json(env, request, { ok: true, listo: true, sesion, perfil: perfil({ ...u, borrar_el: null }), borradoCancelado: Boolean(u.borrar_el) });
}

/* ---------- v122: enlaces cortos de playlists ----------
   Sin cuenta: quien comparte no se identifica y no se guarda quién fue. El id sale del contenido, así que la misma
   lista da siempre el mismo enlace. Solo entran códigos de canciones, nunca texto libre aparte del nombre. */
const CODIGO_CANCION = /^(?:[a-z0-9][0-9a-f]{6}|~[\w:.-]{1,120})$/;

async function cortoNuevo(env, request) {
  await frenoIp(env, request, 'corto');
  const b = await cuerpo(request);
  const nombre = String(b.nombre || '').replace(/\p{Cc}/gu, '').trim().slice(0, 60);
  const canciones = Array.isArray(b.canciones) ? [...new Set(b.canciones)] : [];
  if (!nombre) throw new ErrorApi('nombre_invalido');
  if (!canciones.length || canciones.length > 500 || !canciones.every((c) => typeof c === 'string' && CODIGO_CANCION.test(c))) throw new ErrorApi('lista_invalida');
  const lista = JSON.stringify(canciones);
  const huella = aB64url(await sha256(`${nombre}\n${lista}`));
  // Si 8 letras ya las usa otra lista (casi imposible), se toman las 8 siguientes de la huella
  for (const id of [huella.slice(0, 8), huella.slice(8, 16)]) {
    await env.DB.prepare('INSERT OR IGNORE INTO cortos (id, nombre, canciones, creado) VALUES (?1, ?2, ?3, ?4)').bind(id, nombre, lista, ahora()).run();
    const fila = await env.DB.prepare('SELECT nombre, canciones FROM cortos WHERE id = ?1').bind(id).first();
    if (fila?.nombre === nombre && fila.canciones === lista) return json(env, request, { ok: true, id }, 201);
  }
  throw new ErrorApi('interno', 500);
}

async function cortoVer(env, request, id) {
  const fila = await env.DB.prepare('SELECT nombre, canciones FROM cortos WHERE id = ?1').bind(id).first();
  if (!fila) throw new ErrorApi('no_encontrado', 404);
  return json(env, request, { ok: true, nombre: fila.nombre, canciones: JSON.parse(fila.canciones) });
}

/* ---------- Limpieza diaria (Cron) ---------- */
async function borrarArchivos(env, id) {
  const prefijo = `cuentas/${aB64url(new Uint8Array(id))}/`;
  let cursor;
  do {
    const lista = await env.DATOS.list({ prefix: prefijo, cursor });
    if (lista.objects.length) await env.DATOS.delete(lista.objects.map((o) => o.key));
    cursor = lista.truncated ? lista.cursor : undefined;
  } while (cursor);
}

async function limpieza(env) {
  const t = ahora();
  // Antes se borraban en R2 los archivos de 50 cuentas pero en D1 todas las vencidas: desde la 51,
  // sus datos quedaban en R2 para siempre sin dueño. Ahora solo sale de D1 quien ya no tiene archivos.
  const borrar = await env.DB.prepare('SELECT id FROM usuarios WHERE borrar_el IS NOT NULL AND borrar_el < ?1 LIMIT 50').bind(t).all();
  const borradas = [];
  for (const { id } of borrar.results) {
    try {
      await borrarArchivos(env, id);
      borradas.push(env.DB.prepare('DELETE FROM usuarios WHERE id = ?1').bind(id));
    } catch (error) {
      console.error('[limpieza] no se pudieron borrar los archivos de una cuenta', error.message);
    }
  }
  if (borradas.length) await env.DB.batch(borradas);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM codigos WHERE caduca < ?1').bind(t - DIA),
    env.DB.prepare('DELETE FROM sesiones WHERE caduca < ?1 OR revocada < ?2').bind(t, t - 30 * DIA),
    env.DB.prepare('DELETE FROM actividad WHERE fecha < ?1').bind(t - 90 * DIA),
    env.DB.prepare('DELETE FROM contadores WHERE caduca < ?1').bind(t),
    env.DB.prepare('DELETE FROM qr_entradas WHERE caduca < ?1').bind(t),
    env.DB.prepare('DELETE FROM envios WHERE creado < ?1').bind(t - 60 * DIA),
    // Blends que se quedaron sin nadie
    env.DB.prepare('DELETE FROM blends WHERE NOT EXISTS (SELECT 1 FROM blends_miembros m WHERE m.blend = blends.id)'),
    env.DB.prepare('PRAGMA optimize')
  ]);
}

/* ---------- Router ---------- */
export default {
  async fetch(request, env, ctx0) {
    let ctx;
    const url = new URL(request.url);
    const ruta = url.pathname.replace(/\/+$/, '') || '/';
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...cabeceras(env, request), 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match, If-None-Match', 'Access-Control-Max-Age': '86400' }
      });
    }
    try {
      const m = request.method;
      // ctx es de solo lectura en Workers: se envuelve para marcar el modo de prueba
      ctx = { waitUntil: (p) => ctx0.waitUntil(p), prueba: await esPrueba(env, request) };
      if (ruta === '/' && m === 'GET') return json(env, request, { ok: true, servicio: 'liquid-cuentas', version: VERSION });
      if (ruta === '/alta' && m === 'POST') return await alta(env, request, ctx);
      if (ruta === '/alta/confirmar' && m === 'POST') return await altaConfirmar(env, request, ctx);
      if (ruta === '/codigo/reenviar' && m === 'POST') return await reenviar(env, request, ctx);
      if (ruta === '/entrar' && m === 'POST') return await entrar(env, request);
      if (ruta === '/renovar' && m === 'POST') return await renovar(env, request);
      if (ruta === '/salir' && m === 'POST') return await salir(env, request);
      if (ruta === '/salir/todo' && m === 'POST') return await salir(env, request, true);
      if (ruta === '/recuperar' && m === 'POST') return await recuperar(env, request, ctx);
      if (ruta === '/recuperar/nueva' && m === 'POST') return await recuperarNueva(env, request, ctx);
      if (ruta === '/yo' && (m === 'GET' || m === 'PATCH')) return await yo(env, request);
      if (ruta === '/yo' && m === 'DELETE') return await borrarCuenta(env, request);
      if (ruta === '/yo/dispositivos' && m === 'GET') return await dispositivos(env, request);
      const disp = ruta.match(/^\/yo\/dispositivos\/([\w-]+)$/);
      if (disp && m === 'DELETE') return await cerrarDispositivo(env, request, disp[1]);
      const arch = ruta.match(/^\/datos(?:\/escucha\/(\d{4}))?$/);
      if (arch) return await datos(env, request, arch[1] ? `escucha-${arch[1]}` : 'datos');
      if (ruta === '/peticion' && m === 'POST') return await peticion(env, request, ctx);
      if (ruta === '/yt/buscar' && m === 'GET') return await ytBuscar(env, request, url, ctx);
      // v97: playlists colaborativas y Blends
      if (ruta === '/compartidas' && (m === 'GET' || m === 'POST')) return await compartidas(env, request);
      const comp = ruta.match(/^\/compartidas\/([\w-]+)(?:\/(unirse|canciones))?$/);
      if (comp) return await compartida(env, request, comp[1], comp[2] || '');
      if (ruta === '/blends' && (m === 'GET' || m === 'POST')) return await blends(env, request);
      const bl = ruta.match(/^\/blends\/([\w-]+)(?:\/(unirse|gusto))?$/);
      if (bl) return await blend(env, request, bl[1], bl[2] || '');
      // v98: passkeys
      if (ruta === '/passkeys/alta/opciones' && m === 'POST') return await passkeyOpcionesAlta(env, request);
      if (ruta === '/passkeys/alta' && m === 'POST') return await passkeyAlta(env, request);
      if (ruta === '/passkeys/entrar/opciones' && m === 'POST') return await passkeyOpcionesEntrar(env, request);
      if (ruta === '/passkeys/entrar' && m === 'POST') return await passkeyEntrar(env, request);
      if (ruta === '/passkeys' && m === 'GET') return await passkeysLista(env, request);
      const pk = ruta.match(/^\/passkeys\/([\w-]+)$/);
      if (pk && m === 'DELETE') return await passkeysLista(env, request, pk[1]);
      // v98: Liquid Connect y Jam
      if (ruta === '/jam' && m === 'POST') return await crearJam(env, request);
      if (ruta === '/tele' && m === 'POST') return await crearTele(env, request);
      const sala = ruta.match(/^\/salas\/(cuenta|jam|tele)(?:\/(\w+))?$/);
      if (sala && m === 'GET') return await entrarSala(env, request, sala[1], sala[2], url);
      // v106: amigos, «escuchando ahora» y perfil
      if (ruta === '/social/yo' && (m === 'GET' || m === 'PUT')) return await socialYo(env, request);
      if (ruta === '/social/escuchando' && m === 'PUT') return await socialEscuchando(env, request);
      if (ruta === '/social/amigos' && (m === 'GET' || m === 'POST')) return await socialAmigos(env, request);
      const ami = ruta.match(/^\/social\/amigos\/([^/]{1,80})(?:\/(aceptar))?$/);
      if (ami) return await socialAmigo(env, request, ami[1], ami[2] || '');
      // v128: banner y buzón
      const ban = ruta.match(/^\/social\/banner(?:\/(foto))?$/);
      if (ban) return await socialBanner(env, request, ban[1] || '');
      const banVer = ruta.match(/^\/social\/banner\/([^/]{1,80})\/foto\/([\w-]{12})$/);
      if (banVer && m === 'GET') return await socialBannerVer(env, request, banVer[1], banVer[2]);
      if (ruta === '/social/buzon' && (m === 'GET' || m === 'POST')) return await socialBuzon(env, request);
      const envio = ruta.match(/^\/social\/buzon\/([\w-]{22})$/);
      if (envio) return await socialEnvio(env, request, envio[1]);
      const per = ruta.match(/^\/social\/perfil\/([^/]{1,80})$/);
      if (per && m === 'GET') return await socialPerfil(env, request, per[1]);
      // v122: enlaces cortos de playlists
      if (ruta === '/corto' && m === 'POST') return await cortoNuevo(env, request);
      const corto = ruta.match(/^\/corto\/([\w-]{8})$/);
      if (corto && m === 'GET') return await cortoVer(env, request, corto[1]);
      // v114: entrar con QR
      if (ruta === '/qr'&& m === 'POST') return await qrNuevo(env, request);
      if (ruta === '/qr/ver' && m === 'POST') return await qrVer(env, request);
      if (ruta === '/qr/aprobar' && m === 'POST') return await qrAprobar(env, request);
      if (ruta === '/qr/rechazar' && m === 'POST') return await qrRechazar(env, request);
      if (ruta === '/qr/estado' && m === 'POST') return await qrEstado(env, request);
      if (ruta === '/admin/prueba-correo' && m === 'POST') return await pruebaCorreo(env, request);
      return fallo(env, request, 'no_encontrado', 404);
    } catch (error) {
      if (error instanceof ErrorApi) return fallo(env, request, error.error, error.estado, error.extra);
      console.error('[error]', error && error.stack ? error.stack : error);
      return fallo(env, request, 'interno', 500);
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(limpieza(env));
  }
};
