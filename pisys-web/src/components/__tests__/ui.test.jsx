import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Avatar, Buscador, Campo, Confirmar, DataState, EncabezadoPagina, EstadoBadge, ListaEditable, Modal, Pagination, Pestanas, Spinner, Vacio } from '../ui.jsx';
import { ApiError } from '../../lib/api.js';

describe('indicadores', () => {
  it('Spinner, Vacio y Avatar', () => {
    render(<><Spinner texto="Un momento" /><Vacio titulo="Nada aquí" texto="Crea algo" accion={<button>Crear</button>} /><Avatar nombre="Ana Soto" /></>);
    expect(screen.getByRole('status')).toHaveTextContent('Un momento');
    expect(screen.getByText('Nada aquí')).toBeInTheDocument();
    expect(screen.getByText('Crear')).toBeInTheDocument();
    expect(screen.getByText('AS')).toBeInTheDocument();
  });
  it('EstadoBadge normaliza tildes y espacios en la clase', () => {
    render(<EstadoBadge estado="En Revisión" />);
    expect(screen.getByText('En Revisión')).toHaveClass('estado-en-revision');
  });
  it('EncabezadoPagina muestra título, subtítulo y acciones', () => {
    render(<EncabezadoPagina titulo="Ofertas" subtitulo="Lista" acciones={<button>Nueva</button>} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Ofertas' })).toBeInTheDocument();
    expect(screen.getByText('Lista')).toBeInTheDocument();
    expect(screen.getByText('Nueva')).toBeInTheDocument();
  });
});

describe('DataState', () => {
  it('muestra spinner mientras carga sin contenido', () => {
    render(<DataState cargando>{null}</DataState>);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
  it('muestra el error con reintento', () => {
    const reintentar = vi.fn();
    render(<DataState error={new ApiError(500, 'X', 'Falló el servidor')} onReintentar={reintentar} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Falló el servidor');
    fireEvent.click(screen.getByText('Reintentar'));
    expect(reintentar).toHaveBeenCalled();
  });
  it('muestra vacío o contenido', () => {
    const { rerender } = render(<DataState vacio={<p>Sin datos</p>}><p>Contenido</p></DataState>);
    expect(screen.getByText('Sin datos')).toBeInTheDocument();
    rerender(<DataState><p>Contenido</p></DataState>);
    expect(screen.getByText('Contenido')).toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('no se muestra con una sola página', () => {
    const { container } = render(<Pagination pagina={1} paginas={1} onCambiar={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('navega y deshabilita los extremos', () => {
    const cambiar = vi.fn();
    const { rerender } = render(<Pagination pagina={1} paginas={3} onCambiar={cambiar} />);
    expect(screen.getByText(/Anterior/)).toBeDisabled();
    fireEvent.click(screen.getByText(/Siguiente/));
    expect(cambiar).toHaveBeenCalledWith(2);
    rerender(<Pagination pagina={3} paginas={3} onCambiar={cambiar} />);
    expect(screen.getByText(/Siguiente/)).toBeDisabled();
    fireEvent.click(screen.getByText(/Anterior/));
    expect(cambiar).toHaveBeenCalledWith(2);
  });
});

describe('Modal y Confirmar', () => {
  it('se cierra con Escape, con la X y al hacer clic fuera', () => {
    const cerrar = vi.fn();
    const { container } = render(<Modal titulo="Título" onCerrar={cerrar}><input aria-label="campo" /></Modal>);
    expect(screen.getByRole('dialog', { name: 'Título' })).toBeInTheDocument();
    expect(screen.getByLabelText('campo')).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByLabelText('Cerrar'));
    fireEvent.mouseDown(container.querySelector('.modal-fondo'));
    expect(cerrar).toHaveBeenCalledTimes(3);
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(cerrar).toHaveBeenCalledTimes(3);
  });
  it('Confirmar llama a confirmar o cancelar', () => {
    const ok = vi.fn(); const no = vi.fn();
    render(<Confirmar titulo="Eliminar" mensaje="¿Seguro?" textoConfirmar="Sí, eliminar" peligro onConfirmar={ok} onCancelar={no} />);
    fireEvent.click(screen.getByText('Sí, eliminar'));
    fireEvent.click(screen.getByText('Cancelar'));
    expect(ok).toHaveBeenCalled();
    expect(no).toHaveBeenCalled();
    expect(screen.getByText('Sí, eliminar')).toHaveClass('btn-danger');
  });
});

describe('Campo, Buscador, Pestanas y ListaEditable', () => {
  it('Campo asocia etiqueta, ayuda y error', () => {
    const { rerender } = render(<Campo id="x" etiqueta="Nombre" obligatorio ayuda="Tu nombre"><input id="x" /></Campo>);
    expect(screen.getByLabelText(/Nombre/)).toBeInTheDocument();
    expect(screen.getByText('Tu nombre')).toBeInTheDocument();
    rerender(<Campo id="x" etiqueta="Nombre" error="Falta"><input id="x" /></Campo>);
    expect(screen.getByRole('alert')).toHaveTextContent('Falta');
    expect(screen.queryByText('Tu nombre')).not.toBeInTheDocument();
  });
  it('Buscador informa lo que se escribe', () => {
    const cambiar = vi.fn();
    render(<Buscador valor="" onCambiar={cambiar} etiqueta="Buscar ofertas" />);
    fireEvent.change(screen.getByLabelText('Buscar ofertas'), { target: { value: 'sal' } });
    expect(cambiar).toHaveBeenCalledWith('sal');
  });
  it('Pestanas marca la activa y cambia', () => {
    const cambiar = vi.fn();
    render(<Pestanas items={[{ id: 'a', etiqueta: 'Uno', contador: 2 }, { id: 'b', etiqueta: 'Dos' }]} activa="a" onCambiar={cambiar} />);
    expect(screen.getByRole('tab', { name: /Uno/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Dos' }));
    expect(cambiar).toHaveBeenCalledWith('b');
  });
  it('ListaEditable agrega, edita y quita', () => {
    const cambiar = vi.fn();
    render(<ListaEditable id="f" valores={['a', 'b']} onCambiar={cambiar} placeholder="Función" />);
    fireEvent.change(screen.getByLabelText('Función 1'), { target: { value: 'z' } });
    expect(cambiar).toHaveBeenLastCalledWith(['z', 'b']);
    fireEvent.click(screen.getByLabelText('Quitar función 2'));
    expect(cambiar).toHaveBeenLastCalledWith(['a']);
    fireEvent.click(screen.getByText(/Agregar/));
    expect(cambiar).toHaveBeenLastCalledWith(['a', 'b', '']);
  });
});
