import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { loadConfig } from '../src/config.js';
import { aJsonSchema, opcional, parse, s } from '../src/validation/schema.js';
import { MemoryStore } from '../src/repos/memory.js';
import { MongoStore, crearBaseMongo } from '../src/repos/mongo.js';
import { OracleStore, crearPoolOracle } from '../src/repos/oracle.js';
import { AlmacenCarpetas, slug } from '../src/storage/carpetas.js';
import { parsearJson, parsearMultipart } from '../src/http/body.js';
import { aRespuesta, HttpError } from '../src/http/errors.js';
import { crearStores, iniciar } from '../src/index.js';
import { sembrarCatalogos, sembrarDemo } from '../src/seed.js';
import { paginar, reloj, sumarDias } from '../src/domain/util.js';
import { levantar } from './helpers.js';

const exec = promisify(execFile);

describe('configuración', () => {
  it('valores por defecto y validaciones de producción', () => {
    const c = loadConfig({});
    assert.equal(c.port, 3000);
    assert.equal(c.dbMode, 'memory');
    assert.equal(c.ai.provider, 'mock');
    assert.equal(c.jwtSecret.length, 64);
    assert.throws(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'corto' }), /JWT_SECRET/);
    const p = loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32), PORT: '8080', PUBLIC_URL: 'https://app.test/', GEMINI_API_KEY: 'k', SEED_DEMO: 'true' });
    assert.equal(p.port, 8080);
    assert.equal(p.publicUrl, 'https://app.test');
    assert.equal(p.ai.provider, 'gemini');
    assert.equal(p.seedDemo, true);
    assert.equal(Object.isFrozen(p), true);
  });
});

describe('esquemas de validación', () => {
  const esquema = s.objeto({
    nombre: s.string({ min: 2, max: 5 }), edad: s.entero({ min: 1, max: 99 }), nota: opcional(s.numero({ min: 0 })), activo: opcional(s.bool()),
    correo: opcional(s.email()), dia: opcional(s.fecha()), hora: opcional(s.hora()), tipo: opcional(s.enumerado(['a', 'b'])),
    lista: opcional(s.lista(s.string({ min: 1 }), { min: 1, max: 2 })), mapa: opcional(s.mapa(s.entero({ min: 1, max: 5 }), { max: 2 })),
    patron: opcional(s.string({ patron: /^\d+$/, mensajePatron: 'solo dígitos' })),
  });
  const campos = (r) => r.errores.map((e) => e.campo).sort();
  it('acepta datos válidos y descarta campos desconocidos', () => {
    const r = parse(esquema, { nombre: 'Ana', edad: 30, extra: 'x', dia: '2026-02-28', hora: '23:59' });
    assert.equal(r.ok, true);
    assert.equal('extra' in r.value, false);
  });
  it('reporta cada campo inválido', () => {
    const r = parse(esquema, { nombre: 'A', edad: 100, nota: -1, activo: 'si', correo: 'x', dia: '2026-02-30', hora: '24:00', tipo: 'z', lista: [], mapa: { a: 1, b: 2, c: 3 }, patron: 'abc' });
    assert.equal(r.ok, false);
    assert.deepEqual(campos(r), ['activo', 'correo', 'dia', 'edad', 'hora', 'lista', 'mapa', 'nombre', 'nota', 'patron', 'tipo']);
    assert.equal(parse(esquema, { nombre: 'Ana' }).errores[0].campo, 'edad');
    assert.equal(parse(esquema, null).ok, false);
    assert.equal(parse(esquema, { nombre: 123456, edad: 1.5 }).ok, false);
    assert.equal(parse(esquema, { nombre: 'Ana', edad: 3, lista: [''] }).ok, false);
    assert.equal(parse(esquema, { nombre: 'Ana', edad: 3, mapa: [] }).ok, false);
  });
  it('coerción desde texto (query/multipart)', () => {
    const r = parse(esquema, { nombre: 'Ana', edad: '30', nota: '2.5', activo: 'true' }, { coerce: true });
    assert.deepEqual([r.value.edad, r.value.nota, r.value.activo], [30, 2.5, true]);
    assert.equal(parse(esquema, { nombre: 'Ana', edad: 'abc' }, { coerce: true }).ok, false);
    assert.equal(parse(esquema, { nombre: 'Ana', edad: '3', activo: 'quizás' }, { coerce: true }).ok, false);
    assert.equal(parse(esquema, { nombre: 'Ana', edad: '3', activo: 'false' }, { coerce: true }).value.activo, false);
  });
  it('genera JSON Schema', () => {
    const j = aJsonSchema(esquema);
    assert.equal(j.type, 'object');
    assert.deepEqual(j.required.sort(), ['edad', 'nombre']);
    assert.equal(j.properties.mapa.type, 'object');
    assert.equal(j.properties.mapa.additionalProperties.type, 'integer');
    assert.deepEqual(j.properties.tipo.enum, ['a', 'b']);
    assert.equal(j.properties.correo.format, 'email');
    assert.equal(j.properties.lista.type, 'array');
  });
});

