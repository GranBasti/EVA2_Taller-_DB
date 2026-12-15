import Layout, { PublicLayout } from './components/Layout.jsx';
import { Spinner } from './components/ui.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { puedeEntrar } from './lib/permisos.js';
import { Navigate, Router, Routes, useLocation } from './lib/router.jsx';
import CandidatoDetalle from './pages/CandidatoDetalle.jsx';
import CandidatoForm from './pages/CandidatoForm.jsx';
import Candidatos from './pages/Candidatos.jsx';
import Dashboard from './pages/Dashboard.jsx';
import { NoEncontrada, SinPermiso } from './pages/Errores.jsx';
import Entrevistas from './pages/Entrevistas.jsx';
import Evaluaciones from './pages/Evaluaciones.jsx';
import Login from './pages/Login.jsx';
import OfertaDetalle from './pages/OfertaDetalle.jsx';
import OfertaForm from './pages/OfertaForm.jsx';
import Ofertas from './pages/Ofertas.jsx';
import PostulacionDetalle from './pages/PostulacionDetalle.jsx';
import Postulaciones from './pages/Postulaciones.jsx';
import Pruebas from './pages/Pruebas.jsx';
import Solicitudes from './pages/Solicitudes.jsx';
import Usuarios from './pages/Usuarios.jsx';
import OfertaPublica from './pages/publico/OfertaPublica.jsx';
import Portal from './pages/publico/Portal.jsx';
import PruebaPublica from './pages/publico/PruebaPublica.jsx';

function Protegida({ children }) {
  const { usuario, listo } = useAuth();
  const { pathname, search } = useLocation();
  if (!listo) return <Spinner texto="Verificando tu sesión…" />;
  if (!usuario) return <Navigate to={`/login?siguiente=${encodeURIComponent(pathname + search)}`} />;
  return <Layout>{puedeEntrar(usuario.rol, pathname) ? children : <SinPermiso />}</Layout>;
}

const publica = (Pagina) => () => <PublicLayout><Pagina /></PublicLayout>;
const interna = (Pagina) => () => <Protegida><Pagina /></Protegida>;

// El orden importa: las rutas fijas (/ofertas/nueva) van antes de las que tienen parámetros (/ofertas/:id).
export const RUTAS = [
  { path: '/', render: () => <Navigate to="/portal" /> },
  { path: '/login', render: () => <Login /> },
  { path: '/portal', render: publica(Portal) },
  { path: '/portal/ofertas/:id', render: publica(OfertaPublica) },
  { path: '/prueba/:token', render: publica(PruebaPublica) },
  { path: '/panel', render: interna(Dashboard) },
  { path: '/ofertas', render: interna(Ofertas) },
  { path: '/ofertas/nueva', render: interna(OfertaForm) },
  { path: '/ofertas/:id', render: interna(OfertaDetalle) },
  { path: '/ofertas/:id/editar', render: interna(OfertaForm) },
  { path: '/solicitudes', render: interna(Solicitudes) },
  { path: '/candidatos', render: interna(Candidatos) },
  { path: '/candidatos/nuevo', render: interna(CandidatoForm) },
  { path: '/candidatos/:id', render: interna(CandidatoDetalle) },
  { path: '/candidatos/:id/editar', render: interna(CandidatoForm) },
  { path: '/postulaciones', render: interna(Postulaciones) },
  { path: '/postulaciones/:id', render: interna(PostulacionDetalle) },
  { path: '/entrevistas', render: interna(Entrevistas) },
  { path: '/evaluaciones', render: interna(Evaluaciones) },
  { path: '/pruebas', render: interna(Pruebas) },
  { path: '/usuarios', render: interna(Usuarios) },
];

export function AppRoutes() {
  return <Routes routes={RUTAS} fallback={<PublicLayout><NoEncontrada /></PublicLayout>} />;
}

export default function App() {
  return (
    <Router>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </Router>
  );
}
