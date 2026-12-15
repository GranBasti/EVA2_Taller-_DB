// Estructura del panel interno (menú lateral por rol + barra superior) y de las páginas públicas.
import { useState } from 'react';
import Icon from './Icon.jsx';
import Logo from './Logo.jsx';
import Notificaciones from './Notificaciones.jsx';
import { Avatar } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { NOMBRE_ROL, menuPara } from '../lib/permisos.js';
import { Link, useLocation, useNavigate } from '../lib/router.jsx';

export default function Layout({ children }) {
  const { usuario, logout } = useAuth();
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);

  const menu = menuPara(usuario.rol);
  const grupos = [...new Set(menu.map((m) => m.grupo))];
  const activo = (ruta) => pathname === ruta || pathname.startsWith(`${ruta}/`);
  const nombreCompleto = `${usuario.nombre} ${usuario.apellido || ''}`.trim();

  const salir = async () => { await logout(); navegar('/login', { replace: true }); };

  return (
    <div className="app">
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <aside className={`barra-lateral ${abierto ? 'abierta' : ''}`} aria-label="Menú principal">
        <div className="barra-marca"><Logo oscuro /></div>
        <nav>
          {grupos.map((g) => (
            <div className="menu-grupo" key={g}>
              <p className="menu-titulo">{g}</p>
              {menu.filter((m) => m.grupo === g).map((m) => (
                <Link key={m.ruta} to={m.ruta} className={`menu-item ${activo(m.ruta) ? 'activo' : ''}`} aria-current={activo(m.ruta) ? 'page' : undefined} onClick={() => setAbierto(false)}>
                  <Icon nombre={m.icono} tamano={19} />
                  <span>{m.etiqueta}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="barra-usuario">
          <Avatar nombre={nombreCompleto} tamano={36} />
          <div className="min-w-0">
            <strong>{nombreCompleto}</strong>
            <span>{NOMBRE_ROL[usuario.rol] || usuario.rol}</span>
          </div>
          <button type="button" className="btn-icono" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={salir}><Icon nombre="salir" tamano={18} /></button>
        </div>
      </aside>
      {abierto && <button type="button" className="velo" aria-label="Cerrar menú" onClick={() => setAbierto(false)} />}
      <div className="zona-principal">
        <header className="barra-superior">
          <button type="button" className="btn-icono boton-menu" aria-label="Abrir menú" onClick={() => setAbierto(true)}><Icon nombre="menu" /></button>
          <Link to="/portal" className="enlace-portal">Ver portal público</Link>
          <Notificaciones />
        </header>
        <main id="contenido" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}

export function PublicLayout({ children }) {
  const { usuario } = useAuth();
  return (
    <div className="publico">
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <header className="publico-cabecera">
        <Link to="/portal" className="logo-enlace" aria-label="PISYS, inicio"><Logo /></Link>
        <nav aria-label="Navegación pública">
          <Link to="/portal">Ofertas de trabajo</Link>
          {usuario ? <Link to="/panel" className="btn btn-sm btn-primary">Ir al panel</Link> : <Link to="/login" className="btn btn-sm btn-outline-primary">Ingreso del equipo</Link>}
        </nav>
      </header>
      <main id="contenido" tabIndex={-1}>{children}</main>
      <footer className="publico-pie">
        <p>PISYS · Reclutamiento para la industria del salmón.</p>
        <p>Tus datos se usan solo para evaluar tu postulación. Una persona revisa cada candidatura.</p>
      </footer>
    </div>
  );
}
