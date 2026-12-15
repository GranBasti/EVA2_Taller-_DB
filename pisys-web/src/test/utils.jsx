// Ayudas para las pruebas: API simulada (sin red) y montaje de la app en una ruta.
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import App from '../App.jsx';
import { fijarToken } from '../lib/api.js';

/** Respuesta mínima compatible con lo que usa lib/api.js. */
export function respuesta(status, cuerpo, extra = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => { if (cuerpo === undefined) throw new Error('sin cuerpo'); return cuerpo; },
    blob: async () => extra.blob ?? new Blob(['x']),
    headers: new Headers(extra.cabeceras || {}),
  };
}

export const error = (status, codigo, mensaje, detalles = []) => respuesta(status, { error: { codigo, mensaje, detalles } });

/**
 * Reemplaza fetch. `rutas` = { 'GET /api/x': cuerpo | (url, init) => cuerpo | Response }.
 * Lo no declarado responde 404. Devuelve el mock para revisar las llamadas.
 */
export function simularApi(rutas = {}) {
  const mock = vi.fn(async (url, init = {}) => {
    const ruta = String(url).split('?')[0];
    const clave = `${init.method || 'GET'} ${ruta}`;
    if (!(clave in rutas)) return error(404, 'NO_ENCONTRADO', `Sin ruta simulada: ${clave}`);
    const v = rutas[clave];
    const r = typeof v === 'function' ? await v(String(url), init) : v;
    if (r && typeof r.ok === 'boolean') return r;
    return respuesta(200, r);
  });
  globalThis.fetch = mock;
  return mock;
}

export const llamadas = (mock, metodo, ruta) => mock.mock.calls.filter(([u, i]) => (i?.method || 'GET') === metodo && String(u).split('?')[0] === ruta);

export const USUARIOS = {
  admin: { id: 1, nombre: 'Ana', apellido: 'Admin', email: 'admin@pisys.test', rol: 'ADMIN' },
  analista: { id: 3, nombre: 'Andrea', apellido: 'Analista', email: 'analista@pisys.test', rol: 'ANALISTA' },
  evaluador: { id: 2, nombre: 'Esteban', apellido: 'Evaluador', email: 'lider@pisys.test', rol: 'EVALUADOR' },
};

/** Monta la app completa en `ruta`. Con `usuario` simula una sesión ya iniciada. */
export function montar(ruta = '/', { usuario } = {}) {
  window.history.pushState({}, '', ruta);
  if (usuario) sessionStorage.setItem('pisys.token', 'token-de-prueba');
  return render(<App />);
}

export function reiniciar() {
  fijarToken(null);
  window.history.pushState({}, '', '/');
}
