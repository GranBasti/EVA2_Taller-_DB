import { randomUUID } from 'node:crypto';
import { firmarToken, verificarToken } from '../auth/jwt.js';
import { hashPassword, passwordValida, verificarPassword } from '../auth/password.js';
import { conflicto, noAutenticado, validacion } from '../http/errors.js';
import { ROL_APP } from './constantes.js';

export function crearAuth(deps) {
  const { sql, docs, config } = deps;
  let hashFalso; // para que un correo inexistente tarde lo mismo que uno existente
  const rolDe = async (idRol) => ROL_APP[(await sql.get('roles', idRol))?.nombre] || null;
  const publico = (e, rol) => ({ id: e.id, nombre: e.nombre, apellido: e.apellido, email: e.email, rol });

  return {
    async login({ email, password }, ip) {
      const clave = `${ip}|${email}`;
      deps.limites.login.comprobar(clave);
      const [emp] = await sql.find('empleados', { email });
      hashFalso ??= await hashPassword('no-existe-0');
      const ok = await verificarPassword(password, emp?.passwordHash ?? hashFalso);
      const rol = emp && emp.activo !== false ? await rolDe(emp.idRol) : null;
      if (!emp || !ok || !rol) {
        deps.limites.login.registrar(clave);
        throw noAutenticado('Correo o contraseña incorrectos.');
      }
      deps.limites.login.limpiar(clave);
      const { token, payload } = firmarToken({ sub: emp.id, rol, nombre: `${emp.nombre} ${emp.apellido}`, jti: randomUUID() }, config.jwtSecret, config.jwtTtlSeconds, deps.reloj);
      return { token, tipo: 'Bearer', expiraEn: payload.exp - payload.iat, usuario: publico(emp, rol) };
    },

    /** Devuelve el usuario autenticado o lanza 401. Rechaza tokens revocados con el cierre de sesión. */
    async autenticar(req) {
      const cabecera = req.headers.authorization || '';
      const [esquema, token] = cabecera.split(' ');
      if (esquema !== 'Bearer' || !token) throw noAutenticado('Falta el token de acceso (Authorization: Bearer ...).');
      let payload;
      try {
        payload = verificarToken(token, config.jwtSecret, deps.reloj);
      } catch (e) {
        throw noAutenticado(e.message === 'expirado' ? 'La sesión expiró. Inicia sesión nuevamente.' : 'Token inválido.');
      }
      if ((await docs.find('revocados', { jti: payload.jti })).length) throw noAutenticado('La sesión fue cerrada.');
      const emp = await sql.get('empleados', payload.sub);
      if (!emp || emp.activo === false) throw noAutenticado('El usuario ya no está activo.');
      return { id: emp.id, rol: payload.rol, nombre: payload.nombre, jti: payload.jti, exp: payload.exp };
    },

    async logout(usuario) {
      await docs.insert('revocados', { jti: usuario.jti, exp: usuario.exp });
      const ahora = Math.floor((deps.reloj ? deps.reloj() : new Date()).getTime() / 1000);
      for (const r of await docs.find('revocados')) if (r.exp <= ahora) await docs.remove('revocados', r.id); // limpieza
      return { mensaje: 'Sesión cerrada.' };
    },

    async perfil(usuario) {
      const emp = await sql.get('empleados', usuario.id);
      return publico(emp, usuario.rol);
    },

    async crearUsuario({ nombre, apellido, email, password, rol }) {
      if (!passwordValida(password)) throw validacion([{ campo: 'password', mensaje: 'Debe tener al menos 8 caracteres con letras y números.' }]);
      const roles = await sql.find('roles');
      const fila = roles.find((r) => ROL_APP[r.nombre] === rol);
      if (!fila) throw validacion([{ campo: 'rol', mensaje: 'El rol no existe en la base de datos.' }]);
      if ((await sql.find('empleados', { email })).length) throw conflicto('Ya existe un empleado con ese correo.');
      const emp = await sql.insert('empleados', { nombre, apellido, email, idRol: fila.id, passwordHash: await hashPassword(password), activo: true });
      return publico(emp, rol);
    },

    async responsables() {
      const lista = await sql.find('empleados');
      const salida = [];
      for (const e of lista) if (e.activo !== false) salida.push({ id: e.id, nombre: `${e.nombre} ${e.apellido}`, rol: await rolDe(e.idRol) });
      return salida;
    },
  };
}
