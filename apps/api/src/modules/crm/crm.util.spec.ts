import { describe, expect, it } from 'vitest';
import { calcularMetricasEmbudo, esEtapaCerrada, probabilidadPorDefecto, tareaEstaVencida } from './crm.util.js';

describe('crm.util', () => {
  it('asigna probabilidades y estado cerrado correctos por etapa', () => {
    expect(probabilidadPorDefecto('nuevo')).toBe(15);
    expect(probabilidadPorDefecto('negociacion')).toBe(80);
    expect(probabilidadPorDefecto('ganado')).toBe(100);
    expect(probabilidadPorDefecto('perdido')).toBe(0);
    expect(esEtapaCerrada('negociacion')).toBe(false);
    expect(esEtapaCerrada('ganado')).toBe(true);
    expect(esEtapaCerrada('perdido')).toBe(true);
  });

  it('calcula métricas abiertas, ponderadas y tasa de conversión', () => {
    const m = calcularMetricasEmbudo([
      { etapa: 'nuevo', valorEstimado: 100_000, probabilidad: 20 },
      { etapa: 'negociacion', valorEstimado: 200_000, probabilidad: 75 },
      { etapa: 'ganado', valorEstimado: 300_000, probabilidad: 100 },
      { etapa: 'perdido', valorEstimado: 50_000, probabilidad: 0 },
      { etapa: 'ganado', valorEstimado: 150_000, probabilidad: 100 },
    ]);

    expect(m.abiertasCount).toBe(2);
    expect(m.valorAbierto).toBe(300_000);
    expect(m.valorPonderado).toBe(170_000); // 20.000 + 150.000
    expect(m.ganadasCount).toBe(2);
    expect(m.valorGanado).toBe(450_000);
    expect(m.perdidasCount).toBe(1);
    expect(m.tasaConversionPct).toBe(67);
  });

  it('detecta tareas vencidas solo si no están completadas', () => {
    expect(tareaEstaVencida('2026-12-31', false, '2027-01-01')).toBe(true);
    expect(tareaEstaVencida('2027-01-01', false, '2027-01-01')).toBe(false);
    expect(tareaEstaVencida('2026-12-31', true, '2027-01-01')).toBe(false);
    expect(tareaEstaVencida(null, false, '2027-01-01')).toBe(false);
  });
});
