// Formulario de oferta (página propia, no modal): crear y editar.
import { useEffect, useState } from 'react';
import { Campo, DataState, EncabezadoPagina, ListaEditable } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, erroresPorCampo, mensajeDeError } from '../lib/api.js';
import { Link, useNavigate, useParams } from '../lib/router.jsx';
import { hayErrores, sinError, validarOferta } from '../lib/validacion.js';

const VACIA = {
  idSolicitud: '', idEvaluador: '', cargo: '', categoria: '', ubicacion: '', modalidad: 'presencial', cupos: 1,
  descripcion: '', funciones: [''], requisitos: [''], beneficios: [''], sueldoMin: '', sueldoMax: '', fechaCierre: '',
};

const aFormulario = (o) => ({
  ...VACIA, ...o,
  idSolicitud: '', idEvaluador: '',
  funciones: o.funciones?.length ? o.funciones : [''],
  requisitos: o.requisitos?.length ? o.requisitos : [''],
  beneficios: o.beneficios?.length ? o.beneficios : [''],
  sueldoMin: o.sueldoMin ?? '', sueldoMax: o.sueldoMax ?? '', fechaCierre: o.fechaCierre ?? '',
});

const limpiarLista = (l) => l.map((x) => x.trim()).filter(Boolean);

export function aPayload(d, editando) {
  const p = {
    cargo: d.cargo.trim(), categoria: d.categoria, ubicacion: d.ubicacion.trim(), modalidad: d.modalidad, cupos: Number(d.cupos),
    descripcion: d.descripcion.trim(), funciones: limpiarLista(d.funciones), requisitos: limpiarLista(d.requisitos),
  };
  const beneficios = limpiarLista(d.beneficios);
  if (beneficios.length) p.beneficios = beneficios;
  if (d.sueldoMin !== '') p.sueldoMin = Number(d.sueldoMin);
  if (d.sueldoMax !== '') p.sueldoMax = Number(d.sueldoMax);
  if (d.fechaCierre) p.fechaCierre = d.fechaCierre;
  if (!editando) {
    if (d.idSolicitud) p.idSolicitud = Number(d.idSolicitud);
    else if (d.idEvaluador) p.idEvaluador = Number(d.idEvaluador);
  }
  return p;
}

