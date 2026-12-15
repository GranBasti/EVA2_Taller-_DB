// Avisos breves (éxito, error, información) que se muestran arriba a la derecha.
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';

const ContextoToast = createContext({ ok() {}, error() {}, info() {} });
export const useToast = () => useContext(ContextoToast);

const ICONO = { ok: 'check', error: 'alerta', info: 'info' };

export function ToastProvider({ children, duracion = 5000 }) {
  const [avisos, setAvisos] = useState([]);
  const contador = useRef(0);

  const quitar = useCallback((id) => setAvisos((a) => a.filter((x) => x.id !== id)), []);
  const agregar = useCallback((tipo, mensaje) => {
    const id = ++contador.current;
    setAvisos((a) => [...a.slice(-3), { id, tipo, mensaje }]);
    if (duracion > 0) setTimeout(() => quitar(id), duracion);
  }, [duracion, quitar]);

  const valor = useMemo(() => ({
    ok: (m) => agregar('ok', m),
    error: (m) => agregar('error', m),
    info: (m) => agregar('info', m),
  }), [agregar]);

  return (
    <ContextoToast.Provider value={valor}>
      {children}
      <div className="toasts" aria-live="polite" role="status">
        {avisos.map((a) => (
          <div key={a.id} className={`toast-pisys toast-${a.tipo}`}>
            <Icon nombre={ICONO[a.tipo]} tamano={18} />
            <span>{a.mensaje}</span>
            <button type="button" className="btn-icono" aria-label="Cerrar aviso" onClick={() => quitar(a.id)}>
              <Icon nombre="cerrar" tamano={14} />
            </button>
          </div>
        ))}
      </div>
    </ContextoToast.Provider>
  );
}
