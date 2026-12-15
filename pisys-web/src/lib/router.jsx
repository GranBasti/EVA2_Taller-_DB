// Enrutador mínimo basado en la History API (sin dependencias). API similar a react-router:
// <Link>, <Navigate>, useNavigate, useParams, useLocation y <Routes routes=[...]>.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const ContextoRuta = createContext({ ruta: '/', busqueda: '', navegar: () => {}, params: {} });

const leerUbicacion = () => ({ ruta: window.location.pathname, busqueda: window.location.search });

export function Router({ children }) {
  const [ubicacion, setUbicacion] = useState(leerUbicacion);

  useEffect(() => {
    const alCambiar = () => setUbicacion(leerUbicacion());
    window.addEventListener('popstate', alCambiar);
    return () => window.removeEventListener('popstate', alCambiar);
  }, []);

  const navegar = useCallback((destino, { replace = false } = {}) => {
    if (replace) window.history.replaceState({}, '', destino);
    else window.history.pushState({}, '', destino);
    setUbicacion(leerUbicacion());
    window.scrollTo?.(0, 0);
  }, []);

  const valor = useMemo(() => ({ ...ubicacion, navegar, params: {} }), [ubicacion, navegar]);
  return <ContextoRuta.Provider value={valor}>{children}</ContextoRuta.Provider>;
}

/** Compara un patrón ("/postulaciones/:id") con una ruta. Devuelve los parámetros o null. */
export function coincidir(patron, ruta) {
  const a = patron.split('/').filter(Boolean);
  const b = ruta.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) {
      try { params[a[i].slice(1)] = decodeURIComponent(b[i]); } catch { return null; }
    } else if (a[i] !== b[i]) return null;
  }
  return params;
}

export const useNavigate = () => useContext(ContextoRuta).navegar;
export const useParams = () => useContext(ContextoRuta).params;
export const useLocation = () => {
  const { ruta, busqueda } = useContext(ContextoRuta);
  return { pathname: ruta, search: busqueda };
};

export function Link({ to, replace, onClick, children, ...resto }) {
  const navegar = useNavigate();
  const alHacerClic = (e) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || resto.target === '_blank') return;
    e.preventDefault();
    navegar(to, { replace });
  };
  return <a href={to} onClick={alHacerClic} {...resto}>{children}</a>;
}

export function Navigate({ to, replace = true }) {
  const navegar = useNavigate();
  useEffect(() => { navegar(to, { replace }); }, [to, replace, navegar]);
  return null;
}

/**
 * Elige la primera ruta que coincide. Cada ruta: { path, render: (params) => elemento }.
 * `fallback` se muestra si ninguna coincide.
 */
export function Routes({ routes, fallback = null }) {
  const contexto = useContext(ContextoRuta);
  for (const r of routes) {
    const params = coincidir(r.path, contexto.ruta);
    if (params) {
      return <ContextoRuta.Provider value={{ ...contexto, params }}>{r.render(params)}</ContextoRuta.Provider>;
    }
  }
  return fallback;
}

/** Lee y actualiza parámetros de la URL (?q=...), útil para que los filtros sobrevivan a F5. */
export function useQuery() {
  const { busqueda } = useContext(ContextoRuta);
  const navegar = useNavigate();
  const { ruta } = useContext(ContextoRuta);
  const params = useMemo(() => new URLSearchParams(busqueda), [busqueda]);
  const cambiar = useCallback((cambios) => {
    const nuevo = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(cambios)) {
      if (v === undefined || v === null || v === '') nuevo.delete(k);
      else nuevo.set(k, String(v));
    }
    const qs = nuevo.toString();
    navegar(`${ruta}${qs ? `?${qs}` : ''}`, { replace: true });
  }, [navegar, ruta]);
  return [params, cambiar];
}