describe('utilidades', () => {
  it('paginar, reloj en zona del negocio y sumarDias', () => {
    assert.deepEqual(paginar([1, 2, 3], 2, 2), { datos: [3], total: 3, pagina: 2, porPagina: 2, paginas: 2 });
    assert.equal(paginar([]).paginas, 1);
    const r = reloj({ reloj: () => new Date('2026-12-01T02:30:00Z'), config: { zonaHoraria: 'America/Santiago' } });
    assert.equal(r.hoy(), '2026-11-30'); // en Chile aún es el día anterior
    assert.equal(r.horaActual(), '23:30');
    assert.equal(sumarDias('2026-12-30', 3), '2027-01-02');
    assert.ok(reloj({ config: { zonaHoraria: 'UTC' } }).ahoraISO().endsWith('Z'));
  });
});

/** Contrato común: lo que la aplicación espera de cualquier store. */
async function contrato(store, nuevoId) {
  const a = await store.insert('cosas', { nombre: 'uno', n: 1, tags: ['x'] });
  const b = await store.insert('cosas', { nombre: 'dos', n: 2 });
  assert.ok(a.id && b.id && a.id !== b.id);
  assert.deepEqual((await store.get('cosas', a.id)).tags, ['x']);
  assert.equal(await store.get('cosas', nuevoId), null);
  assert.equal((await store.find('cosas', { nombre: 'dos' })).length, 1);
  assert.equal((await store.find('cosas', { n: { in: [1, 2] } })).length, 2);
  assert.equal((await store.find('cosas', { n: { in: [] } })).length, 0);
  assert.deepEqual((await store.find('cosas', {}, { orden: '-n' })).map((x) => x.n), [2, 1]);
  assert.deepEqual((await store.find('cosas', {}, { orden: 'n', limite: 1 })).map((x) => x.n), [1]);
  assert.equal(await store.count('cosas', { n: 1 }), 1);
  assert.equal((await store.update('cosas', a.id, { n: 10, nombre: undefined })).n, 10);
  assert.equal((await store.get('cosas', a.id)).nombre, 'uno');
  assert.equal(await store.update('cosas', nuevoId, { n: 1 }), null);
  assert.equal(await store.remove('cosas', b.id), true);
  assert.equal(await store.remove('cosas', b.id), false);
  const dentro = await store.transaction(async (tx) => tx.insert('cosas', { nombre: 'tx', n: 5 }));
  assert.ok(dentro.id);
}

