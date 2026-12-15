// Store sobre Oracle (node-oracledb en modo Thin: no requiere Instant Client).
// Recibe el pool y el driver por inyección para poder probarlo sin una base real.
import { ESQUEMA } from './esquema.js';

const FMT_FECHA = 'YYYY-MM-DD';
const FMT_TS = 'YYYY-MM-DD"T"HH24:MI:SS.FF3';

function columna(meta, campo) {
  const def = meta.cols[campo];
  if (!def) throw new Error(`Campo desconocido: ${campo}`);
  return Array.isArray(def) ? { nombre: def[0], tipo: def[1] } : { nombre: def, tipo: 'texto' };
}

function expresionSelect(meta) {
  const partes = [`${meta.pk} AS "id"`];
  for (const campo of Object.keys(meta.cols)) {
    const { nombre, tipo } = columna(meta, campo);
    if (tipo === 'fecha') partes.push(`TO_CHAR(${nombre}, '${FMT_FECHA}') AS "${campo}"`);
    else if (tipo === 'ts') partes.push(`TO_CHAR(${nombre}, '${FMT_TS}') AS "${campo}"`);
    else partes.push(`${nombre} AS "${campo}"`);
  }
  return partes.join(', ');
}

function aBind(tipo, valor) {
  if (valor === undefined) return null;
  if (valor === null) return null;
  if (tipo === 'bool') return valor ? 1 : 0;
  if (tipo === 'lineas') return Array.isArray(valor) ? valor.join('\n') : valor;
  if (tipo === 'ts') return String(valor).replace(/Z$/, '');
  return valor;
}

function placeholder(tipo, bind) {
  if (tipo === 'fecha') return `TO_DATE(:${bind}, '${FMT_FECHA}')`;
  if (tipo === 'ts') return `TO_TIMESTAMP(:${bind}, '${FMT_TS}')`;
  return `:${bind}`;
}

function aDominio(meta, fila) {
  if (!fila) return null;
  const salida = { id: fila.id };
  for (const campo of Object.keys(meta.cols)) {
    const { tipo } = columna(meta, campo);
    const v = fila[campo] ?? null;
    if (tipo === 'bool') salida[campo] = v === null ? null : Number(v) === 1;
    else if (tipo === 'lineas') salida[campo] = v ? String(v).split('\n').filter(Boolean) : [];
    else salida[campo] = v;
  }
  return salida;
}

