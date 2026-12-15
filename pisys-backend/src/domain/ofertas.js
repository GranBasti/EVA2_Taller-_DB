// Ofertas laborales = cargo ofertado (Detalle_Solicitud_Cargo) + su solicitud (Solicitud_Cargo) + requisitos.
import { conflicto, noEncontrado, validacion } from '../http/errors.js';
import { opcional, s } from '../validation/schema.js';
import { CATEGORIAS, MODALIDADES } from './constantes.js';
import { normalizar, paginar, reloj } from './util.js';

export const esquemaOferta = s.objeto({
  idSolicitud: opcional(s.entero({ min: 1, descripcion: 'Si se omite, se crea una solicitud nueva para la oferta.' })),
  idEvaluador: opcional(s.entero({ min: 1, descripcion: 'Responsable (evaluador). Obligatorio si se crea una solicitud nueva y quien crea no es evaluador.' })),
  cargo: s.string({ min: 3, max: 100, ejemplo: 'Supervisor/a de Calidad' }),
  categoria: s.enumerado(CATEGORIAS),
  ubicacion: s.string({ min: 2, max: 100, ejemplo: 'Puerto Montt' }),
  modalidad: s.enumerado(MODALIDADES),
  cupos: s.entero({ min: 1, max: 999 }),
  descripcion: s.string({ min: 20, max: 2000 }),
  funciones: s.lista(s.string({ min: 3, max: 300 }), { min: 1, max: 20 }),
  requisitos: s.lista(s.string({ min: 3, max: 300 }), { min: 1, max: 20 }),
  beneficios: opcional(s.lista(s.string({ min: 3, max: 200 }), { max: 20 })),
  sueldoMin: opcional(s.numero({ min: 0 })),
  sueldoMax: opcional(s.numero({ min: 0 })),
  fechaCierre: opcional(s.fecha()),
});

export const esquemaFiltroOfertas = s.objeto({
  q: opcional(s.string({ max: 100 })),
  categoria: opcional(s.enumerado(CATEGORIAS)),
  modalidad: opcional(s.enumerado(MODALIDADES)),
  ubicacion: opcional(s.string({ max: 100 })),
  estado: opcional(s.enumerado(['publicada', 'borrador', 'cerrada'])),
  idSolicitud: opcional(s.entero({ min: 1 })),
  pagina: opcional(s.entero({ min: 1 })),
  porPagina: opcional(s.entero({ min: 1, max: 50 })),
});

