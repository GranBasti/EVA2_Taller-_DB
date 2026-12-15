// Agenda de entrevistas en calendario mensual, con agenda del día y acciones según el rol.
import { useState } from 'react';
import Calendario from '../components/Calendario.jsx';
import FormularioEntrevista from '../components/FormularioEntrevista.jsx';
import FormularioEvaluacion from '../components/FormularioEvaluacion.jsx';
import Icon from '../components/Icon.jsx';
import { Confirmar, DataState, EncabezadoPagina, EstadoBadge, Vacio } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, mensajeDeError } from '../lib/api.js';
import { agruparPorFecha, rangoMes } from '../lib/calendario.js';
import { fechaLarga, hoyISO } from '../lib/format.js';
import { esAnalista, esEvaluador } from '../lib/permisos.js';
import { Link } from '../lib/router.jsx';

export default function Entrevistas() {
  const { usuario } = useAuth();
  const toast = useToast();
  const analista = esAnalista(usuario);
  const evaluador = esEvaluador(usuario);
  const hoy = new Date();
  const [mes, setMes] = useState({ anio: hoy.getFullYear(), mes: hoy.getMonth() });
  const [seleccion, setSeleccion] = useState(hoyISO());
  const [formulario, setFormulario] = useState(null); // {entrevista?}
  const [evaluando, setEvaluando] = useState(null);
  const [aCancelar, setACancelar] = useState(null);

  const { desde, hasta } = rangoMes(mes.anio, mes.mes);
  const { datos, error, cargando, recargar } = useCarga(() => api.get('/api/entrevistas', { desde, hasta }), [desde, hasta]);

  const grupos = agruparPorFecha(datos?.datos || []);
  const delDia = grupos[seleccion] || [];

  const cancelar = async () => {
    try { await api.del(`/api/entrevistas/${aCancelar.id}`); toast.ok('Entrevista cancelada.'); recargar(); } catch (err) { toast.error(mensajeDeError(err)); }
    setACancelar(null);
  };

  return (
    <>
      <EncabezadoPagina
        titulo="Entrevistas"
        subtitulo={evaluador ? 'Tus entrevistas asignadas. Después de realizarlas, registra tu evaluación.' : 'Agenda y revisa las entrevistas del equipo. Los horarios ocupados no se pueden elegir.'}
        acciones={analista && <button type="button" className="btn btn-primary" onClick={() => setFormulario({})}><Icon nombre="mas" tamano={18} />Agendar entrevista</button>}
      />
      <DataState cargando={cargando && !datos} error={error} onReintentar={recargar}>
        <div className="rejilla" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))' }}>
          <Calendario anio={mes.anio} mes={mes.mes} grupos={grupos} seleccion={seleccion} onSeleccion={setSeleccion} onMes={setMes} />
          <section className="tarjeta" aria-live="polite">
            <h2 className="primera-mayuscula">{fechaLarga(seleccion)}</h2>
            {delDia.length === 0 ? (
              <Vacio icono="calendario" titulo="Sin entrevistas este día" texto={analista ? 'Puedes agendar una nueva con el botón de arriba.' : 'No tienes entrevistas asignadas para esta fecha.'} />
            ) : (
              <ul className="agenda-dia">
                {delDia.map((e) => {
                  const puedeEvaluar = evaluador && !e.evaluada && e.fecha <= hoyISO() && e.entrevistador.id === usuario.id;
                  return (
                    <li key={e.id} className="agenda-item">
                      <span className="hora">{e.hora}</span>
                      <div>
                        <h3><Link to={`/postulaciones/${e.idPostulacion}`}>{e.candidato.nombre}</Link></h3>
                        <p>{e.cargo} · con {e.entrevistador.nombre}</p>
                        <p>{e.modalidad === 'virtual' ? <><Icon nombre="video" tamano={14} /> Virtual{e.enlace && <> · <a href={e.enlace} target="_blank" rel="noreferrer">Abrir reunión</a></>}</> : <><Icon nombre="pin" tamano={14} /> Presencial</>}</p>
                        {e.notas && <p>{e.notas}</p>}
                      </div>
                      <div className="d-grid gap-1 justify-items-end">
                        <EstadoBadge estado={e.evaluada ? 'Aprobada' : 'Pendiente'} />
                        {puedeEvaluar && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEvaluando(e)}>Evaluar</button>}
                        {analista && !e.evaluada && (
                          <span className="d-flex">
                            <button type="button" className="btn-icono" aria-label={`Reprogramar entrevista de ${e.candidato.nombre}`} onClick={() => setFormulario({ entrevista: e })}><Icon nombre="editar" tamano={17} /></button>
                            <button type="button" className="btn-icono" aria-label={`Cancelar entrevista de ${e.candidato.nombre}`} onClick={() => setACancelar(e)}><Icon nombre="basura" tamano={17} /></button>
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </DataState>

      {formulario && <FormularioEntrevista entrevista={formulario.entrevista} fechaInicial={seleccion} onCerrar={() => setFormulario(null)} onGuardada={(f) => { setFormulario(null); setSeleccion(f); const [a, m] = f.split('-').map(Number); setMes({ anio: a, mes: m - 1 }); recargar(); }} />}
      {evaluando && <FormularioEvaluacion entrevista={evaluando} onCerrar={() => setEvaluando(null)} onGuardada={() => { setEvaluando(null); recargar(); }} />}
      {aCancelar && <Confirmar titulo="Cancelar entrevista" mensaje={`Se cancelará la entrevista de ${aCancelar.candidato.nombre} el ${fechaLarga(aCancelar.fecha)} a las ${aCancelar.hora}.`} textoConfirmar="Cancelar entrevista" peligro onConfirmar={cancelar} onCancelar={() => setACancelar(null)} />}
    </>
  );
}
