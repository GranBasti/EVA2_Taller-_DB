import { conflicto, noEncontrado, validacion } from '../http/errors.js';
import { opcional, s } from '../validation/schema.js';
import { iniciales, normalizar, paginar, reloj } from './util.js';
import { meta } from './documentos.js';

const TELEFONO = /^\+?[0-9 ()-]{8,20}$/;
export const esquemaCandidato = s.objeto({
  nombre: s.string({ min: 2, max: 100, ejemplo: 'Valentina' }),
  apellido: s.string({ min: 2, max: 100, ejemplo: 'Rojas' }),
  email: s.email({ ejemplo: 'valentina.rojas@correo.test' }),
  telefono: opcional(s.string({ patron: TELEFONO, mensajePatron: 'El teléfono debe tener entre 8 y 20 dígitos (puede iniciar con +).' })),
  direccion: opcional(s.string({ max: 200 })),
  resumen: opcional(s.string({ max: 1000, descripcion: 'Resumen profesional (se guarda en MongoDB).' })),
  habilidades: opcional(s.lista(s.string({ min: 2, max: 40 }), { max: 20 })),
});
export const esquemaFiltroCandidatos = s.objeto({
  q: opcional(s.string({ max: 100 })),
  origen: opcional(s.enumerado(['Ingreso interno', 'Postulación web'])),
  pagina: opcional(s.entero({ min: 1 })),
  porPagina: opcional(s.entero({ min: 1, max: 50 })),
});

export function crearCandidatos(deps, { documentos }) {
  const { sql, docs, almacen } = deps;
  const t = reloj(deps);

  async function exigir(id) {
    const c = await sql.get('candidatos', id);
    if (!c) throw noEncontrado('El candidato no existe.');
    return c;
  }
  async function guardarPerfil(idCandidato, d) {
    if (d.resumen === undefined && d.habilidades === undefined) return;
    const [perfil] = await docs.find('perfiles', { idCandidato });
    const cambios = { resumen: d.resumen ?? perfil?.resumen ?? '', habilidades: d.habilidades ?? perfil?.habilidades ?? [] };
    if (perfil) await docs.update('perfiles', perfil.id, cambios);
    else await docs.insert('perfiles', { idCandidato, experiencia: [], ...cambios });
  }
  const tarjeta = (c, extra = {}) => ({
    id: c.id, nombre: c.nombre, apellido: c.apellido, iniciales: iniciales(c.nombre, c.apellido), email: c.email,
    telefono: c.telefono, direccion: c.direccion, origen: c.origen, fechaRegistro: c.fechaRegistro, ...extra,
  });

  return {
    guardarPerfil,
    tarjeta,

    async crear(d, origen = 'Ingreso interno') {
      if ((await sql.find('candidatos', { email: d.email })).length) throw conflicto('Ya existe un candidato con ese correo.');
      const carpeta = await documentos.prepararCarpeta(null, d.nombre, d.apellido);
      let c;
      try {
        c = await sql.transaction(async (tx) => {
          const nuevo = await tx.insert('candidatos', {
            nombre: d.nombre, apellido: d.apellido, email: d.email, telefono: d.telefono ?? null, direccion: d.direccion ?? null, origen, fechaRegistro: t.ahoraISO(),
          });
          await tx.insert('carpetas', { idCandidato: nuevo.id, nombre: carpeta.nombre, ruta: carpeta.nombre, fechaCreacion: t.ahoraISO() });
          return nuevo;
        });
      } catch (err) {
        await almacen.eliminarCarpeta(carpeta.nombre);
        throw err;
      }
      await guardarPerfil(c.id, d);
      return this.obtener(c.id);
    },

    async listar(f) {
      const posts = await sql.find('postulaciones');
      const cuenta = new Map();
      for (const p of posts) cuenta.set(p.idCandidato, (cuenta.get(p.idCandidato) || 0) + 1);
      const q = f.q ? normalizar(f.q) : null;
      const lista = (await sql.find('candidatos', f.origen ? { origen: f.origen } : {}, { orden: '-id' }))
        .filter((c) => !q || normalizar(`${c.nombre} ${c.apellido} ${c.email}`).includes(q))
        .map((c) => tarjeta(c, { postulaciones: cuenta.get(c.id) || 0 }));
      return paginar(lista, f.pagina, f.porPagina);
    },

    async obtener(id) {
      const c = await exigir(id);
      const [perfil] = await docs.find('perfiles', { idCandidato: id });
      const [carpeta] = await sql.find('carpetas', { idCandidato: id });
      const documentosC = (await sql.find('documentos', { idCandidato: id })).map(meta);
      const postulaciones = await sql.find('postulaciones', { idCandidato: id });
      return tarjeta(c, {
        resumen: perfil?.resumen ?? null, habilidades: perfil?.habilidades ?? [],
        carpeta: carpeta ? { id: carpeta.id, nombre: carpeta.nombre, fechaCreacion: carpeta.fechaCreacion } : null,
        documentos: documentosC, postulaciones: postulaciones.map((p) => p.id),
      });
    },

    async actualizar(id, d) {
      await exigir(id);
      const otro = (await sql.find('candidatos', { email: d.email })).find((x) => x.id !== id);
      if (otro) throw conflicto('Ya existe otro candidato con ese correo.');
      await sql.update('candidatos', id, { nombre: d.nombre, apellido: d.apellido, email: d.email, telefono: d.telefono ?? null, direccion: d.direccion ?? null });
      await guardarPerfil(id, d);
      return this.obtener(id);
    },

    async eliminar(id) {
      await exigir(id);
      if ((await sql.count('postulaciones', { idCandidato: id })) > 0) throw conflicto('El candidato tiene postulaciones y no se puede eliminar.');
      const [carpeta] = await sql.find('carpetas', { idCandidato: id });
      await sql.transaction(async (tx) => {
        for (const d of await tx.find('documentos', { idCandidato: id })) await tx.remove('documentos', d.id);
        if (carpeta) await tx.remove('carpetas', carpeta.id);
        await tx.remove('candidatos', id);
      });
      if (carpeta) await almacen.eliminarCarpeta(carpeta.nombre);
      for (const p of await docs.find('perfiles', { idCandidato: id })) await docs.remove('perfiles', p.id);
    },
  };
}