describe('stores', () => {
  it('MemoryStore cumple el contrato (numérico y texto) y revierte transacciones', async () => {
    await contrato(new MemoryStore(), 999);
    const t = new MemoryStore({ tipoId: 'texto' });
    await contrato(t, 'zzz');
    await assert.rejects(t.transaction(async (tx) => { await tx.insert('cosas', { nombre: 'perdida' }); throw new Error('falla'); }), /falla/);
    assert.equal((await t.find('cosas', { nombre: 'perdida' })).length, 0);
    const n = new MemoryStore();
    await assert.rejects(n.transaction(async (tx) => { await tx.insert('x', { a: 1 }); throw new Error('falla'); }));
    assert.equal(await n.count('x'), 0);
    assert.equal((await n.insert('x', {})).id, 1);
  });

  it('MongoStore cumple el mismo contrato con un driver simulado', async () => {
    const { db, driver } = crearMongoFalso();
    const store = new MongoStore({ db, driver });
    await contrato(store, 'f'.repeat(24));
    assert.equal(await store.get('cosas', 'no-es-objectid'), null);
    const x = await store.insert('otras', { campo: 1, nulo: null });
    assert.equal((await store.find('otras', { nulo: null })).length, 1);
    assert.equal((await store.find('otras', { id: x.id })).length, 1);
    assert.equal((await store.find('otras', { id: { in: [x.id] } })).length, 1);
  });

  it('crearBaseMongo y crearPoolOracle usan el driver cargado dinámicamente', async () => {
    let cerrado = false;
    const cargarMongo = async () => ({
      MongoClient: class { async connect() {} db(n) { return { nombre: n }; } async close() { cerrado = true; } },
      ObjectId: class {},
    });
    const m = await crearBaseMongo({ mongo: { uri: 'mongodb://x', db: 'prueba' } }, cargarMongo);
    assert.equal(m.db.nombre, 'prueba');
    await m.cerrar();
    assert.equal(cerrado, true);
    const driver = { OUT_FORMAT_OBJECT: 4002, createPool: async (o) => ({ opciones: o }) };
    const o = await crearPoolOracle({ oracle: { user: 'u', password: 'p', connectString: 'c' } }, async () => ({ default: driver }));
    assert.equal(o.pool.opciones.user, 'u');
    assert.equal(o.driver, driver);
    await assert.rejects(crearPoolOracle({ oracle: {} }, async () => { throw new Error('Cannot find package oracledb'); }), /oracledb/);
  });

  it('OracleStore genera SQL parametrizado, convierte tipos y maneja transacciones', async () => {
    const llamadas = [];
    let confirmado = 0; let revertido = 0; let cerradas = 0;
    const respuestas = [];
    const conexion = {
      async execute(sql, binds, opciones) { llamadas.push({ sql, binds, opciones }); return respuestas.shift() ?? { rows: [], rowsAffected: 1 }; },
      async commit() { confirmado += 1; }, async rollback() { revertido += 1; }, async close() { cerradas += 1; },
    };
    const driver = { OUT_FORMAT_OBJECT: 4002, BIND_OUT: 3003, NUMBER: 2010 };
    const store = new OracleStore({ pool: { getConnection: async () => conexion }, driver });
    const fila = { id: 7, titulo: 'T', publicada: 1, fechaCierre: '2026-12-31', fechaPublicacion: '2026-11-30T10:00:00.000', idEvaluador: 3, descripcion: null, ubicacion: 'PM', observacion: null, estado: 'Pendiente', fechaSolicitud: null };

    respuestas.push({ outBinds: { nuevo_id: [7] } }, { rows: [fila] });
    const ins = await store.insert('solicitudes', { titulo: 'T', publicada: true, fechaCierre: '2026-12-31', fechaPublicacion: '2026-11-30T10:00:00.000Z', descripcion: undefined });
    assert.match(llamadas[0].sql, /^INSERT INTO Solicitud_Cargo \(TITULO, PUBLICADA, FECHA_CIERRE, FECHA_PUBLICACION\) VALUES \(:v_titulo, :v_publicada, TO_DATE\(:v_fechaCierre, 'YYYY-MM-DD'\), TO_TIMESTAMP\(:v_fechaPublicacion/);
    assert.match(llamadas[0].sql, /RETURNING ID_SOLICITUD INTO :nuevo_id/);
    assert.equal(llamadas[0].binds.v_publicada, 1);
    assert.equal(llamadas[0].binds.v_fechaPublicacion, '2026-11-30T10:00:00.000');
    assert.equal(llamadas[0].opciones.autoCommit, true);
    assert.equal(ins.publicada, true);
    assert.equal(ins.id, 7);
    assert.match(llamadas[1].sql, /TO_CHAR\(FECHA_CIERRE, 'YYYY-MM-DD'\) AS "fechaCierre"/);
    assert.equal(cerradas, 2);

    respuestas.push({ rows: [{ id: 1, funciones: 'a\nb', beneficios: null }] });
    const of = await store.find('ofertas', { idSolicitud: 4, modalidad: null, cupos: { in: [1, 2] } }, { orden: '-id', limite: 5 });
    const q = llamadas.at(-1);
    assert.match(q.sql, /WHERE ID_SOLICITUD = :w0 AND MODALIDAD IS NULL AND CUPOS IN \(:w1, :w2\) ORDER BY ID_DETALLE DESC FETCH FIRST 5 ROWS ONLY$/);
    assert.deepEqual(of[0].funciones, ['a', 'b']);
    assert.deepEqual(of[0].beneficios, []);
    respuestas.push({ rows: [] });
    assert.equal((await store.find('ofertas', { cupos: { in: [] } }, { orden: 'cupos' })).length, 0);
    assert.match(llamadas.at(-1).sql, /1 = 0 ORDER BY CUPOS ASC/);

    respuestas.push({ rows: [] });
    assert.equal(await store.get('candidatos', 99), null);
    respuestas.push({ rows: [{ total: 3 }] });
    assert.equal(await store.count('candidatos', { origen: 'Postulación web' }), 3);
    respuestas.push({ rowsAffected: 0 });
    assert.equal(await store.update('candidatos', 1, { nombre: 'X' }), null);
    respuestas.push({ rowsAffected: 1 }, { rows: [{ id: 1, activo: 0 }] });
    assert.equal((await store.update('empleados', 1, { activo: false, nombre: undefined })).activo, false);
    const n = llamadas.length;
    respuestas.push({ rows: [{ id: 1 }] });
    await store.update('candidatos', 1, {}); // sin cambios: solo lee
    assert.equal(llamadas.length, n + 1);
    respuestas.push({ rowsAffected: 1 });
    assert.equal(await store.remove('candidatos', 1), true);
    respuestas.push({ rowsAffected: 0 });
    assert.equal(await store.remove('candidatos', 1), false);

    // transacciones
    const r = await store.transaction(async (tx) => {
      respuestas.push({ rows: [{ id: 1 }] });
      await tx.get('candidatos', 1);
      assert.equal(llamadas.at(-1).opciones.autoCommit, false);
      assert.equal(await tx.transaction(async () => 'anidada'), 'anidada');
      return 'listo';
    });
    assert.equal(r, 'listo');
    assert.equal(confirmado, 1);
    await assert.rejects(store.transaction(async () => { throw new Error('boom'); }), /boom/);
    assert.equal(revertido, 1);

    await assert.rejects(store.find('inexistente'), /Entidad desconocida/);
    await assert.rejects(store.find('candidatos', { campoRaro: 1 }), /Campo desconocido/);
  });
});

describe('almacenamiento de carpetas', () => {
  it('slug, carpeta nombre-id único, guardar sin sobrescribir y bloqueo de rutas fuera', async () => {
    assert.equal(slug('  Ñandú  Pérez!! '), 'nandu-perez');
    assert.equal(slug('***'), 'candidato');
    const dir = await mkdtemp(join(tmpdir(), 'pisys-alm-'));
    const a = new AlmacenCarpetas(dir);
    const n1 = a.nombreCarpeta('José', 'Álvarez'); const n2 = a.nombreCarpeta('José', 'Álvarez');
    assert.match(n1, /^jose-alvarez-[0-9a-f]{12}$/);
    assert.notEqual(n1, n2);
    await a.crearCarpeta(n1);
    const ruta = await a.guardar(n1, 'cv.pdf', Buffer.from('x'));
    await assert.rejects(a.guardar(n1, 'cv.pdf', Buffer.from('y')), /EEXIST/);
    assert.equal((await a.leer(ruta)).toString(), 'x');
    await assert.rejects(a.leer('../../etc/passwd'), /fuera del almacenamiento/);
    await assert.rejects(a.guardar('..', 'x', Buffer.from('')), /fuera del almacenamiento/);
    await a.eliminarArchivo(ruta);
    await a.eliminarCarpeta(n1);
    assert.deepEqual(await readdir(dir), []);
    await rm(dir, { recursive: true });
  });
});

describe('lectura de peticiones', () => {
  it('parsearJson: vacío, válido, inválido y no-objeto', () => {
    assert.deepEqual(parsearJson(Buffer.alloc(0)), {});
    assert.deepEqual(parsearJson(Buffer.from('{"a":1}')), { a: 1 });
    assert.throws(() => parsearJson(Buffer.from('{')), (e) => e.status === 400);
    assert.throws(() => parsearJson(Buffer.from('[1]')), (e) => e.status === 400);
  });
  it('parsearMultipart: campos, archivo y formularios mal formados', () => {
    const b = 'XYZ';
    const cuerpo = Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="a"\r\n\r\nhola\r\n--${b}\r\nContent-Disposition: form-data; name="cv"; filename="x.pdf"\r\nContent-Type: application/pdf\r\n\r\nDATA\r\n--${b}--\r\n`);
    const r = parsearMultipart(cuerpo, `multipart/form-data; boundary=${b}`);
    assert.equal(r.campos.a, 'hola');
    assert.equal(r.archivos[0].datos.toString(), 'DATA');
    assert.equal(r.archivos[0].tipo, 'application/pdf');
    assert.throws(() => parsearMultipart(cuerpo, 'multipart/form-data'), (e) => e.status === 400);
    assert.throws(() => parsearMultipart(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="a"\r\n\r\nsin cierre`), `multipart/form-data; boundary=${b}`), (e) => e.status === 400);
    assert.throws(() => parsearMultipart(Buffer.from(`--${b}\r\nsin-cabecera-valida\r\n--${b}--`), `multipart/form-data; boundary=${b}`), (e) => e.status === 400);
    assert.throws(() => parsearMultipart(Buffer.from(`--${b}\r\nContent-Disposition: form-data\r\n\r\nx\r\n--${b}--`), `multipart/form-data; boundary=${b}`), (e) => e.status === 400);
    const muchas = `--${b}\r\n${'Content-Disposition: form-data; name="a"\r\n\r\nx\r\n--' + b + '\r\n'.repeat(1)}`.repeat(1);
    const demasiadas = Buffer.from(Array.from({ length: 25 }, () => `--${b}\r\nContent-Disposition: form-data; name="a"\r\n\r\nx\r\n`).join('') + `--${b}--`);
    assert.throws(() => parsearMultipart(demasiadas, `multipart/form-data; boundary=${b}`), (e) => e.status === 400);
    assert.ok(muchas);
  });
  it('errores: cualquier excepción desconocida se convierte en 500 genérico', () => {
    const r = aRespuesta(new Error('detalle interno secreto'));
    assert.equal(r.status, 500);
    assert.equal(JSON.stringify(r.body).includes('secreto'), false);
    assert.equal(aRespuesta(new HttpError(418, 'TETERA', 'x', [{ a: 1 }])).body.error.detalles[0].a, 1);
  });
});

