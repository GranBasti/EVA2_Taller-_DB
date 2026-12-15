import { describe, expect, it } from 'vitest';
import { hayErrores, sinError, validarCv, validarEvaluacion, validarOferta, validarPersona, validarPostulacion, validarRevision } from '../validacion.js';

const archivo = (name, size = 1000) => ({ name, size });
const persona = { nombre: 'Ana', apellido: 'Soto', email: 'ana@correo.cl', telefono: '+56 9 1234 5678' };

describe('validarPersona', () => {
  it('acepta datos correctos', () => expect(validarPersona(persona)).toEqual({}));
  it('exige nombre, apellido y correo', () => {
    const e = validarPersona({ nombre: ' ', apellido: '', email: '' });
    expect(Object.keys(e)).toEqual(['nombre', 'apellido', 'email']);
  });
  it('valida formato de correo y teléfono', () => {
    expect(validarPersona({ ...persona, email: 'malo' }).email).toMatch(/formato/);
    expect(validarPersona({ ...persona, telefono: 'abc' }).telefono).toBeDefined();
  });
  it('el teléfono es opcional salvo que se exija', () => {
    expect(validarPersona({ ...persona, telefono: '' }).telefono).toBeUndefined();
    expect(validarPersona({ ...persona, telefono: '' }, { telefonoObligatorio: true }).telefono).toBeDefined();
  });
  it('limita el resumen a 1000 caracteres', () => {
    expect(validarPersona({ ...persona, resumen: 'x'.repeat(1001) }).resumen).toBeDefined();
  });
});

describe('validarCv y validarPostulacion', () => {
  it('rechaza sin archivo, extensión inválida, pesado o vacío', () => {
    expect(validarCv(null)).toMatch(/Adjunta/);
    expect(validarCv(archivo('cv.exe'))).toMatch(/PDF/);
    expect(validarCv(archivo('cv.pdf', 3 * 1024 * 1024))).toMatch(/supera/);
    expect(validarCv(archivo('cv.pdf', 0))).toMatch(/vacío/);
  });
  it('acepta pdf, doc y docx sin importar mayúsculas', () => {
    for (const n of ['a.pdf', 'a.DOC', 'a.docx']) expect(validarCv(archivo(n))).toBeNull();
  });
  it('la postulación exige CV, teléfono y términos', () => {
    const e = validarPostulacion({ ...persona, telefono: '', aceptaTerminos: false }, null);
    expect(Object.keys(e).sort()).toEqual(['aceptaTerminos', 'cv', 'telefono']);
    expect(validarPostulacion({ ...persona, aceptaTerminos: true }, archivo('cv.pdf'))).toEqual({});
  });
});

describe('validarOferta', () => {
  const ok = { cargo: 'Operario', categoria: 'Planta', ubicacion: 'Puerto Montt', modalidad: 'Presencial', cupos: 2, descripcion: 'Texto', funciones: ['a'], requisitos: ['b'], sueldoMin: '', sueldoMax: '' };
  it('acepta una oferta completa', () => expect(validarOferta(ok)).toEqual({}));
  it('detecta campos faltantes y listas vacías', () => {
    const e = validarOferta({ funciones: [' '], requisitos: [] });
    for (const c of ['cargo', 'categoria', 'ubicacion', 'modalidad', 'cupos', 'descripcion', 'funciones', 'requisitos']) expect(e[c]).toBeDefined();
  });
  it('valida cupos y sueldos', () => {
    expect(validarOferta({ ...ok, cupos: 0 }).cupos).toBeDefined();
    expect(validarOferta({ ...ok, cupos: 1.5 }).cupos).toBeDefined();
    expect(validarOferta({ ...ok, sueldoMin: -1 }).sueldoMin).toBeDefined();
    expect(validarOferta({ ...ok, sueldoMax: 'x' }).sueldoMax).toBeDefined();
    expect(validarOferta({ ...ok, sueldoMin: 900, sueldoMax: 500 }).sueldoMax).toMatch(/máximo/);
    expect(validarOferta({ ...ok, sueldoMin: 500, sueldoMax: 900 })).toEqual({});
  });
});

describe('validarEvaluacion y validarRevision', () => {
  it('la nota va de 0 a 100', () => {
    for (const c of ['', 'x', -1, 101]) expect(validarEvaluacion({ calificacion: c }).calificacion).toBeDefined();
    expect(validarEvaluacion({ calificacion: 70 })).toEqual({});
    expect(validarEvaluacion({ calificacion: 0, comentarios: 'Sin conocimientos básicos del puesto' })).toEqual({});
  });
  it('una nota bajo 40 exige justificación', () => {
    expect(validarEvaluacion({ calificacion: 30, comentarios: 'corto' }).comentarios).toBeDefined();
    expect(validarEvaluacion({ calificacion: 39, comentarios: '' }).comentarios).toBeDefined();
    expect(validarEvaluacion({ calificacion: 40, comentarios: '' })).toEqual({});
  });
  it('la revisión de IA exige decisión y comentario', () => {
    expect(Object.keys(validarRevision({}))).toEqual(['decision', 'comentario']);
    expect(validarRevision({ decision: 'aceptado', comentario: 'Coincide con lo conversado' })).toEqual({});
  });
});

describe('helpers', () => {
  it('hayErrores y sinError', () => {
    expect(hayErrores({})).toBe(false);
    expect(hayErrores({ a: 'x' })).toBe(true);
    expect(sinError({ a: 1, b: 2 }, 'a')).toEqual({ b: 2 });
  });
});