export class OracleStore {
  /**
   * @param {object} opts { pool, driver, conexion? }  conexion = conexión de una transacción abierta
   */
  constructor({ pool, driver, conexion = null }) {
    this.pool = pool;
    this.driver = driver;
    this.conexion = conexion;
  }
  async #ejecutar(sql, binds = {}) {
    const opciones = { outFormat: this.driver.OUT_FORMAT_OBJECT, autoCommit: !this.conexion };
    if (this.conexion) return this.conexion.execute(sql, binds, opciones);
    const c = await this.pool.getConnection();
    try {
      return await c.execute(sql, binds, opciones);
    } finally {
      await c.close();
    }
  }
  #meta(entidad) {
    const meta = ESQUEMA[entidad];
    if (!meta) throw new Error(`Entidad desconocida: ${entidad}`);
    return meta;
  }
  #where(meta, where) {
    const condiciones = [];
    const binds = {};
    let i = 0;
    for (const [campo, valor] of Object.entries(where)) {
      const { nombre, tipo } = campo === 'id' ? { nombre: meta.pk, tipo: 'texto' } : columna(meta, campo);
      if (valor === null || valor === undefined) { condiciones.push(`${nombre} IS NULL`); continue; }
      if (typeof valor === 'object' && Array.isArray(valor.in)) {
        if (valor.in.length === 0) { condiciones.push('1 = 0'); continue; }
        const nombres = valor.in.map((v) => { const b = `w${i++}`; binds[b] = aBind(tipo, v); return `:${b}`; });
        condiciones.push(`${nombre} IN (${nombres.join(', ')})`);
        continue;
      }
      const b = `w${i++}`;
      binds[b] = aBind(tipo, valor);
      condiciones.push(`${nombre} = ${placeholder(tipo, b)}`);
    }
    return { texto: condiciones.length ? ` WHERE ${condiciones.join(' AND ')}` : '', binds };
  }
  async insert(entidad, datos) {
    const meta = this.#meta(entidad);
    const cols = [];
    const marcas = [];
    const binds = {};
    for (const [campo, valor] of Object.entries(datos)) {
      if (valor === undefined) continue;
      const { nombre, tipo } = columna(meta, campo);
      cols.push(nombre);
      marcas.push(placeholder(tipo, `v_${campo}`));
      binds[`v_${campo}`] = aBind(tipo, valor);
    }
    binds.nuevo_id = { dir: this.driver.BIND_OUT, type: this.driver.NUMBER };
    const r = await this.#ejecutar(`INSERT INTO ${meta.tabla} (${cols.join(', ')}) VALUES (${marcas.join(', ')}) RETURNING ${meta.pk} INTO :nuevo_id`, binds);
    return this.get(entidad, r.outBinds.nuevo_id[0]);
  }
  async get(entidad, id) {
    const filas = await this.find(entidad, { id: Number(id) }, { limite: 1 });
    return filas[0] || null;
  }
  async find(entidad, where = {}, { orden, limite } = {}) {
    const meta = this.#meta(entidad);
    const { texto, binds } = this.#where(meta, where);
    let sql = `SELECT ${expresionSelect(meta)} FROM ${meta.tabla}${texto}`;
    if (orden) {
      const desc = orden.startsWith('-');
      const campo = desc ? orden.slice(1) : orden;
      const col = campo === 'id' ? meta.pk : columna(meta, campo).nombre;
      sql += ` ORDER BY ${col} ${desc ? 'DESC' : 'ASC'}`;
    }
    if (limite) sql += ` FETCH FIRST ${Number(limite)} ROWS ONLY`;
    const r = await this.#ejecutar(sql, binds);
    return r.rows.map((f) => aDominio(meta, f));
  }
  async count(entidad, where = {}) {
    const meta = this.#meta(entidad);
    const { texto, binds } = this.#where(meta, where);
    const r = await this.#ejecutar(`SELECT COUNT(*) AS "total" FROM ${meta.tabla}${texto}`, binds);
    return Number(r.rows[0].total);
  }
  async update(entidad, id, cambios) {
    const meta = this.#meta(entidad);
    const sets = [];
    const binds = { pk_id: Number(id) };
    for (const [campo, valor] of Object.entries(cambios)) {
      if (valor === undefined) continue;
      const { nombre, tipo } = columna(meta, campo);
      sets.push(`${nombre} = ${placeholder(tipo, `s_${campo}`)}`);
      binds[`s_${campo}`] = aBind(tipo, valor);
    }
    if (sets.length) {
      const r = await this.#ejecutar(`UPDATE ${meta.tabla} SET ${sets.join(', ')} WHERE ${meta.pk} = :pk_id`, binds);
      if (!r.rowsAffected) return null;
    }
    return this.get(entidad, id);
  }
  async remove(entidad, id) {
    const meta = this.#meta(entidad);
    const r = await this.#ejecutar(`DELETE FROM ${meta.tabla} WHERE ${meta.pk} = :pk_id`, { pk_id: Number(id) });
    return r.rowsAffected > 0;
  }
  /** Transacción real: una conexión, commit al terminar y rollback si fn falla. */
  async transaction(fn) {
    if (this.conexion) return fn(this); // ya dentro de una transacción
    const conexion = await this.pool.getConnection();
    try {
      const resultado = await fn(new OracleStore({ pool: this.pool, driver: this.driver, conexion }));
      await conexion.commit();
      return resultado;
    } catch (err) {
      await conexion.rollback();
      throw err;
    } finally {
      await conexion.close();
    }
  }
}

export async function crearPoolOracle(config, cargar = () => import('oracledb')) {
  const { default: oracledb } = await cargar(); // dependencia opcional
  oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
  const pool = await oracledb.createPool({
    user: config.oracle.user,
    password: config.oracle.password,
    connectString: config.oracle.connectString,
    poolMin: 1,
    poolMax: 8,
  });
  return { pool, driver: oracledb };
}
