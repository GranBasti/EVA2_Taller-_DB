// Formulario de candidato en página propia (crear y editar).
import { useEffect, useState } from 'react';
import { Campo, DataState, EncabezadoPagina } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api, erroresPorCampo, mensajeDeError } from '../lib/api.js';
import { Link, useNavigate, useParams } from '../lib/router.jsx';
import { hayErrores, sinError, validarPersona } from '../lib/validacion.js';

const VACIO = { nombre: '', apellido: '', email: '', telefono: '', direccion: '', resumen: '', habilidades: '' };

export default function CandidatoForm() {
  const { id } = useParams();
  const editando = Boolean(id);
  const navegar = useNavigate();
  const toast = useToast();
  const [d, setD] = useState(VACIO);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [guardando, setGuardando] = useState(false);

  const { datos, error, cargando, recargar } = useCarga(() => (editando ? api.get(`/api/candidatos/${id}`) : Promise.resolve(null)), [id]);
  useEffect(() => {
    if (datos) setD({ ...VACIO, ...datos, telefono: datos.telefono ?? '', direccion: datos.direccion ?? '', resumen: datos.resumen ?? '', habilidades: (datos.habilidades || []).join(', ') });
  }, [datos]);

  const poner = (c) => (e) => { setD({ ...d, [c]: e.target.value }); setErrores((x) => sinError(x, c)); };

  const guardar = async (e) => {
    e.preventDefault();
    setErrorGeneral('');
    const encontrados = validarPersona(d);
    setErrores(encontrados);
    if (hayErrores(encontrados)) return;
    const cuerpo = { nombre: d.nombre.trim(), apellido: d.apellido.trim(), email: d.email.trim() };
    for (const c of ['telefono', 'direccion', 'resumen']) if ((d[c] || '').trim()) cuerpo[c] = d[c].trim();
    const habilidades = d.habilidades.split(',').map((h) => h.trim()).filter(Boolean);
    if (habilidades.length) cuerpo.habilidades = habilidades;
    setGuardando(true);
    try {
      const r = editando ? await api.put(`/api/candidatos/${id}`, cuerpo) : await api.post('/api/candidatos', cuerpo);
      toast.ok(editando ? 'Candidato actualizado.' : 'Candidato agregado. Su carpeta quedó creada.');
      navegar(`/candidatos/${r.id ?? id}`);
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      setErrores(porCampo);
      setErrorGeneral(hayErrores(porCampo) ? 'Revisa los campos marcados.' : mensajeDeError(err));
    } finally { setGuardando(false); }
  };

  return (
    <>
      <EncabezadoPagina titulo={editando ? 'Editar candidato' : 'Agregar candidato'} subtitulo="Registra a una persona que no postuló por el portal. Después podrás vincularla a una oferta y subir sus documentos." />
      <DataState cargando={cargando} error={error} onReintentar={recargar}>
        <form onSubmit={guardar} noValidate className="tarjeta" aria-label="Formulario de candidato" style={{ maxWidth: 760 }}>
          {errorGeneral && <div className="alert alert-danger" role="alert">{errorGeneral}</div>}
          <div className="row g-3">
            <div className="col-sm-6"><Campo id="c-nombre" etiqueta="Nombre" obligatorio error={errores.nombre}><input id="c-nombre" className="form-control" value={d.nombre} onChange={poner('nombre')} /></Campo></div>
            <div className="col-sm-6"><Campo id="c-apellido" etiqueta="Apellido" obligatorio error={errores.apellido}><input id="c-apellido" className="form-control" value={d.apellido} onChange={poner('apellido')} /></Campo></div>
            <div className="col-sm-6"><Campo id="c-email" etiqueta="Correo" obligatorio error={errores.email}><input id="c-email" type="email" className="form-control" value={d.email} onChange={poner('email')} /></Campo></div>
            <div className="col-sm-6"><Campo id="c-telefono" etiqueta="Teléfono" error={errores.telefono}><input id="c-telefono" type="tel" className="form-control" value={d.telefono} onChange={poner('telefono')} placeholder="+56 9 1234 5678" /></Campo></div>
          </div>
          <Campo id="c-direccion" etiqueta="Dirección" error={errores.direccion}><input id="c-direccion" className="form-control" value={d.direccion} onChange={poner('direccion')} /></Campo>
          <Campo id="c-habilidades" etiqueta="Habilidades" error={errores.habilidades} ayuda="Sepáralas con comas."><input id="c-habilidades" className="form-control" value={d.habilidades} onChange={poner('habilidades')} /></Campo>
          <Campo id="c-resumen" etiqueta="Resumen de experiencia" error={errores.resumen}><textarea id="c-resumen" rows={4} className="form-control" maxLength={1000} value={d.resumen} onChange={poner('resumen')} /></Campo>
          <div className="d-flex gap-2 justify-content-end border-top pt-3">
            <Link to={editando ? `/candidatos/${id}` : '/candidatos'} className="btn btn-outline-secondary">Cancelar</Link>
            <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Agregar candidato'}</button>
          </div>
        </form>
      </DataState>
    </>
  );
}
