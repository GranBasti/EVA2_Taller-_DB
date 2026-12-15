// Carga datos de la API y expone { datos, error, cargando, recargar }.
// Conserva los datos anteriores mientras recarga para que la pantalla no parpadee.
import { useCallback, useEffect, useState } from 'react';

export function useCarga(cargador, dependencias = []) {
  const [estado, setEstado] = useState({ datos: null, error: null, cargando: true });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let vivo = true;
    setEstado((e) => ({ ...e, cargando: true, error: null }));
    Promise.resolve()
      .then(cargador)
      .then(
        (datos) => { if (vivo) setEstado({ datos, error: null, cargando: false }); },
        (error) => { if (vivo) setEstado({ datos: null, error, cargando: false }); },
      );
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencias, version]);

  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  return { ...estado, recargar };
}

/** Retrasa un valor (para no consultar la API en cada tecla de un buscador). */
export function useRetraso(valor, ms = 350) {
  const [retrasado, setRetrasado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setRetrasado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return retrasado;
}
