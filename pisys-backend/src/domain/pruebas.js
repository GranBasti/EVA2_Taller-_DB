// Pruebas psicolaborales (IPIP-NEO, ICAR, SJT): la IA propone, una persona aprueba, el candidato responde por un enlace con token
// y el puntaje lo calcula siempre el servidor. Las plantillas, asignaciones y resultados viven en MongoDB (docs).
import { createHash, randomBytes } from 'node:crypto';
import { conflicto, expirado, noEncontrado, validacion } from '../http/errors.js';
import { construirPlantilla, FormatoIAError, puntuar, validarPrueba } from '../ai/validar.js';
import { servicioNoDisponible } from '../http/errors.js';
import { opcional, s } from '../validation/schema.js';
import { INSTRUMENTOS } from './constantes.js';
import { reloj } from './util.js';

export const esquemaGenerarPlantilla = s.objeto({
  idOferta: s.entero({ min: 1 }),
  instrumentos: s.lista(s.enumerado(INSTRUMENTOS), { min: 1, max: 3 }),
});
export const esquemaAsignar = s.objeto({
  idPostulacion: s.entero({ min: 1 }),
  plantillaId: s.string({ min: 6, max: 64 }),
  diasValidez: opcional(s.entero({ min: 1, max: 30 })),
});
export const esquemaFiltroPlantillas = s.objeto({ idOferta: opcional(s.entero({ min: 1 })), estado: opcional(s.enumerado(['borrador', 'aprobada'])) });
export const esquemaFiltroAsignaciones = s.objeto({ idPostulacion: opcional(s.entero({ min: 1 })) });
export const esquemaRespuestas = s.objeto({
  ipip: opcional(s.mapa(s.entero({ min: 1, max: 5 }), { max: 60 })),
  icar: opcional(s.mapa(s.entero({ min: 0, max: 3 }), { max: 30 })),
  sjt: opcional(s.mapa(s.string({ min: 1, max: 1 }), { max: 30 })),
});

const hashToken = (t) => createHash('sha256').update(t).digest('hex');
const NOMBRE_PRUEBA = { ipip: 'IPIP-NEO', icar: 'ICAR', sjt: 'SJT' };

