// Piezas de interfaz reutilizables: estados de carga, vacío y error, insignias, paginación, modal, campos.
import { useEffect, useId, useRef } from 'react';
import Icon from './Icon.jsx';
import { mensajeDeError } from '../lib/api.js';
import { iniciales } from '../lib/format.js';

export function Spinner({ texto = 'Cargando…' }) {
  return (
    <div className="estado-carga" role="status">
      <span className="spinner-border spinner-border-sm" aria-hidden="true" />
      <span>{texto}</span>
    </div>
  );
}

/** Insignia con el color del estado de una postulación, solicitud, oferta o informe. */
export function EstadoBadge({ estado }) {
  const clave = String(estado || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-');
  return <span className={`estado estado-${clave}`}>{estado}</span>;
}

export function Vacio({ icono = 'vacio', titulo, texto, accion }) {
  return (
    <div className="vacio">
      <Icon nombre={icono} tamano={36} />
      <h3>{titulo}</h3>
      {texto && <p>{texto}</p>}
      {accion}
    </div>
  );
}

/** Envuelve una carga: muestra spinner, error con reintento, vacío o el contenido. */
export function DataState({ cargando, error, onReintentar, vacio, children }) {
  if (error) {
    return (
      <div className="alert alert-danger d-flex align-items-center gap-3" role="alert">
        <Icon nombre="alerta" />
        <div className="flex-grow-1">{mensajeDeError(error)}</div>
        {onReintentar && <button type="button" className="btn btn-sm btn-outline-danger" onClick={onReintentar}>Reintentar</button>}
      </div>
    );
  }
  if (cargando && !children) return <Spinner />;
  if (vacio) return vacio;
  return children ?? <Spinner />;
}

export function Avatar({ nombre, tamano = 40 }) {
  return (
    <span className="avatar" style={{ width: tamano, height: tamano, fontSize: tamano * 0.38 }} aria-hidden="true">
      {iniciales(nombre)}
    </span>
  );
}

export function Pagination({ pagina, paginas, onCambiar }) {
  if (!paginas || paginas <= 1) return null;
  return (
    <nav className="paginacion" aria-label="Paginación">
      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>
        <Icon nombre="izquierda" tamano={16} /> Anterior
      </button>
      <span aria-live="polite">Página {pagina} de {paginas}</span>
      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)}>
        Siguiente <Icon nombre="derecha" tamano={16} />
      </button>
    </nav>
  );
}

export function Modal({ titulo, onCerrar, children, pie, ancho = 'md' }) {
  const idTitulo = useId();
  const caja = useRef(null);

  useEffect(() => {
    const previo = document.activeElement;
    const primero = caja.current?.querySelector('input, select, textarea, button:not(.btn-cerrar)');
    (primero || caja.current)?.focus();
    const alTeclear = (e) => { if (e.key === 'Escape') onCerrar(); };
    document.addEventListener('keydown', alTeclear);
    return () => { document.removeEventListener('keydown', alTeclear); previo?.focus?.(); };
  }, [onCerrar]);

  return (
    <div className="modal-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className={`modal-caja modal-${ancho}`} role="dialog" aria-modal="true" aria-labelledby={idTitulo} ref={caja} tabIndex={-1}>
        <header>
          <h2 id={idTitulo}>{titulo}</h2>
          <button type="button" className="btn-icono btn-cerrar" aria-label="Cerrar" onClick={onCerrar}><Icon nombre="cerrar" tamano={18} /></button>
        </header>
        <div className="modal-cuerpo">{children}</div>
        {pie && <footer>{pie}</footer>}
      </div>
    </div>
  );
}

export function Confirmar({ titulo, mensaje, textoConfirmar = 'Confirmar', peligro = false, ocupado = false, onConfirmar, onCancelar }) {
  return (
    <Modal
      titulo={titulo}
      onCerrar={onCancelar}
      ancho="sm"
      pie={(
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onCancelar}>Cancelar</button>
          <button type="button" className={`btn ${peligro ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirmar} disabled={ocupado}>{textoConfirmar}</button>
        </>
      )}
    >
      <p className="mb-0">{mensaje}</p>
    </Modal>
  );
}

/** Etiqueta + control + error. El control hijo debe usar el mismo `id`. */
export function Campo({ id, etiqueta, error, ayuda, obligatorio = false, children, className = '' }) {
  return (
    <div className={`campo ${error ? 'campo-error' : ''} ${className}`}>
      <label htmlFor={id} className="form-label">
        {etiqueta}{obligatorio && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      {children}
      {ayuda && !error && <div className="form-text">{ayuda}</div>}
      {error && <div className="invalid-feedback d-block" id={`${id}-error`} role="alert">{error}</div>}
    </div>
  );
}

export function EncabezadoPagina({ titulo, subtitulo, acciones }) {
  return (
    <div className="encabezado-pagina">
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <p>{subtitulo}</p>}
      </div>
      {acciones && <div className="acciones">{acciones}</div>}
    </div>
  );
}

export function Buscador({ valor, onCambiar, placeholder = 'Buscar…', etiqueta = 'Buscar' }) {
  return (
    <div className="buscador">
      <Icon nombre="buscar" tamano={18} />
      <input type="search" className="form-control" value={valor} onChange={(e) => onCambiar(e.target.value)} placeholder={placeholder} aria-label={etiqueta} />
    </div>
  );
}

/** Pestañas accesibles. `items` = [{id, etiqueta, contador?}]. */
export function Pestanas({ items, activa, onCambiar }) {
  return (
    <div className="pestanas" role="tablist">
      {items.map((p) => (
        <button key={p.id} type="button" role="tab" aria-selected={activa === p.id} className={activa === p.id ? 'activa' : ''} onClick={() => onCambiar(p.id)}>
          {p.etiqueta}{p.contador != null && <span className="contador">{p.contador}</span>}
        </button>
      ))}
    </div>
  );
}

/** Lista editable de textos (funciones, requisitos, beneficios). */
export function ListaEditable({ id, valores, onCambiar, placeholder, error }) {
  const cambiar = (i, v) => onCambiar(valores.map((x, j) => (j === i ? v : x)));
  return (
    <div className={`lista-editable ${error ? 'campo-error' : ''}`}>
      {valores.map((v, i) => (
        <div className="d-flex gap-2 mb-2" key={i}>
          <input id={i === 0 ? id : undefined} className="form-control" value={v} placeholder={placeholder} aria-label={`${placeholder} ${i + 1}`} onChange={(e) => cambiar(i, e.target.value)} />
          <button type="button" className="btn btn-outline-secondary" aria-label={`Quitar ${placeholder.toLowerCase()} ${i + 1}`} onClick={() => onCambiar(valores.filter((_, j) => j !== i))} disabled={valores.length === 1 && !v}>
            <Icon nombre="cerrar" tamano={16} />
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => onCambiar([...valores, ''])}>
        <Icon nombre="mas" tamano={16} /> Agregar
      </button>
    </div>
  );
}
