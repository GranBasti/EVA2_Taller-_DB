import { useState } from 'react';
import { Campo } from '../components/ui.jsx';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { mensajeDeError } from '../lib/api.js';
import { Link, Navigate, useNavigate, useQuery } from '../lib/router.jsx';

export default function Login() {
  const { usuario, login } = useAuth();
  const navegar = useNavigate();
  const [params] = useQuery();
  const [datos, setDatos] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const siguiente = params.get('siguiente');
  const destino = siguiente && siguiente.startsWith('/') && !siguiente.startsWith('//') ? siguiente : '/panel';

  if (usuario) return <Navigate to={destino} />;

  const enviar = async (e) => {
    e.preventDefault();
    if (!datos.email.trim() || !datos.password) { setError('Escribe tu correo y tu contraseña.'); return; }
    setEnviando(true);
    setError('');
    try {
      await login(datos.email.trim(), datos.password);
      navegar(destino, { replace: true });
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <div className="acceso">
      <section className="acceso-lado" aria-label="Presentación">
        <Logo oscuro tamano={36} />
        <div>
          <h1>Reclutar bien toma criterio, no solo velocidad.</h1>
          <p>PISYS ordena las postulaciones, agenda las entrevistas y reúne las evaluaciones. La IA apoya el análisis, pero cada decisión la toma una persona.</p>
        </div>
        <svg className="estela" viewBox="0 0 200 120" aria-hidden="true"><path d="M10 70c28-48 70-62 112-48l34-20-8 40 22 26-34 8c-20 28-62 36-96 14L10 100z" fill="#ee6a52" /></svg>
        <p className="mb-0">¿Buscas trabajo? <Link to="/portal" className="link-light">Mira las ofertas abiertas</Link>.</p>
      </section>
      <section className="acceso-form">
        <form onSubmit={enviar} noValidate>
          <h2>Ingreso del equipo</h2>
          <p className="texto-suave mb-4">Usa la cuenta que te asignó el administrador.</p>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          <Campo id="login-email" etiqueta="Correo">
            <input id="login-email" type="email" className="form-control" autoComplete="username" value={datos.email} onChange={(e) => setDatos({ ...datos, email: e.target.value })} autoFocus />
          </Campo>
          <Campo id="login-password" etiqueta="Contraseña">
            <input id="login-password" type="password" className="form-control" autoComplete="current-password" value={datos.password} onChange={(e) => setDatos({ ...datos, password: e.target.value })} />
          </Campo>
          <button type="submit" className="btn btn-primary w-100" disabled={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>
        </form>
      </section>
    </div>
  );
}
