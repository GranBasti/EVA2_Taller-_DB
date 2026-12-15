import { describe, expect, it } from 'vitest';
import { aISO, fechaCorta, fechaHora, fechaLarga, hoyISO, iniciales, nombreMes, plural, pesos, rangoSueldo, tamanoLegible, tiempoRelativo } from '../format.js';

describe('fechas', () => {
  it('fechaCorta no depende de la zona horaria', () => {
    expect(fechaCorta('2026-12-03')).toBe('3 dic 2026');
    expect(fechaCorta('2026-01-31')).toBe('31 ene 2026');
  });
  it('fechaCorta acepta timestamps y tolera vacíos o basura', () => {
    expect(fechaCorta('2026-12-03T15:00:00')).toBe('3 dic 2026');
    expect(fechaCorta(null)).toBe('—');
    expect(fechaCorta('no-es-fecha')).toBe('—');
  });
  it('fechaLarga incluye el día de la semana', () => {
    expect(fechaLarga('2026-12-03')).toBe('jueves 3 de diciembre');
    expect(fechaLarga('2026-12-06')).toBe('domingo 6 de diciembre');
    expect(fechaLarga('mal')).toBe('—');
  });
  it('fechaHora combina fecha y hora', () => {
    expect(fechaHora('2026-12-01T02:05:00')).toBe('1 dic 2026, 02:05');
    expect(fechaHora('')).toBe('—');
    expect(fechaHora('x')).toBe('—');
  });
  it('aISO, hoyISO y nombreMes', () => {
    expect(aISO(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(hoyISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(nombreMes(11)).toBe('diciembre');
  });
  it('tiempoRelativo describe distintos rangos', () => {
    const ahora = new Date('2026-12-01T12:00:00');
    expect(tiempoRelativo('2026-12-01T11:59:40', ahora)).toBe('ahora');
    expect(tiempoRelativo('2026-12-01T11:30:00', ahora)).toBe('hace 30 min');
    expect(tiempoRelativo('2026-12-01T09:00:00', ahora)).toBe('hace 3 h');
    expect(tiempoRelativo('2026-11-30T11:00:00', ahora)).toBe('ayer');
    expect(tiempoRelativo('2026-11-27T12:00:00', ahora)).toBe('hace 4 días');
    expect(tiempoRelativo('basura', ahora)).toBe('');
  });
});

describe('dinero y texto', () => {
  it('pesos y rangoSueldo', () => {
    expect(pesos(1000)).toMatch(/1\.000/);
    expect(pesos(null)).toBeNull();
    expect(rangoSueldo(null, null)).toBe('Renta a convenir');
    expect(rangoSueldo(500000, 900000)).toMatch(/500\.000.*900\.000/);
    expect(rangoSueldo(500000, null)).toMatch(/^Desde/);
    expect(rangoSueldo(null, 900000)).toMatch(/^Hasta/);
  });
  it('iniciales, plural y tamanoLegible', () => {
    expect(iniciales('andrea analista rojas')).toBe('AA');
    expect(iniciales('')).toBe('');
    expect(plural(1, 'entrevista', 'entrevistas')).toBe('1 entrevista');
    expect(plural(3, 'entrevista', 'entrevistas')).toBe('3 entrevistas');
    expect(tamanoLegible(null)).toBe('');
    expect(tamanoLegible(512)).toBe('512 B');
    expect(tamanoLegible(2048)).toBe('2 KB');
    expect(tamanoLegible(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});
