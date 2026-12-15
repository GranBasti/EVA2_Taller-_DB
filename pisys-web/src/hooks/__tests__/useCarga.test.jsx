import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCarga, useRetraso } from '../useCarga.js';

afterEach(() => vi.useRealTimers());

describe('useCarga', () => {
  it('entrega los datos al resolver', async () => {
    const { result } = renderHook(() => useCarga(() => Promise.resolve({ n: 1 }), []));
    expect(result.current.cargando).toBe(true);
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.datos).toEqual({ n: 1 });
    expect(result.current.error).toBeNull();
  });
  it('entrega el error al fallar', async () => {
    const { result } = renderHook(() => useCarga(() => Promise.reject(new Error('mal')), []));
    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.error.message).toBe('mal');
    expect(result.current.datos).toBeNull();
  });
  it('recargar vuelve a ejecutar el cargador', async () => {
    const cargador = vi.fn().mockResolvedValue('x');
    const { result } = renderHook(() => useCarga(cargador, []));
    await waitFor(() => expect(result.current.cargando).toBe(false));
    act(() => result.current.recargar());
    await waitFor(() => expect(cargador).toHaveBeenCalledTimes(2));
  });
  it('ignora respuestas de una carga anterior', async () => {
    let resolverPrimera;
    const cargador = vi.fn()
      .mockImplementationOnce(() => new Promise((r) => { resolverPrimera = r; }))
      .mockResolvedValueOnce('segunda');
    const { result, rerender } = renderHook(({ d }) => useCarga(cargador, [d]), { initialProps: { d: 1 } });
    rerender({ d: 2 });
    await waitFor(() => expect(result.current.datos).toBe('segunda'));
    await act(async () => { resolverPrimera('primera'); });
    expect(result.current.datos).toBe('segunda');
  });
});

describe('useRetraso', () => {
  it('actualiza el valor tras el retraso', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useRetraso(v, 300), { initialProps: { v: 'a' } });
    rerender({ v: 'ab' });
    expect(result.current).toBe('a');
    act(() => { vi.advanceTimersByTime(300); });
    expect(result.current).toBe('ab');
  });
});
