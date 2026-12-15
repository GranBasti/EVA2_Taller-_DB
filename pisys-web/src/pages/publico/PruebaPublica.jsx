// Prueba psicolaboral que responde la persona candidata con un enlace personal (token).
import { useMemo, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { DataState, Vacio } from '../../components/ui.jsx';
import { useCarga } from '../../hooks/useCarga.js';
import { ApiError, api, mensajeDeError } from '../../lib/api.js';
import { fechaCorta } from '../../lib/format.js';
import { Link, useParams } from '../../lib/router.jsx';

const ESCALA = ['Muy en desacuerdo', 'En desacuerdo', 'Neutral', 'De acuerdo', 'Muy de acuerdo'];

export default function PruebaPublica() {
  const { token } = useParams();
  const { datos: prueba, error, cargando, recargar } = useCarga(() => api.get(`/api/publico/pruebas/${encodeURIComponent(token)}`), [token]);

  if (error instanceof ApiError && [404, 409, 410].includes(error.status)) {
    return (
      <div className="prueba-pagina">
        <Vacio icono="candado" titulo="Este enlace no está activo" texto={`${error.message} Si crees que es un error, pide un enlace nuevo a quien te contactó.`} accion={<Link to="/portal" className="btn btn-outline-primary">Ir al portal</Link>} />
      </div>
    );
  }
  return (
    <div className="prueba-pagina">
      <DataState cargando={cargando} error={error} onReintentar={recargar}>
        {prueba && <Cuestionario prueba={prueba} token={token} />}
      </DataState>
    </div>
  );
}

function Cuestionario({ prueba, token }) {
  const { ipip = [], icar = [], sjt = [] } = prueba.items || {};
  const [resp, setResp] = useState({ ipip: {}, icar: {}, sjt: {} });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);

  const total = ipip.length + icar.length + sjt.length;
  const contestadas = useMemo(() => Object.values(resp).reduce((s, g) => s + Object.keys(g).length, 0), [resp]);
  const marcar = (grupo, id, valor) => setResp((r) => ({ ...r, [grupo]: { ...r[grupo], [id]: valor } }));

  if (listo) {
    return (
      <div className="exito" role="status">
        <span className="icono-grande"><Icon nombre="check" tamano={32} /></span>
        <h1 className="h3">Gracias, {prueba.nombre}</h1>
        <p>Recibimos tus respuestas. Una persona del equipo de reclutamiento las revisará junto con el resto de tu postulación.</p>
      </div>
    );
  }

  const enviar = async (e) => {
    e.preventDefault();
    if (contestadas < total) { setError(`Te faltan ${total - contestadas} preguntas por responder.`); return; }
    setEnviando(true);
    setError('');
    const cuerpo = {};
    if (ipip.length) cuerpo.ipip = resp.ipip;
    if (icar.length) cuerpo.icar = resp.icar;
    if (sjt.length) cuerpo.sjt = resp.sjt;
    try {
      await api.post(`/api/publico/pruebas/${encodeURIComponent(token)}/respuestas`, cuerpo);
      setListo(true);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate>
      <h1 className="h3">Prueba para {prueba.cargo}</h1>
      <p className="texto-suave">{prueba.instrucciones}</p>
      <p className="small texto-suave">Este enlace vence el {fechaCorta(prueba.expira)}. Solo puedes enviarlo una vez.</p>
      <div className="progreso" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={contestadas} aria-label="Preguntas respondidas"><span style={{ width: `${total ? (contestadas / total) * 100 : 0}%` }} /></div>

      {ipip.length > 0 && (
        <section>
          <h2 className="h5">Sobre ti</h2>
          <p className="texto-suave small">Indica qué tan de acuerdo estás con cada frase. No hay respuestas buenas ni malas.</p>
          {ipip.map((it) => (
            <fieldset className="pregunta" key={it.id}>
              <legend>{it.texto}</legend>
              <div className="escala">
                {ESCALA.map((txt, i) => (
                  <label key={txt}><input type="radio" name={it.id} checked={resp.ipip[it.id] === i + 1} onChange={() => marcar('ipip', it.id, i + 1)} /> {txt}</label>
                ))}
              </div>
            </fieldset>
          ))}
        </section>
      )}

      {icar.length > 0 && (
        <section className="mt-4">
          <h2 className="h5">Razonamiento</h2>
          <p className="texto-suave small">Elige la mejor respuesta. Estas preguntas sí tienen una respuesta correcta.</p>
          {icar.map((it) => (
            <fieldset className="pregunta" key={it.id}>
              <legend>{it.texto}</legend>
              {it.opciones.map((op, i) => (
                <label className="opcion" key={op}><input type="radio" name={it.id} checked={resp.icar[it.id] === i} onChange={() => marcar('icar', it.id, i)} /> <span>{op}</span></label>
              ))}
            </fieldset>
          ))}
        </section>
      )}

      {sjt.length > 0 && (
        <section className="mt-4">
          <h2 className="h5">Situaciones de trabajo</h2>
          <p className="texto-suave small">Elige la opción que tomarías en cada situación.</p>
          {sjt.map((it) => (
            <fieldset className="pregunta" key={it.id}>
              <legend>{it.escenario}</legend>
              {it.opciones.map((op) => (
                <label className="opcion" key={op.id}><input type="radio" name={it.id} checked={resp.sjt[it.id] === op.id} onChange={() => marcar('sjt', it.id, op.id)} /> <span>{op.texto}</span></label>
              ))}
            </fieldset>
          ))}
        </section>
      )}

      {error && <div className="alert alert-danger mt-3" role="alert">{error}</div>}
      <button type="submit" className="btn btn-primary mt-3" disabled={enviando}>{enviando ? 'Enviando…' : `Enviar respuestas (${contestadas}/${total})`}</button>
    </form>
  );
}
