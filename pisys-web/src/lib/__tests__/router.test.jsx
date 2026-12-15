import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Link, Navigate, Router, Routes, coincidir, useLocation, useNavigate, useParams, useQuery } from '../router.jsx';

describe('coincidir', () => {
  it('extrae parámetros y rechaza lo que no calza', () => {
    expect(coincidir('/postulaciones/:id', '/postulaciones/12')).toEqual({ id: '12' });
    expect(coincidir('/a/:x/b/:y', '/a/1/b/2')).toEqual({ x: '1', y: '2' });
    expect(coincidir('/a/:x', '/a')).toBeNull();
    expect(coincidir('/a/b', '/a/c')).toBeNull();
    expect(coincidir('/', '/')).toEqual({});
    expect(coincidir('/a/:x', '/a/%E0%A4%A')).toBeNull();
    expect(coincidir('/a/:x', '/a/hola%20mundo')).toEqual({ x: 'hola mundo' });
  });
});

function Pagina() {
  const { pathname, search } = useLocation();
  const navegar = useNavigate();
  const [q, cambiar] = useQuery();
  const { id } = useParams();
  return (
    <div>
      <p data-testid="ubicacion">{pathname}{search}</p>
      <p data-testid="id">{id ?? 'sin-id'}</p>
      <p data-testid="q">{q.get('q') ?? 'nada'}</p>
      <button onClick={() => cambiar({ q: 'salmón', pagina: 2 })}>filtrar</button>
      <button onClick={() => cambiar({ q: '' })}>limpiar</button>
      <button onClick={() => navegar('/otra')}>ir</button>
      <Link to="/enlace">enlace</Link>
      <Link to="/enlace" onClick={(e) => e.preventDefault()}>bloqueado</Link>
    </div>
  );
}

const montar = (ruta) => {
  window.history.pushState({}, '', ruta);
  return render(<Router><Routes routes={[{ path: '/item/:id', render: () => <Pagina /> }, { path: '/ir', render: () => <Navigate to="/destino" /> }, { path: '/destino', render: () => <Pagina /> }]} fallback={<p>fallback</p>} /></Router>);
};

describe('Router', () => {
  it('lee parámetros de ruta y de la URL', () => {
    montar('/item/5?q=hola');
    expect(screen.getByTestId('id')).toHaveTextContent('5');
    expect(screen.getByTestId('q')).toHaveTextContent('hola');
  });
  it('useQuery actualiza y limpia la URL', () => {
    montar('/item/5');
    fireEvent.click(screen.getByText('filtrar'));
    expect(window.location.search).toContain('pagina=2');
    expect(screen.getByTestId('q')).toHaveTextContent('salmón');
    fireEvent.click(screen.getByText('limpiar'));
    expect(screen.getByTestId('q')).toHaveTextContent('nada');
  });
  it('Link navega sin recargar y respeta clics con modificadores o prevenidos', () => {
    montar('/item/5');
    fireEvent.click(screen.getByText('bloqueado'));
    expect(window.location.pathname).toBe('/item/5');
    fireEvent.click(screen.getByText('enlace'));
    expect(screen.getByText('fallback')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/enlace');
  });
  it('Navigate redirige y useNavigate empuja historial', () => {
    montar('/ir');
    expect(window.location.pathname).toBe('/destino');
    fireEvent.click(screen.getByText('ir'));
    expect(window.location.pathname).toBe('/otra');
  });
  it('reacciona al botón atrás (popstate)', () => {
    montar('/item/5');
    act(() => { window.history.pushState({}, '', '/item/9'); window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(screen.getByTestId('id')).toHaveTextContent('9');
  });
});
