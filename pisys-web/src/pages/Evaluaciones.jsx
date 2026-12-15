// Evaluaciones: el evaluador ve lo que le falta evaluar y sus notas; el analista ve todas.
import { useState } from 'react';
import FormularioEvaluacion from '../components/FormularioEvaluacion.jsx';
import Icon from '../components/Icon.jsx';
import { DataState, EncabezadoPagina, Vacio } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api } from '../lib/api.js';
import { fechaCorta, hoyISO } from '../lib/format.js';
import { esEvaluador } from '../lib/permisos.js';
import { Link } from '../lib/router.jsx';

export default function Evaluaciones() {
  const { usuario } = useAuth();
  const evaluador = esEvaluador(usuario);
  const [edicion, setEdicion] = useState(null); // { entrevista, evaluacion? }
  const { datos, error, cargando, recargar } = useCarga(async () => {
    const [ev, en] = await Promise.all([api.get('/api/evaluaciones'), api.get('/api/entrevistas')]);
    return { evaluaciones: ev.datos, promedio: ev.promedio, entrevistas: en.datos };
  }, []);

  const porId = new Map((datos?.entrevistas || []).map((e) => [e.id, e]));
  const pendientes = (datos?.entrevistas || []).filter((e) => !e.evaluada && e.fecha <= hoyISO() && (!evaluador || e.entrevistador.id === usuario.id));

  return (
    <>
      <EncabezadoPagina titulo="Evaluaciones" subtitulo="La calificación va de 0 a 100. Una nota bajo 40 necesita un comentario que la justifique." />
      <DataState cargando={cargando} error={error} onReintentar={recargar}>
        {datos && (
          <div className="d-grid gap-3">
            {pendientes.length > 0 && (
              <section className="tarjeta">
                <h2>Pendientes de evaluar</h2>
                <ul className="agenda-dia">
                  {pendientes.map((e) => (
                    <li key={e.id} className="agenda-item">
                      <span className="hora">{e.hora}</span>
                      <div><h3>{e.candidato.nombre}</h3><p>{e.cargo} · {fechaCorta(e.fecha)}</p></div>
                      {evaluador ? <button type="button" className="btn btn-sm btn-primary" onClick={() => setEdicion({ entrevista: e })}>Evaluar</button> : <span className="small texto-suave">Falta que {e.entrevistador.nombre} evalúe</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <div className="d-flex align-items-baseline justify-content-between mb-2"><h2 className="h5 m-0">Evaluaciones registradas</h2>{datos.promedio != null && <span>Promedio general: <strong>{datos.promedio}</strong></span>}</div>
              {datos.evaluaciones.length === 0 ? <Vacio icono="visto" titulo="Aún no hay evaluaciones" texto="Aparecerán aquí cuando un evaluador califique una entrevista realizada." /> : (
                <div className="tabla-caja">
                  <table className="table align-middle">
                    <thead><tr><th>Candidato</th><th>Entrevista</th><th>Nota</th><th>Comentarios</th>{evaluador && <th><span className="visually-hidden">Acciones</span></th>}</tr></thead>
                    <tbody>
                      {datos.evaluaciones.map((ev) => {
                        const e = porId.get(ev.idEntrevista);
                        return (
                          <tr key={ev.id}>
                            <td>{e ? <Link to={`/postulaciones/${e.idPostulacion}`}>{e.candidato.nombre}</Link> : `Entrevista #${ev.idEntrevista}`}<div className="small texto-suave">{e?.cargo}</div></td>
                            <td>{e ? fechaCorta(e.fecha) : '—'}</td>
                            <td style={{ minWidth: 130 }}><strong>{ev.calificacion}</strong> / 100<div className="ranking-barra mt-1" aria-hidden="true"><span style={{ width: `${ev.calificacion}%` }} /></div></td>
                            <td className="small">{ev.comentarios || <span className="texto-suave">Sin comentarios</span>}</td>
                            {evaluador && <td className="celda-acciones"><button type="button" className="btn-icono" aria-label={`Editar evaluación #${ev.id}`} onClick={() => setEdicion({ entrevista: e, evaluacion: ev })}><Icon nombre="editar" tamano={18} /></button></td>}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </DataState>
      {edicion && <FormularioEvaluacion entrevista={edicion.entrevista} evaluacion={edicion.evaluacion} onCerrar={() => setEdicion(null)} onGuardada={() => { setEdicion(null); recargar(); }} />}
    </>
  );
}
