// Punto de entrada: elige adaptadores según el entorno, siembra datos y levanta el servidor.
import { crearApp } from './app.js';
import { loadConfig } from './config.js';
import { MemoryStore } from './repos/memory.js';
import { sembrarCatalogos, sembrarDemo } from './seed.js';
import { pathToFileURL } from 'node:url';
import { cargarEnv } from './cargar-env.js';

export async function crearStores(config, cargadores = {}) {
  const cierres = [];
  let sql;
  let docs;
  if (config.dbMode === 'oracle') {
    const { OracleStore, crearPoolOracle } = await import('./repos/oracle.js');
    const { pool, driver } = await crearPoolOracle(config, cargadores.oracle);
    sql = new OracleStore({ pool, driver });
    cierres.push(() => pool.close(5));
  } else {
    sql = new MemoryStore();
  }
  if (config.docsMode === 'mongo') {
    const { MongoStore, crearBaseMongo } = await import('./repos/mongo.js');
    const { db, driver, cerrar } = await crearBaseMongo(config, cargadores.mongo);
    docs = new MongoStore({ db, driver });
    cierres.push(cerrar);
  } else {
    docs = new MemoryStore({ tipoId: 'texto' });
  }
  return { sql, docs, cierres };
}

export async function iniciar(env = process.env, log = console) {
  const config = loadConfig(env);
  const { sql, docs, cierres } = await crearStores(config);
  const app = crearApp({ config, sql, docs, registro: (nivel, err) => log.error(`[${nivel}]`, err?.stack || err) });
  await sembrarCatalogos(sql);
  if (config.seedDemo) {
    const r = await sembrarDemo(app.servicios, app.deps);
    if (!r.omitido) log.log(`Datos de demostración creados. Usuarios: ${r.usuarios.join(', ')} (contraseña en SEED_PASSWORD).`);
  }
  const servidor = app.servidor();
  await new Promise((ok) => servidor.listen(config.port, ok));
  log.log(`PISYS API en http://localhost:${config.port}  (docs: /api/docs) · BD=${config.dbMode} · docs=${config.docsMode} · IA=${app.deps.ia.nombre}`);
  const cerrar = async () => {
    await new Promise((ok) => servidor.close(ok));
    for (const c of cierres) await c();
  };
  return { servidor, cerrar, app, config };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cargarEnv(); {
  const { cerrar } = await iniciar();
  for (const senal of ['SIGINT', 'SIGTERM']) process.on(senal, () => cerrar().then(() => process.exit(0)));
}}
