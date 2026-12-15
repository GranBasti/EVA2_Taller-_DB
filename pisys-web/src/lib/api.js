// Cliente HTTP de PISYS: todas las pantallas hablan con la API a través de este módulo.
// Responsabilidades: adjuntar el JWT, traducir errores `{error:{codigo,mensaje,detalles}}` a ApiError
// y avisar a la sesión cuando el servidor responde 401.

const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) || '';

export class ApiError extends Error {
  constructor(status, codigo, mensaje, detalles = []) {
    super(mensaje);
    this.name = 'ApiError';
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

let token = null;
let alExpirar = null;

export const fijarToken = (t) => { token = t || null; };
export const obtenerToken = () => token;
/** Registra qué hacer cuando la API responde 401 con una sesión abierta. */
export const alSesionExpirada = (fn) => { alExpirar = fn; };

export function construirUrl(ruta, query) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
  }
  const qs = params.toString();
  return `${BASE}${ruta}${qs ? `?${qs}` : ''}`;
}

async function leerError(resp) {
  let cuerpo = null;
  try { cuerpo = await resp.json(); } catch { /* sin cuerpo JSON */ }
  const e = cuerpo && cuerpo.error;
  return new ApiError(resp.status, e?.codigo || 'ERROR', e?.mensaje || `Error ${resp.status} del servidor.`, e?.detalles || []);
}

async function solicitar(metodo, ruta, { query, cuerpo, formulario, tipo = 'json' } = {}) {
  const cabeceras = { Accept: tipo === 'json' ? 'application/json' : '*/*' };
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  let body;
  if (formulario) body = formulario; // el navegador fija el boundary multipart
  else if (cuerpo !== undefined) { cabeceras['Content-Type'] = 'application/json'; body = JSON.stringify(cuerpo); }

  let resp;
  try {
    resp = await fetch(construirUrl(ruta, query), { method: metodo, headers: cabeceras, body });
  } catch {
    throw new ApiError(0, 'SIN_CONEXION', 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
  }
  if (!resp.ok) {
    const error = await leerError(resp);
    if (resp.status === 401 && token && alExpirar) alExpirar(error);
    throw error;
  }
  if (resp.status === 204) return null;
  if (tipo === 'blob') return { blob: await resp.blob(), cabeceras: resp.headers };
  return resp.json();
}

export const api = {
  get: (ruta, query) => solicitar('GET', ruta, { query }),
  post: (ruta, cuerpo) => solicitar('POST', ruta, { cuerpo: cuerpo ?? {} }),
  put: (ruta, cuerpo) => solicitar('PUT', ruta, { cuerpo }),
  patch: (ruta, cuerpo) => solicitar('PATCH', ruta, { cuerpo }),
  del: (ruta) => solicitar('DELETE', ruta),
  subir: (ruta, formulario) => solicitar('POST', ruta, { formulario }),
  descargar: (ruta) => solicitar('GET', ruta, { tipo: 'blob' }),
};

/** Convierte los `detalles` de un 422 en `{campo: mensaje}` para mostrarlos junto a cada campo. */
export function erroresPorCampo(error) {
  const mapa = {};
  if (error instanceof ApiError) for (const d of error.detalles || []) if (d.campo && !mapa[d.campo]) mapa[d.campo] = d.mensaje;
  return mapa;
}

/** Mensaje legible para el usuario a partir de cualquier error. */
export function mensajeDeError(error) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'No tienes permiso para realizar esta acción.';
    if (error.status === 429) return error.message || 'Demasiados intentos. Espera unos minutos.';
    return error.message;
  }
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.';
}

/** Descarga un documento protegido (requiere el JWT, por eso no es un simple <a href>). */
export async function guardarDocumento(id, nombreArchivo) {
  const { blob } = await api.descargar(`/api/documentos/${id}/descargar`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo || `documento-${id}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
