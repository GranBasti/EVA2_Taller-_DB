// Notificaciones internas (se guardan en MongoDB). Un fallo al notificar nunca debe romper la operación principal.
import { noEncontrado } from '../http/errors.js';
import { reloj } from './util.js';

export function crearNotificaciones(deps) {
  const { docs } = deps;
  const t = reloj(deps);
  return {
    /** destino: { rol } para todos los usuarios de un rol, o { id } para una persona. */
    async notificar({ rol, id, tipo, titulo, mensaje, enlace }) {
      try {
        await docs.insert('notificaciones', {
          destinatarioRol: rol ?? null, destinatarioId: id ?? null, tipo, titulo, mensaje, enlace: enlace ?? null, leidaPor: [], fecha: t.ahoraISO(),
        });
      } catch (err) {
        deps.registro?.('aviso', err);
      }
    },
    async listar(usuario, { soloNoLeidas = false } = {}) {
      const propias = await docs.find('notificaciones', { destinatarioId: usuario.id });
      const rol = await docs.find('notificaciones', { destinatarioRol: usuario.rol });
      const admin = usuario.rol === 'ADMIN' ? await docs.find('notificaciones', { destinatarioRol: 'ANALISTA' }) : [];
      const todas = [...propias, ...rol, ...admin].filter((n, i, a) => a.findIndex((x) => x.id === n.id) === i);
      return todas
        .map((n) => ({ id: n.id, tipo: n.tipo, titulo: n.titulo, mensaje: n.mensaje, enlace: n.enlace, fecha: n.fecha, leida: n.leidaPor.includes(usuario.id) }))
        .filter((n) => !soloNoLeidas || !n.leida)
        .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    },
    async marcarLeida(usuario, id) {
      const visibles = await this.listar(usuario);
      if (!visibles.some((n) => n.id === id)) throw noEncontrado('La notificación no existe.');
      const n = await docs.get('notificaciones', id);
      if (!n.leidaPor.includes(usuario.id)) await docs.update('notificaciones', id, { leidaPor: [...n.leidaPor, usuario.id] });
      return { id, leida: true };
    },
  };
}
