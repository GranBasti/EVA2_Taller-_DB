// Cálculo del calendario mensual (semanas de lunes a domingo).
import { aISO, dosDigitos } from './format.js';

/** Devuelve las semanas del mes: [[{fecha:'YYYY-MM-DD', dia:3, delMes:true}, ...7], ...]. */
export function construirMes(anio, mes) {
  const primero = new Date(anio, mes, 1);
  const desfase = (primero.getDay() + 6) % 7; // lunes = 0
  const inicio = new Date(anio, mes, 1 - desfase);
  const semanas = [];
  const cursor = new Date(inicio);
  for (let s = 0; s < 6; s++) {
    const semana = [];
    for (let d = 0; d < 7; d++) {
      semana.push({ fecha: aISO(cursor), dia: cursor.getDate(), delMes: cursor.getMonth() === mes });
      cursor.setDate(cursor.getDate() + 1);
    }
    semanas.push(semana);
    if (cursor.getMonth() !== mes && s >= 3) break;
  }
  return semanas;
}

export function rangoMes(anio, mes) {
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  return { desde: `${anio}-${dosDigitos(mes + 1)}-01`, hasta: `${anio}-${dosDigitos(mes + 1)}-${dosDigitos(ultimo)}` };
}

export function mesSiguiente({ anio, mes }, paso) {
  const d = new Date(anio, mes + paso, 1);
  return { anio: d.getFullYear(), mes: d.getMonth() };
}

/** Agrupa entrevistas por fecha: { '2026-12-03': [ ... ] }, ordenadas por hora. */
export function agruparPorFecha(entrevistas) {
  const grupos = {};
  for (const e of entrevistas) (grupos[e.fecha] ||= []).push(e);
  for (const lista of Object.values(grupos)) lista.sort((a, b) => a.hora.localeCompare(b.hora));
  return grupos;
}