describe('servidor: límites y errores HTTP', () => {
  it('rechaza JSON demasiado grande (413), multipart sin cabecera y error interno (500) sin filtrar detalles', async () => {
    const c = await levantar({ demo: false });
    const grande = await c.api('POST', '/api/auth/login', { crudo: JSON.stringify({ email: 'a@b.cl', password: 'x'.repeat(300 * 1024) }), headers: { 'Content-Type': 'application/json' } });
    assert.equal(grande.status, 413);
    const f = new FormData(); f.append('a', 'b');
    const sinTipo = await c.api('POST', '/api/auth/login', { form: f });
    assert.equal(sinTipo.status, 415);
    const noMultipart = await c.api('POST', '/api/publico/postulaciones', { crudo: 'x', headers: { 'Content-Type': 'text/plain' } });
    assert.equal(noMultipart.status, 415);
    c.sql.find = async () => { throw new Error('falla interna con datos sensibles'); };
    const r = await c.api('POST', '/api/auth/login', { json: { email: 'a@b.cl', password: 'x' } });
    assert.equal(r.status, 500);
    assert.equal(r.body.error.codigo, 'ERROR_INTERNO');
    assert.equal(JSON.stringify(r.body).includes('sensibles'), false);
    assert.equal(c.errores.length, 1);
    await c.cerrar();
  });
});

