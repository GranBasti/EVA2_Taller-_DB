// Postulaciones en tarjetas, con filtro por estado y búsqueda.
import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Avatar, Buscador, DataState, EncabezadoPagina, EstadoBadge, Pagination, Pestanas, Vacio } from '../components/ui.jsx';
import { useCarga, useRetraso } from '../hooks/useCarga.js';
import { api } from '../lib/api.js';
import { fechaCorta, plural } from '../lib/format.js';
import { Link, useQuery } from '../lib/router.jsx';

const PESTANAS = [{ id: '', etiqueta: 'Todas' }, ...['Postulado', 'En Revisión', 'Aprobado', 'Rechazado'].map((e) => ({ id: e, etiqueta: e }))];

export default function Postulaciones() {
  const [params, cambiar] = useQuery();
  const estado = params.get('estado') || '';
  const q = params.get('q') || '';
  const pagina = Number(params.get('pagina') || 1);
  const [texto, setTexto] = useState(q);
  const retrasado = useRetraso(texto);

  useEffect(() => { if (retrasado !== q) cambiar({ q: retrasado, pagina: undefined }); }, [retrasado]); // eslint-disable-line react-hooks/exhaustive-deps

  const { datos, error, cargando, recargar } = useCarga(() => api.get('/api/postulaciones', { estado, q, pagina, porPagina: 12 }), [estado, q, pagina]);

  return (
    <>
      <EncabezadoPagina titulo="Postulaciones" subtitulo="Cada tarjeta es una persona postulando a una oferta. Ábrela para revisar su documentación y decidir." />
      <Pestanas items={PESTANAS} activa={estado} onCambiar={(id) => cambiar({ estado: id, pagina: undefined })} />
      <div className="barra-filtros"><Buscador valor={texto} onCambiar={setTexto} placeholder="Buscar por candidato o cargo" etiqueta="Buscar postulaciones" /></div>
      <DataState
        cargando={cargando}
        error={error}
        onReintentar={recargar}
        vacio={datos && datos.datos.length === 0 ? <Vacio icono="bandeja" titulo="No hay postulaciones en esta vista" texto="Cambia el estado o la búsqueda. Las nuevas postulaciones del portal aparecen aquí." /> : null}
      >
        {datos && (
          <>
            <div className="rejilla rejilla-3">
              {datos.datos.map((p) => (
                <Link to={`/postulaciones/${p.id}`} className="post-tarjeta" key={p.id}>
                  <Avatar nombre={`${p.candidato.nombre} ${p.candidato.apellido}`} tamano={44} />
                  <div>
                    <h3>{p.candidato.nombre} {p.candidato.apellido}</h3>
                    <div className="detalle">{p.oferta.cargo} · {p.oferta.ubicacion}</div>
                  </div>
                  <div className="pie">
                    <EstadoBadge estado={p.estado} />
                    <span><Icon nombre="calendario" tamano={14} /> {plural(p.entrevistas, 'entrevista', 'entrevistas')}</span>
                    <span><Icon nombre="archivo" tamano={14} /> {p.tieneCv ? 'Con CV' : 'Sin CV'}</span>
                    <span className="ms-auto">{fechaCorta(p.fechaPostulacion)}</span>
                  </div>
                </Link>
              ))}
            </div>
            <Pagination pagina={datos.pagina} paginas={datos.paginas} onCambiar={(p) => cambiar({ pagina: p })} />
          </>
        )}
      </DataState>
    </>
  );
}
