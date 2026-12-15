// Formato de fechas, dinero y textos. Las fechas "YYYY-MM-DD" se interpretan sin zona horaria
// para que un 3 de diciembre no se convierta en 2 por el huso del navegador.

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

const ES_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

export const dosDigitos = (n) => String(n).padStart(2, '0');

export function aISO(fecha) {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

export const hoyISO = () => aISO(new Date());

/** "2026-12-03" → "3 dic 2026"; un timestamp ISO también se acepta. */
export function fechaCorta(valor) {
  if (!valor) return '—';
  const m = ES_FECHA.exec(valor);
  if (m) return `${Number(m[3])} ${MESES[Number(m[2]) - 1]} ${m[1]}`;
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

/** "2026-12-03" → "jueves 3 de diciembre". */
export function fechaLarga(valor) {
  const m = ES_FECHA.exec(valor || '');
  if (!m) return '—';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const dia = DIAS[(d.getDay() + 6) % 7];
  return `${dia} ${d.getDate()} de ${MESES_LARGOS[d.getMonth()]}`;
}

export function fechaHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${fechaCorta(aISO(d))}, ${dosDigitos(d.getHours())}:${dosDigitos(d.getMinutes())}`;
}

export const nombreMes = (indice) => MESES_LARGOS[indice];

export function tiempoRelativo(iso, ahora = new Date()) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const min = Math.round((ahora.getTime() - t) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

export function pesos(n) {
  if (n === null || n === undefined) return null;
  return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(n);
}

export function rangoSueldo(min, max) {
  if (min == null && max == null) return 'Renta a convenir';
  if (min != null && max != null) return `${pesos(min)} – ${pesos(max)}`;
  return min != null ? `Desde ${pesos(min)}` : `Hasta ${pesos(max)}`;
}

export const iniciales = (nombre = '') => nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export function tamanoLegible(bytes) {
  if (bytes == null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
