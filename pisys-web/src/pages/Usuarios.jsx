// Alta de usuarios internos (solo administrador).
import { useState } from 'react';
import { Campo, EncabezadoPagina } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api, erroresPorCampo, mensajeDeError } from '../lib/api.js';
import { NOMBRE_ROL } from '../lib/permisos.js';
import { hayErrores, sinError, validarPersona } from '../lib/validacion.js';

const VACIO = { nombre: '', apellido: '', email: '', password: '', rol: 'ANALISTA' };

export function validarUsuario(d) {
  const e = validarPersona(d);
  if (!d.password) e.password = 'Escribe una contraseña.';
  else if (d.password.length < 8 || !/[A-Za-z]/.test(d.password) || !/\d/.test(d.password)) e.password = 'Usa al menos 8 caracteres, con letras y números.';
  return e;
}

export default function Usuarios() {
  const toast = useToast();
  const [d, setD] = useState(VACIO);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [guardando, setGuardando] = useState(false);
  const poner = (c) => (e) => { setD({ ...d, [c]: e.target.value }); setErrores((x) => sinError(x, c)); };

  const crear = async (e) => {
    e.preventDefault();
    setErrorGeneral('');
    const encontrados = validarUsuario(d);
    setErrores(encontrados);
    if (hayErrores(encontrados)) return;
    setGuardando(true);
    try {
      await api.post('/api/usuarios', { nombre: d.nombre.trim(), apellido: d.apellido.trim(), email: d.email.trim(), password: d.password, rol: d.rol });
      toast.ok(`Usuario creado: ${d.email.trim()}. Entrégale su contraseña por un canal seguro.`);
      setD(VACIO);
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      setErrores(porCampo);
      setErrorGeneral(hayErrores(porCampo) ? 'Revisa los campos marcados.' : mensajeDeError(err));
    } finally { setGuardando(false); }
  };

  return (
    <>
      <EncabezadoPagina titulo="Usuarios" subtitulo="Crea cuentas para el equipo. El rol define qué puede ver y hacer cada persona." />
      <form onSubmit={crear} noValidate className="tarjeta" style={{ maxWidth: 640 }} aria-label="Nuevo usuario">
        {errorGeneral && <div className="alert alert-danger" role="alert">{errorGeneral}</div>}
        <div className="row g-3">
          <div className="col-sm-6"><Campo id="u-nombre" etiqueta="Nombre" obligatorio error={errores.nombre}><input id="u-nombre" className="form-control" value={d.nombre} onChange={poner('nombre')} /></Campo></div>
          <div className="col-sm-6"><Campo id="u-apellido" etiqueta="Apellido" obligatorio error={errores.apellido}><input id="u-apellido" className="form-control" value={d.apellido} onChange={poner('apellido')} /></Campo></div>
        </div>
        <Campo id="u-email" etiqueta="Correo" obligatorio error={errores.email}><input id="u-email" type="email" className="form-control" value={d.email} onChange={poner('email')} autoComplete="off" /></Campo>
        <div className="row g-3">
          <div className="col-sm-6"><Campo id="u-password" etiqueta="Contraseña inicial" obligatorio error={errores.password} ayuda="Mínimo 8 caracteres, con letras y números."><input id="u-password" type="password" className="form-control" value={d.password} onChange={poner('password')} autoComplete="new-password" /></Campo></div>
          <div className="col-sm-6">
            <Campo id="u-rol" etiqueta="Rol" obligatorio error={errores.rol}>
              <select id="u-rol" className="form-select" value={d.rol} onChange={poner('rol')}>{Object.entries(NOMBRE_ROL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Campo>
          </div>
        </div>
        <div className="text-end border-top pt-3"><button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Creando…' : 'Crear usuario'}</button></div>
      </form>
    </>
  );
}
