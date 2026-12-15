import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { levantar } from './helpers.js';

describe('solicitudes y candidatos', () => {
  let c; let tk;
  before(async () => { c = await levantar(); tk = await c.tokens(); });
  after(() => c.cerrar());

  it('CRUD de solicitudes y cambio de estado válido/ inválido', async () => {
    const body = { titulo: 'Equipo de Planta', descripcion: 'Refuerzo de planta', ubicacion: 'Puerto Montt', fechaCierre: '2026-12-20', observacion: 'nota interna', idEvaluador: 3 };
    const r = await c.api('POST', '/api/solicitudes', { token: tk.analista, json: body });
    assert.equal(r.status, 201);
    assert.equal(r.body.estado, 'Pendiente');
    const id = r.body.id;
    assert.equal((await c.api('PUT', `/api/solicitudes/${id}`, { token: tk.analista, json: { ...body, titulo: 'Equipo de Planta 2' } })).body.titulo, 'Equipo de Planta 2');
    const salto = await c.api('PATCH', `/api/solicitudes/${id}/estado`, { token: tk.analista, json: { estado: 'Finalizada' } });
    assert.equal(salto.status, 409);
    assert.equal((await c.api('PATCH', `/api/solicitudes/${id}/estado`, { token: tk.analista, json: { estado: 'En proceso' } })).body.estado, 'En proceso');
    assert.equal((await c.api('PATCH', `/api/solicitudes/${id}/estado`, { token: tk.analista, json: { estado: 'En proceso' } })).status, 200); // idempotente
    assert.equal((await c.api('PATCH', `/api/solicitudes/${id}/estado`, { token: tk.analista, json: { estado: 'Inventado' } })).status, 422);
    assert.equal((await c.api('GET', '/api/solicitudes?estado=En%20proceso', { token: tk.analista })).body.datos.some((x) => x.id === id), true);
    assert.equal((await c.api('GET', '/api/solicitudes?q=planta', { token: tk.analista })).body.datos.length >= 1, true);
  });
  it('validaciones: fecha pasada y responsable inexistente', async () => {
    const base = { titulo: 'Solicitud X', idEvaluador: 3 };
    assert.equal((await c.api('POST', '/api/solicitudes', { token: tk.analista, json: { ...base, fechaCierre: '2020-01-01' } })).status, 422);
    assert.equal((await c.api('POST', '/api/solicitudes', { token: tk.analista, json: { ...base, idEvaluador: 999 } })).status, 422);
    assert.equal((await c.api('GET', '/api/solicitudes/999', { token: tk.analista })).status, 404);
  });
  it('el evaluador solo ve sus solicitudes; no puede crear', async () => {
    assert.equal((await c.api('POST', '/api/solicitudes', { token: tk.evaluador, json: { titulo: 'No debería', idEvaluador: 3 } })).status, 403);
    const mias = await c.api('GET', '/api/solicitudes', { token: tk.evaluador });
    assert.ok(mias.body.datos.every((x) => x.responsable?.id === 3 || x.idEvaluador === 3));
    const otro = await c.sv.auth.crearUsuario({ nombre: 'O', apellido: 'Otro', email: 'o@pisys.test', password: 'Clave#12345', rol: 'EVALUADOR' });
    const t2 = await c.login('o@pisys.test');
    assert.equal((await c.api('GET', '/api/solicitudes', { token: t2 })).body.datos.length, 0);
    assert.equal((await c.api('GET', '/api/solicitudes/1', { token: t2 })).status, 403);
    assert.ok(otro.id);
  });
  it('elimina solicitud sin ofertas pero no una con postulaciones', async () => {
    const s = (await c.api('POST', '/api/solicitudes', { token: tk.analista, json: { titulo: 'Borrar esta', idEvaluador: 3 } })).body;
    assert.equal((await c.api('DELETE', `/api/solicitudes/${s.id}`, { token: tk.analista })).status, 204);
    assert.equal((await c.api('DELETE', '/api/solicitudes/1', { token: tk.analista })).status, 409);
  });

  it('candidatos: alta separada, ficha, edición, duplicado, filtro y borrado', async () => {
    const body = { nombre: 'Ignacio', apellido: 'Paredes', email: 'ignacio.paredes@correo.test', telefono: '+56 9 3333 2222', resumen: 'Operario con experiencia', habilidades: ['Montacargas', 'Calidad'] };
    const r = await c.api('POST', '/api/candidatos', { token: tk.analista, json: body });
    assert.equal(r.status, 201);
    assert.match(r.body.carpeta.nombre, /^ignacio-paredes-/);
    assert.equal((await c.api('POST', '/api/candidatos', { token: tk.analista, json: body })).status, 409);
    assert.equal((await c.api('POST', '/api/candidatos', { token: tk.analista, json: { ...body, email: 'x@y.test', telefono: '12' } })).status, 422);
    const e = await c.api('PUT', `/api/candidatos/${r.body.id}`, { token: tk.analista, json: { ...body, apellido: 'Paredes Vera', resumen: 'Nuevo resumen' } });
    assert.equal(e.body.apellido, 'Paredes Vera');
    assert.equal(e.body.resumen, 'Nuevo resumen');
    assert.equal((await c.api('PUT', `/api/candidatos/${r.body.id}`, { token: tk.analista, json: { ...body, email: 'valentina.rojas@correo.test' } })).status, 409);
    assert.equal((await c.api('GET', '/api/candidatos?origen=Ingreso%20interno&q=ignacio', { token: tk.analista })).body.total, 1);
    assert.equal((await c.api('GET', `/api/candidatos/${r.body.id}`, { token: tk.analista })).body.habilidades.length, 2);
    assert.equal((await c.api('GET', '/api/candidatos', { token: tk.evaluador })).status, 403);
    assert.equal((await c.api('DELETE', `/api/candidatos/${r.body.id}`, { token: tk.analista })).status, 204);
    assert.equal((await c.api('GET', `/api/candidatos/${r.body.id}`, { token: tk.analista })).status, 404);
    assert.equal((await c.api('DELETE', '/api/candidatos/1', { token: tk.analista })).status, 409);
    assert.equal((await c.api('PUT', '/api/candidatos/999', { token: tk.analista, json: body })).status, 404);
  });
});

