// Panel principal: contadores, serie semanal y alertas. El evaluador solo ve lo que le corresponde.
import { reloj, sumarDias } from './util.js';
import { ESTADOS_POSTULACION } from './constantes.js';

export function crearDashboard(deps, { ofertas, postulaciones, acceso }) {
  const { sql, docs } = deps;
  const t = reloj(deps);

  return {
    async resumen(usuario) {
      const hoy = t.hoy();
      const esEval = usuario.rol === 'EVALUADOR';
      const ctx = await ofertas.crearCtx(true);
      const todasPost = await sql.find('postulaciones');
      const post = [];
      for (const p of todasPost) if (!esEval || (await acceso.evaluadorAsignado(usuario, p.id))) post.push(p);
      const estados = Object.fromEntries(ESTADOS_POSTULACION.map((e) => [e, 0]));
      const estadoDe = new Map();
      for (const p of post) {
        const e = await postulaciones.estadoActual(p.id);
        estadoDe.set(p.id, e);
        estados[e] += 1;
      }
      const ids = new Set(post.map((p) => p.id));
      const entrevistas = (await sql.find('entrevistas')).filter((e) => (esEval ? e.idEmpleado === usuario.id : true));
      const evaluadas = new Set((await sql.find('evaluaciones')).map((e) => e.idEntrevista));
      const proximas = entrevistas.filter((e) => e.fecha >= hoy);
      const pendientesEval = entrevistas.filter((e) => (e.fecha < hoy || (e.fecha === hoy && e.hora <= t.horaActual())) && !evaluadas.has(e.id));

      const lista = [];
      for (const o of await sql.find('ofertas')) lista.push(await ofertas.vista(o, ctx));
      const solicitudes = await sql.find('solicitudes');
      const porEstado = (n) => solicitudes.filter((x) => x.estado === n).length;

      // serie: postulaciones de las últimas 8 semanas
      const semanas = [];
      for (let i = 7; i >= 0; i -= 1) {
        const hasta = sumarDias(hoy, -7 * i);
        const desde = sumarDias(hasta, -6);
        semanas.push({ desde, hasta, total: post.filter((p) => p.fechaPostulacion.slice(0, 10) >= desde && p.fechaPostulacion.slice(0, 10) <= hasta).length });
      }

      const alertas = [];
      for (const o of lista.filter((x) => x.vigente && x.fechaCierre && x.fechaCierre <= sumarDias(hoy, 7))) {
        alertas.push({ tipo: 'oferta_por_vencer', nivel: 'aviso', mensaje: `La oferta "${o.cargo}" cierra el ${o.fechaCierre}.`, enlace: `/ofertas/${o.id}` });
      }
      if (!esEval) {
        const limite = sumarDias(hoy, -3);
        for (const p of post.filter((x) => estadoDe.get(x.id) === 'Postulado' && x.fechaPostulacion.slice(0, 10) <= limite)) {
          alertas.push({ tipo: 'postulacion_sin_revisar', nivel: 'aviso', mensaje: `La postulación #${p.id} lleva más de 3 días sin revisión.`, enlace: `/postulaciones/${p.id}` });
        }
      }
      for (const e of entrevistas.filter((x) => x.fecha === hoy)) {
        alertas.push({ tipo: 'entrevista_hoy', nivel: 'info', mensaje: `Entrevista hoy a las ${e.hora}.`, enlace: `/entrevistas/${e.id}` });
      }
      for (const e of pendientesEval) {
        alertas.push({ tipo: 'evaluacion_pendiente', nivel: 'aviso', mensaje: `La entrevista #${e.id} (${e.fecha}) aún no tiene evaluación.`, enlace: `/entrevistas/${e.id}` });
      }
      let pruebasPendientes = 0;
      if (!esEval) {
        const limitePrueba = new Date((deps.reloj ? deps.reloj() : new Date()).getTime() + 2 * 86400000).toISOString();
        for (const a of await docs.find('asignaciones', { estado: 'pendiente' })) {
          pruebasPendientes += 1;
          if (a.expira > t.ahoraISO() && a.expira <= limitePrueba) alertas.push({ tipo: 'prueba_por_expirar', nivel: 'aviso', mensaje: `El enlace de prueba de la postulación #${a.idPostulacion} expira pronto.`, enlace: `/postulaciones/${a.idPostulacion}` });
        }
        for (const i of await docs.find('informes_ia')) {
          if (i.revision.estado === 'pendiente' && ids.has(i.idPostulacion)) alertas.push({ tipo: 'informe_ia_pendiente', nivel: 'info', mensaje: `Hay un informe de IA pendiente de revisión (postulación #${i.idPostulacion}).`, enlace: `/postulaciones/${i.idPostulacion}` });
        }
      }

      return {
        rol: usuario.rol,
        contadores: {
          candidatos: esEval ? new Set(post.map((p) => p.idCandidato)).size : await sql.count('candidatos'),
          postulaciones: post.length,
          entrevistasProximas: proximas.length,
          ofertasPublicadas: lista.filter((x) => x.vigente).length,
          ofertasBorrador: lista.filter((x) => !x.publicada).length,
          solicitudes: { Pendiente: porEstado('Pendiente'), 'En proceso': porEstado('En proceso'), Finalizada: porEstado('Finalizada') },
          pruebasPendientes, evaluacionesPendientes: pendientesEval.length,
        },
        postulacionesPorEstado: estados,
        postulacionesPorSemana: semanas,
        proximasEntrevistas: proximas.sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`)).slice(0, 5).map((e) => ({ id: e.id, fecha: e.fecha, hora: e.hora, modalidad: e.modalidad, idPostulacion: e.idPostulacion })),
        alertas,
      };
    },
  };
}
