// Uso: node scripts/crear-usuario.js "Nombre" "Apellido" correo@dominio ROL (ADMIN|ANALISTA|EVALUADOR)
// La contraseña se pide por la variable USUARIO_PASSWORD (así no queda en el historial del shell).
import { crearApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { crearStores } from '../src/index.js';
import { sembrarCatalogos } from '../src/seed.js';
import { cargarEnv } from '../src/cargar-env.js';

cargarEnv();
const [nombre, apellido, email, rol] = process.argv.slice(2);
const password = process.env.USUARIO_PASSWORD;
if (!nombre || !apellido || !email || !rol || !password) {
  console.error('Uso: USUARIO_PASSWORD=... node scripts/crear-usuario.js "Nombre" "Apellido" correo ROL');
  process.exit(1);
}
const config = loadConfig();
const { sql, docs, cierres } = await crearStores(config);
const app = crearApp({ config, sql, docs });
await sembrarCatalogos(sql);
const u = await app.servicios.auth.crearUsuario({ nombre, apellido, email, password, rol });
console.log(`Usuario creado: ${u.email} (${u.rol})`);
for (const c of cierres) await c();
