// Validación en el navegador para dar respuesta inmediata. El backend vuelve a validar todo:
// aquí solo se evitan viajes innecesarios al servidor.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEFONO = /^\+?[0-9 ()-]{8,20}$/;

export const EXTENSIONES_CV = ['pdf', 'doc', 'docx'];
export const MAX_CV_MB = 2;

const vacio = (v) => v === undefined || v === null || String(v).trim() === '';

export function validarPersona(d, { telefonoObligatorio = false } = {}) {
  const e = {};
  if (vacio(d.nombre)) e.nombre = 'Escribe el nombre.';
  if (vacio(d.apellido)) e.apellido = 'Escribe el apellido.';
  if (vacio(d.email)) e.email = 'Escribe el correo.';
  else if (!EMAIL.test(d.email.trim())) e.email = 'El correo no tiene un formato válido.';
  if (vacio(d.telefono)) { if (telefonoObligatorio) e.telefono = 'Escribe un teléfono de contacto.'; }
  else if (!TELEFONO.test(d.telefono.trim())) e.telefono = 'Usa solo números, espacios, + y guiones (8 a 20 caracteres).';
  if (d.resumen && d.resumen.length > 1000) e.resumen = 'El resumen admite hasta 1000 caracteres.';
  return e;
}

export function validarCv(archivo) {
  if (!archivo) return 'Adjunta tu currículum en PDF o Word.';
  const ext = (archivo.name.split('.').pop() || '').toLowerCase();
  if (!EXTENSIONES_CV.includes(ext)) return 'El currículum debe ser PDF, DOC o DOCX.';
  if (archivo.size > MAX_CV_MB * 1024 * 1024) return `El archivo supera los ${MAX_CV_MB} MB.`;
  if (archivo.size === 0) return 'El archivo está vacío.';
  return null;
}

export function validarPostulacion(d, archivo) {
  const e = validarPersona(d, { telefonoObligatorio: true });
  const cv = validarCv(archivo);
  if (cv) e.cv = cv;
  if (!d.aceptaTerminos) e.aceptaTerminos = 'Debes aceptar el tratamiento de tus datos para postular.';
  return e;
}

export function validarOferta(d) {
  const e = {};
  if (vacio(d.cargo)) e.cargo = 'Escribe el nombre del cargo.';
  if (vacio(d.categoria)) e.categoria = 'Elige una categoría.';
  if (vacio(d.ubicacion)) e.ubicacion = 'Indica la ubicación.';
  if (vacio(d.modalidad)) e.modalidad = 'Elige la modalidad.';
  const cupos = Number(d.cupos);
  if (!Number.isInteger(cupos) || cupos < 1) e.cupos = 'Los cupos deben ser un número entero desde 1.';
  if (vacio(d.descripcion)) e.descripcion = 'Describe el cargo.';
  if (!(d.funciones || []).some((x) => !vacio(x))) e.funciones = 'Agrega al menos una función.';
  if (!(d.requisitos || []).some((x) => !vacio(x))) e.requisitos = 'Agrega al menos un requisito.';
  const min = d.sueldoMin === '' || d.sueldoMin == null ? null : Number(d.sueldoMin);
  const max = d.sueldoMax === '' || d.sueldoMax == null ? null : Number(d.sueldoMax);
  if (min !== null && (Number.isNaN(min) || min < 0)) e.sueldoMin = 'Ingresa un monto válido.';
  if (max !== null && (Number.isNaN(max) || max < 0)) e.sueldoMax = 'Ingresa un monto válido.';
  if (min !== null && max !== null && !e.sueldoMin && !e.sueldoMax && min > max) e.sueldoMax = 'El máximo no puede ser menor que el mínimo.';
  return e;
}

export function validarEvaluacion(d) {
  const e = {};
  const nota = Number(d.calificacion);
  if (d.calificacion === '' || d.calificacion == null || Number.isNaN(nota) || nota < 0 || nota > 100) e.calificacion = 'La calificación va de 0 a 100.';
  else if (nota < 40 && (d.comentarios || '').trim().length < 10) e.comentarios = 'Una nota bajo 40 debe justificarse (mínimo 10 caracteres).';
  return e;
}

export function validarRevision(d) {
  const e = {};
  if (!d.decision) e.decision = 'Elige si aceptas o rechazas el informe.';
  if ((d.comentario || '').trim().length < 10) e.comentario = 'Explica tu decisión (mínimo 10 caracteres).';
  return e;
}

export const hayErrores = (e) => Object.keys(e).length > 0;

/** Quita el error de un campo cuando la persona vuelve a editarlo. */
export function sinError(errores, campo) {
  const { [campo]: _omitido, ...resto } = errores;
  return resto;
}
