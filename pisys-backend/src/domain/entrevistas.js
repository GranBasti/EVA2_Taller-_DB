// Entrevistas (agenda con fecha y hora) y evaluaciones de los profesionales evaluadores.
import { conflicto, noEncontrado, sinPermiso, validacion } from '../http/errors.js';
import { opcional, s } from '../validation/schema.js';
import { HORAS_ENTREVISTA, MODALIDADES_ENTREVISTA } from './constantes.js';
import { iniciales, normalizar, promedio, reloj } from './util.js';

export const esquemaEntrevista = s.objeto({
  idPostulacion: s.entero({ min: 1 }),
  idEmpleado: s.entero({ min: 1, descripcion: 'Quien realiza la entrevista.' }),
  fecha: s.fecha(),
  hora: s.hora({ descripcion: 'Entre 08:00 y 17:30, en tramos de 30 minutos.' }),
  modalidad: s.enumerado(MODALIDADES_ENTREVISTA),
  enlace: opcional(s.string({ max: 300, patron: /^https?:\/\/\S+$/, mensajePatron: 'El enlace debe comenzar con http:// o https://.' })),
  notas: opcional(s.string({ max: 1000 })),
});
export const esquemaReprogramar = s.objeto({
  idEmpleado: s.entero({ min: 1 }),
  fecha: s.fecha(),
  hora: s.hora(),
  modalidad: s.enumerado(MODALIDADES_ENTREVISTA),
  enlace: opcional(s.string({ max: 300, patron: /^https?:\/\/\S+$/, mensajePatron: 'El enlace debe comenzar con http:// o https://.' })),
  notas: opcional(s.string({ max: 1000 })),
});
export const esquemaFiltroEntrevistas = s.objeto({
  desde: opcional(s.fecha()), hasta: opcional(s.fecha()),
  idEmpleado: opcional(s.entero({ min: 1 })), idPostulacion: opcional(s.entero({ min: 1 })),
  q: opcional(s.string({ max: 100 })),
});
export const esquemaDisponibilidad = s.objeto({ idEmpleado: s.entero({ min: 1 }), fecha: s.fecha() });
export const esquemaEvaluacion = s.objeto({
  idEntrevista: s.entero({ min: 1 }),
  calificacion: s.numero({ min: 0, max: 100 }),
  comentarios: opcional(s.string({ max: 4000 })),
});
export const esquemaEditarEvaluacion = s.objeto({
  calificacion: s.numero({ min: 0, max: 100 }),
  comentarios: opcional(s.string({ max: 4000 })),
});
export const esquemaFiltroEvaluaciones = s.objeto({ idPostulacion: opcional(s.entero({ min: 1 })), idEmpleado: opcional(s.entero({ min: 1 })) });

