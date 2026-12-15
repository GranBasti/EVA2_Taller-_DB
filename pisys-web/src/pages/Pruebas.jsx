// Pruebas psicolaborales: plantillas generadas con IA (borrador → aprobación humana) y enlaces enviados.
import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Campo, Confirmar, DataState, EncabezadoPagina, EstadoBadge, Modal, Pestanas, Vacio } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, mensajeDeError } from '../lib/api.js';
import { fechaHora } from '../lib/format.js';
import { Link } from '../lib/router.jsx';

const INSTRUMENTOS = [
  { id: 'IPIP-NEO', nombre: 'IPIP-NEO', detalle: 'Estilo de trabajo. No se usa para ordenar candidatos.' },
  { id: 'ICAR', nombre: 'ICAR', detalle: 'Razonamiento, con respuesta correcta.' },
  { id: 'SJT', nombre: 'SJT', detalle: 'Juicio ante situaciones reales del cargo.' },
];

function GenerarPlantilla({ ofertas, onCerrar, onListo }) {
  const toast = useToast();
  const [idOferta, setIdOferta] = useState('');
  const [instrumentos, setInstrumentos] = useState(['IPIP-NEO', 'ICAR', 'SJT']);
  const [error, setError] = useState('');
  const [generando, setGenerando] = useState(false);

  const alternar = (id) => setInstrumentos((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const generar = async (e) => {
    e.preventDefault();
    if (!idOferta) { setError('Elige la oferta para la que se genera la prueba.'); return; }
    if (instrumentos.length === 0) { setError('Elige al menos un instrumento.'); return; }
    setGenerando(true);
    try {
      await api.post('/api/pruebas/plantillas', { idOferta: Number(idOferta), instrumentos });
      toast.ok('Plantilla generada como borrador. Revisa las preguntas antes de aprobarla.');
      onListo();
    } catch (err) { setError(mensajeDeError(err)); setGenerando(false); }
  };

  return (
    <Modal titulo="Generar plantilla con IA" onCerrar={onCerrar} pie={(<><button type="button" className="btn btn-outline-secondary" onClick={onCerrar}>Cancelar</button><button type="submit" form="form-plantilla" className="btn btn-primary" disabled={generando}><Icon nombre="chispa" tamano={17} />{generando ? 'Generando…' : 'Generar borrador'}</button></>)}>
      <form id="form-plantilla" onSubmit={generar} noValidate>
        <div className="aviso-ia mb-3">La IA recibe solo el cargo y sus requisitos, nunca datos de personas. El resultado queda en <strong>borrador</strong> hasta que lo apruebes.</div>
        {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
        <Campo id="pl-oferta" etiqueta="Oferta">
          <select id="pl-oferta" className="form-select" value={idOferta} onChange={(e) => { setIdOferta(e.target.value); setError(''); }}>
            <option value="">Elige una oferta</option>
            {ofertas.map((o) => <option key={o.id} value={o.id}>{o.cargo} · {o.ubicacion}</option>)}
          </select>
        </Campo>
        <fieldset>
          <legend className="form-label fs-6">Instrumentos</legend>
          {INSTRUMENTOS.map((i) => (
            <div className="form-check mb-1" key={i.id}>
              <input className="form-check-input" type="checkbox" id={`ins-${i.id}`} checked={instrumentos.includes(i.id)} onChange={() => alternar(i.id)} />
              <label className="form-check-label" htmlFor={`ins-${i.id}`}><strong>{i.nombre}</strong> <span className="texto-suave small">{i.detalle}</span></label>
            </div>
          ))}
        </fieldset>
      </form>
    </Modal>
  );
}

function VistaPrevia({ plantilla, onCerrar }) {
  const { ipip = [], icar = [], sjt = [] } = plantilla.items || {};
  return (
    <Modal titulo="Preguntas de la plantilla" onCerrar={onCerrar} ancho="lg" pie={<button type="button" className="btn btn-primary" onClick={onCerrar}>Cerrar</button>}>
      <p className="texto-suave small">Revisa que las preguntas sean claras, pertinentes al cargo y sin sesgos. La clave de respuestas no se muestra: solo el servidor la usa para calificar.</p>
      {ipip.length > 0 && <><h3 className="h6">IPIP-NEO ({ipip.length})</h3><ol className="lista-simple mb-3">{ipip.map((i) => <li key={i.id}>{i.texto}</li>)}</ol></>}
      {icar.length > 0 && <><h3 className="h6">ICAR ({icar.length})</h3><ol className="lista-simple mb-3">{icar.map((i) => <li key={i.id}>{i.texto} <span className="texto-suave small">({i.opciones.join(' · ')})</span></li>)}</ol></>}
      {sjt.length > 0 && <><h3 className="h6">SJT ({sjt.length})</h3><ol className="lista-simple mb-0">{sjt.map((i) => <li key={i.id}>{i.escenario}</li>)}</ol></>}
    </Modal>
  );
}

function Plantillas({ ofertas }) {
  const toast = useToast();
  const [generando, setGenerando] = useState(false);
  const [viendo, setViendo] = useState(null);
  const [aEliminar, setAEliminar] = useState(null);
  const { datos, error, cargando, recargar } = useCarga(() => api.get('/api/pruebas/plantillas'), []);
  const nombreOferta = (id) => ofertas.find((o) => o.id === id)?.cargo || `Oferta #${id}`;

  const aprobar = async (p) => {
    try { await api.post(`/api/pruebas/plantillas/${p.id}/aprobar`); toast.ok('Plantilla aprobada. Ya se puede enviar a candidatos.'); recargar(); } catch (err) { toast.error(mensajeDeError(err)); }
  };
  const eliminar = async () => {
    try { await api.del(`/api/pruebas/plantillas/${aEliminar.id}`); toast.ok('Plantilla eliminada.'); recargar(); } catch (err) { toast.error(mensajeDeError(err)); }
    setAEliminar(null);
  };

  return (
    <>
      <div className="d-flex justify-content-end mb-3"><button type="button" className="btn btn-primary" onClick={() => setGenerando(true)}><Icon nombre="chispa" tamano={18} />Generar con IA</button></div>
      <DataState
        cargando={cargando}
        error={error}
        onReintentar={recargar}
        vacio={datos && datos.datos.length === 0 ? <Vacio icono="matraz" titulo="Aún no hay plantillas" texto="Genera una con IA para una oferta. Quedará en borrador hasta que la apruebes." /> : null}
      >
        {datos && (
          <div className="rejilla rejilla-3">
            {datos.datos.map((p) => (
              <article className="oferta-tarjeta" key={p.id}>
                <div className="d-flex justify-content-between align-items-start gap-2"><h3 className="h6">{nombreOferta(p.idOferta)}</h3><EstadoBadge estado={p.estado === 'aprobada' ? 'Aprobada' : 'Borrador'} /></div>
                <div className="meta"><span>{p.instrumentos.join(' + ')}</span><span>{p.proveedor} · {p.modelo}</span></div>
                <div className="small texto-suave">Creada {fechaHora(p.creada)}{p.aprobada && ` · aprobada ${fechaHora(p.aprobada)}`}</div>
                <footer>
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setViendo(p)}><Icon nombre="ojo" tamano={15} />Ver preguntas</button>
                  {p.estado === 'borrador' && <button type="button" className="btn btn-sm btn-primary" onClick={() => aprobar(p)}>Aprobar</button>}
                  <button type="button" className="btn btn-sm btn-outline-secondary ms-auto" aria-label={`Eliminar plantilla de ${nombreOferta(p.idOferta)}`} onClick={() => setAEliminar(p)}><Icon nombre="basura" tamano={15} /></button>
                </footer>
              </article>
            ))}
          </div>
        )}
      </DataState>
      {generando && <GenerarPlantilla ofertas={ofertas} onCerrar={() => setGenerando(false)} onListo={() => { setGenerando(false); recargar(); }} />}
      {viendo && <VistaPrevia plantilla={viendo} onCerrar={() => setViendo(null)} />}
      {aEliminar && <Confirmar titulo="Eliminar plantilla" mensaje="Se eliminará esta plantilla. Si ya fue enviada a un candidato, el sistema no lo permitirá." textoConfirmar="Eliminar plantilla" peligro onConfirmar={eliminar} onCancelar={() => setAEliminar(null)} />}
    </>
  );
}

function Enlaces() {
  const toast = useToast();
  const { datos, error, cargando, recargar } = useCarga(() => api.get('/api/pruebas/asignaciones'), []);
  const revocar = async (a) => {
    try { await api.del(`/api/pruebas/asignaciones/${a.id}`); toast.ok('Enlace desactivado.'); recargar(); } catch (err) { toast.error(mensajeDeError(err)); }
  };
  return (
    <DataState
      cargando={cargando}
      error={error}
      onReintentar={recargar}
      vacio={datos && datos.datos.length === 0 ? <Vacio icono="enlace" titulo="No se han enviado pruebas" texto="Genera un enlace desde la postulación de una persona, en la pestaña Pruebas." /> : null}
    >
      {datos && (
        <div className="tabla-caja">
          <table className="table align-middle">
            <thead><tr><th>Postulación</th><th>Estado</th><th>Vence</th><th>Respondida</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>
              {datos.datos.map((a) => (
                <tr key={a.id}>
                  <td><Link to={`/postulaciones/${a.idPostulacion}`}>Postulación #{a.idPostulacion}</Link></td>
                  <td><EstadoBadge estado={a.estado === 'completada' ? 'Completada' : a.estado === 'pendiente' ? 'Pendiente' : a.estado} /></td>
                  <td>{fechaHora(a.expira)}</td>
                  <td>{a.completada ? fechaHora(a.completada) : '—'}</td>
                  <td className="celda-acciones">{a.estado === 'pendiente' && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => revocar(a)}>Desactivar</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DataState>
  );
}

export default function Pruebas() {
  const [pestana, setPestana] = useState('plantillas');
  const ofertas = useCarga(() => api.get('/api/ofertas', { porPagina: 50 }), []);
  return (
    <>
      <EncabezadoPagina titulo="Pruebas e IA" subtitulo="La IA propone preguntas; una persona las revisa y las aprueba antes de enviarlas. Los resultados nunca deciden por sí solos." />
      <Pestanas items={[{ id: 'plantillas', etiqueta: 'Plantillas' }, { id: 'enlaces', etiqueta: 'Enlaces enviados' }]} activa={pestana} onCambiar={setPestana} />
      {pestana === 'plantillas' ? <Plantillas ofertas={ofertas.datos?.datos || []} /> : <Enlaces />}
    </>
  );
}
