// Uso: USUARIO_PASSWORD=... node scripts/fijar-password.js correo@dominio
// Asigna contraseña (hash scrypt) a un empleado que ya existe, p. ej. los de la base de EVA2.
import { loadConfig } from '../src/config.js';
import { hashPassword, passwordValida } from '../src/auth/password.js';
import { crearStores } from '../src/index.js';
import { cargarEnv } from '../src/cargar-env.js';

cargarEnv();
const [email] = process.argv.slice(2);
const password = process.env.USUARIO_PASSWORD;
if (!email || !password) {
  console.error('Uso: USUARIO_PASSWORD=... node scripts/fijar-password.js correo');
  process.exit(1);
}
if (!passwordValida(password)) {
  console.error('La contraseña debe tener al menos 8 caracteres con letras y números.');
  process.exit(1);
}
const config = loadConfig();
const { sql, cierres } = await crearStores(config);
const [emp] = await sql.find('empleados', { email });
if (!emp) {
  console.error(`No existe un empleado con el correo ${email}.`);
  process.exitCode = 1;
} else {
  await sql.update('empleados', emp.id, { passwordHash: await hashPassword(password), activo: true });
  console.log(`Contraseña actualizada para ${email}.`);
}
for (const c of cierres) await c();
