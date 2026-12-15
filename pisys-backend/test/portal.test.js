import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { levantar, formPostulacion, ofertaValida, PDF } from './helpers.js';

describe('ofertas: crear, editar, publicar, despublicar, eliminar', () => {
  let c; let tk;
  before(async () => { c = await levantar(); tk = await c.tokens(); });
  after(() => c.cerrar());

  it('crea una oferta en borrador con todos los campos y la consulta', async () => {
    const r = await c.api('POST', '/api/ofertas', { token: tk.analista, json: ofertaValida({ beneficios: ['Bono'], sueldoMin: 800000, sueldoMax: 1000000, fechaCierre: '2026-12-31' }) });
    assert.equal(r.status, 201);
    assert.equal(r.body.publicada, false);
    assert.equal(r.body.cupos, 3);
    assert.deepEqual(r.body.requisitos, ['Enseñanza media completa']);
    const g = await c.api('GET', `/api/ofertas/${r.body.id}`, { token: tk.analista });
    assert.equal(g.body.cargo, 'Operario/a de Planta');
  });
  it('valida: cupos, categoría, sueldo, fecha pasada, evaluador inexistente', async () => {
    const malo = async (extra) => (await c.api('POST', '/api/ofertas', { token: tk.analista, json: ofertaValida(extra) }));
    assert.equal((await malo({ cupos: 0 })).status, 422);
    assert.equal((await malo({ categoria: 'Inventada' })).status, 422);
    assert.equal((await malo({ sueldoMin: 2000000, sueldoMax: 1000000 })).status, 422);
    assert.equal((await malo({ fechaCierre: '2020-01-01' })).status, 422);
    assert.equal((await malo({ idEvaluador: 999 })).status, 422);
    assert.equal((await malo({ requisitos: [] })).status, 422);
    const sinJson = await c.api('POST', '/api/ofertas', { token: tk.analista, crudo: '{malo', headers: { 'Content-Type': 'application/json' } });
    assert.equal(sinJson.status, 400);
    const tipo = await c.api('POST', '/api/ofertas', { token: tk.analista, crudo: 'x', headers: { 'Content-Type': 'text/plain' } });
    assert.equal(tipo.status, 415);
  });
  it('publicar → aparece en el portal; despublicar → desaparece', async () => {
    const o = (await c.api('POST', '/api/ofertas', { token: tk.analista, json: ofertaValida({ cargo: 'Jefe/a de Turno', categoria: 'Producción' }) })).body;
    assert.equal((await c.api('GET', `/api/publico/ofertas/${o.id}`)).status, 404);
    const p = await c.api('POST', `/api/ofertas/${o.id}/publicar`, { token: tk.analista });
    assert.equal(p.status, 200);
    assert.equal(p.body.vigente, true);
    assert.equal((await c.api('GET', `/api/publico/ofertas/${o.id}`)).status, 200);
    const d = await c.api('POST', `/api/ofertas/${o.id}/despublicar`, { token: tk.analista });
    assert.equal(d.body.publicada, false);
    assert.equal((await c.api('GET', `/api/publico/ofertas/${o.id}`)).status, 404);
  });
  it('edita y elimina; no elimina con postulaciones', async () => {
    const o = (await c.api('POST', '/api/ofertas', { token: tk.analista, json: ofertaValida() })).body;
    const e = await c.api('PUT', `/api/ofertas/${o.id}`, { token: tk.analista, json: ofertaValida({ cupos: 7, requisitos: ['Uno', 'Dos más'] }) });
    assert.equal(e.body.cupos, 7);
    assert.equal(e.body.requisitos.length, 2);
    assert.equal((await c.api('DELETE', `/api/ofertas/${o.id}`, { token: tk.analista })).status, 204);
    assert.equal((await c.api('GET', `/api/ofertas/${o.id}`, { token: tk.analista })).status, 404);
    assert.equal((await c.api('DELETE', '/api/ofertas/1', { token: tk.analista })).status, 409);
    assert.equal((await c.api('GET', '/api/ofertas/abc', { token: tk.analista })).status, 404);
  });
  it('listado interno con filtros por estado', async () => {
    const pub = await c.api('GET', '/api/ofertas?estado=publicada', { token: tk.analista });
    assert.ok(pub.body.datos.every((x) => x.publicada));
    const bor = await c.api('GET', '/api/ofertas?estado=borrador', { token: tk.analista });
    assert.ok(bor.body.datos.every((x) => !x.publicada));
    const cer = await c.api('GET', '/api/ofertas?estado=cerrada', { token: tk.analista });
    assert.equal(cer.status, 200);
    assert.equal((await c.api('GET', '/api/ofertas?estado=otra', { token: tk.analista })).status, 422);
  });
  it('no publica sin requisitos ni con solicitud vencida o finalizada', async () => {
    const o = (await c.api('POST', '/api/ofertas', { token: tk.analista, json: ofertaValida({ fechaCierre: '2026-12-02' }) })).body;
    const [req] = await c.sql.find('requisitos', { idOferta: o.id });
    await c.sql.remove('requisitos', req.id);
    assert.equal((await c.api('POST', `/api/ofertas/${o.id}/publicar`, { token: tk.analista })).status, 409);
    await c.sql.insert('requisitos', { idOferta: o.id, orden: 1, texto: 'Algo' });
    await c.sql.update('solicitudes', o.idSolicitud, { estado: 'Finalizada' });
    assert.equal((await c.api('POST', `/api/ofertas/${o.id}/publicar`, { token: tk.analista })).status, 409);
    assert.equal((await c.api('PUT', `/api/ofertas/${o.id}`, { token: tk.analista, json: ofertaValida() })).status, 409);
    await c.sql.update('solicitudes', o.idSolicitud, { estado: 'Pendiente', fechaCierre: '2026-11-01' });
    assert.equal((await c.api('POST', `/api/ofertas/${o.id}/publicar`, { token: tk.analista })).status, 409);
  });
  it('ofertas crea la solicitud: el evaluador creador se asigna; sin responsable falla', async () => {
    const r = await c.api('POST', '/api/ofertas', { token: tk.analista, json: ofertaValida({ idEvaluador: undefined }) });
    assert.equal(r.status, 422);
    const ev = await c.api('POST', '/api/ofertas', { token: tk.analista, json: ofertaValida({ idSolicitud: 1, idEvaluador: undefined, cargo: 'Otro cargo en solicitud' }) });
    assert.equal(ev.status, 201);
    assert.equal((await c.api('POST', '/api/ofertas', { token: tk.analista, json: ofertaValida({ idSolicitud: 999 }) })).status, 422);
  });
});

