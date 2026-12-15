// Agendar o reprogramar una entrevista. Muestra los horarios libres del entrevistador.
import { useEffect, useState } from 'react';
import { Campo, Modal } from './ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, erroresPorCampo, mensajeDeError } from '../lib/api.js';
import { hoyISO } from '../lib/format.js';

export default function FormularioEntrevista({ entrevista, fechaInicial, onCerrar, onGuardada }) {
  const toast = useToast();
  const editando = Boolean(entrevista);
  const [d, setD] = useState({
    idPostulacion: entrevista?.idPostulacion ?? '',
    idEmpleado: entrevista?.entrevistador?.id ?? '',
    fecha: entrevista?.fecha ?? fechaInicial ?? hoyISO(),
    hora: entrevista?.hora ?? '',
    modalidad: entrevista?.modalidad ?? 'presencial',
    enlace: entrevista?.enlace ?? '',
    notas: entrevista?.notas ?? '',
  });
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);

  const base = useCarga(async () => {
    const [resp, posts] = await Promise.all([
      api.get('/api/responsables'),
      editando ? Promise.resolve({ datos: [] }) : api.get('/api/postulaciones', { porPagina: 50 }),
    ]);
    return { responsables: resp.datos, postulaciones: posts.datos.filter((p) => p.estado !== 'Aprobado' && p.estado !== 'Rechazado') };
  }, []);

  const disp = useCarga(
    () => (d.idEmpleado && d.fecha ? api.get('/api/entrevistas/disponibilidad', { idEmpleado: d.idEmpleado, fecha: d.fecha }) : Promise.resolve(null)),
    [d.idEmpleado, d.fecha],
  );

  // Al reprogramar, la franja actual figura ocupada por la propia entrevista: se deja disponible.
  const franjas = (disp.datos?.horarios || []).map((h) => (
    editando && h.hora === entrevista.hora && d.fecha === entrevista.fecha && Number(d.idEmpleado) === entrevista.entrevistador.id ? { ...h, libre: true } : h
  ));
  useEffect(() => { if (d.hora && franjas.length && !franjas.some((f) => f.hora === d.hora && f.libre)) setD((x) => ({ ...x, hora: '' })); }, [disp.datos]); // eslint-disable-line react-hooks/exhaustive-deps

  const poner = (c) => (e) => { setD({ ...d, [c]: e.target.value }); setErrores((x) => { const { [c]: _o, ...r } = x; return r; }); };

  const guardar = async (e) => {
    e.preventDefault();
    const nuevos = {};
    if (!editando && !d.idPostulacion) nuevos.idPostulacion = 'Elige la postulación.';
    if (!d.idEmpleado) nuevos.idEmpleado = 'Elige quién entrevista.';
    if (!d.fecha) nuevos.fecha = 'Elige la fecha.';
    else if (d.fecha < hoyISO()) nuevos.fecha = 'La fecha no puede ser anterior a hoy.';
    if (!d.hora) nuevos.hora = 'Elige un horario libre.';
    if (d.enlace && !/^https?:\/\/\S+$/.test(d.enlace)) nuevos.enlace = 'El enlace debe comenzar con http:// o https://.';
    setErrores(nuevos);
    if (Object.keys(nuevos).length) return;
    const cuerpo = { idEmpleado: Number(d.idEmpleado), fecha: d.fecha, hora: d.hora, modalidad: d.modalidad };
    if (d.enlace.trim()) cuerpo.enlace = d.enlace.trim();
    if (d.notas.trim()) cuerpo.notas = d.notas.trim();
    setGuardando(true);
    try {
      if (editando) await api.put(`/api/entrevistas/${entrevista.id}`, cuerpo);
      else await api.post('/api/entrevistas', { ...cuerpo, idPostulacion: Number(d.idPostulacion) });
      toast.ok(editando ? 'Entrevista reprogramada.' : 'Entrevista agendada. Se avisó a la persona entrevistadora.');
      onGuardada(d.fecha);
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      if (Object.keys(porCampo).length) setErrores(porCampo); else toast.error(mensajeDeError(err));
    } finally { setGuardando(false); }
  };

  const personas = base.datos?.responsables || [];
  return (
    <Modal
      titulo={editando ? 'Reprogramar entrevista' : 'Agendar entrevista'}
      onCerrar={onCerrar}
      ancho="lg"
      pie={(<><button type="button" className="btn btn-outline-secondary" onClick={onCerrar}>Cancelar</button><button type="submit" form="form-entrevista" className="btn btn-primary" disabled={guardando}>{editando ? 'Guardar cambios' : 'Agendar entrevista'}</button></>)}
    >
      <form id="form-entrevista" onSubmit={guardar} noValidate>
        {!editando && (
          <Campo id="e-postulacion" etiqueta="Postulación" obligatorio error={errores.idPostulacion}>
            <select id="e-postulacion" className="form-select" value={d.idPostulacion} onChange={poner('idPostulacion')}>
              <option value="">Elige una postulación</option>
              {(base.datos?.postulaciones || []).map((p) => <option key={p.id} value={p.id}>{p.candidato.nombre} {p.candidato.apellido} · {p.oferta.cargo}</option>)}
            </select>
          </Campo>
        )}
        <div className="row g-3">
          <div className="col-sm-6">
            <Campo id="e-entrevistador" etiqueta="Entrevistador" obligatorio error={errores.idEmpleado}>
              <select id="e-entrevistador" className="form-select" value={d.idEmpleado} onChange={poner('idEmpleado')}>
                <option value="">Elige una persona</option>
                {personas.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              </select>
            </Campo>
          </div>
          <div className="col-sm-6"><Campo id="e-fecha" etiqueta="Fecha" obligatorio error={errores.fecha}><input id="e-fecha" type="date" className="form-control" min={hoyISO()} value={d.fecha} onChange={poner('fecha')} /></Campo></div>
        </div>
        <fieldset className={`campo ${errores.hora ? 'campo-error' : ''}`}>
          <legend className="form-label fs-6">Horario <span className="text-danger" aria-hidden="true">*</span></legend>
          {!d.idEmpleado ? <p className="texto-suave small mb-0">Elige a la persona entrevistadora para ver sus horarios libres.</p> : disp.cargando && !disp.datos ? <p className="texto-suave small mb-0">Buscando horarios…</p> : (
            <div className="franjas">
              {franjas.map((f) => <button key={f.hora} type="button" className="franja" disabled={!f.libre} aria-pressed={d.hora === f.hora} onClick={() => { setD({ ...d, hora: f.hora }); setErrores((x) => { const { hora: _o, ...r } = x; return r; }); }}>{f.hora}</button>)}
            </div>
          )}
          {errores.hora && <div className="invalid-feedback d-block" role="alert">{errores.hora}</div>}
        </fieldset>
        <div className="row g-3">
          <div className="col-sm-4">
            <Campo id="e-modalidad" etiqueta="Modalidad">
              <select id="e-modalidad" className="form-select" value={d.modalidad} onChange={poner('modalidad')}><option value="presencial">Presencial</option><option value="virtual">Virtual</option></select>
            </Campo>
          </div>
          <div className="col-sm-8"><Campo id="e-enlace" etiqueta="Enlace de la reunión" error={errores.enlace} ayuda="Solo para entrevistas virtuales."><input id="e-enlace" className="form-control" value={d.enlace} onChange={poner('enlace')} placeholder="https://" /></Campo></div>
        </div>
        <Campo id="e-notas" etiqueta="Notas" error={errores.notas}><textarea id="e-notas" rows={2} className="form-control" maxLength={1000} value={d.notas} onChange={poner('notas')} /></Campo>
      </form>
    </Modal>
  );
}
