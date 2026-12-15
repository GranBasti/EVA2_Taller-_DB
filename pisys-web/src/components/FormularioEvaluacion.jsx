// Registrar o editar la evaluación de una entrevista (solo el evaluador asignado).
import { useState } from 'react';
import { Campo, Modal } from './ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api, erroresPorCampo, mensajeDeError } from '../lib/api.js';
import { fechaCorta } from '../lib/format.js';
import { hayErrores, validarEvaluacion } from '../lib/validacion.js';

export default function FormularioEvaluacion({ entrevista, evaluacion, onCerrar, onGuardada }) {
  const toast = useToast();
  const editando = Boolean(evaluacion);
  const [d, setD] = useState({ calificacion: evaluacion?.calificacion ?? '', comentarios: evaluacion?.comentarios ?? '' });
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    const encontrados = validarEvaluacion(d);
    setErrores(encontrados);
    if (hayErrores(encontrados)) return;
    const cuerpo = { calificacion: Number(d.calificacion) };
    if (d.comentarios.trim()) cuerpo.comentarios = d.comentarios.trim();
    setGuardando(true);
    try {
      if (editando) await api.put(`/api/evaluaciones/${evaluacion.id}`, cuerpo);
      else await api.post('/api/evaluaciones', { ...cuerpo, idEntrevista: entrevista.id });
      toast.ok(editando ? 'Evaluación actualizada.' : 'Evaluación registrada.');
      onGuardada();
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      if (hayErrores(porCampo)) setErrores(porCampo); else toast.error(mensajeDeError(err));
    } finally { setGuardando(false); }
  };

  return (
    <Modal
      titulo={editando ? 'Editar evaluación' : 'Registrar evaluación'}
      onCerrar={onCerrar}
      ancho="sm"
      pie={(<><button type="button" className="btn btn-outline-secondary" onClick={onCerrar}>Cancelar</button><button type="submit" form="form-evaluacion" className="btn btn-primary" disabled={guardando}>Guardar evaluación</button></>)}
    >
      {entrevista && <p className="texto-suave small">{entrevista.candidato?.nombre} · {entrevista.cargo} · {fechaCorta(entrevista.fecha)} {entrevista.hora}</p>}
      <form id="form-evaluacion" onSubmit={guardar} noValidate>
        <Campo id="ev-nota" etiqueta="Calificación (0 a 100)" obligatorio error={errores.calificacion}><input id="ev-nota" type="number" min="0" max="100" className="form-control" value={d.calificacion} onChange={(e) => { setD({ ...d, calificacion: e.target.value }); setErrores({}); }} /></Campo>
        <Campo id="ev-comentarios" etiqueta="Comentarios" error={errores.comentarios} ayuda="Obligatorios si la nota es menor a 40.">
          <textarea id="ev-comentarios" rows={4} className="form-control" maxLength={4000} value={d.comentarios} onChange={(e) => { setD({ ...d, comentarios: e.target.value }); setErrores({}); }} />
        </Campo>
      </form>
    </Modal>
  );
}
