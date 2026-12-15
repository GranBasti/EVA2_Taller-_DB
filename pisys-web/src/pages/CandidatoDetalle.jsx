import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Avatar, Campo, DataState, EncabezadoPagina, Modal } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, mensajeDeError } from '../lib/api.js';
import { fechaCorta } from '../lib/format.js';
import { Link, useNavigate, useParams } from '../lib/router.jsx';
import { ListaDocumentos } from './PostulacionDetalle.jsx';

function Vincular({ candidato, onCerrar, onListo }) {
  const toast = useToast();
  const navegar = useNavigate();
  const [idOferta, setIdOferta] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const ofertas = useCarga(() => api.get('/api/ofertas', { estado: 'publicada', porPagina: 50 }), []);

  const vincular = async (e) => {
    e.preventDefault();
    if (!idOferta) { setError('Elige la oferta a la que postula.'); return; }
    setEnviando(true);
    try {
      const r = await api.post('/api/postulaciones', { idCandidato: candidato.id, idOferta: Number(idOferta) });
      toast.ok('Candidato vinculado a la oferta.');
      onListo();
      navegar(`/postulaciones/${r.idPostulacion ?? r.id}`);
    } catch (err) { setError(mensajeDeError(err)); } finally { setEnviando(false); }
  };

  return (
    <Modal titulo="Vincular a una oferta" onCerrar={onCerrar} ancho="sm" pie={(<><button type="button" className="btn btn-outline-secondary" onClick={onCerrar}>Cancelar</button><button type="submit" form="form-vincular" className="btn btn-primary" disabled={enviando}>Vincular candidato</button></>)}>
      <form id="form-vincular" onSubmit={vincular} noValidate>
        <Campo id="v-oferta" etiqueta="Oferta publicada" error={error}>
          <select id="v-oferta" className="form-select" value={idOferta} onChange={(e) => { setIdOferta(e.target.value); setError(''); }}>
            <option value="">Elige una oferta</option>
            {(ofertas.datos?.datos || []).map((o) => <option key={o.id} value={o.id}>{o.cargo} · {o.ubicacion}</option>)}
          </select>
        </Campo>
      </form>
    </Modal>
  );
}

export default function CandidatoDetalle() {
  const { id } = useParams();
  const { datos: c, error, cargando, recargar } = useCarga(() => api.get(`/api/candidatos/${id}`), [id]);
  const [vinculando, setVinculando] = useState(false);

  return (
    <DataState cargando={cargando} error={error} onReintentar={recargar}>
      {c && (
        <>
          <EncabezadoPagina
            titulo={`${c.nombre} ${c.apellido}`}
            subtitulo={`${c.origen} · registrado el ${fechaCorta(c.fechaRegistro)}`}
            acciones={(<><button type="button" className="btn btn-outline-primary" onClick={() => setVinculando(true)}><Icon nombre="enlace" tamano={17} />Vincular a una oferta</button><Link to={`/candidatos/${c.id}/editar`} className="btn btn-primary"><Icon nombre="editar" tamano={17} />Editar</Link></>)}
          />
          <div className="rejilla rejilla-2">
            <section className="tarjeta">
              <div className="d-flex align-items-center gap-3 mb-3"><Avatar nombre={`${c.nombre} ${c.apellido}`} tamano={56} /><div><h2 className="h5 m-0">{c.nombre} {c.apellido}</h2><span className="texto-suave">{c.email}</span></div></div>
              <dl className="datos">
                <dt>Teléfono</dt><dd>{c.telefono || '—'}</dd>
                <dt>Dirección</dt><dd>{c.direccion || '—'}</dd>
                <dt>Carpeta</dt><dd><code>{c.carpeta?.nombre}</code></dd>
              </dl>
              {c.resumen && <><h3 className="h6 mt-3">Resumen</h3><p>{c.resumen}</p></>}
              {c.habilidades?.length > 0 && <div>{c.habilidades.map((h) => <span className="chip" key={h}>{h}</span>)}</div>}
            </section>
            <div className="d-grid gap-3 align-content-start">
              <section className="tarjeta">
                <h2>Postulaciones</h2>
                {c.postulaciones.length === 0 ? <p className="texto-suave mb-0">Todavía no está vinculado a ninguna oferta.</p> : (
                  <ul className="mb-0 lista-simple">{c.postulaciones.map((p) => <li key={p}><Link to={`/postulaciones/${p}`}>Postulación #{p}</Link></li>)}</ul>
                )}
              </section>
              <section className="tarjeta">
                <h2>Documentos</h2>
                <ListaDocumentos documentos={c.documentos} />
              </section>
            </div>
          </div>
          {vinculando && <Vincular candidato={c} onCerrar={() => setVinculando(false)} onListo={recargar} />}
        </>
      )}
    </DataState>
  );
}
