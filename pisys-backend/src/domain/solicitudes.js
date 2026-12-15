// Solicitudes de cargos/evaluación: responsable, fechas, observaciones y estado Pendiente -> En proceso -> Finalizada.
import { conflicto, noEncontrado, sinPermiso, validacion } from '../http/errors.js';
import { opcional, s } from '../validation/schema.js';
import { ESTADOS_SOLICITUD, TRANSICIONES_SOLICITUD } from './constantes.js';
import { normalizar, paginar, reloj } from './util.js';

export const esquemaSolicitud = s.objeto({
  titulo: s.string({ min: 3, max: 150, ejemplo: 'Equipo Comercial y Exportaciones' }),
  descripcion: opcional(s.string({ max: 4000 })),
  ubicacion: opcional(s.string({ max: 100 })),
  fechaCierre: opcional(s.fecha()),
  observacion: opcional(s.string({ max: 4000, descripcion: 'Nota interna: nunca se publica.' })),
  idEvaluador: s.entero({ min: 1, descripcion: 'Responsable de la solicitud.' }),
});
export const esquemaEstadoSolicitud = s.objeto({ estado: s.enumerado(ESTADOS_SOLICITUD) });
export const esquemaFiltroSolicitudes = s.objeto({
  estado: opcional(s.enumerado(ESTADOS_SOLICITUD)),
  idEvaluador: opcional(s.entero({ min: 1 })),
  q: opcional(s.string({ max: 100 })),
  pagina: opcional(s.entero({ min: 1 })),
  porPagina: opcional(s.entero({ min: 1, max: 50 })),
});

