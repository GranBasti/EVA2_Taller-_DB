// Solicitudes de cargos: el analista las crea y cambia su estado; el evaluador ve las suyas.
import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Buscador, Campo, Confirmar, DataState, EncabezadoPagina, EstadoBadge, Modal, Pagination, Vacio } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga, useRetraso } from '../hooks/useCarga.js';
import { api, erroresPorCampo, mensajeDeError } from '../lib/api.js';
import { fechaCorta } from '../lib/format.js';
import { esAnalista } from '../lib/permisos.js';
import { useQuery } from '../lib/router.jsx';

const ESTADOS = ['Pendiente', 'En proceso', 'Finalizada'];
const VACIA = { titulo: '', descripcion: '', ubicacion: '', fechaCierre: '', observacion: '', idEvaluador: '' };

function FormularioSolicitud({ inicial, responsables, onCerrar, onGuardada }) {
  const toast = useToast();
  const [d, setD] = useState({ ...VACIA, ...inicial, idEvaluador: inicial?.idEvaluador ?? '', fechaCierre: inicial?.fechaCierre ?? '', descripcion: inicial?.descripcion ?? '', ubicacion: inicial?.ubicacion ?? '', observacion: inicial?.observacion ?? '' });
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const editando = Boolean(inicial?.id);
  const poner = (c) => (e) => { setD({ ...d, [c]: e.target.value }); setErrores((x) => { const { [c]: _o, ...r } = x; return r; }); };

  const guardar = async (e) => {
    e.preventDefault();
    const nuevos = {};
    if (!d.titulo.trim()) nuevos.titulo = 'Escribe el título de la solicitud.';
    if (!d.idEvaluador) nuevos.idEvaluador = 'Elige quién será la persona responsable.';
    setErrores(nuevos);
    if (Object.keys(nuevos).length) return;
    const cuerpo = { titulo: d.titulo.trim(), idEvaluador: Number(d.idEvaluador) };
    for (const c of ['descripcion', 'ubicacion', 'fechaCierre', 'observacion']) if (d[c].trim()) cuerpo[c] = d[c].trim();
    setGuardando(true);
    try {
      if (editando) await api.put(`/api/solicitudes/${inicial.id}`, cuerpo); else await api.post('/api/solicitudes', cuerpo);
      toast.ok(editando ? 'Solicitud actualizada.' : 'Solicitud creada.');
      onGuardada();
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      if (Object.keys(porCampo).length) setErrores(porCampo); else toast.error(mensajeDeError(err));
    } finally { setGuardando(false); }
  };

  return (
    <Modal
      titulo={editando ? 'Editar solicitud' : 'Nueva solicitud'}
      onCerrar={onCerrar}
      pie={(<><button type="button" className="btn btn-outline-secondary" onClick={onCerrar}>Cancelar</button><button type="submit" form="form-solicitud" className="btn btn-primary" disabled={guardando}>{editando ? 'Guardar cambios' : 'Crear solicitud'}</button></>)}
    >
      <form id="form-solicitud" onSubmit={guardar} noValidate>
        <Campo id="s-titulo" etiqueta="Título" obligatorio error={errores.titulo}><input id="s-titulo" className="form-control" value={d.titulo} onChange={poner('titulo')} maxLength={150} /></Campo>
        <Campo id="s-responsable" etiqueta="Responsable" obligatorio error={errores.idEvaluador}>
          <select id="s-responsable" className="form-select" value={d.idEvaluador} onChange={poner('idEvaluador')}>
            <option value="">Elige una persona</option>
            {responsables.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
          </select>
        </Campo>
        <div className="row g-2">
          <div className="col-sm-7"><Campo id="s-ubicacion" etiqueta="Ubicación" error={errores.ubicacion}><input id="s-ubicacion" className="form-control" value={d.ubicacion} onChange={poner('ubicacion')} /></Campo></div>
          <div className="col-sm-5"><Campo id="s-cierre" etiqueta="Fecha de cierre" error={errores.fechaCierre}><input id="s-cierre" type="date" className="form-control" value={d.fechaCierre} onChange={poner('fechaCierre')} /></Campo></div>
        </div>
        <Campo id="s-descripcion" etiqueta="Descripción" error={errores.descripcion}><textarea id="s-descripcion" rows={3} className="form-control" value={d.descripcion} onChange={poner('descripcion')} /></Campo>
        <Campo id="s-observacion" etiqueta="Observaciones" error={errores.observacion}><textarea id="s-observacion" rows={2} className="form-control" value={d.observacion} onChange={poner('observacion')} /></Campo>
      </form>
    </Modal>
  );
}

export default function Solicitudes() {
  const { usuario } = useAuth();
  const analista = esAnalista(usuario);
  const toast = useToast();
  const [params, cambiar] = useQuery();
  const estado = params.get('estado') || '';
  const q = params.get('q') || '';
  const pagina = Number(params.get('pagina') || 1);
  const [texto, setTexto] = useState(q);
  const retrasado = useRetraso(texto);
  const [formulario, setFormulario] = useState(null);
  const [aEliminar, setAEliminar] = useState(null);

  useEffect(() => { if (retrasado !== q) cambiar({ q: retrasado, pagina: undefined }); }, [retrasado]); // eslint-disable-line react-hooks/exhaustive-deps

  const { datos, error, cargando, recargar } = useCarga(() => api.get('/api/solicitudes', { estado, q, pagina, porPagina: 10 }), [estado, q, pagina]);
  const resp = useCarga(() => (analista ? api.get('/api/responsables') : Promise.resolve({ datos: [] })), [analista]);

  const cambiarEstado = async (s, nuevo) => {
    try { await api.patch(`/api/solicitudes/${s.id}/estado`, { estado: nuevo }); toast.ok(`Solicitud en estado "${nuevo}".`); recargar(); } catch (err) { toast.error(mensajeDeError(err)); recargar(); }
  };
  const eliminar = async () => {
    try { await api.del(`/api/solicitudes/${aEliminar.id}`); toast.ok('Solicitud eliminada.'); recargar(); } catch (err) { toast.error(mensajeDeError(err)); }
    setAEliminar(null);
  };

  return (
    <>
      <EncabezadoPagina
        titulo="Solicitudes"
        subtitulo={analista ? 'Cada solicitud agrupa las ofertas de un mismo proceso y tiene una persona responsable.' : 'Las solicitudes que tienes asignadas como responsable.'}
        acciones={analista && <button type="button" className="btn btn-primary" onClick={() => setFormulario({})}><Icon nombre="mas" tamano={18} />Nueva solicitud</button>}
      />
      <div className="barra-filtros">
        <Buscador valor={texto} onCambiar={setTexto} placeholder="Buscar por título" etiqueta="Buscar solicitudes" />
        <select className="form-select" aria-label="Estado" value={estado} onChange={(e) => cambiar({ estado: e.target.value, pagina: undefined })}>
          <option value="">Todos los estados</option>
          {ESTADOS.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
      </div>
      <DataState
        cargando={cargando}
        error={error}
        onReintentar={recargar}
        vacio={datos && datos.datos.length === 0 ? <Vacio icono="portapapeles" titulo="No hay solicitudes con estos filtros" texto={analista ? 'Crea una solicitud para empezar un proceso de selección.' : 'Cuando te asignen una solicitud aparecerá aquí.'} /> : null}
      >
        {datos && (
          <>
            <div className="tabla-caja">
              <table className="table align-middle">
                <thead><tr><th>Solicitud</th><th>Responsable</th><th>Ofertas</th><th>Postulaciones</th><th>Cierre</th><th>Estado</th>{analista && <th><span className="visually-hidden">Acciones</span></th>}</tr></thead>
                <tbody>
                  {datos.datos.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.titulo}</strong><div className="small texto-suave">{s.cargos.join(', ')}</div></td>
                      <td>{s.responsable}</td>
                      <td>{s.totalOfertas}</td>
                      <td>{s.totalPostulaciones}</td>
                      <td>{fechaCorta(s.fechaCierre)}</td>
                      <td>
                        {analista ? (
                          <select className="form-select form-select-sm" aria-label={`Estado de ${s.titulo}`} value={s.estado} onChange={(e) => cambiarEstado(s, e.target.value)}>
                            {ESTADOS.map((e) => <option key={e} value={e}>{e}</option>)}
                          </select>
                        ) : <EstadoBadge estado={s.estado} />}
                      </td>
                      {analista && (
                        <td className="celda-acciones">
                          <button type="button" className="btn-icono" aria-label={`Editar ${s.titulo}`} onClick={() => setFormulario(s)}><Icon nombre="editar" tamano={18} /></button>
                          <button type="button" className="btn-icono" aria-label={`Eliminar ${s.titulo}`} onClick={() => setAEliminar(s)}><Icon nombre="basura" tamano={18} /></button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagina={datos.pagina} paginas={datos.paginas} onCambiar={(p) => cambiar({ pagina: p })} />
          </>
        )}
      </DataState>
      {formulario && <FormularioSolicitud inicial={formulario} responsables={resp.datos?.datos || []} onCerrar={() => setFormulario(null)} onGuardada={() => { setFormulario(null); recargar(); }} />}
      {aEliminar && <Confirmar titulo="Eliminar solicitud" mensaje={`Se eliminará "${aEliminar.titulo}". Si tiene postulaciones, el sistema no lo permitirá.`} textoConfirmar="Eliminar solicitud" peligro onConfirmar={eliminar} onCancelar={() => setAEliminar(null)} />}
    </>
  );
}