describe('portal público: búsqueda, filtros y detalle', () => {
  let c;
  before(async () => { c = await levantar(); });
  after(() => c.cerrar());

  it('lista solo ofertas vigentes con conteo por categoría', async () => {
    const r = await c.api('GET', '/api/publico/ofertas');
    assert.equal(r.status, 200);
    assert.equal(r.body.datos.length, 2);
    assert.ok(r.body.categorias.some((x) => x.categoria === 'Calidad' && x.total === 1));
    assert.equal(JSON.stringify(r.body).includes('idEvaluador'), false);
  });
  it('filtra por categoría, modalidad, ubicación y texto (sin tildes)', async () => {
    assert.equal((await c.api('GET', '/api/publico/ofertas?categoria=Calidad')).body.datos.length, 1);
    assert.equal((await c.api('GET', '/api/publico/ofertas?modalidad=h%C3%ADbrida')).body.datos.length, 1);
    assert.equal((await c.api('GET', '/api/publico/ofertas?ubicacion=montt')).body.datos.length, 2);
    assert.equal((await c.api('GET', '/api/publico/ofertas?q=exportacion')).body.datos.length, 1);
    assert.equal((await c.api('GET', '/api/publico/ofertas?q=zzzz')).body.datos.length, 0);
    assert.equal((await c.api('GET', '/api/publico/ofertas?categoria=Nada')).status, 422);
    assert.equal((await c.api('GET', '/api/publico/ofertas?porPagina=1&pagina=2')).body.datos.length, 1);
  });
  it('detalle no expone datos internos; una oferta vencida desaparece', async () => {
    const r = await c.api('GET', '/api/publico/ofertas/1');
    assert.equal(r.status, 200);
    assert.ok(r.body.requisitos.length >= 1);
    assert.equal('idEvaluador' in r.body, false);
    c.reloj.ahora = new Date('2027-02-01T12:00:00Z');
    assert.equal((await c.api('GET', '/api/publico/ofertas/1')).status, 404);
    assert.equal((await c.api('GET', '/api/publico/ofertas')).body.datos.length, 0);
    c.reloj.ahora = new Date('2026-11-30T15:00:00Z');
  });
  it('rutas: 404 desconocida, 405 método incorrecto, preflight CORS, cabeceras de seguridad', async () => {
    assert.equal((await c.api('GET', '/api/nada')).status, 404);
    const m = await c.api('DELETE', '/api/publico/ofertas');
    assert.equal(m.status, 405);
    assert.equal(m.body.error.codigo, 'METODO_NO_PERMITIDO');
    const o = await c.api('OPTIONS', '/api/ofertas');
    assert.equal(o.status, 204);
    assert.equal(o.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    const s = await c.api('GET', '/api/salud');
    assert.equal(s.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await c.api('GET', '/api/catalogos')).body.categorias.length, 8);
  });
  it('OpenAPI y Swagger UI están disponibles y documentan los errores', async () => {
    const spec = (await c.api('GET', '/api/openapi.json')).body;
    assert.equal(spec.openapi, '3.0.3');
    assert.ok(spec.paths['/api/ofertas/{id}'].put.responses['422']);
    assert.ok(spec.paths['/api/ofertas'].get.responses['403']);
    assert.ok(spec.paths['/api/publico/postulaciones'].post.requestBody.content['multipart/form-data'].schema.properties.cv);
    assert.ok(spec.components.schemas.Error);
    const html = await c.api('GET', '/api/docs');
    assert.match(html.body.toString(), /swagger-ui/);
  });
});

