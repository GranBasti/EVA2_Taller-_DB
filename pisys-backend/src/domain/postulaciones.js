import { conflicto, noEncontrado, sinPermiso, validacion } from '../http/errors.js';
import { opcional, s } from '../validation/schema.js';
import { ESTADOS_POSTULACION, TRANSICIONES_POSTULACION } from './constantes.js';
import { meta } from './documentos.js';
import { nombreSeguro, validarCv } from './documentos.js';
import { iniciales, normalizar, paginar, promedio, reloj } from './util.js';

const TELEFONO = /^\+?[0-9 ()-]{8,20}$/;
export const esquemaPostulacionPublica = s.objeto({
  idOferta: s.entero({ min: 1 }),
  nombre: s.string({ min: 2, max: 100 }),
  apellido: s.string({ min: 2, max: 100 }),
  email: s.email(),
  telefono: s.string({ patron: TELEFONO, mensajePatron: 'El teléfono debe tener entre 8 y 20 dígitos (puede iniciar con +).' }),
  direccion: opcional(s.string({ max: 200 })),
  resumen: opcional(s.string({ max: 1000 })),
  habilidades: opcional(s.string({ max: 600, descripcion: 'Habilidades separadas por coma.' })),
  aceptaTerminos: s.bool({ descripcion: 'Debe ser true: el postulante acepta el tratamiento de sus datos.' }),
});
export const esquemaVincular = s.objeto({ idCandidato: s.entero({ min: 1 }), idOferta: s.entero({ min: 1 }) });
export const esquemaEstadoPostulacion = s.objeto({
  estado: s.enumerado(ESTADOS_POSTULACION),
  motivo: opcional(s.string({ max: 500 })),
});
export const esquemaFiltroPostulaciones = s.objeto({
  estado: opcional(s.enumerado(ESTADOS_POSTULACION)),
  idOferta: opcional(s.entero({ min: 1 })),
  idCandidato: opcional(s.entero({ min: 1 })),
  q: opcional(s.string({ max: 100 })),
  pagina: opcional(s.entero({ min: 1 })),
  porPagina: opcional(s.entero({ min: 1, max: 50 })),
});

