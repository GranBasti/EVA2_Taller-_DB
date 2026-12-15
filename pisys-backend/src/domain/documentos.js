// CV y documentos: validación (tipo real, tamaño), carpeta privada del candidato y control de acceso.
import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import { demasiadoGrande, noEncontrado, sinPermiso, tipoNoSoportado, validacion } from '../http/errors.js';
import { reloj } from './util.js';

const TIPOS = {
  '.pdf': { mime: ['application/pdf'], magic: Buffer.from('%PDF-') },
  '.doc': { mime: ['application/msword'], magic: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) },
  '.docx': { mime: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], magic: Buffer.from([0x50, 0x4b, 0x03, 0x04]) },
};

export const nombreSeguro = (nombre) =>
  basename(String(nombre || 'cv')).replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120) || 'cv';

/** Devuelve la extensión validada o lanza 422/413/415. */
export function validarCv(archivo, maxBytes) {
  if (!archivo) throw validacion([{ campo: 'cv', mensaje: 'Adjunta tu CV (PDF o Word).' }]);
  if (archivo.datos.length === 0) throw validacion([{ campo: 'cv', mensaje: 'El archivo está vacío.' }]);
  if (archivo.datos.length > maxBytes) throw demasiadoGrande(`El CV supera el máximo de ${Math.floor(maxBytes / 1024)} KB.`);
  const ext = extname(archivo.nombreArchivo || '').toLowerCase();
  const tipo = TIPOS[ext];
  if (!tipo) throw tipoNoSoportado('Solo se aceptan archivos PDF, DOC o DOCX.');
  if (!tipo.mime.includes(archivo.tipo)) throw tipoNoSoportado('El tipo de archivo declarado no coincide con su extensión.');
  if (!archivo.datos.subarray(0, tipo.magic.length).equals(tipo.magic)) throw tipoNoSoportado('El contenido del archivo no corresponde a un documento válido.');
  return { ext, mime: tipo.mime[0] };
}

export function crearDocumentos(deps, { acceso }) {
  const { sql, docs, almacen } = deps;
  const t = reloj(deps);

  return {
    /** Crea o reutiliza la carpeta del candidato. Devuelve { carpeta, nueva } (si es nueva, aún no tiene fila en BD). */
    async prepararCarpeta(idCandidato, nombre, apellido) {
      const existente = idCandidato ? (await sql.find('carpetas', { idCandidato }))[0] : null;
      if (existente) return { nombre: existente.nombre, nueva: false };
      const n = almacen.nombreCarpeta(nombre, apellido);
      await almacen.crearCarpeta(n);
      return { nombre: n, nueva: true };
    },

    /** Escribe el archivo en disco (antes de la transacción de BD). */
    async escribirCv(carpeta, archivo, ext) {
      const nombreDisco = `cv_${t.ahoraISO().replace(/[-:.TZ]/g, '').slice(0, 14)}_${randomUUID().slice(0, 6)}${ext}`;
      return almacen.guardar(carpeta, nombreDisco, archivo.datos);
    },

    async listarPorPostulacion(usuario, idPostulacion) {
      await acceso.exigirPostulacion(usuario, idPostulacion);
      const lista = await sql.find('documentos', { idPostulacion });
      return lista.map(meta);
    },

    async descargar(usuario, idDocumento) {
      const d = await sql.get('documentos', idDocumento);
      if (!d || !d.rutaArchivo) throw noEncontrado('El documento no existe.');
      await acceso.exigirDocumento(usuario, d);
      let datos;
      try {
        datos = await almacen.leer(d.rutaArchivo);
      } catch {
        throw noEncontrado('El archivo no se encuentra en el almacenamiento.');
      }
      await docs.insert('bitacora', { accion: 'DESCARGA_DOCUMENTO', usuarioId: usuario.id, idDocumento, fecha: t.ahoraISO() });
      return {
        datos,
        cabeceras: {
          'Content-Type': d.tipoMime,
          'Content-Disposition': `attachment; filename="${encodeURIComponent(d.nombreArchivo)}"; filename*=UTF-8''${encodeURIComponent(d.nombreArchivo)}`,
          'Cache-Control': 'private, no-store',
        },
      };
    },
    meta,
  };
}

export function meta(d) {
  return { id: d.id, categoria: d.categoria, nombreArchivo: d.nombreArchivo, tipoMime: d.tipoMime, tamano: d.tamano, fechaCarga: d.fechaCarga, idPostulacion: d.idPostulacion ?? null };
}

/** Quién puede ver una postulación y sus documentos: analistas y admin siempre; el evaluador solo si está asignado. */
export function crearAcceso(deps) {
  const { sql } = deps;
  async function evaluadorAsignado(usuario, idPostulacion) {
    const p = await sql.get('postulaciones', idPostulacion);
    if (!p) return false;
    if ((await sql.find('entrevistas', { idPostulacion, idEmpleado: usuario.id })).length) return true;
    const o = await sql.get('ofertas', p.idOferta);
    const sol = o ? await sql.get('solicitudes', o.idSolicitud) : null;
    return sol?.idEvaluador === usuario.id;
  }
  return {
    evaluadorAsignado,
    async puedePostulacion(usuario, idPostulacion) {
      return usuario.rol !== 'EVALUADOR' || evaluadorAsignado(usuario, idPostulacion);
    },
    async exigirPostulacion(usuario, idPostulacion) {
      if (!(await sql.get('postulaciones', idPostulacion))) throw noEncontrado('La postulación no existe.');
      if (!(await this.puedePostulacion(usuario, idPostulacion))) throw sinPermiso('No estás asignado a esta postulación.');
    },
    async exigirDocumento(usuario, d) {
      if (usuario.rol !== 'EVALUADOR') return;
      const posts = d.idPostulacion ? [d.idPostulacion] : (await sql.find('postulaciones', { idCandidato: d.idCandidato })).map((p) => p.id);
      for (const id of posts) if (await evaluadorAsignado(usuario, id)) return;
      throw sinPermiso('No tienes acceso a este documento.');
    },
  };
}