export function crearPruebas(deps, { ofertas, acceso, notif }) {
  const { sql, docs, config, ia } = deps;
  const t = reloj(deps);

  const vistaStaff = (p) => ({
    id: p.id, idOferta: p.idOferta, instrumentos: p.instrumentos, estado: p.estado, proveedor: p.proveedor, modelo: p.modelo,
    creada: p.creada, aprobada: p.aprobada ?? null, items: p.items,
  });
  async function exigirPlantilla(id) {
    const p = await docs.get('plantillas', id);
    if (!p) throw noEncontrado('La plantilla no existe.');
    return p;
  }
  const estadoAsignacion = (a) => (a.estado === 'pendiente' && a.expira <= t.ahoraISO() ? 'expirada' : a.estado);
  const vistaAsignacion = (a) => ({ id: a.id, idPostulacion: a.idPostulacion, plantillaId: a.plantillaId, estado: estadoAsignacion(a), expira: a.expira, creada: a.creada, completada: a.completada ?? null });

  async function porToken(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) throw noEncontrado('El enlace de la prueba no es válido.');
    const [a] = await docs.find('asignaciones', { tokenHash: hashToken(token) });
    if (!a) throw noEncontrado('El enlace de la prueba no es válido.');
    if (a.estado === 'completada') throw conflicto('Esta prueba ya fue respondida.');
    if (a.estado === 'revocada') throw expirado('Este enlace fue desactivado por el equipo de reclutamiento.');
    if (estadoAsignacion(a) === 'expirada') throw expirado('Este enlace de prueba expiró. Solicita uno nuevo al equipo de reclutamiento.');
    return a;
  }

  return {
    async generarPlantilla(usuario, { idOferta, instrumentos }) {
      const o = await sql.get('ofertas', idOferta);
      if (!o) throw validacion([{ campo: 'idOferta', mensaje: 'La oferta no existe.' }]);
      const v = await ofertas.vista(o, await ofertas.crearCtx());
      const unicos = [...new Set(instrumentos)];
      let crudo;
      try {
        // solo datos del cargo: nunca datos de personas
        crudo = await ia.pruebas({ cargo: v.cargo, categoria: v.categoria, requisitos: v.requisitos, instrumentos: unicos });
      } catch (err) {
        if (err.status) throw err;
        throw servicioNoDisponible('No se pudo generar la prueba con IA.');
      }
      let normal;
      try {
        normal = validarPrueba(crudo, unicos);
      } catch (err) {
        if (err instanceof FormatoIAError) throw servicioNoDisponible(`La IA devolvió una prueba con formato inválido (${err.message}). Intenta de nuevo.`);
        throw err;
      }
      const { items, clave } = construirPlantilla(normal);
      const p = await docs.insert('plantillas', {
        idOferta, instrumentos: unicos, items, clave, estado: 'borrador', proveedor: ia.nombre, modelo: ia.modelo, creadaPor: usuario.id, creada: t.ahoraISO(),
      });
      await docs.insert('bitacora', { accion: 'GENERA_PLANTILLA', usuarioId: usuario.id, plantillaId: p.id, proveedor: ia.nombre, fecha: t.ahoraISO() });
      return vistaStaff(p);
    },
    async listarPlantillas(f) {
      const where = {};
      if (f.idOferta) where.idOferta = f.idOferta;
      if (f.estado) where.estado = f.estado;
      return { datos: (await docs.find('plantillas', where, { orden: '-creada' })).map(vistaStaff) };
    },
    async obtenerPlantilla(id) {
      return vistaStaff(await exigirPlantilla(id));
    },
    /** Revisión humana obligatoria: una plantilla en borrador no puede asignarse. */
    async aprobarPlantilla(usuario, id) {
      const p = await exigirPlantilla(id);
      if (p.estado === 'aprobada') throw conflicto('La plantilla ya está aprobada.');
      const act = await docs.update('plantillas', id, { estado: 'aprobada', aprobadaPor: usuario.id, aprobada: t.ahoraISO() });
      return vistaStaff(act);
    },
    async eliminarPlantilla(id) {
      await exigirPlantilla(id);
      if ((await docs.find('asignaciones', { plantillaId: id })).length) throw conflicto('La plantilla ya fue asignada y no se puede eliminar.');
      await docs.remove('plantillas', id);
    },

    /** Genera el enlace único para el candidato. El token se muestra una sola vez; solo se guarda su hash. */
    async asignar(usuario, { idPostulacion, plantillaId, diasValidez = 7 }) {
      const post = await sql.get('postulaciones', idPostulacion);
      if (!post) throw validacion([{ campo: 'idPostulacion', mensaje: 'La postulación no existe.' }]);
      const p = await docs.get('plantillas', plantillaId);
      if (!p) throw validacion([{ campo: 'plantillaId', mensaje: 'La plantilla no existe.' }]);
      if (p.estado !== 'aprobada') throw conflicto('La plantilla debe ser aprobada por una persona antes de asignarla.');
      if (p.idOferta !== post.idOferta) throw conflicto('La plantilla pertenece a otra oferta.');
      const previas = await docs.find('asignaciones', { idPostulacion, plantillaId });
      if (previas.some((a) => ['pendiente', 'completada'].includes(a.estado) && estadoAsignacion(a) !== 'expirada')) {
        throw conflicto('Esta postulación ya tiene esta prueba asignada o respondida.');
      }
      const token = randomBytes(32).toString('base64url');
      const ahora = deps.reloj ? deps.reloj() : new Date();
      const a = await docs.insert('asignaciones', {
        idPostulacion, plantillaId, tokenHash: hashToken(token), estado: 'pendiente', creadaPor: usuario.id, creada: t.ahoraISO(),
        expira: new Date(ahora.getTime() + diasValidez * 86400000).toISOString(),
      });
      await docs.insert('bitacora', { accion: 'ASIGNA_PRUEBA', usuarioId: usuario.id, idPostulacion, asignacionId: a.id, fecha: t.ahoraISO() });
      return { ...vistaAsignacion(a), token, enlace: `${config.publicUrl}/prueba/${token}` };
    },
    async listarAsignaciones(usuario, f) {
      if (f.idPostulacion) await acceso.exigirPostulacion(usuario, f.idPostulacion);
      const where = f.idPostulacion ? { idPostulacion: f.idPostulacion } : {};
      return { datos: (await docs.find('asignaciones', where, { orden: '-creada' })).map(vistaAsignacion) };
    },
    async revocar(id) {
      const a = await docs.get('asignaciones', id);
      if (!a) throw noEncontrado('La asignación no existe.');
      if (a.estado !== 'pendiente') throw conflicto('Solo se pueden desactivar enlaces pendientes.');
      await docs.update('asignaciones', id, { estado: 'revocada' });
      return { id, estado: 'revocada' };
    },
    async resultados(usuario, idPostulacion) {
      await acceso.exigirPostulacion(usuario, idPostulacion);
      return { datos: (await docs.find('resultados_pruebas', { idPostulacion })).map((r) => ({ id: r.id, plantillaId: r.plantillaId, puntajes: r.puntajes, fecha: r.fecha })) };
    },

    // ----- Endpoints públicos (token) -----
    async verPublica(token) {
      const a = await porToken(token);
      const p = await exigirPlantilla(a.plantillaId);
      const post = await sql.get('postulaciones', a.idPostulacion);
      const cand = await sql.get('candidatos', post.idCandidato);
      const v = await ofertas.vista(await sql.get('ofertas', post.idOferta), await ofertas.crearCtx());
      return { nombre: cand.nombre, cargo: v.cargo, instrumentos: p.instrumentos, items: p.items, expira: a.expira, instrucciones: 'Responde con sinceridad. No hay respuestas buenas ni malas en el cuestionario de personalidad. Tus resultados serán revisados por una persona del equipo de reclutamiento.' };
    },
    async responderPublica(token, respuestas) {
      const a = await porToken(token);
      const p = await exigirPlantilla(a.plantillaId);
      const errores = [];
      for (const clave of ['ipip', 'icar', 'sjt']) {
        const nombre = NOMBRE_PRUEBA[clave];
        const esperados = p.items[clave]?.map((i) => i.id);
        if (!esperados) {
          if (respuestas[clave]) errores.push({ campo: clave, mensaje: `La prueba no incluye ${nombre}.` });
          continue;
        }
        const dadas = respuestas[clave] ?? {};
        for (const id of esperados) if (dadas[id] === undefined) errores.push({ campo: `${clave}.${id}`, mensaje: 'Falta responder esta pregunta.' });
        for (const id of Object.keys(dadas)) if (!esperados.includes(id)) errores.push({ campo: `${clave}.${id}`, mensaje: 'Pregunta desconocida.' });
        if (clave === 'sjt') {
          for (const [id, letra] of Object.entries(dadas)) if (p.clave.sjt[id] && p.clave.sjt[id][letra] === undefined) errores.push({ campo: `sjt.${id}`, mensaje: 'Opción inválida.' });
        }
        if (clave === 'icar') {
          for (const id of Object.keys(dadas)) if (!(p.items.icar.find((i) => i.id === id)?.opciones.length > dadas[id])) errores.push({ campo: `icar.${id}`, mensaje: 'Opción inválida.' });
        }
      }
      if (errores.length) throw validacion(errores);
      const puntajes = puntuar(p.clave, respuestas);
      const r = await docs.insert('resultados_pruebas', { idPostulacion: a.idPostulacion, asignacionId: a.id, plantillaId: p.id, puntajes, respuestas, fecha: t.ahoraISO() });
      await docs.update('asignaciones', a.id, { estado: 'completada', completada: r.fecha });
      await notif.notificar({ rol: 'ANALISTA', tipo: 'prueba', titulo: 'Prueba respondida', mensaje: `Se respondió una prueba psicolaboral de la postulación #${a.idPostulacion}.`, enlace: `/postulaciones/${a.idPostulacion}` });
      return { mensaje: 'Gracias, tus respuestas fueron recibidas.' };
    },
  };
}