export function crearPostulaciones(deps, { ofertas, documentos, candidatos, acceso, notif }) {
  const { sql, docs, almacen, config } = deps;
  const t = reloj(deps);

  /** Estado actual = último registro del historial (igual que la vista vw_estado_actual de Oracle). */
  async function historialDe(store, idPostulacion) {
    const estados = new Map((await store.find('estados')).map((e) => [e.id, e.nombre]));
    const filas = (await store.find('historial', { idPostulacion })).sort((a, b) => (a.fechaCambio === b.fechaCambio ? a.id - b.id : a.fechaCambio < b.fechaCambio ? -1 : 1));
    return filas.map((h) => ({ estado: estados.get(h.idEstado), fecha: h.fechaCambio }));
  }
  const estadoActual = async (store, id) => (await historialDe(store, id)).at(-1)?.estado ?? null;

  async function registrar(store, idPostulacion, nombreEstado) {
    const e = (await store.find('estados')).find((x) => x.nombre === nombreEstado);
    await store.insert('historial', { idPostulacion, idEstado: e.id, fechaCambio: t.ahoraISO() });
  }

  async function exigir(id) {
    const p = await sql.get('postulaciones', id);
    if (!p) throw noEncontrado('La postulación no existe.');
    return p;
  }

  async function crearPostulacion(tx, idCandidato, idOferta) {
    const p = await tx.insert('postulaciones', { idCandidato, idOferta, fechaPostulacion: t.ahoraISO() });
    await registrar(tx, p.id, 'Postulado');
    return p;
  }

  return {
    estadoActual: (id, store = sql) => estadoActual(store, id),
    historialDe: (id) => historialDe(sql, id),
    registrar,
    /** Regla del trigger trg_evaluacion_estado_fila: la primera actividad pasa la postulación a En Revisión. */
    async asegurarEnRevision(tx, idPostulacion) {
      if ((await estadoActual(tx, idPostulacion)) === 'Postulado') await registrar(tx, idPostulacion, 'En Revisión');
    },

    async postularPublico(campos, archivo) {
      if (campos.aceptaTerminos !== true) throw validacion([{ campo: 'aceptaTerminos', mensaje: 'Debes aceptar el tratamiento de tus datos para postular.' }]);
      const { ext, mime } = validarCv(archivo, config.maxCvBytes);
      const oferta = await sql.get('ofertas', campos.idOferta);
      const vista = oferta ? await ofertas.vista(oferta, await ofertas.crearCtx()) : null;
      if (!vista?.vigente) throw noEncontrado('La oferta no existe o ya no está disponible.');

      const [existente] = await sql.find('candidatos', { email: campos.email });
      if (existente && (await sql.find('postulaciones', { idCandidato: existente.id, idOferta: oferta.id })).length) {
        throw conflicto('Ya postulaste a esta oferta con este correo.');
      }
      const carpeta = await documentos.prepararCarpeta(existente?.id, campos.nombre, campos.apellido);
      const ruta = await documentos.escribirCv(carpeta.nombre, archivo, ext);
      let resultado;
      try {
        resultado = await sql.transaction(async (tx) => {
          const cand = existente ?? (await tx.insert('candidatos', {
            nombre: campos.nombre, apellido: campos.apellido, email: campos.email, telefono: campos.telefono,
            direccion: campos.direccion ?? null, origen: 'Postulación web', fechaRegistro: t.ahoraISO(),
          }));
          if (carpeta.nueva) await tx.insert('carpetas', { idCandidato: cand.id, nombre: carpeta.nombre, ruta: carpeta.nombre, fechaCreacion: t.ahoraISO() });
          const p = await crearPostulacion(tx, cand.id, oferta.id);
          await tx.insert('documentos', {
            idCandidato: cand.id, idEvaluacion: null, idPostulacion: p.id, categoria: 'Currículum', nombreArchivo: nombreSeguro(archivo.nombreArchivo),
            tipoMime: mime, tamano: archivo.datos.length, rutaArchivo: ruta, fechaCarga: t.ahoraISO(),
          });
          return { idCandidato: cand.id, idPostulacion: p.id };
        });
      } catch (err) {
        await almacen.eliminarArchivo(ruta);
        if (carpeta.nueva) await almacen.eliminarCarpeta(carpeta.nombre);
        throw err;
      }
      if (!existente) {
        const habilidades = campos.habilidades ? campos.habilidades.split(',').map((x) => x.trim()).filter((x) => x.length >= 2).slice(0, 20) : undefined;
        await candidatos.guardarPerfil(resultado.idCandidato, { resumen: campos.resumen, habilidades });
      }
      await notif.notificar({
        rol: 'ANALISTA', tipo: 'postulacion', titulo: 'Nueva postulación', mensaje: `${campos.nombre} ${campos.apellido} postuló a "${vista.cargo}".`,
        enlace: `/postulaciones/${resultado.idPostulacion}`,
      });
      return {
        idPostulacion: resultado.idPostulacion, idCandidato: resultado.idCandidato, oferta: { id: vista.id, cargo: vista.cargo },
        estado: 'Postulado', carpeta: carpeta.nombre, cv: { nombreArchivo: nombreSeguro(archivo.nombreArchivo), tamano: archivo.datos.length },
        mensaje: 'Recibimos tu postulación. Revisaremos tus antecedentes y te contactaremos.',
      };
    },

    async vincular({ idCandidato, idOferta }) {
      if (!(await sql.get('candidatos', idCandidato))) throw validacion([{ campo: 'idCandidato', mensaje: 'El candidato no existe.' }]);
      const oferta = await sql.get('ofertas', idOferta);
      if (!oferta) throw validacion([{ campo: 'idOferta', mensaje: 'La oferta no existe.' }]);
      const vista = await ofertas.vista(oferta, await ofertas.crearCtx());
      if (!vista.vigente) throw conflicto('Solo se puede postular a ofertas publicadas y vigentes.'); // regla de trg_postulacion_oferta
      if ((await sql.find('postulaciones', { idCandidato, idOferta })).length) throw conflicto('El candidato ya está postulado a esta oferta.');
      const p = await sql.transaction((tx) => crearPostulacion(tx, idCandidato, idOferta));
      return this.obtener({ rol: 'ADMIN' }, p.id);
    },

    async listar(usuario, f) {
      const where = {};
      if (f.idOferta) where.idOferta = f.idOferta;
      if (f.idCandidato) where.idCandidato = f.idCandidato;
      const cands = new Map((await sql.find('candidatos')).map((c) => [c.id, c]));
      const ctx = await ofertas.crearCtx(true);
      const historial = await sql.find('historial');
      const estados = new Map((await sql.find('estados')).map((e) => [e.id, e.nombre]));
      const ultimo = new Map();
      for (const h of historial.sort((a, b) => (a.fechaCambio === b.fechaCambio ? a.id - b.id : a.fechaCambio < b.fechaCambio ? -1 : 1))) ultimo.set(h.idPostulacion, estados.get(h.idEstado));
      const entrevistas = await sql.find('entrevistas');
      const docsCv = await sql.find('documentos');
      let permitidas = null;
      if (usuario.rol === 'EVALUADOR') {
        permitidas = new Set(entrevistas.filter((e) => e.idEmpleado === usuario.id).map((e) => e.idPostulacion));
        for (const sol of await sql.find('solicitudes', { idEvaluador: usuario.id })) {
          for (const o of await sql.find('ofertas', { idSolicitud: sol.id })) for (const p of await sql.find('postulaciones', { idOferta: o.id })) permitidas.add(p.id);
        }
      }
      const q = f.q ? normalizar(f.q) : null;
      const lista = [];
      for (const p of await sql.find('postulaciones', where, { orden: '-id' })) {
        if (permitidas && !permitidas.has(p.id)) continue;
        const estado = ultimo.get(p.id) ?? null;
        if (f.estado && estado !== f.estado) continue;
        const c = cands.get(p.idCandidato);
        const o = await ofertas.vista(await sql.get('ofertas', p.idOferta), ctx);
        if (q && !normalizar(`${c.nombre} ${c.apellido} ${c.email} ${o.cargo}`).includes(q)) continue;
        lista.push({
          id: p.id, fechaPostulacion: p.fechaPostulacion, estado,
          candidato: { id: c.id, nombre: c.nombre, apellido: c.apellido, iniciales: iniciales(c.nombre, c.apellido), email: c.email },
          oferta: { id: o.id, cargo: o.cargo, categoria: o.categoria, ubicacion: o.ubicacion, modalidad: o.modalidad },
          entrevistas: entrevistas.filter((e) => e.idPostulacion === p.id).length,
          tieneCv: docsCv.some((d) => d.idPostulacion === p.id),
        });
      }
      return paginar(lista, f.pagina, f.porPagina);
    },

    async obtener(usuario, id) {
      const p = await exigir(id);
      await acceso.exigirPostulacion(usuario, id);
      const c = await sql.get('candidatos', p.idCandidato);
      const o = await ofertas.vista(await sql.get('ofertas', p.idOferta), await ofertas.crearCtx());
      const historial = await historialDe(sql, id);
      const entrevistas = await sql.find('entrevistas', { idPostulacion: id }, { orden: 'fecha' });
      const evals = [];
      for (const e of entrevistas) evals.push(...(await sql.find('evaluaciones', { idEntrevista: e.id })));
      const asignaciones = await docs.find('asignaciones', { idPostulacion: id });
      const resultados = await docs.find('resultados_pruebas', { idPostulacion: id });
      const informes = await docs.find('informes_ia', { idPostulacion: id });
      return {
        id, fechaPostulacion: p.fechaPostulacion, estado: historial.at(-1)?.estado ?? null, historial,
        candidato: await candidatos.obtener(c.id),
        oferta: { id: o.id, cargo: o.cargo, categoria: o.categoria, ubicacion: o.ubicacion, modalidad: o.modalidad, cupos: o.cupos, requisitos: o.requisitos },
        documentos: (await sql.find('documentos', { idPostulacion: id })).map(meta),
        entrevistas: entrevistas.map((e) => ({ id: e.id, fecha: e.fecha, hora: e.hora, modalidad: e.modalidad, idEmpleado: e.idEmpleado, evaluada: evals.some((v) => v.idEntrevista === e.id) })),
        evaluaciones: evals.map((v) => ({ id: v.id, idEntrevista: v.idEntrevista, calificacion: v.calificacion, comentarios: v.comentarios })),
        promedioEvaluaciones: promedio(evals.map((v) => v.calificacion).filter((n) => n !== null)),
        pruebas: {
          asignadas: asignaciones.map((a) => ({ id: a.id, plantillaId: a.plantillaId, estado: a.estado, expira: a.expira, creada: a.creada })),
          resultados: resultados.map((r) => ({ id: r.id, plantillaId: r.plantillaId, puntajes: r.puntajes, fecha: r.fecha })),
        },
        informesIA: informes.map((i) => ({ id: i.id, tipo: i.tipo, modelo: i.modelo, fecha: i.fecha, revision: i.revision })),
      };
    },

    async cambiarEstado(usuario, id, { estado, motivo }) {
      const p = await exigir(id);
      const actual = await estadoActual(sql, id);
      if (actual === estado) throw conflicto(`La postulación ya está en "${estado}".`);
      if (!TRANSICIONES_POSTULACION[actual].includes(estado)) {
        throw conflicto(`No se puede pasar de "${actual}" a "${estado}".`, { permitidos: TRANSICIONES_POSTULACION[actual] });
      }
      if (estado === 'Aprobado') {
        const o = await sql.get('ofertas', p.idOferta);
        let aprobados = 0;
        for (const x of await sql.find('postulaciones', { idOferta: o.id })) if ((await estadoActual(sql, x.id)) === 'Aprobado') aprobados += 1;
        if (aprobados >= o.cupos) throw conflicto(`La oferta ya completó sus ${o.cupos} cupo(s).`);
      }
      await sql.transaction((tx) => registrar(tx, id, estado));
      await docs.insert('bitacora', { accion: 'CAMBIO_ESTADO', usuarioId: usuario.id, idPostulacion: id, de: actual, a: estado, motivo: motivo ?? null, fecha: t.ahoraISO() });
      await notif.notificar({ rol: 'ANALISTA', tipo: 'postulacion', titulo: 'Cambio de estado', mensaje: `La postulación #${id} pasó de ${actual} a ${estado}.`, enlace: `/postulaciones/${id}` });
      return { id, estado, historial: await historialDe(sql, id) };
    },
  };
}
