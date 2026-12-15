import { describe, expect, it } from 'vitest';
import { agruparPorFecha, construirMes, mesSiguiente, rangoMes } from '../calendario.js';

describe('calendario', () => {
  it('construye semanas de lunes a domingo', () => {
    const semanas = construirMes(2026, 11); // diciembre de 2026 empieza en martes
    expect(semanas).toHaveLength(5);
    expect(semanas.every((s) => s.length === 7)).toBe(true);
    expect(semanas[0][0]).toEqual({ fecha: '2026-11-30', dia: 30, delMes: false });
    expect(semanas[0][1]).toEqual({ fecha: '2026-12-01', dia: 1, delMes: true });
    expect(semanas[4].at(-1).fecha).toBe('2027-01-03');
  });
  it('un mes que empieza en lunes no agrega días previos', () => {
    expect(construirMes(2026, 5)[0][0]).toEqual({ fecha: '2026-06-01', dia: 1, delMes: true });
  });
  it('rangoMes entrega primer y último día', () => {
    expect(rangoMes(2026, 1)).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' });
    expect(rangoMes(2028, 1).hasta).toBe('2028-02-29');
  });
  it('mesSiguiente cruza de año', () => {
    expect(mesSiguiente({ anio: 2026, mes: 11 }, 1)).toEqual({ anio: 2027, mes: 0 });
    expect(mesSiguiente({ anio: 2026, mes: 0 }, -1)).toEqual({ anio: 2025, mes: 11 });
  });
  it('agruparPorFecha ordena por hora', () => {
    const g = agruparPorFecha([{ fecha: '2026-12-01', hora: '10:00' }, { fecha: '2026-12-01', hora: '08:00' }, { fecha: '2026-12-02', hora: '09:00' }]);
    expect(g['2026-12-01'].map((e) => e.hora)).toEqual(['08:00', '10:00']);
    expect(Object.keys(g)).toHaveLength(2);
  });
});