export function crearEntrevistas(deps, { postulaciones, solicitudes, acceso, notif }) {
  const { sql } = deps;
  const t = reloj(deps);
  const TERMINALES = ['Aprobado', 'Rechazado'];

  async function validarAgenda(d, ignorarId = null) {
    const errores = [];
    if (d.fecha < t.hoy()) errores.push({ campo: 'fecha', mensaje: 'La fecha de la entrevista no puede ser anterior a hoy.' });
    else if (d.fecha === t.hoy() && d.hora <= t.horaActual()) errores.push({ campo: 'hora', mensaje: 'La hora ya pasó.' });
    if (!HORAS_ENTREVISTA.includes(d.hora)) errores.push({ campo: 'hora', mensaje: 'Las entrevistas son entre 08:00 y 17:30, en tramos de 30 minutos.' });
    if (errores.length) throw validacion(errores);
    if (!(await sql.get('empleados', d.idEmpleado))) throw validacion([{ campo: 'idEmpleado', mensaje: 'El entrevistador no existe.' }]);
    const mismoDia = (await sql.find('entrevistas', { fecha: d.fecha, hora: d.hora })).filter((e) => e.id !== ignorarId);
    if (mismoDia.some((e) => e.idEmpleado === d.idEmpleado)) throw conflicto('El entrevistador ya tiene una entrevista a esa hora.');
    if (d.idPostulacion && mismoDia.some((e) => e.idPostulacion === d.idPostulacion)) throw conflicto('La postulación ya tiene una entrevista a esa hora.');
  }

  async function enriquecer(lista) {
    const empleados = new Map((await sql.find('empleados')).map((e) => [e.id, e]));
    const evals = new Set((await sql.find('evaluaciones')).map((e) => e.idEntrevista));
    const salida = [];
    for (const e of lista) {
      const p = await sql.get('postulaciones', e.idPostulacion);
      const c = await sql.get('candidatos', p.idCandidato);
      const o = await sql.get('ofertas', p.idOferta);
      const cargo = await sql.get('cargos', o.idCargo);
      const emp = empleados.get(e.idEmpleado);
      salida.push({
        id: e.id, fecha: e.fecha, hora: e.hora, modalidad: e.modalidad, enlace: e.enlace ?? null, notas: e.notas ?? null,
        idPostulacion: e.idPostulacion, candidato: { id: c.id, nombre: `${c.nombre} ${c.apellido}`, iniciales: iniciales(c.nombre, c.apellido) },
        cargo: cargo.nombre, entrevistador: { id: emp.id, nombre: `${emp.nombre} ${emp.apellido}` }, evaluada: evals.has(e.id),
      });
    }
    return salida;
  }

  async function exigirEntrevista(id) {
    const e = await sql.get('entrevistas', id);
    if (!e) throw noEncontrado('La entrevista no existe.');
    return e;
  }

  async function puedeEvaluar(usuario, entrevista) {
    if (usuario.rol === 'ADMIN') return true;
    if (usuario.rol !== 'EVALUADOR') return false;
    return entrevista.idEmpleado === usuario.id || (await acceso.evaluadorAsignado(usuario, entrevista.idPostulacion));
  }

  function validarNota(calificacion, comentarios) {
    // Regla del trigger trg_evaluacion_nota_fila: una nota baja debe justificarse.
    if (calificacion < 40 && (!comentarios || comentarios.trim().length < 10)) {
      throw validacion([{ campo: 'comentarios', mensaje: 'Una nota inferior a 40 debe justificarse con comentarios (mínimo 10 caracteres).' }]);
    }
  }

  return {
    async programar(d) {
      const p = await sql.get('postulaciones', d.idPostulacion);
      if (!p) throw validacion([{ campo: 'idPostulacion', mensaje: 'La postulación no existe.' }]);
      const estado = await postulaciones.estadoActual(d.idPostulacion);
      if (TERMINALES.includes(estado)) throw conflicto(`No se puede entrevistar una postulación en estado ${estado}.`);
      await validarAgenda(d);
      const e = await sql.transaction(async (tx) => {
        const nueva = await tx.insert('entrevistas', {
          idEmpleado: d.idEmpleado, idPostulacion: d.idPostulacion, fecha: d.fecha, hora: d.hora, modalidad: d.modalidad, enlace: d.enlace ?? null, notas: d.notas ?? null,
        });
        await postulaciones.asegurarEnRevision(tx, d.idPostulacion);
        const o = await tx.get('ofertas', p.idOferta);
        await solicitudes.marcarEnProceso(tx, o.idSolicitud);
        return nueva;
      });
      await notif.notificar({ id: d.idEmpleado, tipo: 'entrevista', titulo: 'Nueva entrevista', mensaje: `Tienes una entrevista el ${d.fecha} a las ${d.hora}.`, enlace: `/entrevistas/${e.id}` });
      return (await enriquecer([e]))[0];
    },

    async listar(usuario, f) {
      const where = {};
      if (f.idPostulacion) where.idPostulacion = f.idPostulacion;
      const idEmp = usuario.rol === 'EVALUADOR' ? usuario.id : f.idEmpleado;
      if (idEmp) where.idEmpleado = idEmp;
      const q = f.q ? normalizar(f.q) : null;
      const filas = (await sql.find('entrevistas', where))
        .filter((e) => (!f.desde || e.fecha >= f.desde) && (!f.hasta || e.fecha <= f.hasta))
        .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`));
      const lista = await enriquecer(filas);
      return { datos: q ? lista.filter((e) => normalizar(`${e.candidato.nombre} ${e.cargo}`).includes(q)) : lista };
    },

    async obtener(usuario, id) {
      const e = await exigirEntrevista(id);
      if (usuario.rol === 'EVALUADOR' && !(await puedeEvaluar(usuario, e))) throw sinPermiso('No estás asignado a esta entrevista.');
      return (await enriquecer([e]))[0];
    },

    /** Horarios libres de un entrevistador en una fecha (para el calendario de agendamiento). */
    async disponibilidad({ idEmpleado, fecha }) {
      if (!(await sql.get('empleados', idEmpleado))) throw noEncontrado('El entrevistador no existe.');
      const ocupadas = new Set((await sql.find('entrevistas', { idEmpleado, fecha })).map((e) => e.hora));
      const pasada = (h) => fecha < t.hoy() || (fecha === t.hoy() && h <= t.horaActual());
      return { fecha, idEmpleado, horarios: HORAS_ENTREVISTA.map((hora) => ({ hora, libre: !ocupadas.has(hora) && !pasada(hora) })) };
    },

    async reprogramar(id, d) {
      const e = await exigirEntrevista(id);
      if ((await sql.count('evaluaciones', { idEntrevista: id })) > 0) throw conflicto('La entrevista ya fue evaluada y no se puede modificar.');
      await validarAgenda({ ...d, idPostulacion: e.idPostulacion }, id);
      const nueva = await sql.update('entrevistas', id, { idEmpleado: d.idEmpleado, fecha: d.fecha, hora: d.hora, modalidad: d.modalidad, enlace: d.enlace ?? null, notas: d.notas ?? null });
      await notif.notificar({ id: d.idEmpleado, tipo: 'entrevista', titulo: 'Entrevista reprogramada', mensaje: `Nueva fecha: ${d.fecha} ${d.hora}.`, enlace: `/entrevistas/${id}` });
      return (await enriquecer([nueva]))[0];
    },

    async cancelar(id) {
      await exigirEntrevista(id);
      if ((await sql.count('evaluaciones', { idEntrevista: id })) > 0) throw conflicto('La entrevista ya fue evaluada y no se puede cancelar.');
      await sql.remove('entrevistas', id);
    },

    // ----- Evaluaciones -----
    async evaluar(usuario, d) {
      const e = await sql.get('entrevistas', d.idEntrevista);
      if (!e) throw validacion([{ campo: 'idEntrevista', mensaje: 'La entrevista no existe.' }]);
      if (!(await puedeEvaluar(usuario, e))) throw sinPermiso('Solo el evaluador asignado puede registrar esta evaluación.');
      if (e.fecha > t.hoy()) throw conflicto('La entrevista aún no se realiza.');
      if ((await sql.count('evaluaciones', { idEntrevista: e.id })) > 0) throw conflicto('Esta entrevista ya tiene una evaluación.');
      const estado = await postulaciones.estadoActual(e.idPostulacion);
      if (TERMINALES.includes(estado)) throw conflicto(`La postulación ya está en estado ${estado}.`);
      validarNota(d.calificacion, d.comentarios);
      const ev = await sql.transaction(async (tx) => {
        const nueva = await tx.insert('evaluaciones', { idEntrevista: e.id, idEmpleado: usuario.id, calificacion: d.calificacion, comentarios: d.comentarios?.trim() ?? null });
        await postulaciones.asegurarEnRevision(tx, e.idPostulacion);
        return nueva;
      });
      await notif.notificar({ rol: 'ANALISTA', tipo: 'evaluacion', titulo: 'Nueva evaluación', mensaje: `Se registró una evaluación (${d.calificacion}/100) para la postulación #${e.idPostulacion}.`, enlace: `/postulaciones/${e.idPostulacion}` });
      return ev;
    },

    async editarEvaluacion(usuario, id, d) {
      const ev = await sql.get('evaluaciones', id);
      if (!ev) throw noEncontrado('La evaluación no existe.');
      if (usuario.rol !== 'ADMIN' && ev.idEmpleado !== usuario.id) throw sinPermiso('Solo quien registró la evaluación puede editarla.');
      const e = await sql.get('entrevistas', ev.idEntrevista);
      const estado = await postulaciones.estadoActual(e.idPostulacion);
      if (TERMINALES.includes(estado)) throw conflicto(`La postulación ya está en estado ${estado}.`);
      validarNota(d.calificacion, d.comentarios);
      return sql.update('evaluaciones', id, { calificacion: d.calificacion, comentarios: d.comentarios?.trim() ?? null });
    },

    async listarEvaluaciones(usuario, f) {
      const where = {};
      if (f.idEmpleado) where.idEmpleado = f.idEmpleado;
      if (usuario.rol === 'EVALUADOR') where.idEmpleado = usuario.id;
      let lista = await sql.find('evaluaciones', where, { orden: '-id' });
      if (f.idPostulacion) {
        const ids = new Set((await sql.find('entrevistas', { idPostulacion: f.idPostulacion })).map((e) => e.id));
        lista = lista.filter((v) => ids.has(v.idEntrevista));
      }
      return { datos: lista, promedio: promedio(lista.map((v) => v.calificacion).filter((n) => n !== null)) };
    },

    async obtenerEvaluacion(usuario, id) {
      const ev = await sql.get('evaluaciones', id);
      if (!ev) throw noEncontrado('La evaluación no existe.');
      if (usuario.rol === 'EVALUADOR' && ev.idEmpleado !== usuario.id) throw sinPermiso('Esta evaluación pertenece a otro evaluador.');
      return ev;
    },
  };
}
