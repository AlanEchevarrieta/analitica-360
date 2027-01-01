import { z } from 'zod';
import { ETAPA_IDS } from './crm.util.js';

const fechaIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (AAAA-MM-DD)');
const texto = (max: number) => z.string().trim().max(max).nullable().optional();

export const ORIGENES_CRM = ['whatsapp', 'instagram', 'web', 'referido', 'mostrador', 'otro'] as const;
export const TIPOS_TAREA_CRM = ['llamar', 'whatsapp', 'email', 'reunion', 'tarea'] as const;

export const crearOportunidadSchema = z.object({
  titulo: z.string().trim().min(1, 'Escribí un título para la oportunidad').max(180),
  clienteId: z.string().uuid().nullable().optional(),
  contactoNombre: texto(140),
  contactoTelefono: texto(40),
  contactoEmail: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email inválido')
    .nullable()
    .optional(),
  etapa: z.enum(ETAPA_IDS).optional(),
  valorEstimado: z.coerce.number().min(0).max(1_000_000_000).default(0),
  probabilidad: z.coerce.number().int().min(0).max(100).optional(),
  origen: z.enum(ORIGENES_CRM).nullable().optional(),
  responsableId: z.string().uuid().nullable().optional(),
  cierreEstimado: fechaIso.nullable().optional(),
  notas: texto(2000),
});

export const actualizarOportunidadSchema = crearOportunidadSchema.partial().extend({
  motivoPerdida: texto(240),
});

export const moverEtapaSchema = z.object({
  etapa: z.enum(ETAPA_IDS),
  motivoPerdida: texto(240),
});

export const crearTareaSchema = z.object({
  titulo: z.string().trim().min(1, 'Escribí la tarea').max(180),
  tipo: z.enum(TIPOS_TAREA_CRM).default('tarea'),
  venceEn: fechaIso.nullable().optional(),
  asignadoId: z.string().uuid().nullable().optional(),
});

export const actualizarTareaSchema = z.object({
  completada: z.boolean().optional(),
  titulo: z.string().trim().min(1).max(180).optional(),
  venceEn: fechaIso.nullable().optional(),
});

export const vincularDocumentoSchema = z.object({
  presupuestoId: z.string().uuid().optional(),
  ventaId: z.string().uuid().optional(),
});

export type CrearOportunidadInput = z.infer<typeof crearOportunidadSchema>;
export type ActualizarOportunidadInput = z.infer<typeof actualizarOportunidadSchema>;
export type MoverEtapaInput = z.infer<typeof moverEtapaSchema>;
export type CrearTareaInput = z.infer<typeof crearTareaSchema>;
export type ActualizarTareaInput = z.infer<typeof actualizarTareaSchema>;
export type VincularDocumentoInput = z.infer<typeof vincularDocumentoSchema>;