describe('arranque, datos de demostración y scripts', () => {
  it('sembrarCatalogos y sembrarDemo son idempotentes', async () => {
    const c = await levantar({ demo: false });
    await sembrarCatalogos(c.sql);
    assert.equal(await c.sql.count('roles'), 3);
    const r1 = await sembrarDemo(c.sv, c.app.deps);
    assert.equal(r1.omitido, false);
    assert.equal((await sembrarDemo(c.sv, c.app.deps)).omitido, true);
    assert.equal(await c.sql.count('candidatos'), 3);
    await c.cerrar();
  });
  it('iniciar() levanta el servidor con datos demo y cerrar() lo detiene', async () => {
    const lineas = [];
    const dir = await mkdtemp(join(tmpdir(), 'pisys-idx-'));
    const { cerrar, config, servidor } = await iniciar({ PORT: '38417', SEED_DEMO: 'true', STORAGE_DIR: dir, JWT_SECRET: 'y'.repeat(40) }, { log: (m) => lineas.push(m), error: () => {} });
    const r = await fetch(`http://127.0.0.1:${config.port}/api/salud`);
    assert.equal((await r.json()).estado, 'ok');
    assert.ok(lineas.some((l) => /Datos de demostración/.test(l)));
    assert.ok(servidor.listening);
    await cerrar();
    assert.equal(servidor.listening, false);
    await rm(dir, { recursive: true, force: true });
  });
  it('crearStores elige Oracle y Mongo cuando se configuran y cierra sus conexiones', async () => {
    let poolCerrado = false; let mongoCerrado = false;
    const cargadores = {
      oracle: async () => ({ default: { OUT_FORMAT_OBJECT: 1, createPool: async () => ({ close: async () => { poolCerrado = true; } }) } }),
      mongo: async () => ({ ObjectId: class { constructor(v) { if (!/^[0-9a-f]{24}$/.test(v)) throw new Error('id'); } }, MongoClient: class { async connect() {} db() { return crearMongoFalso().db; } async close() { mongoCerrado = true; } } }),
    };
    const config = loadConfig({ DB_MODE: 'oracle', DOCS_MODE: 'mongo', ORACLE_USER: 'u', JWT_SECRET: 'x'.repeat(40) });
    const { sql, docs, cierres } = await crearStores(config, cargadores);
    assert.ok(sql instanceof OracleStore);
    assert.ok(docs instanceof MongoStore);
    for (const cierre of cierres) await cierre();
    assert.equal(poolCerrado && mongoCerrado, true);
    await assert.rejects(crearStores(config), /oracledb|Cannot find/);
  });
  it('la API completa funciona con MongoStore (simulado) como base de documentos', async () => {
    const { db, driver } = crearMongoFalso();
    const c = await levantar({ docsStore: new MongoStore({ db, driver }), env: { JWT_TTL_SECONDS: '86400' } });
    const t = await c.tokens();
    const pl = await c.api('POST', '/api/pruebas/plantillas', { token: t.analista, json: { idOferta: 1, instrumentos: ['ICAR'] } });
    assert.equal(pl.status, 201);
    assert.match(pl.body.id, /^[0-9a-f]{24}$/);
    await c.api('POST', `/api/pruebas/plantillas/${pl.body.id}/aprobar`, { token: t.analista });
    const as = await c.api('POST', '/api/pruebas/asignaciones', { token: t.analista, json: { idPostulacion: 1, plantillaId: pl.body.id } });
    assert.equal(as.status, 201);
    assert.equal((await c.api('GET', `/api/publico/pruebas/${as.body.token}`)).status, 200);
    assert.equal((await c.api('POST', '/api/auth/logout', { token: t.analista })).status, 200);
    assert.equal((await c.api('GET', '/api/auth/perfil', { token: t.analista })).status, 401);
    await c.cerrar();
  });
  it('script crear-usuario: valida uso y crea el usuario', async () => {
    const fallo = await exec('node', ['scripts/crear-usuario.js'], { env: { ...process.env, USUARIO_PASSWORD: '' } }).catch((e) => e);
    assert.equal(fallo.code, 1);
    assert.match(fallo.stderr, /Uso:/);
    const ok = await exec('node', ['scripts/crear-usuario.js', 'Nora', 'Prueba', 'nora@pisys.test', 'ANALISTA'], { env: { ...process.env, USUARIO_PASSWORD: 'Segura1234' } });
    assert.match(ok.stdout, /Usuario creado: nora@pisys.test \(ANALISTA\)/);
  });
});

