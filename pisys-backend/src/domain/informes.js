// Informes de apoyo con IA + ranking orientativo. Reglas: datos anónimos hacia el proveedor, criterios y limitaciones visibles,
// y revisión humana obligatoria antes de que un informe se considere "aceptado".
import { conflicto, noEncontrado, servicioNoDisponible } from '../http/errors.js';
import { FormatoIAError, validarAdecuacion, validarPreguntas, validarResumen } from '../ai/validar.js';
import { s } from '../validation/schema.js';
import { promedio, reloj } from './util.js';

export const TIPOS_INFORME = ['resumen', 'preguntas', 'adecuacion'];
export const esquemaGenerarInforme = s.objeto({ idPostulacion: s.entero({ min: 1 }), tipo: s.enumerado(TIPOS_INFORME) });
export const esquemaRevision = s.objeto({
  decision: s.enumerado(['aceptado', 'rechazado']),
  comentario: s.string({ min: 10, max: 1000, descripcion: 'Justificación de la persona que revisa (mínimo 10 caracteres).' }),
});

export const LIMITACIONES = [
  'Es una ayuda orientativa generada por un modelo de IA: puede contener errores u omisiones.',
  'Solo considera los datos declarados en el perfil y los requisitos de la oferta; no lee ni verifica el CV.',
  'No evalúa personalidad, trayectoria completa ni potencial, y puede reflejar sesgos del modelo.',
  'No es una decisión de selección: debe ser revisada por una persona antes de usarse.',
];
const CRITERIOS_GENERALES = ['Coincidencia entre los requisitos de la oferta y las habilidades/experiencia declaradas.'];

const anonimizar = (t = '') => String(t).replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[correo]').replace(/\+?\d[\d ()-]{7,}\d/g, '[teléfono]').slice(0, 1500);

export function crearInformes(deps, { ofertas, acceso }) {
  const { sql, docs, ia } = deps;
  const t = reloj(deps);

  const vista = (i) => ({
    id: i.id, idPostulacion: i.idPostulacion, tipo: i.tipo, proveedor: i.proveedor, modelo: i.modelo, fecha: i.fecha,
    contenido: i.contenido, criterios: i.criterios, limitaciones: LIMITACIONES, revision: i.revision,
    advertencia: i.revision.estado === 'pendiente' ? 'Pendiente de revisión humana: no usar para decidir hasta que una persona lo revise.' : null,
  });
  const GENERADORES = {
    resumen: (e) => ia.resumen(e).then(validarResumen),
    preguntas: (e) => ia.preguntas(e).then(validarPreguntas),
    adecuacion: (e) => ia.adecuacion(e).then(validarAdecuacion),
  };

  return {
    async generar(usuario, { idPostulacion, tipo }) {
      const post = await sql.get('postulaciones', idPostulacion);
      if (!post) throw noEncontrado('La postulación no existe.');
      const [perfil] = await docs.find('perfiles', { idCandidato: post.idCandidato });
      const v = await ofertas.vista(await sql.get('ofertas', post.idOferta), await ofertas.crearCtx());
      const entrada = {
        perfil: { resumen: anonimizar(perfil?.resumen), habilidades: (perfil?.habilidades || []).map(anonimizar), experiencia: (perfil?.experiencia || []).map((e) => ({ cargo: anonimizar(e.cargo), anios: e.anios })) },
        oferta: { cargo: v.cargo, categoria: v.categoria, requisitos: v.requisitos, funciones: v.funciones },
      };
      let contenido;
      try {
        contenido = await GENERADORES[tipo](entrada);
      } catch (err) {
        if (err.status) throw err;
        if (err instanceof FormatoIAError) throw servicioNoDisponible(`La IA devolvió un informe con formato inválido (${err.message}). Intenta de nuevo.`);
        throw servicioNoDisponible('No se pudo generar el informe con IA.');
      }
      const criterios = tipo === 'adecuacion' ? contenido.criterios.map((c) => c.criterio) : CRITERIOS_GENERALES;
      const i = await docs.insert('informes_ia', {
        idPostulacion, tipo, proveedor: ia.nombre, modelo: ia.modelo, contenido, criterios, creadoPor: usuario.id, fecha: t.ahoraISO(), revision: { estado: 'pendiente' },
      });
      await docs.insert('bitacora', { accion: 'GENERA_INFORME_IA', usuarioId: usuario.id, idPostulacion, informeId: i.id, tipo, fecha: t.ahoraISO() });
      return vista(i);
    },
    async listar(usuario, idPostulacion) {
      await acceso.exigirPostulacion(usuario, idPostulacion);
      return { datos: (await docs.find('informes_ia', { idPostulacion }, { orden: '-fecha' })).map(vista) };
    },
    async obtener(usuario, id) {
      const i = await docs.get('informes_ia', id);
      if (!i) throw noEncontrado('El informe no existe.');
      await acceso.exigirPostulacion(usuario, i.idPostulacion);
      return vista(i);
    },
    async revisar(usuario, id, { decision, comentario }) {
      const i = await docs.get('informes_ia', id);
      if (!i) throw noEncontrado('El informe no existe.');
      if (i.revision.estado !== 'pendiente') throw conflicto('El informe ya fue revisado.');
      const act = await docs.update('informes_ia', id, { revision: { estado: decision, por: usuario.id, comentario: comentario.trim(), fecha: t.ahoraISO() } });
      await docs.insert('bitacora', { accion: 'REVISA_INFORME_IA', usuarioId: usuario.id, informeId: id, decision, fecha: t.ahoraISO() });
      return vista(act);
    },

    /** Ranking orientativo por oferta: promedio de evaluaciones de entrevista + ICAR + SJT. IPIP-NEO no puntúa (no hay "mejor" personalidad). */
    async ranking(usuario, idOferta) {
      const o = await sql.get('ofertas', idOferta);
      if (!o) throw noEncontrado('La oferta no existe.');
      const filas = [];
      for (const p of await sql.find('postulaciones', { idOferta })) {
        if (!(await acceso.puedePostulacion(usuario, p.id))) continue;
        const c = await sql.get('candidatos', p.idCandidato);
        const evals = [];
        for (const e of await sql.find('entrevistas', { idPostulacion: p.id })) evals.push(...(await sql.find('evaluaciones', { idEntrevista: e.id })));
        const notaEval = promedio(evals.map((x) => x.calificacion).filter((n) => n !== null));
        const [res] = await docs.find('resultados_pruebas', { idPostulacion: p.id }, { orden: '-fecha' });
        const icar = res?.puntajes?.icar?.porcentaje ?? null;
        const sjt = res?.puntajes?.sjt?.porcentaje ?? null;
        const comps = [notaEval, icar, sjt].filter((n) => n !== null);
        filas.push({
          idPostulacion: p.id, candidato: { id: c.id, nombre: c.nombre, apellido: c.apellido },
          componentes: { evaluaciones: notaEval, icar, sjt }, puntajeCompuesto: promedio(comps), componentesUsados: comps.length,
        });
      }
      filas.sort((a, b) => (b.puntajeCompuesto ?? -1) - (a.puntajeCompuesto ?? -1));
      return {
        datos: filas.map((f, i) => ({ posicion: i + 1, ...f })),
        nota: 'Ranking orientativo (promedio de evaluaciones, ICAR y SJT disponibles). No es una decisión: la selección la realiza una persona.',
      };
    },
  };
}
