import { describe, expect, it, vi } from 'vitest';
import { IdempotenciaService } from './idempotencia.service.js';

describe('IdempotenciaService', () => {
  it('devuelve el mismo resultado sin re-ejecutar ante reintentos con igual clave y empresa', async () => {
    const svc = new IdempotenciaService();
    const fn = vi.fn().mockResolvedValue({ id: 'v-1', total: 1500 });

    const r1 = await svc.ejecutar('emp-1', 'ventas:crear', 'req-123', fn);
    const r2 = await svc.ejecutar('emp-1', 'ventas:crear', 'req-123', fn);

    expect(r1).toEqual({ id: 'v-1', total: 1500 });
    expect(r2).toEqual({ id: 'v-1', total: 1500 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('aisla claves idénticas entre distintas empresas y recursos', async () => {
    const svc = new IdempotenciaService();
    const fn1 = vi.fn().mockResolvedValue({ id: 'v-emp-1' });
    const fn2 = vi.fn().mockResolvedValue({ id: 'v-emp-2' });

    const r1 = await svc.ejecutar('emp-1', 'ventas:crear', 'req-1', fn1);
    const r2 = await svc.ejecutar('emp-2', 'ventas:crear', 'req-1', fn2);

    expect(r1).toEqual({ id: 'v-emp-1' });
    expect(r2).toEqual({ id: 'v-emp-2' });
    expect(fn1).toHaveBeenCalledTimes(1);
    expect(fn2).toHaveBeenCalledTimes(1);
  });

  it('coalesce llamadas concurrentes en vuelo y no cachea si la operación falla', async () => {
    const svc = new IdempotenciaService();
    let resolver!: (v: { ok: boolean }) => void;
    const enVuelo = vi.fn(
      () =>
        new Promise<{ ok: boolean }>((res) => {
          resolver = res;
        }),
    );

    const p1 = svc.ejecutar('emp-1', 'ventas:crear', 'conc-1', enVuelo);
    const p2 = svc.ejecutar('emp-1', 'ventas:crear', 'conc-1', enVuelo);
    expect(enVuelo).toHaveBeenCalledTimes(1);
    resolver({ ok: true });
    expect(await Promise.all([p1, p2])).toEqual([{ ok: true }, { ok: true }]);

    const falla = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ ok: true });
    await expect(svc.ejecutar('emp-1', 'ventas:crear', 'err-1', falla)).rejects.toThrow('timeout');
    expect(await svc.ejecutar('emp-1', 'ventas:crear', 'err-1', falla)).toEqual({ ok: true });
    expect(falla).toHaveBeenCalledTimes(2);
  });
});
