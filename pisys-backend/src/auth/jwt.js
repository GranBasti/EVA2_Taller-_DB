// JWT HS256 con el módulo crypto de Node (sin librerías).
import { createHmac, timingSafeEqual } from 'node:crypto';

const b64 = (b) => Buffer.from(b).toString('base64url');
const firmar = (datos, secreto) => createHmac('sha256', secreto).update(datos).digest('base64url');

export function firmarToken(payload, secreto, ttlSegundos, ahora = () => Date.now()) {
  const iat = Math.floor(ahora() / 1000);
  const cuerpo = { ...payload, iat, exp: iat + ttlSegundos };
  const datos = `${b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64(JSON.stringify(cuerpo))}`;
  return { token: `${datos}.${firmar(datos, secreto)}`, payload: cuerpo };
}

/** Devuelve el payload o lanza Error con message 'malformado' | 'firma' | 'expirado'. */
export function verificarToken(token, secreto, ahora = () => Date.now()) {
  const partes = typeof token === 'string' ? token.split('.') : [];
  if (partes.length !== 3) throw new Error('malformado');
  let cabecera;
  let payload;
  try {
    cabecera = JSON.parse(Buffer.from(partes[0], 'base64url').toString());
    payload = JSON.parse(Buffer.from(partes[1], 'base64url').toString());
  } catch {
    throw new Error('malformado');
  }
  if (cabecera.alg !== 'HS256') throw new Error('firma'); // evita el ataque alg=none
  const esperada = Buffer.from(firmar(`${partes[0]}.${partes[1]}`, secreto));
  const recibida = Buffer.from(partes[2]);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) throw new Error('firma');
  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(ahora() / 1000)) throw new Error('expirado');
  return payload;
}