/** Mongo mínimo en memoria: lo justo para ejercitar MongoStore. */
function crearMongoFalso() {
  class ObjectId {
    constructor(v) {
      if (!/^[0-9a-f]{24}$/.test(String(v))) throw new Error('id inválido');
      this.v = String(v);
    }
    toString() { return this.v; }
  }
  const colecciones = new Map();
  let n = 0;
  const igual = (a, b) => String(a?.v ?? a) === String(b?.v ?? b);
  const coincide = (doc, filtro) => Object.entries(filtro).every(([k, v]) => (v && typeof v === 'object' && !(v instanceof ObjectId) && '$in' in v ? v.$in.some((x) => igual(doc[k], x)) : v === null ? doc[k] == null : igual(doc[k], v)));
  const col = (nombre) => {
    if (!colecciones.has(nombre)) colecciones.set(nombre, []);
    const docs = colecciones.get(nombre);
    return {
      async insertOne(d) { n += 1; const _id = new ObjectId(n.toString(16).padStart(24, '0')); docs.push({ ...d, _id }); return { insertedId: _id }; },
      async findOne(f) { return docs.find((d) => coincide(d, f)) ?? null; },
      find(f) {
        let r = docs.filter((d) => coincide(d, f));
        const cur = {
          sort(o) { const [[k, dir]] = Object.entries(o); r = [...r].sort((a, b) => ((a[k] ?? '') < (b[k] ?? '') ? -1 : (a[k] ?? '') > (b[k] ?? '') ? 1 : 0) * dir); return cur; },
          limit(x) { r = r.slice(0, x); return cur; },
          async toArray() { return r; },
        };
        return cur;
      },
      async countDocuments(f) { return docs.filter((d) => coincide(d, f)).length; },
      async findOneAndUpdate(f, { $set }) { const d = docs.find((x) => coincide(x, f)); if (d) Object.assign(d, $set); return d ?? null; },
      async deleteOne(f) { const i = docs.findIndex((d) => coincide(d, f)); if (i >= 0) docs.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
    };
  }
  return { db: { collection: col }, driver: { ObjectId } };
}
