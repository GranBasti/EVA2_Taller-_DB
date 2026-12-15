// Pruebas psicolaborales de una postulación: enlaces asignados, resultados y generación de un enlace nuevo.
import { useState } from 'react';
import Icon from './Icon.jsx';
import { Campo, EstadoBadge, Modal } from './ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, mensajeDeError } from '../lib/api.js';
import { fechaHora } from '../lib/format.js';

const RASGOS = { apertura: 'Apertura', responsabilidad: 'Responsabilidad', extraversion: 'Extraversión', amabilidad: 'Amabilidad', neuroticismo: 'Estabilidad emocional (inverso)' };

export async function copiarTexto(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
}

export function EnlaceGenerado({ enlace, onCerrar }) {
  const toast = useToast();
  const copiar = async () => {
    if (await copiarTexto(enlace)) toast.ok('Enlace copiado.');
    else toast.error('No se pudo copiar. Selecciónalo y cópialo a mano.');
  };
  return (
    <Modal titulo="Enlace de la prueba" onCerrar={onCerrar} pie={<button type="button" className="btn btn-primary" onClick={onCerrar}>Listo, ya lo copié</button>}>
      <div className="alert alert-warning py-2" role="alert">Este enlace se muestra una sola vez. Por seguridad, el sistema no guarda el enlace completo. Cópialo y envíaselo a la persona candidata.</div>
      <p className="enlace-secreto" data-testid="enlace-prueba">{enlace}</p>
      <button type="button" className="btn btn-outline-primary" onClick={copiar}><Icon nombre="copiar" tamano={17} />Copiar enlace</button>
    </Modal>
  );
}

function GenerarEnlace({ postulacion, onCerrar, onListo }) {
  const toast = useToast();
  const [plantillaId, setPlantillaId] = useState('');
  const [dias, setDias] = useState(7);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enlace, setEnlace] = useState(null);
  const plantillas = useCarga(() => api.get('/api/pruebas/plantillas', { idOferta: postulacion.oferta.id, estado: 'aprobada' }), []);

  if (enlace) return <EnlaceGenerado enlace={enlace} onCerrar={() => { onListo(); onCerrar(); }} />;

  const crear = async (e) => {
    e.preventDefault();
    if (!plantillaId) { setError('Elige una plantilla aprobada.'); return; }
    setEnviando(true);
    try {
      const r = await api.post('/api/pruebas/asignaciones', { idPostulacion: postulacion.id, plantillaId, diasValidez: Number(dias) });
      toast.ok('Enlace generado.');
      setEnlace(r.enlace);
    } catch (err) { setError(mensajeDeError(err)); } finally { setEnviando(false); }
  };

  const lista = plantillas.datos?.datos || [];
  return (
    <Modal titulo="Generar enlace de prueba" onCerrar={onCerrar} pie={(<><button type="button" className="btn btn-outline-secondary" onClick={onCerrar}>Cancelar</button><button type="submit" form="form-enlace" className="btn btn-primary" disabled={enviando}>Generar enlace</button></>)}>
      <form id="form-enlace" onSubmit={crear} noValidate>
        {!plantillas.cargando && lista.length === 0 && <div className="alert alert-info" role="alert">Este cargo no tiene plantillas aprobadas. Genera y aprueba una en <strong>Pruebas e IA</strong>.</div>}
        <Campo id="gp-plantilla" etiqueta="Plantilla aprobada" error={error}>
          <select id="gp-plantilla" className="form-select" value={plantillaId} onChange={(e) => { setPlantillaId(e.target.value); setError(''); }}>
            <option value="">Elige una plantilla</option>
            {lista.map((p) => <option key={p.id} value={p.id}>{p.instrumentos.join(' + ')} · {fechaHora(p.aprobada)}</option>)}
          </select>
        </Campo>
        <Campo id="gp-dias" etiqueta="Días de validez" ayuda="Entre 1 y 30 días."><input id="gp-dias" type="number" min="1" max="30" className="form-control" value={dias} onChange={(e) => setDias(e.target.value)} /></Campo>
      </form>
    </Modal>
  );
}

export function Resultado({ r }) {
  const { ipip, icar, sjt } = r.puntajes || {};
  return (
    <article className="informe">
      <div className="small texto-suave mb-2">Respondida el {fechaHora(r.fecha)}</div>
      {icar && <p className="mb-1"><strong>ICAR (razonamiento):</strong> {icar.correctas} de {icar.total} correctas ({icar.porcentaje}%)</p>}
      {sjt && <p className="mb-2"><strong>SJT (juicio situacional):</strong> {sjt.porcentaje}%</p>}
      {ipip && (
        <>
          <h4 className="h6">IPIP-NEO (estilo de trabajo)</h4>
          {Object.entries(ipip).map(([k, v]) => (
            <div className="ranking-fila" key={k} style={{ gridTemplateColumns: '170px 1fr 40px' }}>
              <span>{RASGOS[k] || k}</span>
              <div className="ranking-barra" aria-hidden="true"><span style={{ width: `${v}%` }} /></div>
              <span className="text-end">{v}</span>
            </div>
          ))}
          <p className="small texto-suave mt-2 mb-0">El perfil IPIP-NEO describe estilos de trabajo. No se usa para ordenar ni descartar candidatos.</p>
        </>
      )}
    </article>
  );
}

export default function PruebasPostulacion({ postulacion, analista, onCambio }) {
  const toast = useToast();
  const [generando, setGenerando] = useState(false);
  const { asignadas, resultados } = postulacion.pruebas;

  const revocar = async (a) => {
    try { await api.del(`/api/pruebas/asignaciones/${a.id}`); toast.ok('Enlace desactivado.'); onCambio(); } catch (err) { toast.error(mensajeDeError(err)); }
  };

  return (
    <div className="rejilla rejilla-2">
      <section className="tarjeta">
        <div className="tarjeta-titulo"><h2 className="m-0">Enlaces asignados</h2>{analista && <button type="button" className="btn btn-sm btn-primary" onClick={() => setGenerando(true)}><Icon nombre="enlace" tamano={16} />Generar enlace</button>}</div>
        {asignadas.length === 0 ? <p className="texto-suave mb-0">Aún no se ha enviado ninguna prueba.</p> : (
          <ul className="list-unstyled d-grid gap-2 mb-0">
            {asignadas.map((a) => (
              <li key={a.id} className="d-flex align-items-center gap-2 flex-wrap">
                <EstadoBadge estado={a.estado === 'completada' ? 'Completada' : a.estado === 'pendiente' ? 'Pendiente' : a.estado} />
                <span className="small texto-suave">Vence {fechaHora(a.expira)}</span>
                {analista && a.estado === 'pendiente' && <button type="button" className="btn btn-sm btn-outline-secondary ms-auto" onClick={() => revocar(a)}>Desactivar</button>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="tarjeta">
        <h2>Resultados</h2>
        {resultados.length === 0 ? <p className="texto-suave mb-0">Cuando la persona responda, verás sus puntajes aquí.</p> : resultados.map((r) => <Resultado key={r.id} r={r} />)}
      </section>
      {generando && <GenerarEnlace postulacion={postulacion} onCerrar={() => setGenerando(false)} onListo={onCambio} />}
    </div>
  );
}
