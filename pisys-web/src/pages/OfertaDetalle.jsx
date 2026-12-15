import Icon from '../components/Icon.jsx';
import { Avatar, DataState, EncabezadoPagina, EstadoBadge, Spinner } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, mensajeDeError } from '../lib/api.js';
import { fechaCorta, plural, rangoSueldo } from '../lib/format.js';
import { esAnalista } from '../lib/permisos.js';
import { Link, useParams } from '../lib/router.jsx';
import { estadoOferta } from './Ofertas.jsx';

export default function OfertaDetalle() {
  const { id } = useParams();
  const { usuario } = useAuth();
  const toast = useToast();
  const analista = esAnalista(usuario);
  const { datos: o, error, cargando, recargar } = useCarga(() => api.get(`/api/ofertas/${id}`), [id]);
  const ranking = useCarga(() => api.get(`/api/ofertas/${id}/ranking`), [id]);
  const posts = useCarga(() => api.get('/api/postulaciones', { idOferta: id, porPagina: 50 }), [id]);

  const alternar = async () => {
    try {
      await api.post(`/api/ofertas/${id}/${o.publicada ? 'despublicar' : 'publicar'}`);
      toast.ok(o.publicada ? 'Oferta despublicada.' : 'Oferta publicada.');
      recargar();
    } catch (err) { toast.error(mensajeDeError(err)); }
  };

  return (
    <DataState cargando={cargando} error={error} onReintentar={recargar}>
      {o && (
        <>
          <EncabezadoPagina
            titulo={o.cargo}
            subtitulo={`${o.categoria} · ${o.ubicacion} · ${o.modalidad}`}
            acciones={analista && (
              <>
                <button type="button" className="btn btn-outline-primary" onClick={alternar}>{o.publicada ? 'Despublicar' : 'Publicar'}</button>
                <Link to={`/ofertas/${o.id}/editar`} className="btn btn-primary"><Icon nombre="editar" tamano={17} />Editar</Link>
              </>
            )}
          />
          <div className="rejilla rejilla-2">
            <section className="tarjeta">
              <div className="tarjeta-titulo"><h2 className="m-0">La oferta</h2><EstadoBadge estado={estadoOferta(o)} /></div>
              <dl className="datos mb-3">
                <dt>Cupos</dt><dd>{o.cupos}</dd>
                <dt>Sueldo</dt><dd>{rangoSueldo(o.sueldoMin, o.sueldoMax)}</dd>
                <dt>Cierre</dt><dd>{fechaCorta(o.fechaCierre)}</dd>
                <dt>Solicitud</dt><dd>{o.estadoSolicitud}</dd>
              </dl>
              <p>{o.descripcion}</p>
              <h3 className="h6">Funciones</h3><ul className="lista-simple mb-3">{o.funciones.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3 className="h6">Requisitos</h3><ul className="lista-simple mb-3">{o.requisitos.map((x) => <li key={x}>{x}</li>)}</ul>
              {o.beneficios?.length > 0 && (<><h3 className="h6">Beneficios</h3><ul className="lista-simple">{o.beneficios.map((x) => <li key={x}>{x}</li>)}</ul></>)}
            </section>

            <div className="d-grid gap-3 align-content-start">
              <section className="tarjeta">
                <h2>Postulaciones</h2>
                <DataState cargando={posts.cargando} error={posts.error} onReintentar={posts.recargar}>
                  {posts.datos && (posts.datos.datos.length === 0 ? <p className="texto-suave mb-0">Todavía nadie postula a este cargo.</p> : (
                    <ul className="list-unstyled mb-0 d-grid gap-2">
                      {posts.datos.datos.map((p) => (
                        <li key={p.id} className="d-flex align-items-center gap-2">
                          <Avatar nombre={`${p.candidato.nombre} ${p.candidato.apellido}`} tamano={32} />
                          <Link to={`/postulaciones/${p.id}`}>{p.candidato.nombre} {p.candidato.apellido}</Link>
                          <span className="ms-auto"><EstadoBadge estado={p.estado} /></span>
                        </li>
                      ))}
                    </ul>
                  ))}
                </DataState>
              </section>

              <section className="tarjeta">
                <h2>Ranking orientativo</h2>
                {ranking.cargando && !ranking.datos ? <Spinner /> : ranking.error ? <p className="texto-suave mb-0">{mensajeDeError(ranking.error)}</p> : ranking.datos && (
                  <>
                    {ranking.datos.datos.length === 0 && <p className="texto-suave">Aún no hay postulantes para ordenar.</p>}
                    {ranking.datos.datos.map((r) => (
                      <div className="ranking-fila" key={r.idPostulacion}>
                        <strong>{r.posicion}</strong>
                        <div>
                          <Link to={`/postulaciones/${r.idPostulacion}`}>{r.candidato.nombre} {r.candidato.apellido}</Link>
                          <div className="ranking-barra" aria-hidden="true"><span style={{ width: `${r.puntajeCompuesto ?? 0}%` }} /></div>
                        </div>
                        <span className="text-end">{r.puntajeCompuesto == null ? 'Sin datos' : `${r.puntajeCompuesto} pts`}</span>
                      </div>
                    ))}
                    <p className="small texto-suave mt-2 mb-0">{ranking.datos.nota} {plural(ranking.datos.datos.length, 'postulante ordenado', 'postulantes ordenados')}.</p>
                  </>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </DataState>
  );
}