describe('postulación pública con CV', () => {
  let c; let tk;
  before(async () => { c = await levantar(); tk = await c.tokens(); });
  after(() => c.cerrar());

  it('postula, crea carpeta "nombre-id", guarda CV y queda en estado Postulado', async () => {
    const r = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion() });
    assert.equal(r.status, 201);
    const det = await c.api('GET', `/api/postulaciones/${r.body.idPostulacion ?? r.body.id}`, { token: tk.analista });
    assert.equal(det.body.estado, 'Postulado');
    assert.match(det.body.candidato.carpeta.nombre, /^daniela-fuentes-[0-9a-f]{12}$/);
    assert.equal(det.body.documentos.length, 1);
    const dl = await c.api('GET', `/api/documentos/${det.body.documentos[0].id}/descargar`, { token: tk.analista });
    assert.equal(dl.status, 200);
    assert.ok(dl.body.equals(PDF));
    assert.match(dl.headers.get('content-disposition'), /attachment/);
  });
  it('rechaza duplicado, sin CV, sin términos, tipo, tamaño y firma falsa', async () => {
    assert.equal((await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion() })).status, 409);
    const sinCv = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ email: 'a1@correo.test' }, { sinCv: true }) });
    assert.equal(sinCv.status, 422);
    const sinTerminos = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ email: 'a2@correo.test', aceptaTerminos: 'false' }) });
    assert.equal(sinTerminos.status, 422);
    const exe = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ email: 'a3@correo.test' }, { nombreArchivo: 'virus.exe', tipo: 'application/octet-stream' }) });
    assert.equal(exe.status, 415);
    const grande = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ email: 'a4@correo.test' }, { cv: Buffer.concat([PDF, Buffer.alloc(30000)]) }) });
    assert.equal(grande.status, 413);
    const falso = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ email: 'a5@correo.test' }, { cv: Buffer.from('esto no es un pdf'.repeat(10)) }) });
    assert.equal(falso.status, 415);
    const malEmail = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ email: 'no-es-email' }) });
    assert.equal(malEmail.status, 422);
    const malTel = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ email: 'a6@correo.test', telefono: 'abc' }) });
    assert.equal(malTel.status, 422);
    const noJson = await c.api('POST', '/api/publico/postulaciones', { json: {} });
    assert.equal(noJson.status, 415);
  });
  it('no permite postular a oferta no publicada o inexistente', async () => {
    assert.equal((await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ idOferta: '3', email: 'b1@correo.test' }) })).status, 404);
    assert.equal((await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ idOferta: '999', email: 'b2@correo.test' }) })).status, 404);
  });
  it('mismo correo reutiliza candidato y carpeta al postular a otra oferta', async () => {
    const antes = (await c.api('GET', '/api/candidatos?q=daniela', { token: tk.analista })).body.datos;
    const r = await c.api('POST', '/api/publico/postulaciones', { form: formPostulacion({ idOferta: '2' }) });
    assert.equal(r.status, 201);
    const despues = (await c.api('GET', '/api/candidatos?q=daniela', { token: tk.analista })).body.datos;
    assert.equal(despues.length, antes.length);
    assert.equal(despues[0].postulaciones, 2);
    const carpetas = await c.sql.find('carpetas', { idCandidato: despues[0].id });
    assert.equal(carpetas.length, 1);
  });
  it('el evaluador solo descarga CV de postulaciones que tiene asignadas', async () => {
    const lista = (await c.api('GET', '/api/postulaciones', { token: tk.analista })).body.datos;
    const conCv = lista.find((p) => p.candidato.email === 'daniela.fuentes@correo.test' && p.oferta.id === 2);
    const det = await c.api('GET', `/api/postulaciones/${conCv.id}`, { token: tk.analista });
    const docId = det.body.documentos[0].id;
    // el evaluador demo es responsable de las solicitudes sembradas: sí accede a sus postulaciones
    assert.equal((await c.api('GET', `/api/documentos/${docId}/descargar`, { token: tk.evaluador })).status, 200);
    const [emp] = await c.sql.find('empleados', { email: 'evaluador@pisys.test' });
    const otro = await c.sv.auth.crearUsuario({ nombre: 'Otro', apellido: 'Evaluador', email: 'otro@pisys.test', password: 'Clave#12345', rol: 'EVALUADOR' });
    const t2 = await c.login('otro@pisys.test');
    assert.equal((await c.api('GET', `/api/documentos/${docId}/descargar`, { token: t2 })).status, 403);
    assert.equal((await c.api('GET', `/api/postulaciones/${conCv.id}`, { token: t2 })).status, 403);
    assert.equal((await c.api('GET', `/api/postulaciones/${conCv.id}/documentos`, { token: t2 })).status, 403);
    assert.equal((await c.api('GET', '/api/postulaciones', { token: t2 })).body.datos.length, 0);
    assert.equal((await c.api('GET', '/api/documentos/9999/descargar', { token: tk.analista })).status, 404);
    assert.ok(emp && otro);
    assert.equal((await c.api('GET', `/api/documentos/${docId}/descargar`)).status, 401);
  });
  it('registra la descarga en la bitácora', async () => {
    const reg = await c.docs.find('bitacora', { accion: 'DESCARGA_DOCUMENTO' });
    assert.ok(reg.length >= 2);
  });
  it('un archivo borrado del disco devuelve 404 controlado', async () => {
    const [d] = await c.sql.find('documentos', {});
    await c.app.deps.almacen.eliminarArchivo(d.rutaArchivo);
    assert.equal((await c.api('GET', `/api/documentos/${d.id}/descargar`, { token: tk.analista })).status, 404);
  });
});
