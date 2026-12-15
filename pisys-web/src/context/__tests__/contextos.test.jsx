import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../AuthContext.jsx';
import { ToastProvider, useToast } from '../ToastContext.jsx';
import { error, simularApi, USUARIOS, reiniciar } from '../../test/utils.jsx';
import { api, obtenerToken } from '../../lib/api.js';

afterEach(() => { vi.useRealTimers(); reiniciar(); });

function Aviso() {
  const t = useToast();
  return <><button onClick={() => t.ok('Hecho')}>ok</button><button onClick={() => t.error('Mal')}>mal</button><button onClick={() => t.info('Ojo')}>info</button></>;
}

describe('ToastProvider', () => {
  it('muestra avisos, los cierra a mano y los retira solos', () => {
    vi.useFakeTimers();
    render(<ToastProvider duracion={1000}><Aviso /></ToastProvider>);
    fireEvent.click(screen.getByText('ok'));
    fireEvent.click(screen.getByText('mal'));
    fireEvent.click(screen.getByText('info'));
    expect(screen.getByText('Hecho')).toBeInTheDocument();
    expect(screen.getByText('Mal')).toBeInTheDocument();
    fireEvent.click(screen.getAllByLabelText('Cerrar aviso')[0]);
    expect(screen.queryByText('Hecho')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByText('Mal')).not.toBeInTheDocument();
  });
  it('mantiene como máximo cuatro avisos', () => {
    render(<ToastProvider duracion={0}><Aviso /></ToastProvider>);
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByText('ok'));
    expect(screen.getAllByText('Hecho')).toHaveLength(4);
  });
  it('sin proveedor, useToast no falla', () => {
    render(<Aviso />);
    fireEvent.click(screen.getByText('ok'));
  });
});

function Sesion() {
  const { usuario, listo, login, logout } = useAuth();
  return (
    <div>
      <p data-testid="estado">{!listo ? 'cargando' : usuario ? usuario.nombre : 'anónimo'}</p>
      <button onClick={() => login('a@b.cl', 'x').catch(() => {})}>entrar</button>
      <button onClick={logout}>salir</button>
      <button onClick={() => api.get('/api/privado').catch(() => {})}>privado</button>
    </div>
  );
}
const montar = () => render(<ToastProvider duracion={0}><AuthProvider><Sesion /></AuthProvider></ToastProvider>);

describe('AuthProvider', () => {
  it('sin token guardado queda anónimo', async () => {
    simularApi();
    montar();
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anónimo'));
  });
  it('valida el token guardado contra /auth/perfil', async () => {
    sessionStorage.setItem('pisys.token', 't1');
    simularApi({ 'GET /api/auth/perfil': USUARIOS.analista });
    montar();
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('Andrea'));
    expect(obtenerToken()).toBe('t1');
  });
  it('descarta un token inválido', async () => {
    sessionStorage.setItem('pisys.token', 'viejo');
    simularApi({ 'GET /api/auth/perfil': error(401, 'NO_AUTENTICADO', 'Vencido') });
    montar();
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anónimo'));
    expect(sessionStorage.getItem('pisys.token')).toBeNull();
  });
  it('login guarda el token y logout lo revoca y limpia', async () => {
    const f = simularApi({ 'POST /api/auth/login': { token: 'nuevo', usuario: USUARIOS.admin }, 'POST /api/auth/logout': {} });
    montar();
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anónimo'));
    fireEvent.click(screen.getByText('entrar'));
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('Ana'));
    expect(sessionStorage.getItem('pisys.token')).toBe('nuevo');
    fireEvent.click(screen.getByText('salir'));
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anónimo'));
    expect(sessionStorage.getItem('pisys.token')).toBeNull();
    expect(f.mock.calls.some(([u]) => u === '/api/auth/logout')).toBe(true);
  });
  it('logout cierra la sesión local aunque la API falle', async () => {
    simularApi({ 'POST /api/auth/login': { token: 'n', usuario: USUARIOS.admin }, 'POST /api/auth/logout': error(500, 'X', 'caído') });
    montar();
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anónimo'));
    fireEvent.click(screen.getByText('entrar'));
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('Ana'));
    fireEvent.click(screen.getByText('salir'));
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anónimo'));
  });
  it('un 401 durante la sesión la cierra y avisa', async () => {
    simularApi({ 'POST /api/auth/login': { token: 'n', usuario: USUARIOS.admin }, 'GET /api/privado': error(401, 'NO_AUTENTICADO', 'Token vencido') });
    montar();
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anónimo'));
    fireEvent.click(screen.getByText('entrar'));
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('Ana'));
    fireEvent.click(screen.getByText('privado'));
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anónimo'));
    expect(screen.getByText(/sesión expiró/)).toBeInTheDocument();
  });
});