export function crearSolicitudes(deps, { ofertas, notif }) {
  const { sql } = deps;
  const t = reloj(deps);

  async function exigir(id) {
    const x = await sql.get('solicitudes', id);
    if (!x) throw noEncontrado('La solicitud no existe.');
    return x;
  }
  const exigirNoFinalizada = (x) => {
    if (x.estado === 'Finalizada') throw conflicto('La solicitud está finalizada y no se puede modificar.');
  };
  async function validarResponsable(id) {
    if (!(await sql.get('empleados', id))) throw validacion([{ campo: 'idEvaluador', mensaje: 'El responsable no existe.' }]);
  }
  async function resumen(x, ctx, nombres) {
    const of = await sql.find('ofertas', { idSolicitud: x.id });
    let postulaciones = 0;
    const cargos = [];
    for (const o of of) {
      postulaciones += await ctx.postulantes(o.id);
      cargos.push((await ctx.cargo(o.idCargo)).nombre);
    }
    return { ...x, responsable: nombres.get(x.idEvaluador) || null, cargos, totalOfertas: of.length, totalPostulaciones: postulaciones };
  }
  const puedeVer = (usuario, x) => usuario.rol !== 'EVALUADOR' || x.idEvaluador === usuario.id;

  return {
    async crear(d) {
      if (d.fechaCierre && d.fechaCierre < t.hoy()) throw validacion([{ campo: 'fechaCierre', mensaje: 'La fecha de cierre no puede ser anterior a hoy.' }]);
      await validarResponsable(d.idEvaluador);
      const x = await sql.insert('solicitudes', {
        titulo: d.titulo, descripcion: d.descripcion ?? null, ubicacion: d.ubicacion ?? null, fechaCierre: d.fechaCierre ?? null,
        observacion: d.observacion ?? null, idEvaluador: d.idEvaluador, publicada: false, fechaPublicacion: null, estado: 'Pendiente', fechaSolicitud: t.hoy(),
      });
      await notif.notificar({ id: d.idEvaluador, tipo: 'solicitud', titulo: 'Nueva solicitud asignada', mensaje: `Se te asignó la solicitud "${d.titulo}".`, enlace: `/solicitudes/${x.id}` });
      return this.obtener({ rol: 'ADMIN' }, x.id);
    },

    async listar(usuario, f) {
      const ctx = await ofertas.crearCtx(true);
      const nombres = new Map((await sql.find('empleados')).map((e) => [e.id, `${e.nombre} ${e.apellido}`]));
      const filtro = {};
      if (f.estado) filtro.estado = f.estado;
      const idEv = usuario.rol === 'EVALUADOR' ? usuario.id : f.idEvaluador;
      if (idEv) filtro.idEvaluador = idEv;
      const q = f.q ? normalizar(f.q) : null;
      const lista = [];
      for (const x of await sql.find('solicitudes', filtro, { orden: '-id' })) {
        if (q && !normalizar(`${x.titulo} ${x.ubicacion ?? ''} ${x.descripcion ?? ''}`).includes(q)) continue;
        lista.push(await resumen(x, ctx, nombres));
      }
      return paginar(lista, f.pagina, f.porPagina);
    },

    async obtener(usuario, id) {
      const x = await exigir(id);
      if (!puedeVer(usuario, x)) throw sinPermiso('Esta solicitud pertenece a otro evaluador.');
      const ctx = await ofertas.crearCtx();
      const nombres = new Map((await sql.find('empleados')).map((e) => [e.id, `${e.nombre} ${e.apellido}`]));
      const base = await resumen(x, ctx, nombres);
      const lista = [];
      for (const o of await sql.find('ofertas', { idSolicitud: id })) lista.push(await ofertas.vista(o, ctx));
      return { ...base, ofertas: lista };
    },

    async actualizar(id, d) {
      const x = await exigir(id);
      exigirNoFinalizada(x);
      if (d.fechaCierre && d.fechaCierre < t.hoy()) throw validacion([{ campo: 'fechaCierre', mensaje: 'La fecha de cierre no puede ser anterior a hoy.' }]);
      await validarResponsable(d.idEvaluador);
      await sql.update('solicitudes', id, {
        titulo: d.titulo, descripcion: d.descripcion ?? null, ubicacion: d.ubicacion ?? null, fechaCierre: d.fechaCierre ?? null,
        observacion: d.observacion ?? null, idEvaluador: d.idEvaluador,
      });
      return this.obtener({ rol: 'ADMIN' }, id);
    },

    async cambiarEstado(usuario, id, { estado }) {
      const x = await exigir(id);
      if (usuario.rol === 'EVALUADOR' && x.idEvaluador !== usuario.id) throw sinPermiso('Solo el responsable puede cambiar el estado de la solicitud.');
      if (x.estado === estado) return this.obtener(usuario, id);
      if (!TRANSICIONES_SOLICITUD[x.estado].includes(estado)) {
        throw conflicto(`No se puede pasar de "${x.estado}" a "${estado}".`, { permitidos: TRANSICIONES_SOLICITUD[x.estado] });
      }
      await sql.transaction(async (tx) => {
        // Al finalizar, las ofertas dejan de publicarse.
        await tx.update('solicitudes', id, estado === 'Finalizada' ? { estado, publicada: false, fechaPublicacion: null } : { estado });
      });
      await notif.notificar({ rol: 'ANALISTA', tipo: 'solicitud', titulo: 'Cambió el estado de una solicitud', mensaje: `"${x.titulo}" ahora está ${estado}.`, enlace: `/solicitudes/${id}` });
      return this.obtener(usuario, id);
    },

    /** Usado por entrevistas: la primera entrevista pone la solicitud En proceso. */
    async marcarEnProceso(tx, id) {
      const x = await tx.get('solicitudes', id);
      if (x && x.estado === 'Pendiente') await tx.update('solicitudes', id, { estado: 'En proceso' });
    },

    async eliminar(id) {
      const x = await exigir(id);
      const of = await sql.find('ofertas', { idSolicitud: id });
      for (const o of of) {
        if ((await sql.count('postulaciones', { idOferta: o.id })) > 0) throw conflicto('La solicitud tiene postulaciones y no se puede eliminar.');
      }
      await sql.transaction(async (tx) => {
        for (const o of of) {
          for (const r of await tx.find('requisitos', { idOferta: o.id })) await tx.remove('requisitos', r.id);
          await tx.remove('ofertas', o.id);
        }
        await tx.remove('solicitudes', x.id);
      });
    },
  };
}
