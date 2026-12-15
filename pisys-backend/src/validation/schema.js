// Esquemas pequeños que sirven para validar Y para generar el JSON Schema de OpenAPI.
const ISO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const base = (tipo, opts, extra = {}) => ({ tipo, opcional: false, ...opts, ...extra });

export const s = {
  string: (o = {}) => base('string', o),
  email: (o = {}) => base('string', { max: 100, ...o }, { formato: 'email' }),
  fecha: (o = {}) => base('string', o, { formato: 'date' }),
  hora: (o = {}) => base('string', o, { formato: 'time' }),
  entero: (o = {}) => base('integer', o),
  numero: (o = {}) => base('number', o),
  bool: (o = {}) => base('boolean', o),
  enumerado: (valores, o = {}) => base('string', o, { valores }),
  lista: (item, o = {}) => base('array', o, { item }),
  objeto: (forma, o = {}) => base('object', o, { forma }),
  mapa: (valor, o = {}) => base('map', o, { valor }),
};
export const opcional = (schema) => ({ ...schema, opcional: true });

const esFechaReal = (v) => {
  if (!ISO_FECHA.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

function convertir(schema, valor, coerce) {
  if (!coerce || typeof valor !== 'string') return valor;
  if (schema.tipo === 'integer' || schema.tipo === 'number') return valor.trim() === '' ? valor : Number(valor);
  if (schema.tipo === 'boolean') return valor === 'true' ? true : valor === 'false' ? false : valor;
  return valor;
}

function validarValor(schema, valor, ruta, errores, coerce) {
  if (valor === undefined || valor === null || valor === '') {
    if (!schema.opcional) errores.push({ campo: ruta, mensaje: 'Este campo es obligatorio.' });
    return undefined;
  }
  valor = convertir(schema, valor, coerce);
  switch (schema.tipo) {
    case 'string': {
      if (typeof valor !== 'string') { errores.push({ campo: ruta, mensaje: 'Debe ser texto.' }); return undefined; }
      const v = valor.trim();
      if (schema.min !== undefined && v.length < schema.min) errores.push({ campo: ruta, mensaje: `Debe tener al menos ${schema.min} caracteres.` });
      if (schema.max !== undefined && v.length > schema.max) errores.push({ campo: ruta, mensaje: `Debe tener como máximo ${schema.max} caracteres.` });
      if (schema.valores && !schema.valores.includes(v)) errores.push({ campo: ruta, mensaje: `Debe ser uno de: ${schema.valores.join(', ')}.` });
      if (schema.formato === 'email' && !EMAIL.test(v)) errores.push({ campo: ruta, mensaje: 'El correo no tiene un formato válido.' });
      if (schema.formato === 'date' && !esFechaReal(v)) errores.push({ campo: ruta, mensaje: 'Debe ser una fecha válida con formato AAAA-MM-DD.' });
      if (schema.formato === 'time' && !HORA.test(v)) errores.push({ campo: ruta, mensaje: 'Debe ser una hora válida con formato HH:MM.' });
      if (schema.patron && !schema.patron.test(v)) errores.push({ campo: ruta, mensaje: schema.mensajePatron || 'El formato no es válido.' });
      return schema.formato === 'email' ? v.toLowerCase() : v;
    }
    case 'integer':
    case 'number': {
      if (typeof valor !== 'number' || !Number.isFinite(valor)) { errores.push({ campo: ruta, mensaje: 'Debe ser un número.' }); return undefined; }
      if (schema.tipo === 'integer' && !Number.isInteger(valor)) errores.push({ campo: ruta, mensaje: 'Debe ser un número entero.' });
      if (schema.min !== undefined && valor < schema.min) errores.push({ campo: ruta, mensaje: `Debe ser mayor o igual a ${schema.min}.` });
      if (schema.max !== undefined && valor > schema.max) errores.push({ campo: ruta, mensaje: `Debe ser menor o igual a ${schema.max}.` });
      return valor;
    }
    case 'boolean':
      if (typeof valor !== 'boolean') { errores.push({ campo: ruta, mensaje: 'Debe ser verdadero o falso.' }); return undefined; }
      return valor;
    case 'array': {
      if (!Array.isArray(valor)) { errores.push({ campo: ruta, mensaje: 'Debe ser una lista.' }); return undefined; }
      if (schema.min !== undefined && valor.length < schema.min) errores.push({ campo: ruta, mensaje: `Debe tener al menos ${schema.min} elemento(s).` });
      if (schema.max !== undefined && valor.length > schema.max) errores.push({ campo: ruta, mensaje: `Debe tener como máximo ${schema.max} elemento(s).` });
      return valor.map((x, i) => validarValor({ ...schema.item, opcional: false }, x, `${ruta}[${i}]`, errores, false));
    }
    case 'object': {
      if (typeof valor !== 'object' || Array.isArray(valor)) { errores.push({ campo: ruta, mensaje: 'Debe ser un objeto.' }); return undefined; }
      const salida = {};
      for (const [k, sub] of Object.entries(schema.forma)) {
        const r = validarValor(sub, valor[k], ruta ? `${ruta}.${k}` : k, errores, coerce);
        if (r !== undefined) salida[k] = r;
      }
      return salida;
    }
    case 'map': {
      if (typeof valor !== 'object' || Array.isArray(valor)) { errores.push({ campo: ruta, mensaje: 'Debe ser un objeto.' }); return undefined; }
      const claves = Object.keys(valor);
      if (schema.max !== undefined && claves.length > schema.max) errores.push({ campo: ruta, mensaje: `Debe tener como máximo ${schema.max} elemento(s).` });
      const salida = {};
      for (const k of claves.slice(0, schema.max ?? claves.length)) salida[k] = validarValor({ ...schema.valor, opcional: false }, valor[k], `${ruta}.${k}`, errores, false);
      return salida;
    }
    /* c8 ignore next 2 */
    default:
      return valor;
  }
}

/** Valida y devuelve { ok, value, errores }. Los campos desconocidos se descartan. */
export function parse(schema, datos, { coerce = false } = {}) {
  const errores = [];
  const value = validarValor({ ...schema, opcional: false }, datos ?? {}, '', errores, coerce);
  return { ok: errores.length === 0, value, errores };
}

export function aJsonSchema(schema) {
  const out = { type: schema.tipo };
  if (schema.formato === 'email') out.format = 'email';
  if (schema.formato === 'date') out.format = 'date';
  if (schema.formato === 'time') { out.pattern = '^([01]\\d|2[0-3]):[0-5]\\d$'; out.example = '09:30'; }
  if (schema.valores) out.enum = schema.valores;
  if (schema.min !== undefined) out[schema.tipo === 'string' ? 'minLength' : schema.tipo === 'array' ? 'minItems' : 'minimum'] = schema.min;
  if (schema.max !== undefined) out[schema.tipo === 'string' ? 'maxLength' : schema.tipo === 'array' ? 'maxItems' : 'maximum'] = schema.max;
  if (schema.descripcion) out.description = schema.descripcion;
  if (schema.ejemplo !== undefined) out.example = schema.ejemplo;
  if (schema.tipo === 'array') out.items = aJsonSchema(schema.item);
  if (schema.tipo === 'map') { out.type = 'object'; out.additionalProperties = aJsonSchema(schema.valor); }
  if (schema.tipo === 'object') {
    out.properties = Object.fromEntries(Object.entries(schema.forma).map(([k, v]) => [k, aJsonSchema(v)]));
    const req = Object.entries(schema.forma).filter(([, v]) => !v.opcional).map(([k]) => k);
    if (req.length) out.required = req;
  }
  return out;
}
