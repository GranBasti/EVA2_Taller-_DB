// Detalle de una postulación: resumen y cambio de estado, documentos, entrevistas, pruebas e informes de IA.
import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import InformesIA from '../components/InformesIA.jsx';
import PruebasPostulacion from '../components/PruebasPostulacion.jsx';
import { Avatar, Campo, DataState, EncabezadoPagina, EstadoBadge, Pestanas } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, guardarDocumento, mensajeDeError } from '../lib/api.js';
import { fechaCorta, fechaHora, tamanoLegible } from '../lib/format.js';
import { esAnalista } from '../lib/permisos.js';
import { Link, useParams } from '../lib/router.jsx';

const ESTADOS = ['Postulado', 'En Revisión', 'Aprobado', 'Rechazado'];

export function ListaDocumentos({ documentos }) {
  const toast = useToast();
  if (!documentos || documentos.length === 0) return <p className="texto-suave mb-0">No hay documentos cargados.</p>;
  const bajar = async (d) => {
    try { await guardarDocumento(d.id, d.nombreArchivo); } catch (err) { toast.error(mensajeDeError(err)); }
  };
  return (
    <ul className="list-unstyled mb-0 d-grid gap-2">
      {documentos.map((d) => (
        <li key={d.id} className="d-flex align-items-center gap-2">
          <Icon nombre="archivo" tamano={20} />
          <div className="min-w-0 flex-grow-1">
            <div className="text-truncate">{d.nombreArchivo}</div>
            <div className="small texto-suave">{d.categoria} · {tamanoLegible(d.tamano)} · {fechaCorta(d.fechaCarga)}</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => bajar(d)} aria-label={`Descargar ${d.nombreArchivo}`}><Icon nombre="bajar" tamano={16} />Descargar</button>
        </li>
      ))}
    </ul>
  );
}

