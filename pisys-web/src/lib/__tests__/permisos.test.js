import { describe, expect, it } from 'vitest';
import { esAdmin, esAnalista, esEvaluador, menuPara, puedeEntrar, rutaInterna } from '../permisos.js';

describe('roles', () => {
  it('clasifica usuarios', () => {
    expect(esAdmin({ rol: 'ADMIN' })).toBe(true);
    expect(esAnalista({ rol: 'ADMIN' })).toBe(true);
    expect(esAnalista({ rol: 'ANALISTA' })).toBe(true);
    expect(esAnalista({ rol: 'EVALUADOR' })).toBe(false);
    expect(esEvaluador({ rol: 'EVALUADOR' })).toBe(true);
    expect(esAdmin(null)).toBe(false);
  });
});

describe('menú y rutas', () => {
  it('cada rol ve su menú', () => {
    const rutas = (rol) => menuPara(rol).map((m) => m.ruta);
    expect(rutas('EVALUADOR')).toEqual(['/panel', '/solicitudes', '/postulaciones', '/entrevistas', '/evaluaciones']);
    expect(rutas('ANALISTA')).not.toContain('/usuarios');
    expect(rutas('ADMIN')).toContain('/usuarios');
  });
  it('puedeEntrar respeta el rol y deja pasar rutas desconocidas', () => {
    expect(puedeEntrar('EVALUADOR', '/ofertas')).toBe(false);
    expect(puedeEntrar('EVALUADOR', '/ofertas/12')).toBe(true);
    expect(puedeEntrar('EVALUADOR', '/ofertas/12/editar')).toBe(false);
    expect(puedeEntrar('ANALISTA', '/usuarios')).toBe(false);
    expect(puedeEntrar('ADMIN', '/usuarios')).toBe(true);
    expect(puedeEntrar('EVALUADOR', '/panel')).toBe(true);
    expect(puedeEntrar('EVALUADOR', '/algo-nuevo')).toBe(true);
  });
  it('rutaInterna traduce los enlaces del backend', () => {
    expect(rutaInterna('/entrevistas/5')).toBe('/entrevistas');
    expect(rutaInterna('/solicitudes/2')).toBe('/solicitudes');
    expect(rutaInterna('/postulaciones/9')).toBe('/postulaciones/9');
    expect(rutaInterna('https://externo.com')).toBeNull();
    expect(rutaInterna(null)).toBeNull();
  });
});