export function crearOfertas(deps, { notif }) {
  const { sql } = deps;
  const t = reloj(deps);

  /** Cache de lecturas; con precargar=true trae las tablas completas de una vez (listados). */
  async function crearCtx(precargar = false) {
    const c = { solicitudes: new Map(), cargos: new Map(), requisitos: new Map(), conteo: new Map() };
    if (precargar) {
      for (const x of await sql.find('solicitudes')) c.solicitudes.set(x.id, x);
      for (const x of await sql.find('cargos')) c.cargos.set(x.id, x);
      for (const x of await sql.find('requisitos', {}, { orden: 'orden' })) c.requisitos.set(x.idOferta, [...(c.requisitos.get(x.idOferta) || []), x]);
      for (const p of await sql.find('postulaciones')) c.conteo.set(p.idOferta, (c.conteo.get(p.idOferta) || 0) + 1);
    }
    c.precargado = precargar;
    c.solicitud = async (id) => c.solicitudes.get(id) ?? (c.solicitudes.set(id, await sql.get('solicitudes', id)), c.solicitudes.get(id));
    c.cargo = async (id) => c.cargos.get(id) ?? (c.cargos.set(id, await sql.get('cargos', id)), c.cargos.get(id));
    c.req = async (id) => (c.precargado ? c.requisitos.get(id) || [] : sql.find('requisitos', { idOferta: id }, { orden: 'orden' }));
    c.postulantes = async (id) => (c.precargado ? c.conteo.get(id) || 0 : sql.count('postulaciones', { idOferta: id }));
    return c;
  }

  const vigente = (v) => v.publicada && (!v.fechaCierre || v.fechaCierre >= t.hoy());

  async function vista(o, ctx) {
    const sol = await ctx.solicitud(o.idSolicitud);
    const cargo = await ctx.cargo(o.idCargo);
    const reqs = await ctx.req(o.id);
    const v = {
      id: o.id, idSolicitud: o.idSolicitud, idCargo: o.idCargo, cargo: cargo.nombre, categoria: cargo.categoria,
      ubicacion: sol.ubicacion, modalidad: o.modalidad, cupos: o.cupos, descripcion: o.descripcion,
      funciones: o.funciones || [], requisitos: reqs.map((r) => r.texto), beneficios: o.beneficios || [],
      sueldoMin: o.sueldoMin ?? null, sueldoMax: o.sueldoMax ?? null,
      publicada: sol.publicada, fechaPublicacion: sol.fechaPublicacion, fechaCierre: sol.fechaCierre,
      estadoSolicitud: sol.estado, idEvaluador: sol.idEvaluador,
    };
    v.vigente = vigente(v);
    return v;
  }

  async function asegurarCargo(nombre, categoria) {
    const existente = (await sql.find('cargos')).find((c) => normalizar(c.nombre) === normalizar(nombre));
    if (!existente) return sql.insert('cargos', { nombre, categoria });
    if (existente.categoria !== categoria) return sql.update('cargos', existente.id, { categoria });
    return existente;
  }

  function validarNegocio(d) {
    const errores = [];
    if (d.sueldoMin !== undefined && d.sueldoMax !== undefined && d.sueldoMin > d.sueldoMax) errores.push({ campo: 'sueldoMax', mensaje: 'El sueldo máximo no puede ser menor que el mínimo.' });
    if (d.fechaCierre && d.fechaCierre < t.hoy()) errores.push({ campo: 'fechaCierre', mensaje: 'La fecha de cierre no puede ser anterior a hoy.' });
    if (errores.length) throw validacion(errores);
  }

  async function exigirOferta(id) {
    const o = await sql.get('ofertas', id);
    if (!o) throw noEncontrado('La oferta no existe.');
    return o;
  }

  return {
    vigente, vista, crearCtx,

    async crear(usuario, d) {
      validarNegocio(d);
      let idSolicitud = d.idSolicitud;
      if (idSolicitud) {
        const sol = await sql.get('solicitudes', idSolicitud);
        if (!sol) throw validacion([{ campo: 'idSolicitud', mensaje: 'La solicitud no existe.' }]);
        if (sol.estado === 'Finalizada') throw conflicto('La solicitud está finalizada y no admite nuevas ofertas.');
      } else {
        const idEvaluador = d.idEvaluador ?? (usuario.rol === 'EVALUADOR' ? usuario.id : undefined);
        if (!idEvaluador) throw validacion([{ campo: 'idEvaluador', mensaje: 'Indica el responsable (evaluador) de la solicitud.' }]);
        const ev = await sql.get('empleados', idEvaluador);
        if (!ev) throw validacion([{ campo: 'idEvaluador', mensaje: 'El responsable no existe.' }]);
      }
      const id = await sql.transaction(async (tx) => {
        const cargo = await asegurarCargo(d.cargo, d.categoria);
        if (!idSolicitud) {
          const sol = await tx.insert('solicitudes', {
            titulo: d.cargo, descripcion: d.descripcion, ubicacion: d.ubicacion, fechaCierre: d.fechaCierre ?? null, observacion: null,
            idEvaluador: d.idEvaluador ?? usuario.id, publicada: false, fechaPublicacion: null, estado: 'Pendiente', fechaSolicitud: t.hoy(),
          });
          idSolicitud = sol.id;
        } else if ((await tx.find('ofertas', { idSolicitud, idCargo: cargo.id })).length) {
          throw conflicto('Ese cargo ya está ofertado en la solicitud.');
        }
        const o = await tx.insert('ofertas', {
          idSolicitud, idCargo: cargo.id, descripcion: d.descripcion, modalidad: d.modalidad, cupos: d.cupos,
          funciones: d.funciones, beneficios: d.beneficios ?? [], sueldoMin: d.sueldoMin ?? null, sueldoMax: d.sueldoMax ?? null,
        });
        for (const [i, texto] of d.requisitos.entries()) await tx.insert('requisitos', { idOferta: o.id, orden: i + 1, texto });
        return o.id;
      });
      return this.obtener(id);
    },

    async obtener(id) {
      return vista(await exigirOferta(id), await crearCtx());
    },

    async editar(id, d) {
      const o = await exigirOferta(id);
      const sol = await sql.get('solicitudes', o.idSolicitud);
      if (sol.estado === 'Finalizada') throw conflicto('La solicitud está finalizada: la oferta ya no se puede editar.');
      validarNegocio(d);
      await sql.transaction(async (tx) => {
        const cargo = await asegurarCargo(d.cargo, d.categoria);
        const otras = await tx.find('ofertas', { idSolicitud: o.idSolicitud, idCargo: cargo.id });
        if (otras.some((x) => x.id !== o.id)) throw conflicto('Ese cargo ya está ofertado en la solicitud.');
        await tx.update('ofertas', o.id, {
          idCargo: cargo.id, descripcion: d.descripcion, modalidad: d.modalidad, cupos: d.cupos, funciones: d.funciones,
          beneficios: d.beneficios ?? [], sueldoMin: d.sueldoMin ?? null, sueldoMax: d.sueldoMax ?? null,
        });
        await tx.update('solicitudes', sol.id, { ubicacion: d.ubicacion, fechaCierre: d.fechaCierre ?? null });
        for (const r of await tx.find('requisitos', { idOferta: o.id })) await tx.remove('requisitos', r.id);
        for (const [i, texto] of d.requisitos.entries()) await tx.insert('requisitos', { idOferta: o.id, orden: i + 1, texto });
      });
      return this.obtener(id);
    },

    /** Publicar = publicar la solicitud (todas sus ofertas). Regla del trigger trg_solicitud_publicar. */
    async publicar(usuario, id) {
      const o = await exigirOferta(id);
      const sol = await sql.get('solicitudes', o.idSolicitud);
      if (sol.estado === 'Finalizada') throw conflicto('La solicitud está finalizada: no se puede publicar.');
      if (sol.fechaCierre && sol.fechaCierre < t.hoy()) throw conflicto('La fecha de cierre ya venció. Edita la oferta antes de publicarla.');
      for (const x of await sql.find('ofertas', { idSolicitud: sol.id })) {
        if ((await sql.count('requisitos', { idOferta: x.id })) === 0) throw conflicto('Todos los cargos de la solicitud deben tener requisitos antes de publicar.');
      }
      if (!sol.publicada) {
        await sql.update('solicitudes', sol.id, { publicada: true, fechaPublicacion: t.ahoraISO() });
        await notif.notificar({ rol: 'ANALISTA', tipo: 'oferta', titulo: 'Oferta publicada', mensaje: `${usuario.nombre} publicó una oferta (#${id}).`, enlace: `/ofertas/${id}` });
      }
      return this.obtener(id);
    },

    async despublicar(id) {
      const o = await exigirOferta(id);
      const sol = await sql.get('solicitudes', o.idSolicitud);
      if (sol.publicada) await sql.update('solicitudes', sol.id, { publicada: false, fechaPublicacion: null });
      return this.obtener(id);
    },

    async eliminar(id) {
      const o = await exigirOferta(id);
      if ((await sql.count('postulaciones', { idOferta: id })) > 0) throw conflicto('La oferta tiene postulaciones: despublícala en vez de eliminarla.');
      await sql.transaction(async (tx) => {
        for (const r of await tx.find('requisitos', { idOferta: id })) await tx.remove('requisitos', r.id);
        await tx.remove('ofertas', id);
        const sol = await tx.get('solicitudes', o.idSolicitud);
        if (sol.estado === 'Pendiente' && (await tx.count('ofertas', { idSolicitud: sol.id })) === 0) await tx.remove('solicitudes', sol.id);
      });
    },

    async listarInterno(f) {
      const ctx = await crearCtx(true);
      let lista = [];
      for (const o of await sql.find('ofertas', f.idSolicitud ? { idSolicitud: f.idSolicitud } : {}, { orden: '-id' })) {
        const v = await vista(o, ctx);
        v.postulaciones = await ctx.postulantes(o.id);
        lista.push(v);
      }
      lista = filtrar(lista, f);
      if (f.estado) {
        const hoy = t.hoy();
        lista = lista.filter((v) => (f.estado === 'publicada' ? v.vigente : f.estado === 'borrador' ? !v.publicada : v.publicada && v.fechaCierre && v.fechaCierre < hoy));
      }
      return paginar(lista, f.pagina, f.porPagina);
    },

    async listarPublico(f) {
      const ctx = await crearCtx(true);
      const todas = [];
      for (const o of await sql.find('ofertas')) {
        const v = await vista(o, ctx);
        if (v.vigente) todas.push(v);
      }
      todas.sort((a, b) => (a.fechaPublicacion < b.fechaPublicacion ? 1 : -1));
      const filtradas = filtrar(todas, f);
      const categorias = CATEGORIAS.map((c) => ({ categoria: c, total: todas.filter((v) => v.categoria === c).length })).filter((c) => c.total > 0);
      const pag = paginar(filtradas.map(tarjetaPublica), f.pagina, f.porPagina);
      return { ...pag, categorias };
    },

    async detallePublico(id) {
      const o = await sql.get('ofertas', id);
      if (!o) throw noEncontrado('La oferta no existe o ya no está disponible.');
      const v = await vista(o, await crearCtx());
      if (!v.vigente) throw noEncontrado('La oferta no existe o ya no está disponible.');
      const { idEvaluador, estadoSolicitud, idSolicitud, idCargo, publicada, ...publica } = v;
      return publica;
    },
  };

  function filtrar(lista, f) {
    const q = f.q ? normalizar(f.q) : null;
    return lista.filter((v) => {
      if (f.categoria && v.categoria !== f.categoria) return false;
      if (f.modalidad && v.modalidad !== f.modalidad) return false;
      if (f.ubicacion && !normalizar(v.ubicacion).includes(normalizar(f.ubicacion))) return false;
      if (q && !normalizar([v.cargo, v.categoria, v.ubicacion, v.descripcion, ...v.requisitos].join(' ')).includes(q)) return false;
      return true;
    });
  }
}

function tarjetaPublica(v) {
  return {
    id: v.id, cargo: v.cargo, categoria: v.categoria, ubicacion: v.ubicacion, modalidad: v.modalidad, cupos: v.cupos,
    fechaPublicacion: v.fechaPublicacion, fechaCierre: v.fechaCierre, sueldoMin: v.sueldoMin, sueldoMax: v.sueldoMax,
    resumen: v.descripcion.length > 160 ? `${v.descripcion.slice(0, 157)}...` : v.descripcion,
  };
}