function CambiarEstado({ postulacion, onCambio }) {
  const toast = useToast();
  const [estado, setEstado] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cambiar = async (e) => {
    e.preventDefault();
    if (!estado) { setError('Elige el nuevo estado.'); return; }
    setEnviando(true);
    setError('');
    try {
      await api.patch(`/api/postulaciones/${postulacion.id}/estado`, motivo.trim() ? { estado, motivo: motivo.trim() } : { estado });
      toast.ok(`Postulación en estado "${estado}".`);
      setEstado(''); setMotivo('');
      onCambio();
    } catch (err) { setError(mensajeDeError(err)); } finally { setEnviando(false); }
  };

  return (
    <form onSubmit={cambiar} noValidate aria-label="Cambiar estado">
      <h2>Cambiar estado</h2>
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
      <Campo id="est-nuevo" etiqueta="Nuevo estado">
        <select id="est-nuevo" className="form-select" value={estado} onChange={(e) => { setEstado(e.target.value); setError(''); }}>
          <option value="">Elige un estado</option>
          {ESTADOS.filter((x) => x !== postulacion.estado).map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      </Campo>
      <Campo id="est-motivo" etiqueta="Motivo (opcional)"><textarea id="est-motivo" rows={2} className="form-control" maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
      <button type="submit" className="btn btn-primary" disabled={enviando}>Guardar estado</button>
    </form>
  );
}

export default function PostulacionDetalle() {
  const { id } = useParams();
  const { usuario } = useAuth();
  const analista = esAnalista(usuario);
  const [pestana, setPestana] = useState('resumen');
  const { datos: p, error, cargando, recargar } = useCarga(() => api.get(`/api/postulaciones/${id}`), [id]);

  const items = p ? [
    { id: 'resumen', etiqueta: 'Resumen' },
    { id: 'documentos', etiqueta: 'Documentos', contador: p.documentos.length },
    { id: 'entrevistas', etiqueta: 'Entrevistas y evaluaciones', contador: p.entrevistas.length },
    { id: 'pruebas', etiqueta: 'Pruebas', contador: p.pruebas.asignadas.length },
    { id: 'ia', etiqueta: 'Informes de IA', contador: p.informesIA.length },
  ] : [];

  return (
    <DataState cargando={cargando} error={error} onReintentar={recargar}>
      {p && (
        <>
          <EncabezadoPagina
            titulo={`${p.candidato.nombre} ${p.candidato.apellido}`}
            subtitulo={`Postula a ${p.oferta.cargo} · ${fechaCorta(p.fechaPostulacion)}`}
            acciones={<EstadoBadge estado={p.estado} />}
          />
          <Pestanas items={items} activa={pestana} onCambiar={setPestana} />

          {pestana === 'resumen' && (
            <div className="rejilla rejilla-2">
              <section className="tarjeta">
                <div className="d-flex align-items-center gap-3 mb-3"><Avatar nombre={`${p.candidato.nombre} ${p.candidato.apellido}`} tamano={52} /><div><h2 className="h5 m-0">{p.candidato.nombre} {p.candidato.apellido}</h2><span className="texto-suave">{p.candidato.origen}</span></div></div>
                <dl className="datos">
                  <dt>Correo</dt><dd>{p.candidato.email}</dd>
                  <dt>Teléfono</dt><dd>{p.candidato.telefono || '—'}</dd>
                  <dt>Dirección</dt><dd>{p.candidato.direccion || '—'}</dd>
                </dl>
                {p.candidato.resumen && <p className="mt-3">{p.candidato.resumen}</p>}
                {p.candidato.habilidades?.map((h) => <span className="chip" key={h}>{h}</span>)}
                {analista && <p className="mt-2 mb-0"><Link to={`/candidatos/${p.candidato.id}`}>Ver ficha del candidato</Link></p>}
              </section>
              <section className="tarjeta">
                <h2>Cargo: {p.oferta.cargo}</h2>
                <p className="texto-suave small">{p.oferta.categoria} · {p.oferta.ubicacion} · {p.oferta.modalidad}</p>
                <h3 className="h6">Requisitos del cargo</h3>
                <ul className="lista-simple mb-0">{p.oferta.requisitos.map((r) => <li key={r}>{r}</li>)}</ul>
                <p className="mt-3 mb-0"><Link to={`/ofertas/${p.oferta.id}`}>Ver la oferta</Link></p>
              </section>
              <section className="tarjeta">
                <h2>Historial de estados</h2>
                <ol className="cronologia">
                  {[...p.historial].reverse().map((h, i) => <li key={`${h.estado}-${i}`}><strong>{h.estado}</strong><div className="small texto-suave">{fechaHora(h.fecha)}</div></li>)}
                </ol>
              </section>
              {analista && <section className="tarjeta"><CambiarEstado postulacion={p} onCambio={recargar} /></section>}
            </div>
          )}

          {pestana === 'documentos' && <section className="tarjeta"><h2>Documentos de la postulación</h2><ListaDocumentos documentos={p.documentos} /><p className="small texto-suave mt-3 mb-0">Cada descarga queda registrada en la bitácora de acceso.</p></section>}

          {pestana === 'entrevistas' && (
            <div className="rejilla rejilla-2">
              <section className="tarjeta">
                <h2>Entrevistas</h2>
                {p.entrevistas.length === 0 ? <p className="texto-suave mb-0">Aún no hay entrevistas agendadas.</p> : (
                  <ul className="agenda-dia">
                    {p.entrevistas.map((e) => (
                      <li key={e.id} className="agenda-item">
                        <span className="hora">{e.hora}</span>
                        <div><h3>{fechaCorta(e.fecha)}</h3><p>{e.modalidad === 'virtual' ? 'Virtual' : 'Presencial'}</p></div>
                        <EstadoBadge estado={e.evaluada ? 'Aprobada' : 'Pendiente'} />
                      </li>
                    ))}
                  </ul>
                )}
                {analista && <Link to="/entrevistas" className="btn btn-sm btn-outline-primary mt-3">Agendar en el calendario</Link>}
              </section>
              <section className="tarjeta">
                <h2>Evaluaciones</h2>
                {p.evaluaciones.length === 0 ? <p className="texto-suave mb-0">Todavía no hay evaluaciones registradas.</p> : (
                  <>
                    <p className="mb-2">Promedio: <strong>{p.promedioEvaluaciones ?? '—'}</strong> / 100</p>
                    <ul className="list-unstyled d-grid gap-2 mb-0">
                      {p.evaluaciones.map((ev) => (
                        <li key={ev.id} className="informe mb-0"><strong>{ev.calificacion} / 100</strong><div className="small">{ev.comentarios || 'Sin comentarios.'}</div></li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            </div>
          )}

          {pestana === 'pruebas' && <PruebasPostulacion postulacion={p} analista={analista} onCambio={recargar} />}
          {pestana === 'ia' && <InformesIA postulacion={p} analista={analista} onCambio={recargar} />}
        </>
      )}
    </DataState>
  );
}
