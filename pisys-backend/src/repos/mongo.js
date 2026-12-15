// Store sobre MongoDB. Recibe la base (Db) y el driver por inyección para poder probarlo sin servidor.
function aFiltro(where, oid) {
  const filtro = {};
  for (const [campo, valor] of Object.entries(where)) {
    const clave = campo === 'id' ? '_id' : campo;
    const conv = (v) => (campo === 'id' ? oid(v) : v);
    if (valor && typeof valor === 'object' && Array.isArray(valor.in)) filtro[clave] = { $in: valor.in.map(conv) };
    else filtro[clave] = conv(valor ?? null);
  }
  return filtro;
}

function aDominio(doc) {
  if (!doc) return null;
  const { _id, ...resto } = doc;
  return { ...resto, id: String(_id) };
}

export class MongoStore {
  constructor({ db, driver }) {
    this.db = db;
    this.oid = (v) => new driver.ObjectId(String(v));
  }
  #col(entidad) {
    return this.db.collection(entidad);
  }
  async insert(entidad, datos) {
    const r = await this.#col(entidad).insertOne({ ...datos });
    return { ...datos, id: String(r.insertedId) };
  }
  async get(entidad, id) {
    let oid;
    try { oid = this.oid(id); } catch { return null; } // id con formato inválido
    return aDominio(await this.#col(entidad).findOne({ _id: oid }));
  }
  async find(entidad, where = {}, { orden, limite } = {}) {
    let cursor = this.#col(entidad).find(aFiltro(where, this.oid));
    if (orden) cursor = cursor.sort({ [orden.replace(/^-/, '')]: orden.startsWith('-') ? -1 : 1 });
    if (limite) cursor = cursor.limit(limite);
    return (await cursor.toArray()).map(aDominio);
  }
  async count(entidad, where = {}) {
    return this.#col(entidad).countDocuments(aFiltro(where, this.oid));
  }
  async update(entidad, id, cambios) {
    const limpio = Object.fromEntries(Object.entries(cambios).filter(([, v]) => v !== undefined));
    const doc = await this.#col(entidad).findOneAndUpdate({ _id: this.oid(id) }, { $set: limpio }, { returnDocument: 'after' });
    return aDominio(doc);
  }
  async remove(entidad, id) {
    const r = await this.#col(entidad).deleteOne({ _id: this.oid(id) });
    return r.deletedCount > 0;
  }
  /** MongoDB Atlas gratuito / instancias sin réplica no soportan transacciones: se ejecuta directo. */
  async transaction(fn) {
    return fn(this);
  }
}

export async function crearBaseMongo(config, cargar = () => import('mongodb')) {
  const driver = await cargar(); // dependencia opcional
  const cliente = new driver.MongoClient(config.mongo.uri);
  await cliente.connect();
  return { db: cliente.db(config.mongo.db), driver, cerrar: () => cliente.close() };
}
