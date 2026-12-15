// Store en memoria: se usa en los tests y en desarrollo. Misma interfaz que Oracle y MongoDB.
import { randomBytes } from 'node:crypto';

function coincide(fila, where) {
  return Object.entries(where).every(([campo, esperado]) => {
    const real = fila[campo] ?? null;
    if (esperado && typeof esperado === 'object' && Array.isArray(esperado.in)) return esperado.in.includes(real);
    return real === (esperado ?? null);
  });
}

export class MemoryStore {
  constructor({ tipoId = 'numero' } = {}) {
    this.tipoId = tipoId;
    this.tablas = new Map();
    this.secuencias = new Map();
  }
  #tabla(entidad) {
    if (!this.tablas.has(entidad)) this.tablas.set(entidad, new Map());
    return this.tablas.get(entidad);
  }
  #nuevoId(entidad) {
    if (this.tipoId === 'texto') return randomBytes(12).toString('hex');
    const n = (this.secuencias.get(entidad) || 0) + 1;
    this.secuencias.set(entidad, n);
    return n;
  }
  async insert(entidad, datos) {
    const id = this.#nuevoId(entidad);
    const fila = { ...structuredClone(datos), id };
    this.#tabla(entidad).set(id, fila);
    return structuredClone(fila);
  }
  async get(entidad, id) {
    const fila = this.#tabla(entidad).get(this.tipoId === 'texto' ? String(id) : Number(id));
    return fila ? structuredClone(fila) : null;
  }
  async find(entidad, where = {}, { orden, limite } = {}) {
    let filas = [...this.#tabla(entidad).values()].filter((f) => coincide(f, where));
    if (orden) {
      const desc = orden.startsWith('-');
      const campo = desc ? orden.slice(1) : orden;
      filas.sort((a, b) => {
        const x = a[campo] ?? '';
        const y = b[campo] ?? '';
        return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1);
      });
    }
    if (limite) filas = filas.slice(0, limite);
    return structuredClone(filas);
  }
  async count(entidad, where = {}) {
    return [...this.#tabla(entidad).values()].filter((f) => coincide(f, where)).length;
  }
  async update(entidad, id, cambios) {
    const clave = this.tipoId === 'texto' ? String(id) : Number(id);
    const fila = this.#tabla(entidad).get(clave);
    if (!fila) return null;
    for (const [k, v] of Object.entries(cambios)) if (v !== undefined) fila[k] = structuredClone(v);
    return structuredClone(fila);
  }
  async remove(entidad, id) {
    return this.#tabla(entidad).delete(this.tipoId === 'texto' ? String(id) : Number(id));
  }
  /** Transacción: si fn falla, se restaura el estado anterior. */
  async transaction(fn) {
    const respaldo = structuredClone({ tablas: [...this.tablas].map(([k, v]) => [k, [...v]]), sec: [...this.secuencias] });
    try {
      return await fn(this);
    } catch (err) {
      this.tablas = new Map(respaldo.tablas.map(([k, v]) => [k, new Map(v)]));
      this.secuencias = new Map(respaldo.sec);
      throw err;
    }
  }
}
