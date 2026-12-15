import { noEncontrado } from '../http/errors.js';

export const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function paginar(lista, pagina = 1, porPagina = 20) {
  const total = lista.length;
  const inicio = (pagina - 1) * porPagina;
  return { datos: lista.slice(inicio, inicio + porPagina), total, pagina, porPagina, paginas: Math.max(1, Math.ceil(total / porPagina)) };
}

export const iniciales = (nombre = '', apellido = '') => `${nombre[0] || ''}${apellido[0] || ''}`.toUpperCase();

/** Convierte un parámetro de ruta en id numérico; si no es válido, 404 (el recurso no puede existir). */
export function idNumerico(valor) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) throw noEncontrado();
  return n;
}

export function reloj(deps) {
  const ahora = () => (deps.reloj ? deps.reloj() : new Date());
  return {
    ahoraISO: () => ahora().toISOString(),
    /** Fecha de hoy (AAAA-MM-DD) en la zona horaria del negocio. */
    hoy: () => new Intl.DateTimeFormat('en-CA', { timeZone: deps.config.zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora()),
    /** Hora actual HH:MM en la zona del negocio. */
    horaActual: () => new Intl.DateTimeFormat('en-GB', { timeZone: deps.config.zonaHoraria, hour: '2-digit', minute: '2-digit', hour12: false }).format(ahora()),
  };
}

export const sumarDias = (iso, dias) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

export const promedio = (nums) => (nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : null);