export default function OfertaForm() {
  const { id } = useParams();
  const editando = Boolean(id);
  const navegar = useNavigate();
  const toast = useToast();
  const [d, setD] = useState(VACIA);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [guardando, setGuardando] = useState(false);

  const base = useCarga(async () => {
    const [cat, resp, sols, oferta] = await Promise.all([
      api.get('/api/catalogos'),
      api.get('/api/responsables'),
      api.get('/api/solicitudes', { porPagina: 50 }),
      editando ? api.get(`/api/ofertas/${id}`) : Promise.resolve(null),
    ]);
    return { cat, responsables: resp.datos, solicitudes: sols.datos.filter((s) => s.estado !== 'Finalizada'), oferta };
  }, [id]);

  useEffect(() => { if (base.datos?.oferta) setD(aFormulario(base.datos.oferta)); }, [base.datos]);

  const poner = (campo) => (e) => { setD({ ...d, [campo]: e.target.value }); setErrores((x) => sinError(x, campo)); };

  const guardar = async (e) => {
    e.preventDefault();
    setErrorGeneral('');
    const encontrados = validarOferta(d);
    if (!editando && !d.idSolicitud && !d.idEvaluador) encontrados.idEvaluador = 'Elige el responsable de la solicitud.';
    setErrores(encontrados);
    if (hayErrores(encontrados)) return;
    setGuardando(true);
    try {
      const payload = aPayload(d, editando);
      const r = editando ? await api.put(`/api/ofertas/${id}`, payload) : await api.post('/api/ofertas', payload);
      toast.ok(editando ? 'Oferta actualizada.' : 'Oferta creada como borrador. Revísala y publícala cuando esté lista.');
      navegar(`/ofertas/${r.id ?? id}`);
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      setErrores(porCampo);
      setErrorGeneral(hayErrores(porCampo) ? 'Revisa los campos marcados.' : mensajeDeError(err));
    } finally { setGuardando(false); }
  };

  return (
    <>
      <EncabezadoPagina titulo={editando ? 'Editar oferta' : 'Nueva oferta'} subtitulo="Describe el cargo con claridad: lo que escribas aquí es lo que verán los candidatos." />
      <DataState cargando={base.cargando} error={base.error} onReintentar={base.recargar}>
        {base.datos && (
          <form onSubmit={guardar} noValidate className="tarjeta" aria-label="Formulario de oferta">
            {errorGeneral && <div className="alert alert-danger" role="alert">{errorGeneral}</div>}
            {!editando && (
              <div className="row g-3">
                <div className="col-md-6">
                  <Campo id="o-solicitud" etiqueta="Solicitud existente" ayuda="Déjalo vacío para crear una solicitud nueva con esta oferta.">
                    <select id="o-solicitud" className="form-select" value={d.idSolicitud} onChange={poner('idSolicitud')}>
                      <option value="">Crear una solicitud nueva</option>
                      {base.datos.solicitudes.map((s) => <option key={s.id} value={s.id}>{s.titulo}</option>)}
                    </select>
                  </Campo>
                </div>
                {!d.idSolicitud && (
                  <div className="col-md-6">
                    <Campo id="o-responsable" etiqueta="Responsable de la solicitud" obligatorio error={errores.idEvaluador}>
                      <select id="o-responsable" className="form-select" value={d.idEvaluador} onChange={poner('idEvaluador')}>
                        <option value="">Elige una persona</option>
                        {base.datos.responsables.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                      </select>
                    </Campo>
                  </div>
                )}
              </div>
            )}
            <div className="row g-3">
              <div className="col-md-6"><Campo id="o-cargo" etiqueta="Cargo" obligatorio error={errores.cargo}><input id="o-cargo" className="form-control" value={d.cargo} onChange={poner('cargo')} maxLength={100} /></Campo></div>
              <div className="col-md-6">
                <Campo id="o-categoria" etiqueta="Categoría" obligatorio error={errores.categoria}>
                  <select id="o-categoria" className="form-select" value={d.categoria} onChange={poner('categoria')}>
                    <option value="">Elige una categoría</option>
                    {base.datos.cat.categorias.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </Campo>
              </div>
              <div className="col-md-5"><Campo id="o-ubicacion" etiqueta="Ubicación" obligatorio error={errores.ubicacion}><input id="o-ubicacion" className="form-control" value={d.ubicacion} onChange={poner('ubicacion')} maxLength={100} /></Campo></div>
              <div className="col-md-4">
                <Campo id="o-modalidad" etiqueta="Modalidad" obligatorio error={errores.modalidad}>
                  <select id="o-modalidad" className="form-select" value={d.modalidad} onChange={poner('modalidad')}>
                    {base.datos.cat.modalidades.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </Campo>
              </div>
              <div className="col-md-3"><Campo id="o-cupos" etiqueta="Cupos" obligatorio error={errores.cupos}><input id="o-cupos" type="number" min="1" className="form-control" value={d.cupos} onChange={poner('cupos')} /></Campo></div>
            </div>
            <Campo id="o-descripcion" etiqueta="Descripción" obligatorio error={errores.descripcion}><textarea id="o-descripcion" rows={3} className="form-control" maxLength={2000} value={d.descripcion} onChange={poner('descripcion')} /></Campo>
            <div className="row g-3">
              <div className="col-md-6"><Campo id="o-funciones" etiqueta="Funciones" obligatorio error={errores.funciones}><ListaEditable id="o-funciones" valores={d.funciones} onCambiar={(v) => { setD({ ...d, funciones: v }); setErrores((x) => sinError(x, 'funciones')); }} placeholder="Función" error={errores.funciones} /></Campo></div>
              <div className="col-md-6"><Campo id="o-requisitos" etiqueta="Requisitos" obligatorio error={errores.requisitos}><ListaEditable id="o-requisitos" valores={d.requisitos} onCambiar={(v) => { setD({ ...d, requisitos: v }); setErrores((x) => sinError(x, 'requisitos')); }} placeholder="Requisito" error={errores.requisitos} /></Campo></div>
              <div className="col-md-6"><Campo id="o-beneficios" etiqueta="Beneficios"><ListaEditable id="o-beneficios" valores={d.beneficios} onCambiar={(v) => setD({ ...d, beneficios: v })} placeholder="Beneficio" /></Campo></div>
              <div className="col-md-6">
                <div className="row g-3">
                  <div className="col-6"><Campo id="o-min" etiqueta="Sueldo mínimo (CLP)" error={errores.sueldoMin}><input id="o-min" type="number" min="0" className="form-control" value={d.sueldoMin} onChange={poner('sueldoMin')} /></Campo></div>
                  <div className="col-6"><Campo id="o-max" etiqueta="Sueldo máximo (CLP)" error={errores.sueldoMax}><input id="o-max" type="number" min="0" className="form-control" value={d.sueldoMax} onChange={poner('sueldoMax')} /></Campo></div>
                  <div className="col-12"><Campo id="o-cierre" etiqueta="Fecha de cierre" error={errores.fechaCierre} ayuda="Después de esta fecha la oferta deja de recibir postulaciones."><input id="o-cierre" type="date" className="form-control" value={d.fechaCierre} onChange={poner('fechaCierre')} /></Campo></div>
                </div>
              </div>
            </div>
            <div className="d-flex gap-2 justify-content-end border-top pt-3 mt-2">
              <Link to={editando ? `/ofertas/${id}` : '/ofertas'} className="btn btn-outline-secondary">Cancelar</Link>
              <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear oferta'}</button>
            </div>
          </form>
        )}
      </DataState>
    </>
  );
}
