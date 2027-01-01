import { z } from 'zod';

export type RecetaId =
  | 'turnos_recordatorio_email'
  | 'presupuesto_seguimiento_email'
  | 'abono_vencimiento_email'
  | 'stock_minimo_alerta_email'
  | 'cliente_inactivo_email';

export type TipoEventoAuto =
  | 'auto.turno_recordatorio'
  | 'auto.presupuesto_seguimiento'
  | 'auto.abono_vencimiento'
  | 'auto.stock_minimo'
  | 'auto.cliente_inactivo';

export interface RecetaDefinicion {
  id: RecetaId;
  tipoEvento: TipoEventoAuto;
  titulo: string;
  descripcion: string;
  disparador: string;
  categoria: 'agenda' | 'ventas' | 'abonos' | 'inventario' | 'clientes';
  configDefault: Record<string, unknown>;
}

export const RECETAS_AUTOMATIZACION: readonly RecetaDefinicion[] = [
  {
    id: 'turnos_recordatorio_email',
    tipoEvento: 'auto.turno_recordatorio',
    titulo: 'Recordatorio de turno por email',
    descripcion: 'Avisa automáticamente al cliente antes de su cita para reducir ausencias.',
    disparador: 'Turnos confirmados o reservados próximos (solo si el cliente tiene email)',
    categoria: 'agenda',
    configDefault: { horasAntes: 24, mensajeExtra: '' },
  },
  {
    id: 'presupuesto_seguimiento_email',
    tipoEvento: 'auto.presupuesto_seguimiento',
    titulo: 'Seguimiento de presupuestos pendientes',
    descripcion: 'Envía un recordatorio amable cuando un presupuesto sigue pendiente tras varios días.',
    disparador: 'Presupuestos pendientes sin respuesta antes de vencer',
    categoria: 'ventas',
    configDefault: { diasSinRespuesta: 3, mensajeExtra: '' },
  },
  {
    id: 'abono_vencimiento_email',
    tipoEvento: 'auto.abono_vencimiento',
    titulo: 'Aviso de vencimiento de abono',
    descripcion: 'Notifica al cliente unos días antes de que venza su período vigente.',
    disparador: 'Abonos activos próximos a vencer',
    categoria: 'abonos',
    configDefault: { diasAntes: 3, mensajeExtra: '' },
  },
  {
    id: 'stock_minimo_alerta_email',
    tipoEvento: 'auto.stock_minimo',
    titulo: 'Alerta diaria de stock bajo',
    descripcion: 'Envía un resumen diario con los productos que alcanzaron el umbral mínimo.',
    disparador: 'Una vez al día cuando haya productos en o debajo del umbral de inventario',
    categoria: 'inventario',
    configDefault: { emailDestino: '' },
  },
  {
    id: 'cliente_inactivo_email',
    tipoEvento: 'auto.cliente_inactivo',
    titulo: 'Reactivación de clientes inactivos',
    descripcion: 'Contacta una vez al mes a clientes que dejaron de comprar hace un tiempo.',
    disparador: 'Clientes con email sin compras recientes (máximo 1 envío por mes)',
    categoria: 'clientes',
    configDefault: { diasInactividad: 60, mensajeExtra: '' },
  },
] as const;

export const RECETA_IDS = RECETAS_AUTOMATIZACION.map((r) => r.id) as [RecetaId, ...RecetaId[]];

const mapaRecetas = new Map<RecetaId, RecetaDefinicion>(RECETAS_AUTOMATIZACION.map((r) => [r.id, r]));

export function obtenerRecetaDefinicion(id: string): RecetaDefinicion | null {
  return mapaRecetas.get(id as RecetaId) ?? null;
}

const schemaTurnos = z.object({
  horasAntes: z.coerce.number().int().min(1).max(72).default(24),
  mensajeExtra: z.string().trim().max(400).default(''),
});

const schemaPresupuesto = z.object({
  diasSinRespuesta: z.coerce.number().int().min(1).max(30).default(3),
  mensajeExtra: z.string().trim().max(400).default(''),
});

const schemaAbono = z.object({
  diasAntes: z.coerce.number().int().min(1).max(15).default(3),
  mensajeExtra: z.string().trim().max(400).default(''),
});

const schemaStock = z.object({
  emailDestino: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email de destino inválido')
    .default(''),
});

const schemaInactivo = z.object({
  diasInactividad: z.coerce.number().int().min(15).max(365).default(60),
  mensajeExtra: z.string().trim().max(400).default(''),
});

export function validarConfigReceta(receta: RecetaId, raw: unknown): Record<string, unknown> {
  const input = raw && typeof raw === 'object' ? raw : {};
  switch (receta) {
    case 'turnos_recordatorio_email':
      return schemaTurnos.parse(input);
    case 'presupuesto_seguimiento_email':
      return schemaPresupuesto.parse(input);
    case 'abono_vencimiento_email':
      return schemaAbono.parse(input);
    case 'stock_minimo_alerta_email':
      return schemaStock.parse(input);
    case 'cliente_inactivo_email':
      return schemaInactivo.parse(input);
  }
}

export function normalizarConfigReceta(receta: RecetaId, raw: unknown): Record<string, unknown> {
  try {
    return validarConfigReceta(receta, raw);
  } catch {
    return { ...mapaRecetas.get(receta)?.configDefault };
  }
}

/** Devuelve fecha/hora legible en horario de Argentina (`America/Argentina/Buenos_Aires`). */
export function formatoFechaHoraAR(fecha: Date): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(fecha);
}

/** Fecha YYYY-MM-DD en horario de Argentina. */
export function fechaIsoAR(fecha: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(fecha);
  const y = partes.find((p) => p.type === 'year')?.value ?? '2027';
  const m = partes.find((p) => p.type === 'month')?.value ?? '01';
  const d = partes.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function armarHtmlCorreoAuto(params: {
  empresaNombre: string;
  titulo: string;
  parrafos: string[];
  notaExtra?: string;
}): { html: string; texto: string } {
  const nota = params.notaExtra?.trim() ? params.notaExtra.trim() : null;
  const parrafosTexto = [...params.parrafos, ...(nota ? [nota] : []), `— ${params.empresaNombre}`];
  const parrafosHtml = params.parrafos
    .map((p) => `<p style="margin:0 0 12px;color:#334155;font-size:15px;line-height:1.5;">${escaparHtml(p)}</p>`)
    .join('');
  const notaHtml = nota
    ? `<p style="margin:14px 0 12px;padding:12px 14px;border-left:3px solid #0ea5e9;background:#f8fafc;color:#1e293b;font-size:14px;line-height:1.5;">${escaparHtml(nota)}</p>`
    : '';

  const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Inter,Arial,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#0284c7;">${escaparHtml(params.empresaNombre)}</p>
      <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a;">${escaparHtml(params.titulo)}</h1>
      ${parrafosHtml}
      ${notaHtml}
      <p style="margin:20px 0 0;font-size:12px;color:#94a3b8;">Mensaje automático enviado por ${escaparHtml(params.empresaNombre)} mediante Analítica 360.</p>
    </div>
  </body>
</html>`;

  return { html, texto: parrafosTexto.join('\n\n') };
}
