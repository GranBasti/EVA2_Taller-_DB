// Detalle público de una oferta y formulario de postulación con currículum.
import { useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { Campo, DataState, Vacio } from '../../components/ui.jsx';
import { useCarga } from '../../hooks/useCarga.js';
import { ApiError, api, erroresPorCampo, mensajeDeError } from '../../lib/api.js';
import { fechaCorta, plural, rangoSueldo, tamanoLegible } from '../../lib/format.js';
import { Link, useParams } from '../../lib/router.jsx';
import { MAX_CV_MB, hayErrores, sinError, validarPostulacion } from '../../lib/validacion.js';

const INICIAL = { nombre: '', apellido: '', email: '', telefono: '', direccion: '', habilidades: '', resumen: '', aceptaTerminos: false };

export default function OfertaPublica() {
  const { id } = useParams();
  const { datos: oferta, error, cargando, recargar } = useCarga(() => api.get(`/api/publico/ofertas/${id}`), [id]);

  if (error instanceof ApiError && (error.status === 404 || error.status === 410)) {
    return (
      <div className="contenido-publico">
        <Vacio icono="maletin" titulo="Esta oferta ya no está disponible" texto="Pudo cerrar su plazo o dejar de publicarse. Mira las que siguen abiertas." accion={<Link to="/portal" className="btn btn-primary">Ver ofertas de trabajo</Link>} />
      </div>
    );
  }

  return (
    <div className="contenido-publico">
      <p><Link to="/portal"><Icon nombre="izquierda" tamano={14} /> Todas las ofertas</Link></p>
      <DataState cargando={cargando} error={error} onReintentar={recargar}>
        {oferta && (
          <div className="oferta-pagina">
            <article className="tarjeta">
              <span className="categoria-marca">{oferta.categoria}</span>
              <h1 className="mt-2 mb-3">{oferta.cargo}</h1>
              <div className="meta mb-3">
                <span><Icon nombre="pin" tamano={15} />{oferta.ubicacion}</span>
                <span><Icon nombre="maletin" tamano={15} />{oferta.modalidad}</span>
                <span><Icon nombre="personas" tamano={15} />{plural(oferta.cupos, 'cupo', 'cupos')}</span>
                {oferta.fechaCierre && <span><Icon nombre="reloj" tamano={15} />Cierra el {fechaCorta(oferta.fechaCierre)}</span>}
              </div>
              <p><strong>{rangoSueldo(oferta.sueldoMin, oferta.sueldoMax)}</strong></p>
              <p>{oferta.descripcion}</p>
              <Seccion titulo="Qué harás" items={oferta.funciones} />
              <Seccion titulo="Qué necesitamos" items={oferta.requisitos} />
              <Seccion titulo="Qué ofrecemos" items={oferta.beneficios} />
            </article>
            <div className="formulario tarjeta">
              <FormularioPostulacion oferta={oferta} />
            </div>
          </div>
        )}
      </DataState>
    </div>
  );
}

function Seccion({ titulo, items }) {
  if (!items || items.length === 0) return null;
  return (
    <section className="mt-4">
      <h2 className="h5">{titulo}</h2>
      <ul className="lista-simple">{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  );
}

export function FormularioPostulacion({ oferta }) {
  const [datos, setDatos] = useState(INICIAL);
  const [archivo, setArchivo] = useState(null);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const inputArchivo = useRef(null);

  const poner = (campo) => (e) => { setDatos({ ...datos, [campo]: e.target.value }); setErrores((x) => sinError(x, campo)); };

  if (resultado) {
    return (
      <div className="exito" role="status">
        <span className="icono-grande"><Icon nombre="check" tamano={32} /></span>
        <h2 className="h4">Recibimos tu postulación</h2>
        <p>{resultado.mensaje}</p>
        <p className="texto-suave small">Número de seguimiento: #{resultado.idPostulacion}. Guárdalo por si necesitas consultar.</p>
        <Link to="/portal" className="btn btn-outline-primary">Ver otras ofertas</Link>
      </div>
    );
  }

  const enviar = async (e) => {
    e.preventDefault();
    setErrorGeneral('');
    const encontrados = validarPostulacion(datos, archivo);
    setErrores(encontrados);
    if (hayErrores(encontrados)) return;

    const f = new FormData();
    f.append('idOferta', String(oferta.id));
    for (const campo of ['nombre', 'apellido', 'email', 'telefono', 'direccion', 'habilidades', 'resumen']) {
      const v = (datos[campo] || '').trim();
      if (v) f.append(campo, v);
    }
    f.append('aceptaTerminos', 'true');
    f.append('cv', archivo, archivo.name);

    setEnviando(true);
    try {
      setResultado(await api.subir('/api/publico/postulaciones', f));
    } catch (err) {
      const porCampo = erroresPorCampo(err);
      setErrores(porCampo);
      setErrorGeneral(hayErrores(porCampo) ? 'Revisa los campos marcados.' : mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate aria-label="Formulario de postulación">
      <h2 className="h4 mb-1">Postula a este cargo</h2>
      <p className="texto-suave small mb-3">Los campos con * son obligatorios.</p>
      {errorGeneral && <div className="alert alert-danger" role="alert">{errorGeneral}</div>}
      <div className="row g-2">
        <div className="col-sm-6"><Campo id="p-nombre" etiqueta="Nombre" obligatorio error={errores.nombre}><input id="p-nombre" className="form-control" value={datos.nombre} onChange={poner('nombre')} autoComplete="given-name" /></Campo></div>
        <div className="col-sm-6"><Campo id="p-apellido" etiqueta="Apellido" obligatorio error={errores.apellido}><input id="p-apellido" className="form-control" value={datos.apellido} onChange={poner('apellido')} autoComplete="family-name" /></Campo></div>
      </div>
      <Campo id="p-email" etiqueta="Correo" obligatorio error={errores.email}><input id="p-email" type="email" className="form-control" value={datos.email} onChange={poner('email')} autoComplete="email" /></Campo>
      <Campo id="p-telefono" etiqueta="Teléfono" obligatorio error={errores.telefono}><input id="p-telefono" type="tel" className="form-control" value={datos.telefono} onChange={poner('telefono')} autoComplete="tel" placeholder="+56 9 1234 5678" /></Campo>
      <Campo id="p-direccion" etiqueta="Dirección" error={errores.direccion}><input id="p-direccion" className="form-control" value={datos.direccion} onChange={poner('direccion')} autoComplete="street-address" /></Campo>
      <Campo id="p-habilidades" etiqueta="Habilidades" error={errores.habilidades} ayuda="Sepáralas con comas. Por ejemplo: HACCP, auditorías, Excel."><input id="p-habilidades" className="form-control" value={datos.habilidades} onChange={poner('habilidades')} /></Campo>
      <Campo id="p-resumen" etiqueta="Cuéntanos de tu experiencia" error={errores.resumen}><textarea id="p-resumen" rows={3} className="form-control" maxLength={1000} value={datos.resumen} onChange={poner('resumen')} /></Campo>
      <Campo id="p-cv" etiqueta="Currículum" obligatorio error={errores.cv} ayuda={`PDF, DOC o DOCX de hasta ${MAX_CV_MB} MB.`}>
        <input id="p-cv" ref={inputArchivo} type="file" className="form-control" accept=".pdf,.doc,.docx" onChange={(e) => { setArchivo(e.target.files?.[0] || null); setErrores((x) => sinError(x, 'cv')); }} />
        {archivo && <div className="form-text">{archivo.name} · {tamanoLegible(archivo.size)}</div>}
      </Campo>
      <div className={`form-check mb-3 ${errores.aceptaTerminos ? 'campo-error' : ''}`}>
        <input id="p-terminos" type="checkbox" className="form-check-input" checked={datos.aceptaTerminos} onChange={(e) => { setDatos({ ...datos, aceptaTerminos: e.target.checked }); setErrores((x) => sinError(x, 'aceptaTerminos')); }} />
        <label htmlFor="p-terminos" className="form-check-label small">
          Acepto que PISYS trate mis datos para evaluar mi postulación. Una persona revisa cada candidatura y, si se usa IA de apoyo, solo recibe datos sin nombre, correo ni teléfono.
        </label>
        {errores.aceptaTerminos && <div className="invalid-feedback d-block" role="alert">{errores.aceptaTerminos}</div>}
      </div>
      <button type="submit" className="btn btn-primary w-100" disabled={enviando}>
        <Icon nombre="subir" tamano={18} />{enviando ? 'Enviando…' : 'Enviar postulación'}
      </button>
    </form>
  );
}
