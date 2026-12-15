// Contraseñas con scrypt: formato  scrypt$<salt hex>$<hash hex>
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const LARGO = 64;

export async function hashPassword(password) {
  const sal = randomBytes(16);
  const hash = await scryptAsync(password, sal, LARGO);
  return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`;
}

export async function verificarPassword(password, almacenado) {
  const [alg, salHex, hashHex] = String(almacenado || '').split('$');
  if (alg !== 'scrypt' || !salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, 'hex');
  const calculado = await scryptAsync(password, Buffer.from(salHex, 'hex'), esperado.length);
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

export function passwordValida(password) {
  return typeof password === 'string' && password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}