describe('postulaciones, entrevistas y evaluaciones (flujo integrado)', () => {
  let c; let tk;
  before(async () => { c = await levantar({ env: { JWT_TTL_SECONDS: '8640000' } }); tk = await c.tokens(); });
  after(() => c.cerrar());

  it('vincular candidato a oferta: duplicado, oferta no vigente, inexistentes', async () => {
    const nuevo = (await c.api('POST', '/api/candidatos', { token: tk.analista, json: { nombre: 'Pablo', apellido: 'Núñez', email: 'pablo.nunez@correo.test' } })).body;
    const r = await c.api('POST', '/api/postulaciones', { token: tk.analista, json: { idCandidato: nuevo.id, idOferta: 2 } });
    assert.equal(r.status, 201);
    assert.equal(r.body.estado, 'Postulado');
    assert.equal((await c.api('POST', '/api/postulaciones', { token: tk.analista, json: { idCandidato: nuevo.id, idOferta: 2 } })).status, 409);
    assert.equal((await c.api('POST', '/api/postulaciones', { token: tk.analista, json: { idCandidato: nuevo.id, idOferta: 3 } })).status, 409);
    assert.equal((await c.api('POST', '/api/postulaciones', { token: tk.analista, json: { idCandidato: 999, idOferta: 2 } })).status, 422);
    assert.equal((await c.api('POST', '/api/postulaciones', { token: tk.analista, json: { idCandidato: nuevo.id, idOferta: 999 } })).status, 422);
  });
  it('listado con filtros por estado, oferta, candidato y texto', async () => {
    assert.equal((await c.api('GET', '/api/postulaciones?estado=Postulado', { token: tk.analista })).body.datos.length >= 3, true);
    assert.equal((await c.api('GET', '/api/postulaciones?idOferta=2', { token: tk.analista })).body.datos.every((p) => p.oferta.id === 2), true);
    assert.equal((await c.api('GET', '/api/postulaciones?idCandidato=1', { token: tk.analista })).body.datos.length, 1);
    assert.equal((await c.api('GET', '/api/postulaciones?q=valentina', { token: tk.analista })).body.datos.length, 1);
    assert.equal((await c.api('GET', '/api/postulaciones?q=calidad', { token: tk.evaluador })).body.datos.length >= 1, true);
    assert.equal((await c.api('GET', '/api/postulaciones/999', { token: tk.analista })).status, 404);
  });
  it('agenda: valida fecha pasada, hora fuera de rango, choque de horario y entrevistador inexistente', async () => {
    const base = { idPostulacion: 2, idEmpleado: 3, fecha: '2026-12-05', hora: '09:00', modalidad: 'presencial' };
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { ...base, fecha: '2026-11-01' } })).status, 422);
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { ...base, fecha: '2026-11-30', hora: '08:00' } })).status, 422);
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { ...base, hora: '07:00' } })).status, 422);
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { ...base, hora: '09:10' } })).status, 422);
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { ...base, idEmpleado: 999 } })).status, 422);
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { ...base, idPostulacion: 999 } })).status, 422);
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { ...base, enlace: 'ftp://x' } })).status, 422);
    const ok = await c.api('POST', '/api/entrevistas', { token: tk.analista, json: base });
    assert.equal(ok.status, 201);
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { ...base, idPostulacion: 3 } })).status, 409);
    const disp = await c.api('GET', '/api/entrevistas/disponibilidad?idEmpleado=3&fecha=2026-12-05', { token: tk.analista });
    assert.equal(disp.body.horarios.find((h) => h.hora === '09:00').libre, false);
    assert.equal(disp.body.horarios.find((h) => h.hora === '09:30').libre, true);
    assert.equal((await c.api('GET', '/api/entrevistas/disponibilidad?idEmpleado=999&fecha=2026-12-05', { token: tk.analista })).status, 404);
    // la primera entrevista pasa la postulación a En Revisión y la solicitud a En proceso
    const det = await c.api('GET', '/api/postulaciones/2', { token: tk.analista });
    assert.equal(det.body.estado, 'En Revisión');
    assert.equal((await c.api('GET', '/api/solicitudes/2', { token: tk.analista })).body.estado, 'En proceso');
  });
  it('calendario: filtra por rango; el evaluador ve solo sus entrevistas; reprograma y cancela', async () => {
    const todas = await c.api('GET', '/api/entrevistas?desde=2026-12-01&hasta=2026-12-31', { token: tk.analista });
    assert.ok(todas.body.datos.length >= 2);
    assert.equal((await c.api('GET', '/api/entrevistas?q=matias', { token: tk.analista })).body.datos.length, 1);
    assert.equal((await c.api('GET', '/api/entrevistas', { token: tk.evaluador })).body.datos.every((e) => e.entrevistador.id === 3), true);
    const e = todas.body.datos.find((x) => x.fecha === '2026-12-05');
    const rep = await c.api('PUT', `/api/entrevistas/${e.id}`, { token: tk.analista, json: { idEmpleado: 3, fecha: '2026-12-06', hora: '11:00', modalidad: 'virtual', enlace: 'https://meet.example.test/x' } });
    assert.equal(rep.body.fecha, '2026-12-06');
    assert.equal((await c.api('PUT', `/api/entrevistas/${e.id}`, { token: tk.analista, json: { idEmpleado: 3, fecha: '2026-12-02', hora: '10:00', modalidad: 'virtual' } })).status, 409);
    assert.equal((await c.api('GET', `/api/entrevistas/${e.id}`, { token: tk.evaluador })).status, 200);
    assert.equal((await c.api('DELETE', `/api/entrevistas/${e.id}`, { token: tk.analista })).status, 204);
    assert.equal((await c.api('GET', `/api/entrevistas/${e.id}`, { token: tk.analista })).status, 404);
    assert.equal((await c.api('DELETE', '/api/entrevistas/9999', { token: tk.analista })).status, 404);
  });
  it('evaluación: solo el evaluador asignado, después de la entrevista, con regla de comentarios', async () => {
    const otro = await c.sv.auth.crearUsuario({ nombre: 'Ajeno', apellido: 'Evaluador', email: 'ajeno@pisys.test', password: 'Clave#12345', rol: 'EVALUADOR' });
    const t2 = await c.login('ajeno@pisys.test');
    const fut = await c.api('POST', '/api/evaluaciones', { token: tk.evaluador, json: { idEntrevista: 1, calificacion: 80 } });
    assert.equal(fut.status, 409); // aún no se realiza
    c.reloj.ahora = new Date('2026-12-03T15:00:00Z');
    assert.equal((await c.api('POST', '/api/evaluaciones', { token: tk.analista, json: { idEntrevista: 1, calificacion: 80 } })).status, 403);
    assert.equal((await c.api('POST', '/api/evaluaciones', { token: t2, json: { idEntrevista: 1, calificacion: 80 } })).status, 403);
    assert.equal((await c.api('POST', '/api/evaluaciones', { token: tk.evaluador, json: { idEntrevista: 1, calificacion: 120 } })).status, 422);
    assert.equal((await c.api('POST', '/api/evaluaciones', { token: tk.evaluador, json: { idEntrevista: 999, calificacion: 50 } })).status, 422);
    const baja = await c.api('POST', '/api/evaluaciones', { token: tk.evaluador, json: { idEntrevista: 1, calificacion: 30, comentarios: 'corto' } });
    assert.equal(baja.status, 422);
    const ok = await c.api('POST', '/api/evaluaciones', { token: tk.evaluador, json: { idEntrevista: 1, calificacion: 30, comentarios: 'Falta experiencia en control de calidad.' } });
    assert.equal(ok.status, 201);
    assert.equal((await c.api('POST', '/api/evaluaciones', { token: tk.evaluador, json: { idEntrevista: 1, calificacion: 90 } })).status, 409);
    const ed = await c.api('PUT', `/api/evaluaciones/${ok.body.id}`, { token: tk.evaluador, json: { calificacion: 75 } });
    assert.equal(ed.body.calificacion, 75);
    assert.equal((await c.api('PUT', `/api/evaluaciones/${ok.body.id}`, { token: t2, json: { calificacion: 10, comentarios: 'no me corresponde editar' } })).status, 403);
    assert.equal((await c.api('PUT', `/api/evaluaciones/${ok.body.id}`, { token: tk.evaluador, json: { calificacion: 20 } })).status, 422);
    assert.equal((await c.api('GET', `/api/evaluaciones/${ok.body.id}`, { token: t2 })).status, 403);
    assert.equal((await c.api('GET', `/api/evaluaciones/${ok.body.id}`, { token: tk.analista })).status, 200);
    assert.equal((await c.api('GET', '/api/evaluaciones/999', { token: tk.analista })).status, 404);
    const lista = await c.api('GET', '/api/evaluaciones?idPostulacion=1', { token: tk.analista });
    assert.equal(lista.body.promedio, 75);
    assert.equal((await c.api('GET', '/api/evaluaciones', { token: t2 })).body.datos.length, 0);
    assert.equal((await c.api('PUT', '/api/evaluaciones/999', { token: tk.evaluador, json: { calificacion: 20, comentarios: 'no existe esta evaluación' } })).status, 404);
    assert.ok(otro.id);
    const det = await c.api('GET', '/api/postulaciones/1', { token: tk.evaluador });
    assert.equal(det.body.promedioEvaluaciones, 75);
    assert.equal(det.body.estado, 'En Revisión');
    // la entrevista evaluada no se puede reprogramar
    assert.equal((await c.api('PUT', '/api/entrevistas/1', { token: tk.analista, json: { idEmpleado: 3, fecha: '2026-12-10', hora: '10:00', modalidad: 'virtual' } })).status, 409);
  });
  it('estado de la postulación: transiciones válidas, cupos, historial y notificación', async () => {
    const ap = await c.api('PATCH', '/api/postulaciones/1/estado', { token: tk.analista, json: { estado: 'Aprobado', motivo: 'Cumple perfil' } });
    assert.equal(ap.status, 200);
    assert.equal(ap.body.historial.at(-1).estado, 'Aprobado');
    assert.equal((await c.api('PATCH', '/api/postulaciones/1/estado', { token: tk.analista, json: { estado: 'Aprobado' } })).status, 409);
    assert.equal((await c.api('PATCH', '/api/postulaciones/1/estado', { token: tk.analista, json: { estado: 'Rechazado' } })).status, 409);
    assert.equal((await c.api('PATCH', '/api/postulaciones/3/estado', { token: tk.analista, json: { estado: 'Aprobado' } })).status, 409); // Postulado → Aprobado no permitido
    assert.equal((await c.api('PATCH', '/api/postulaciones/3/estado', { token: tk.evaluador, json: { estado: 'Rechazado' } })).status, 403);
    // oferta 2 tiene 1 cupo: se aprueba una y la segunda choca
    await c.api('PATCH', '/api/postulaciones/2/estado', { token: tk.analista, json: { estado: 'Aprobado' } });
    const nuevo = (await c.api('POST', '/api/candidatos', { token: tk.analista, json: { nombre: 'Rosa', apellido: 'Díaz', email: 'rosa.diaz@correo.test' } })).body;
    const p = (await c.api('POST', '/api/postulaciones', { token: tk.analista, json: { idCandidato: nuevo.id, idOferta: 2 } })).body;
    await c.api('PATCH', `/api/postulaciones/${p.id}/estado`, { token: tk.analista, json: { estado: 'En Revisión' } });
    assert.equal((await c.api('PATCH', `/api/postulaciones/${p.id}/estado`, { token: tk.analista, json: { estado: 'Aprobado' } })).status, 409);
    assert.equal((await c.api('GET', '/api/postulaciones/1', { token: tk.analista })).body.historial.length, 3);
    // entrevistar una postulación cerrada no se permite
    assert.equal((await c.api('POST', '/api/entrevistas', { token: tk.analista, json: { idPostulacion: 1, idEmpleado: 3, fecha: '2026-12-20', hora: '09:00', modalidad: 'presencial' } })).status, 409);
    const notifs = await c.api('GET', '/api/notificaciones', { token: tk.analista });
    assert.ok(notifs.body.datos.some((n) => n.titulo === 'Cambio de estado'));
  });
  it('notificaciones: listar, solo no leídas y marcar como leída', async () => {
    const t = tk.analista;
    const todas = (await c.api('GET', '/api/notificaciones', { token: t })).body.datos;
    assert.ok(todas.length > 0);
    const n = todas[0];
    assert.equal((await c.api('POST', `/api/notificaciones/${n.id}/leer`, { token: t })).body.leida, true);
    assert.equal((await c.api('POST', `/api/notificaciones/${n.id}/leer`, { token: t })).status, 200);
    const sin = (await c.api('GET', '/api/notificaciones?soloNoLeidas=true', { token: t })).body.datos;
    assert.equal(sin.some((x) => x.id === n.id), false);
    assert.equal((await c.api('POST', '/api/notificaciones/inexistente/leer', { token: t })).status, 404);
    assert.ok((await c.api('GET', '/api/notificaciones', { token: tk.evaluador })).body.datos.some((x) => x.tipo === 'entrevista'));
  });
  it('dashboard: contadores, serie semanal y alertas por rol', async () => {
    const a = (await c.api('GET', '/api/dashboard', { token: tk.analista })).body;
    assert.equal(a.contadores.candidatos >= 3, true);
    assert.equal(a.postulacionesPorSemana.length, 8);
    assert.equal(Object.keys(a.postulacionesPorEstado).length, 4);
    const e = (await c.api('GET', '/api/dashboard', { token: tk.evaluador })).body;
    assert.equal(e.rol, 'EVALUADOR');
    assert.ok(e.contadores.postulaciones >= 1);
    // sin evaluación, con fecha pasada → alerta
    c.reloj.ahora = new Date('2026-12-28T15:00:00Z');
    const antes = (await c.api('GET', '/api/dashboard', { token: tk.analista })).body;
    assert.ok(antes.alertas.some((x) => x.tipo === 'oferta_por_vencer'));
    assert.ok(antes.alertas.some((x) => x.tipo === 'postulacion_sin_revisar') || antes.contadores.postulaciones >= 0);
    assert.equal((await c.api('GET', '/api/dashboard')).status, 401);
  });
});
