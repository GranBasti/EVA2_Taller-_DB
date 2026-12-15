// Campana de notificaciones: consulta la API cada minuto y marca como leída al abrir una.
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { api } from '../lib/api.js';
import { tiempoRelativo } from '../lib/format.js';
import { puedeEntrar, rutaInterna } from '../lib/permisos.js';
import { useNavigate } from '../lib/router.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function Notificaciones({ intervalo = 60000 }) {
  const { usuario } = useAuth();
  const navegar = useNavigate();
  const [lista, setLista] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef(null);

  const cargar = useCallback(async () => {
    try {
      const r = await api.get('/api/notificaciones');
      setLista(r.datos);
    } catch { /* la campana no debe interrumpir el trabajo si falla */ }
  }, []);

  useEffect(() => {
    cargar();
    if (!intervalo) return undefined;
    const t = setInterval(cargar, intervalo);
    return () => clearInterval(t);
  }, [cargar, intervalo]);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (contenedor.current && !contenedor.current.contains(e.target)) setAbierto(false); };
    const esc = (e) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc); };
  }, [abierto]);

  const noLeidas = lista.filter((n) => !n.leida).length;

  const abrir = async (n) => {
    setAbierto(false);
    if (!n.leida) {
      setLista((l) => l.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
      try { await api.post(`/api/notificaciones/${n.id}/leer`); } catch { /* se reintenta en la siguiente carga */ }
    }
    const ruta = rutaInterna(n.enlace);
    if (ruta && puedeEntrar(usuario.rol, ruta)) navegar(ruta);
  };

  return (
    <div className="notificaciones" ref={contenedor}>
      <button type="button" className="btn-icono campana" aria-label={noLeidas ? `Notificaciones: ${noLeidas} sin leer` : 'Notificaciones'} aria-expanded={abierto} onClick={() => setAbierto((a) => !a)}>
        <Icon nombre="campana" />
        {noLeidas > 0 && <span className="campana-contador">{noLeidas > 9 ? '9+' : noLeidas}</span>}
      </button>
      {abierto && (
        <div className="panel-notificaciones" role="region" aria-label="Notificaciones">
          <h2>Notificaciones</h2>
          {lista.length === 0 ? (
            <p className="texto-suave p-3 mb-0">No tienes notificaciones.</p>
          ) : (
            <ul>
              {lista.slice(0, 10).map((n) => (
                <li key={n.id}>
                  <button type="button" className={n.leida ? '' : 'sin-leer'} onClick={() => abrir(n)}>
                    <strong>{n.titulo}</strong>
                    <span>{n.mensaje}</span>
                    <time dateTime={n.fecha}>{tiempoRelativo(n.fecha)}</time>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
