// Informes de apoyo generados por IA. Siempre nacen "pendientes": una persona debe revisarlos.
import { useState } from 'react';
import Icon from './Icon.jsx';
import { Campo, EstadoBadge } from './ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, erroresPorCampo, mensajeDeError } from '../lib/api.js';
import { fechaHora } from '../lib/format.js';
import { hayErrores, validarRevision } from '../lib/validacion.js';

const TIPOS = [
  { id: 'resumen', etiqueta: 'Resumen del perfil' },
  { id: 'preguntas', etiqueta: 'Preguntas para la entrevista' },
  { id: 'adecuacion', etiqueta: 'Adecuación orientativa al cargo' },
];

const ETIQUETAS = { puntosClave: 'Puntos clave', fortalezas: 'Fortalezas', brechas: 'Brechas', preguntas: 'Preguntas sugeridas', observaciones: 'Observaciones', nivel: 'Nivel de coincidencia', justificacion: 'Justificación', coincidencias: 'Coincidencias', pendientes: 'Por verificar' };
const humanizar = (k) => ETIQUETAS[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

export function Contenido({ contenido }) {
  return Object.entries(contenido || {}).map(([clave, valor]) => (
    <div key={clave}>
      <h4>{humanizar(clave)}</h4>
      {Array.isArray(valor) ? (valor.length ? <ul className="lista-simple mb-0">{valor.map((v, i) => <li key={i}>{typeof v === 'string' ? v : JSON.stringify(v)}</li>)}</ul> : <p className="texto-suave mb-0">Sin elementos.</p>)
        : typeof valor === 'object' && valor !== null ? <pre className="small mb-0">{JSON.stringify(valor, null, 2)}</pre>
          : <p className="mb-0">{String(valor)}</p>}
    </div>
  ));
}

function Revision({ informe, onListo }) {
  const toast = useToast();
  const [d, setD] = useState({ decision: '', comentario: '' });
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    const encontrados = validarRevision(d);
    setErrores(encontrados);
    if (hayErrores(encontrados)) return;
    setEnviando(true);
    try {
      await api.post(`/api/ia/informes/${informe.id}/revisar`, { decision: d.decision, comentario: d.comentario.trim() });
      toast.ok(d.decision === 'aceptado' ? 'Informe aceptado.' : 'Informe rechazado.');
      onListo();
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      if (hayErrores(porCampo)) setErrores(porCampo); else toast.error(mensajeDeError(err));
    } finally { setEnviando(false); }
  };

  return (
    <form onSubmit={enviar} noValidate className="border-top pt-3 mt-3" aria-label="Revisión del informe">
      <h4 className="h6">Tu revisión</h4>
      <div className={`mb-2 ${errores.decision ? 'campo-error' : ''}`}>
        <div className="form-check form-check-inline"><input className="form-check-input" type="radio" id={`ac-${informe.id}`} name={`dec-${informe.id}`} checked={d.decision === 'aceptado'} onChange={() => setD({ ...d, decision: 'aceptado' })} /><label className="form-check-label" htmlFor={`ac-${informe.id}`}>Aceptar</label></div>
        <div className="form-check form-check-inline"><input className="form-check-input" type="radio" id={`re-${informe.id}`} name={`dec-${informe.id}`} checked={d.decision === 'rechazado'} onChange={() => setD({ ...d, decision: 'rechazado' })} /><label className="form-check-label" htmlFor={`re-${informe.id}`}>Rechazar</label></div>
        {errores.decision && <div className="invalid-feedback d-block" role="alert">{errores.decision}</div>}
      </div>
      <Campo id={`com-${informe.id}`} etiqueta="Explica tu decisión" error={errores.comentario} ayuda="Queda registrada junto al informe (mínimo 10 caracteres).">
        <textarea id={`com-${informe.id}`} rows={2} className="form-control" maxLength={1000} value={d.comentario} onChange={(e) => setD({ ...d, comentario: e.target.value })} />
      </Campo>
      <button type="submit" className="btn btn-primary btn-sm" disabled={enviando}>Guardar revisión</button>
    </form>
  );
}

export default function InformesIA({ postulacion, analista, onCambio }) {
  const toast = useToast();
  const [tipo, setTipo] = useState('resumen');
  const [generando, setGenerando] = useState(false);
  const estado = useCarga(() => api.get('/api/ia/estado'), []);

  const generar = async () => {
    setGenerando(true);
    try {
      await api.post('/api/ia/informes', { idPostulacion: postulacion.id, tipo });
      toast.ok('Informe generado. Queda pendiente de tu revisión.');
      onCambio();
    } catch (err) { toast.error(mensajeDeError(err)); } finally { setGenerando(false); }
  };

  const ia = estado.datos;
  return (
    <div className="d-grid gap-3">
      <div className="aviso-ia" role="note">
        <strong><Icon nombre="info" tamano={16} /> La IA es solo un apoyo{ia ? ` (${ia.proveedor} · ${ia.modelo})` : ''}.</strong>
        <ul>
          {(ia?.limitaciones || ['No es una decisión de selección: debe ser revisada por una persona antes de usarse.']).map((l) => <li key={l}>{l}</li>)}
        </ul>
        {ia && <div className="mt-1 small">{ia.datosEnviados}</div>}
      </div>

      {analista && (
        <section className="tarjeta">
          <h2>Generar informe</h2>
          <div className="d-flex flex-wrap gap-2 align-items-end">
            <div style={{ minWidth: 260 }}>
              <label htmlFor="ia-tipo" className="form-label">Tipo de informe</label>
              <select id="ia-tipo" className="form-select" value={tipo} onChange={(e) => setTipo(e.target.value)}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.etiqueta}</option>)}</select>
            </div>
            <button type="button" className="btn btn-primary" onClick={generar} disabled={generando}><Icon nombre="chispa" tamano={18} />{generando ? 'Generando…' : 'Generar con IA'}</button>
          </div>
        </section>
      )}

      <section className="tarjeta">
        <h2>Informes de esta postulación</h2>
        {postulacion.informesIA.length === 0 ? <p className="texto-suave mb-0">Todavía no hay informes. {analista ? 'Genera el primero con el botón de arriba.' : ''}</p> : postulacion.informesIA.map((inf) => (
          <article className="informe" key={inf.id}>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <strong>{TIPOS.find((t) => t.id === inf.tipo)?.etiqueta || inf.tipo}</strong>
              <EstadoBadge estado={{ pendiente: 'Pendiente', aceptado: 'Aceptado', rechazado: 'Rechazado' }[inf.revision?.estado] || 'Pendiente'} />
              <span className="small texto-suave ms-auto">{inf.proveedor} · {fechaHora(inf.fecha)}</span>
            </div>
            {inf.advertencia && inf.revision?.estado === 'pendiente' && <p className="small text-warning-emphasis mt-2 mb-0">{inf.advertencia}</p>}
            <Contenido contenido={inf.contenido} />
            {inf.revision?.comentario && <p className="small mt-3 mb-0"><strong>Revisión:</strong> {inf.revision.comentario}</p>}
            {analista && inf.revision?.estado === 'pendiente' && <Revision informe={inf} onListo={onCambio} />}
          </article>
        ))}
      </section>
    </div>
  );
}
