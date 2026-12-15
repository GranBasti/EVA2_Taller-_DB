import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, alSesionExpirada, api, construirUrl, erroresPorCampo, fijarToken, guardarDocumento, mensajeDeError, obtenerToken } from '../api.js';
import { error, respuesta, simularApi } from '../../test/utils.jsx';

beforeEach(() => { fijarToken(null); alSesionExpirada(null); });
afterEach(() => { vi.restoreAllMocks(); });

describe('construirUrl', () => {
  it('omite parámetros vacíos y codifica el resto', () => {
    expect(construirUrl('/api/x', { a: 1, b: '', c: null, d: undefined, e: 'a b' })).toBe('/api/x?a=1&e=a+b');
    expect(construirUrl('/api/x')).toBe('/api/x');
  });
});

describe('cliente', () => {
  it('GET con token envía Authorization', async () => {
    const f = simularApi({ 'GET /api/x': { ok: true } });
    fijarToken('abc');
    expect(obtenerToken()).toBe('abc');
    await expect(api.get('/api/x', { q: 'z' })).resolves.toEqual({ ok: true });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('/api/x?q=z');
    expect(init.headers.Authorization).toBe('Bearer abc');
  });
  it('sin token no envía Authorization', async () => {
    const f = simularApi({ 'GET /api/x': {} });
    await api.get('/api/x');
    expect(f.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });
  it('POST, PUT y PATCH envían JSON; DELETE no', async () => {
    const f = simularApi({ 'POST /api/x': {}, 'PUT /api/x': {}, 'PATCH /api/x': {}, 'DELETE /api/x': respuesta(204) });
    await api.post('/api/x', { a: 1 });
    await api.post('/api/x');
    await api.put('/api/x', { b: 2 });
    await api.patch('/api/x', { c: 3 });
    expect(await api.del('/api/x')).toBeNull();
    const [post, postVacio, put, patch, del] = f.mock.calls.map((c) => c[1]);
    expect(JSON.parse(post.body)).toEqual({ a: 1 });
    expect(post.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(postVacio.body)).toEqual({});
    expect(JSON.parse(put.body)).toEqual({ b: 2 });
    expect(JSON.parse(patch.body)).toEqual({ c: 3 });
    expect(del.body).toBeUndefined();
  });
  it('subir envía FormData sin fijar Content-Type', async () => {
    const f = simularApi({ 'POST /api/subir': {} });
    const fd = new FormData();
    fd.append('a', '1');
    await api.subir('/api/subir', fd);
    expect(f.mock.calls[0][1].body).toBe(fd);
    expect(f.mock.calls[0][1].headers['Content-Type']).toBeUndefined();
  });
  it('traduce errores de la API a ApiError', async () => {
    simularApi({ 'POST /api/x': error(422, 'VALIDACION', 'Datos inválidos', [{ campo: 'email', mensaje: 'Correo inválido' }]) });
    const e = await api.post('/api/x', {}).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ status: 422, codigo: 'VALIDACION', message: 'Datos inválidos' });
    expect(erroresPorCampo(e)).toEqual({ email: 'Correo inválido' });
  });
  it('un error sin cuerpo JSON usa un mensaje genérico', async () => {
    simularApi({ 'GET /api/x': respuesta(500, undefined) });
    const e = await api.get('/api/x').catch((x) => x);
    expect(e).toMatchObject({ status: 500, codigo: 'ERROR' });
    expect(e.message).toMatch(/500/);
  });
  it('una caída de red se informa como SIN_CONEXION', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('fallo'));
    const e = await api.get('/api/x').catch((x) => x);
    expect(e).toMatchObject({ status: 0, codigo: 'SIN_CONEXION' });
  });
  it('un 401 con sesión abierta avisa a la sesión', async () => {
    simularApi({ 'GET /api/x': error(401, 'NO_AUTENTICADO', 'Token vencido') });
    const aviso = vi.fn();
    alSesionExpirada(aviso);
    fijarToken('abc');
    await expect(api.get('/api/x')).rejects.toBeInstanceOf(ApiError);
    expect(aviso).toHaveBeenCalledTimes(1);
  });
  it('un 401 sin sesión (login fallido) no cierra nada', async () => {
    simularApi({ 'POST /api/auth/login': error(401, 'CREDENCIALES', 'Credenciales inválidas') });
    const aviso = vi.fn();
    alSesionExpirada(aviso);
    await expect(api.post('/api/auth/login', {})).rejects.toBeInstanceOf(ApiError);
    expect(aviso).not.toHaveBeenCalled();
  });
});

describe('mensajeDeError', () => {
  it('da mensajes entendibles', () => {
    expect(mensajeDeError(new ApiError(403, 'X', 'Prohibido'))).toMatch(/permiso/);
    expect(mensajeDeError(new ApiError(429, 'X', 'Espera 5 minutos'))).toBe('Espera 5 minutos');
    expect(mensajeDeError(new ApiError(429, 'X', ''))).toMatch(/Demasiados/);
    expect(mensajeDeError(new ApiError(409, 'X', 'Conflicto'))).toBe('Conflicto');
    expect(mensajeDeError(new Error('boom'))).toMatch(/inesperado/);
  });
  it('erroresPorCampo ignora errores ajenos y conserva el primero por campo', () => {
    expect(erroresPorCampo(new Error('x'))).toEqual({});
    expect(erroresPorCampo(new ApiError(422, 'V', 'm', [{ campo: 'a', mensaje: '1' }, { campo: 'a', mensaje: '2' }, { mensaje: 'sin campo' }]))).toEqual({ a: '1' });
  });
});

describe('guardarDocumento', () => {
  it('descarga con el token y dispara el guardado', async () => {
    simularApi({ 'GET /api/documentos/7/descargar': respuesta(200, {}, { blob: new Blob(['pdf']) }) });
    fijarToken('abc');
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await guardarDocumento(7, 'cv.pdf');
    expect(clic).toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(globalThis.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer abc');
  });
  it('usa un nombre por defecto', async () => {
    simularApi({ 'GET /api/documentos/8/descargar': respuesta(200, {}) });
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
    let nombre;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { nombre = this.download; });
    await guardarDocumento(8);
    expect(nombre).toBe('documento-8');
  });
});
