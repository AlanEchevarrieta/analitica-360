/**
 * Reglas puras del Embudo CRM: etapas, probabilidades por defecto, métricas del tablero
 * (total abierto, valor ponderado y tasa de conversión) y helpers de formato.
 */

export type EtapaCrm =
  | 'nuevo'
  | 'contactado'
  | 'presupuestado'
  | 'negociacion'
  | 'ganado'
  | 'perdido';

export type OrigenCrm = 'whatsapp' | 'instagram' | 'web' | 'referido' | 'mostrador' | 'otro';
export type TipoTareaCrm = 'llamar' | 'whatsapp' | 'email' | 'reunion' | 'tarea';

export interface EtapaDefinicion {
  id: EtapaCrm;
  nombre: string;
  probabilidadDefault: number;
  esCerrada: boolean;
}

export const ETAPAS_CRM: readonly EtapaDefinicion[] = [
  { id: 'nuevo', nombre: 'Nuevo lead', probabilidadDefault: 15, esCerrada: false },
  { id: 'contactado', nombre: 'Contactado', probabilidadDefault: 30, esCerrada: false },
  { id: 'presupuestado', nombre: 'Presupuestado', probabilidadDefault: 55, esCerrada: false },
  { id: 'negociacion', nombre: 'Negociación', probabilidadDefault: 80, esCerrada: false },
  { id: 'ganado', nombre: 'Ganado', probabilidadDefault: 100, esCerrada: true },
  { id: 'perdido', nombre: 'Perdido', probabilidadDefault: 0, esCerrada: true },
] as const;

export const ETAPA_IDS = ETAPAS_CRM.map((e) => e.id) as [EtapaCrm, ...EtapaCrm[]];

const MAPA_ETAPAS = new Map<EtapaCrm, EtapaDefinicion>(ETAPAS_CRM.map((e) => [e.id, e]));

export function probabilidadPorDefecto(etapa: EtapaCrm): number {
  return MAPA_ETAPAS.get(etapa)?.probabilidadDefault ?? 15;
}

export function esEtapaCerrada(etapa: EtapaCrm): boolean {
  return MAPA_ETAPAS.get(etapa)?.esCerrada ?? false;
}

export interface MetricasEmbudo {
  abiertasCount: number;
  valorAbierto: number;
  valorPonderado: number;
  ganadasCount: number;
  valorGanado: number;
  perdidasCount: number;
  tasaConversionPct: number;
}

export function calcularMetricasEmbudo(
  lista: readonly { etapa: EtapaCrm; valorEstimado: number; probabilidad: number }[],
): MetricasEmbudo {
  let abiertasCount = 0;
  let valorAbierto = 0;
  let valorPonderado = 0;
  let ganadasCount = 0;
  let valorGanado = 0;
  let perdidasCount = 0;

  for (const op of lista) {
    if (op.etapa === 'ganado') {
      ganadasCount++;
      valorGanado += op.valorEstimado;
    } else if (op.etapa === 'perdido') {
      perdidasCount++;
    } else {
      abiertasCount++;
      valorAbierto += op.valorEstimado;
      valorPonderado += (op.valorEstimado * Math.max(0, Math.min(100, op.probabilidad))) / 100;
    }
  }

  const cerradas = ganadasCount + perdidasCount;
  const tasaConversionPct = cerradas > 0 ? Math.round((ganadasCount / cerradas) * 100) : 0;

  return {
    abiertasCount,
    valorAbierto: Math.round(valorAbierto * 100) / 100,
    valorPonderado: Math.round(valorPonderado * 100) / 100,
    ganadasCount,
    valorGanado: Math.round(valorGanado * 100) / 100,
    perdidasCount,
    tasaConversionPct,
  };
}

export function tareaEstaVencida(venceEn: string | null, completada: boolean, hoyIso: string): boolean {
  if (completada || !venceEn) return false;
  return venceEn < hoyIso;
}
