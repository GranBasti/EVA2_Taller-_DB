// Errores HTTP con formato único: { error: { codigo, mensaje, detalles? } }
export class HttpError extends Error {
  constructor(status, codigo, mensaje, detalles) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}
export const solicitudInvalida = (m, d) => new HttpError(400, 'SOLICITUD_INVALIDA', m, d);
export const validacion = (detalles) => new HttpError(422, 'VALIDACION_FALLIDA', 'Los datos enviados no son válidos.', detalles);
export const noAutenticado = (m = 'Debes iniciar sesión.') => new HttpError(401, 'NO_AUTENTICADO', m);
export const sinPermiso = (m = 'No tienes permiso para esta operación.') => new HttpError(403, 'SIN_PERMISO', m);
export const noEncontrado = (m = 'El recurso no existe.') => new HttpError(404, 'NO_ENCONTRADO', m);
export const conflicto = (m, d) => new HttpError(409, 'CONFLICTO', m, d);
export const expirado = (m) => new HttpError(410, 'RECURSO_EXPIRADO', m);
export const demasiadoGrande = (m) => new HttpError(413, 'ARCHIVO_DEMASIADO_GRANDE', m);
export const tipoNoSoportado = (m) => new HttpError(415, 'TIPO_NO_SOPORTADO', m);
export const demasiadasPeticiones = (m = 'Demasiados intentos. Espera unos minutos.') => new HttpError(429, 'DEMASIADAS_PETICIONES', m);
export const servicioNoDisponible = (m) => new HttpError(503, 'SERVICIO_NO_DISPONIBLE', m);

export function aRespuesta(err) {
  if (err instanceof HttpError) {
    return { status: err.status, body: { error: { codigo: err.codigo, mensaje: err.message, ...(err.detalles ? { detalles: err.detalles } : {}) } } };
  }
  return { status: 500, body: { error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado.' } } };
}
