// Sesión del usuario: login contra la API, token JWT en sessionStorage y cierre de sesión con revocación.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { alSesionExpirada, api, fijarToken } from '../lib/api.js';
import { useToast } from './ToastContext.jsx';

const CLAVE = 'pisys.token';
const ContextoAuth = createContext(null);

export const useAuth = () => useContext(ContextoAuth);

const leerGuardado = () => { try { return sessionStorage.getItem(CLAVE); } catch { return null; } };
const guardar = (t) => { try { if (t) sessionStorage.setItem(CLAVE, t); else sessionStorage.removeItem(CLAVE); } catch { /* sin almacenamiento */ } };

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [listo, setListo] = useState(false);
  const toast = useToast();

  const limpiar = useCallback(() => { fijarToken(null); guardar(null); setUsuario(null); }, []);

  // Si el servidor responde 401 con una sesión abierta (token vencido o revocado), se cierra la sesión.
  useEffect(() => {
    alSesionExpirada(() => { limpiar(); toast.info('Tu sesión expiró. Inicia sesión de nuevo.'); });
    return () => alSesionExpirada(null);
  }, [limpiar, toast]);

  // Al cargar la página, se valida el token guardado contra /auth/perfil.
  useEffect(() => {
    let vivo = true;
    const guardado = leerGuardado();
    if (!guardado) { setListo(true); return undefined; }
    fijarToken(guardado);
    api.get('/api/auth/perfil')
      .then((u) => { if (vivo) setUsuario(u); })
      .catch(() => { if (vivo) limpiar(); })
      .finally(() => { if (vivo) setListo(true); });
    return () => { vivo = false; };
  }, [limpiar]);

  const login = useCallback(async (email, password) => {
    const r = await api.post('/api/auth/login', { email, password });
    fijarToken(r.token);
    guardar(r.token);
    setUsuario(r.usuario);
    return r.usuario;
  }, []);

  const logout = useCallback(async () => {
    try { await api.post('/api/auth/logout'); } catch { /* aunque falle, se cierra la sesión local */ }
    limpiar();
  }, [limpiar]);

  const valor = useMemo(() => ({ usuario, listo, login, logout }), [usuario, listo, login, logout]);
  return <ContextoAuth.Provider value={valor}>{children}</ContextoAuth.Provider>;
}
