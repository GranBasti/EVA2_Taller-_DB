import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { firmarToken, verificarToken } from '../src/auth/jwt.js';
import { hashPassword, passwordValida, verificarPassword } from '../src/auth/password.js';
import { Limitador } from '../src/http/limite.js';
import { levantar } from './helpers.js';

describe('jwt y contraseñas (unidad)', () => {
  it('firma y verifica; rechaza expirado, alterado y alg distinto', () => {
    const ahora = () => new Date('2026-01-01T00:00:00Z');
    const { token } = firmarToken({ sub: 1 }, 'secreto-secreto-secreto-secreto-1', 60, ahora);
    assert.equal(verificarToken(token, 'secreto-secreto-secreto-secreto-1', ahora).sub, 1);
    assert.throws(() => verificarToken(token, 'secreto-secreto-secreto-secreto-1', () => new Date('2026-01-01T00:02:00Z')), /expirado/);
    assert.throws(() => verificarToken(token, 'otro-secreto-otro-secreto-otro-sec', ahora), /firma/);
    const [h, p, f] = token.split('.');
    assert.throws(() => verificarToken(`${h}.${Buffer.from('{"sub":2,"exp":9999999999}').toString('base64url')}.${f}`, 'secreto-secreto-secreto-secreto-1', ahora));
    const none = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url');
    assert.throws(() => verificarToken(`${none}.${p}.`, 'secreto-secreto-secreto-secreto-1', ahora));
    assert.throws(() => verificarToken('abc', 'x', ahora));
  });
  it('hash scrypt verifica y rechaza', async () => {
    const h = await hashPassword('Abcdef12');
    assert.match(h, /^scrypt\$/);
    assert.equal(await verificarPassword('Abcdef12', h), true);
    assert.equal(await verificarPassword('otra', h), false);
    assert.equal(await verificarPassword('x', 'formato-malo'), false);
    assert.equal(passwordValida('corta1'), false);
    assert.equal(passwordValida('sololetras'), false);
    assert.equal(passwordValida('Valida123'), true);
  });
  it('limitador cuenta ventana', () => {
    let t = 0;
    const l = new Limitador({ max: 2, ventanaMs: 100, ahora: () => t });
    l.consumir('a'); l.consumir('a');
    assert.throws(() => l.consumir('a'), /Demasiados/);
    t = 200; l.consumir('a');
    l.registrar('b'); l.registrar('b');
    assert.throws(() => l.comprobar('b'));
    l.limpiar('b'); l.comprobar('b');
  });
});

describe('autenticación y permisos (HTTP)', () => {
  let c; let tk;
  before(async () => { c = await levantar(); tk = await c.tokens(); });
  after(() => c.cerrar());

  it('login correcto devuelve token y usuario; perfil funciona', async () => {
    const r = await c.api('POST', '/api/auth/login', { json: { email: 'analista@pisys.test', password: 'Clave#12345' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.usuario.rol, 'ANALISTA');
    const p = await c.api('GET', '/api/auth/perfil', { token: r.body.token });
    assert.equal(p.body.email, 'analista@pisys.test');
  });
  it('credenciales malas: 401 con mensaje genérico; datos inválidos: 422', async () => {
    const a = await c.api('POST', '/api/auth/login', { json: { email: 'analista@pisys.test', password: 'mala' } });
    const b = await c.api('POST', '/api/auth/login', { json: { email: 'noexiste@pisys.test', password: 'mala' } });
    assert.equal(a.status, 401); assert.equal(b.status, 401);
    assert.equal(a.body.error.mensaje, b.body.error.mensaje);
    const v = await c.api('POST', '/api/auth/login', { json: { email: 'no-es-correo', password: '' } });
    assert.equal(v.status, 422);
    assert.equal(v.body.error.codigo, 'VALIDACION_FALLIDA');
    assert.ok(v.body.error.detalles.length >= 1);
  });
  it('tras 5 fallos el login se bloquea con 429', async () => {
    for (let i = 0; i < 5; i += 1) await c.api('POST', '/api/auth/login', { json: { email: 'bloqueo@pisys.test', password: 'x' } });
    const r = await c.api('POST', '/api/auth/login', { json: { email: 'bloqueo@pisys.test', password: 'x' } });
    assert.equal(r.status, 429);
  });
  it('rutas protegidas: sin token 401, token inválido 401, rol incorrecto 403, admin accede a todo', async () => {
    assert.equal((await c.api('GET', '/api/ofertas')).status, 401);
    assert.equal((await c.api('GET', '/api/ofertas', { token: 'basura.basura.basura' })).status, 401);
    assert.equal((await c.api('GET', '/api/ofertas', { headers: { Authorization: 'Basic abc' } })).status, 401);
    assert.equal((await c.api('GET', '/api/ofertas', { token: tk.evaluador })).status, 403);
    assert.equal((await c.api('GET', '/api/ofertas', { token: tk.analista })).status, 200);
    assert.equal((await c.api('GET', '/api/ofertas', { token: tk.admin })).status, 200);
    assert.equal((await c.api('POST', '/api/usuarios', { token: tk.analista, json: {} })).status, 403);
  });
  it('logout revoca el token', async () => {
    const t = await c.login('evaluador@pisys.test');
    assert.equal((await c.api('GET', '/api/auth/perfil', { token: t })).status, 200);
    assert.equal((await c.api('POST', '/api/auth/logout', { token: t })).status, 200);
    const r = await c.api('GET', '/api/auth/perfil', { token: t });
    assert.equal(r.status, 401);
    assert.match(r.body.error.mensaje, /cerrada/);
  });
  it('token expirado devuelve 401', async () => {
    const t = await c.login('analista@pisys.test');
    c.reloj.ahora = new Date('2026-12-01T15:00:00Z');
    const r = await c.api('GET', '/api/auth/perfil', { token: t });
    c.reloj.ahora = new Date('2026-11-30T15:00:00Z');
    assert.equal(r.status, 401);
    assert.match(r.body.error.mensaje, /expir/);
  });
  it('admin crea usuarios: valida contraseña, rol y correo repetido', async () => {
    const base = { nombre: 'Nuevo', apellido: 'Usuario', email: 'nuevo@pisys.test', password: 'Segura123', rol: 'ANALISTA' };
    assert.equal((await c.api('POST', '/api/usuarios', { token: tk.admin, json: { ...base, password: 'solo-letras' } })).status, 422);
    assert.equal((await c.api('POST', '/api/usuarios', { token: tk.admin, json: { ...base, rol: 'SUPER' } })).status, 422);
    assert.equal((await c.api('POST', '/api/usuarios', { token: tk.admin, json: base })).status, 201);
    assert.equal((await c.api('POST', '/api/usuarios', { token: tk.admin, json: base })).status, 409);
    assert.equal((await c.api('GET', '/api/responsables', { token: tk.analista })).body.datos.length >= 4, true);
  });
  it('usuario desactivado ya no autentica', async () => {
    const t = await c.login('analista@pisys.test');
    const [emp] = await c.sql.find('empleados', { email: 'analista@pisys.test' });
    await c.sql.update('empleados', emp.id, { activo: false });
    assert.equal((await c.api('GET', '/api/auth/perfil', { token: t })).status, 401);
    assert.equal((await c.api('POST', '/api/auth/login', { json: { email: 'analista@pisys.test', password: 'Clave#12345' } })).status, 401);
    await c.sql.update('empleados', emp.id, { activo: true });
  });
});
