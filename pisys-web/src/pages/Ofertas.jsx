// Gestión de ofertas: tarjetas con estado, filtros y acciones (publicar, editar, eliminar).
import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Buscador, Confirmar, DataState, EncabezadoPagina, EstadoBadge, Pagination, Pestanas, Vacio } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga, useRetraso } from '../hooks/useCarga.js';
import { api, mensajeDeError } from '../lib/api.js';
import { fechaCorta, plural } from '../lib/format.js';
import { Link, useQuery } from '../lib/router.jsx';

export const estadoOferta = (o) => (!o.publicada ? 'Borrador' : o.vigente ? 'Publicada' : 'Cerrada');

const PESTANAS = [
  { id: '', etiqueta: 'Todas' },
  { id: 'publicada', etiqueta: 'Publicadas' },
  { id: 'borrador', etiqueta: 'Borradores' },
  { id: 'cerrada', etiqueta: 'Cerradas' },
];

export default function Ofertas() {
  const toast = useToast();
  const [params, cambiar] = useQuery();
  const estado = params.get('estado') || '';
  const q = params.get('q') || '';
  const pagina = Number(params.get('pagina') || 1);
  const [texto, setTexto] = useState(q);
  const retrasado = useRetraso(texto);
  const [aEliminar, setAEliminar] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => { if (retrasado !== q) cambiar({ q: retrasado, pagina: undefined }); }, [retrasado]); // eslint-disable-line react-hooks/exhaustive-deps

  const { datos, error, cargando, recargar } = useCarga(() => api.get('/api/ofertas', { estado, q, pagina, porPagina: 9 }), [estado, q, pagina]);

  const alternar = async (o) => {
    try {
      await api.post(`/api/ofertas/${o.id}/${o.publicada ? 'despublicar' : 'publicar'}`);
      toast.ok(o.publicada ? 'Oferta despublicada.' : 'Oferta publicada.');
      recargar();
    } catch (err) { toast.error(mensajeDeError(err)); }
  };

  const eliminar = async () => {
    setOcupado(true);
    try {
      await api.del(`/api/ofertas/${aEliminar.id}`);
      toast.ok('Oferta eliminada.');
      setAEliminar(null);
      recargar();
    } catch (err) { toast.error(mensajeDeError(err)); setAEliminar(null); } finally { setOcupado(false); }
  };

  return (
    <>
      <EncabezadoPagina
        titulo="Ofertas"
        subtitulo="Crea las vacantes, revisa su estado y publícalas en el portal."
        acciones={<Link to="/ofertas/nueva" className="btn btn-primary"><Icon nombre="mas" tamano={18} />Nueva oferta</Link>}
      />
      <Pestanas items={PESTANAS} activa={estado} onCambiar={(id) => cambiar({ estado: id, pagina: undefined })} />
      <div className="barra-filtros"><Buscador valor={texto} onCambiar={setTexto} placeholder="Buscar por cargo" etiqueta="Buscar ofertas" /></div>

      <DataState
        cargando={cargando}
        error={error}
        onReintentar={recargar}
        vacio={datos && datos.datos.length === 0 ? (
          <Vacio icono="maletin" titulo="Aún no hay ofertas aquí" texto="Crea la primera oferta o cambia el filtro para ver otras." accion={<Link to="/ofertas/nueva" className="btn btn-primary">Crear una oferta</Link>} />
        ) : null}
      >
        {datos && (
          <>
            <div className="rejilla rejilla-3">
              {datos.datos.map((o) => (
                <article className="oferta-tarjeta" key={o.id}>
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <span className="categoria-marca">{o.categoria}</span>
                    <EstadoBadge estado={estadoOferta(o)} />
                  </div>
                  <h3><Link to={`/ofertas/${o.id}`}>{o.cargo}</Link></h3>
                  <div className="meta">
                    <span><Icon nombre="pin" tamano={15} />{o.ubicacion}</span>
                    <span><Icon nombre="bandeja" tamano={15} />{plural(o.postulaciones ?? 0, 'postulación', 'postulaciones')}</span>
                    {o.fechaCierre && <span><Icon nombre="reloj" tamano={15} />Cierra {fechaCorta(o.fechaCierre)}</span>}
                  </div>
                  <footer>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => alternar(o)}>{o.publicada ? 'Despublicar' : 'Publicar'}</button>
                    <Link to={`/ofertas/${o.id}/editar`} className="btn btn-sm btn-outline-secondary"><Icon nombre="editar" tamano={15} />Editar</Link>
                    <button type="button" className="btn btn-sm btn-outline-secondary ms-auto" aria-label={`Eliminar ${o.cargo}`} onClick={() => setAEliminar(o)}><Icon nombre="basura" tamano={15} /></button>
                  </footer>
                </article>
              ))}
            </div>
            <Pagination pagina={datos.pagina} paginas={datos.paginas} onCambiar={(p) => cambiar({ pagina: p })} />
          </>
        )}
      </DataState>

      {aEliminar && (
        <Confirmar
          titulo="Eliminar oferta"
          mensaje={`Se eliminará "${aEliminar.cargo}". Si ya tiene postulaciones, el sistema no lo permitirá.`}
          textoConfirmar="Eliminar oferta"
          peligro
          ocupado={ocupado}
          onConfirmar={eliminar}
          onCancelar={() => setAEliminar(null)}
        />
      )}
    </>
  );
}
