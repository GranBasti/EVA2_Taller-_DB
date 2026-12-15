// Lectura del cuerpo de la petición: JSON y multipart/form-data (sin dependencias).
import { demasiadoGrande, solicitudInvalida, tipoNoSoportado } from './errors.js';

export async function leerCuerpo(req, limite) {
  const declarado = Number(req.headers['content-length'] || 0);
  if (declarado > limite) throw demasiadoGrande(`El cuerpo supera el máximo permitido (${limite} bytes).`);
  const partes = [];
  let total = 0;
  for await (const trozo of req) {
    total += trozo.length;
    if (total > limite) throw demasiadoGrande(`El cuerpo supera el máximo permitido (${limite} bytes).`);
    partes.push(trozo);
  }
  return Buffer.concat(partes);
}

export function parsearJson(buffer) {
  if (buffer.length === 0) return {};
  let datos;
  try {
    datos = JSON.parse(buffer.toString('utf8'));
  } catch {
    throw solicitudInvalida('El cuerpo no es un JSON válido.');
  }
  if (datos === null || typeof datos !== 'object' || Array.isArray(datos)) throw solicitudInvalida('El cuerpo debe ser un objeto JSON.');
  return datos;
}

const MAX_PARTES = 20;

/** Devuelve { campos: {nombre: texto}, archivos: [{campo, nombreArchivo, tipo, datos}] } */
export function parsearMultipart(buffer, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) throw solicitudInvalida('Falta el boundary del formulario multipart.');
  const limite = Buffer.from(`--${m[1] || m[2]}`);
  const campos = {};
  const archivos = [];
  let pos = buffer.indexOf(limite);
  if (pos === -1) throw solicitudInvalida('El formulario multipart está mal formado.');
  let n = 0;
  while (pos !== -1) {
    pos += limite.length;
    if (buffer.subarray(pos, pos + 2).toString() === '--') break; // cierre
    if (buffer.subarray(pos, pos + 2).toString() === '\r\n') pos += 2;
    const siguiente = buffer.indexOf(limite, pos);
    if (siguiente === -1) throw solicitudInvalida('El formulario multipart está incompleto.');
    if (++n > MAX_PARTES) throw solicitudInvalida('El formulario tiene demasiadas partes.');
    const parte = buffer.subarray(pos, siguiente - 2); // quita el \r\n previo al boundary
    const finCabecera = parte.indexOf('\r\n\r\n');
    if (finCabecera === -1) throw solicitudInvalida('El formulario multipart está mal formado.');
    const cabecera = parte.subarray(0, finCabecera).toString('utf8');
    const datos = parte.subarray(finCabecera + 4);
    const nombre = /name="([^"]*)"/i.exec(cabecera)?.[1];
    if (!nombre) throw solicitudInvalida('Una parte del formulario no tiene nombre.');
    const archivo = /filename="([^"]*)"/i.exec(cabecera);
    if (archivo) {
      const tipo = /content-type:\s*([^\r\n;]+)/i.exec(cabecera)?.[1]?.trim().toLowerCase() || 'application/octet-stream';
      if (archivo[1] !== '' || datos.length > 0) archivos.push({ campo: nombre, nombreArchivo: archivo[1], tipo, datos });
    } else {
      campos[nombre] = datos.toString('utf8');
    }
    pos = siguiente;
  }
  return { campos, archivos };
}

export async function leerPeticion(req, { limiteJson, limiteMultipart, multipart }) {
  const tipo = (req.headers['content-type'] || '').toLowerCase();
  if (multipart) {
    if (!tipo.startsWith('multipart/form-data')) throw tipoNoSoportado('Esta operación requiere multipart/form-data.');
    const buf = await leerCuerpo(req, limiteMultipart);
    return parsearMultipart(buf, req.headers['content-type']);
  }
  if (req.method === 'GET' || req.method === 'DELETE' || req.method === 'HEAD') {
    await leerCuerpo(req, limiteJson); // descarta
    return { campos: {}, archivos: [] };
  }
  if (tipo && !tipo.startsWith('application/json')) {
    throw tipoNoSoportado('Esta operación requiere application/json.');
  }
  const buf = await leerCuerpo(req, limiteJson);
  return { campos: parsearJson(buf), archivos: [] };
}
