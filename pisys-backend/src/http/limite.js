// Limitador de intentos en memoria (ventana deslizante simple).
import { demasiadasPeticiones } from './errors.js';

export class Limitador {
  constructor({ max, ventanaMs, ahora = () => Date.now() }) {
    this.max = max;
    this.ventanaMs = ventanaMs;
    this.ahora = ahora;
    this.registros = new Map();
  }
  #vigentes(clave) {
    const desde = this.ahora() - this.ventanaMs;
    const lista = (this.registros.get(clave) || []).filter((t) => t > desde);
    this.registros.set(clave, lista);
    return lista;
  }
  /** Cuenta el intento y falla con 429 si se superó el máximo. */
  consumir(clave) {
    const lista = this.#vigentes(clave);
    if (lista.length >= this.max) throw demasiadasPeticiones();
    lista.push(this.ahora());
  }
  /** Solo comprueba, sin contar (para contar solo los intentos fallidos). */
  comprobar(clave) {
    if (this.#vigentes(clave).length >= this.max) throw demasiadasPeticiones();
  }
  registrar(clave) {
    this.#vigentes(clave).push(this.ahora());
  }
  limpiar(clave) {
    this.registros.delete(clave);
  }
}
