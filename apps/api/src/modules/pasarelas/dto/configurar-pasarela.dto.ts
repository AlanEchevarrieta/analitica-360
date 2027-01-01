import { z } from 'zod';

export const PROVEEDORES_PASARELA = ['mercadopago', 'uala', 'stripe'] as const;
export const TIPOS_ORIGEN_COBRO = [
  'pedido_tienda',
  'venta_pos',
  'cobro_cuenta_corriente',
  'reserva_turno',
  'abono',
  'link_rapido',
] as const;

export const proveedorPasarelaSchema = z.enum(PROVEEDORES_PASARELA);

export const configurarPasarelaSchema = z.object({
  proveedor: proveedorPasarelaSchema,
  credenciales: z
    .record(z.string().trim().min(1).max(60), z.string().trim().max(4000))
    .refine((obj) => Object.keys(obj).length > 0 && Object.keys(obj).length <= 12, 'Credenciales inválidas'),
  publicKey: z.string().trim().max(500).optional(),
  webhookSecret: z.string().trim().max(500).optional(),
  usoTienda: z.boolean().optional(),
  usoPos: z.boolean().optional(),
  usoCuentas: z.boolean().optional(),
  usoTurnos: z.boolean().optional(),
});

export type ConfigurarPasarelaDto = z.infer<typeof configurarPasarelaSchema>;

export const crearCobroRapidoSchema = z.object({
  monto: z.coerce.number().finite().positive('El monto debe ser mayor a cero').max(1_000_000_000),
  moneda: z.string().trim().regex(/^[A-Z]{3}$/, 'Moneda inválida').optional(),
  concepto: z.string().trim().min(1, 'Concepto obligatorio').max(200),
  proveedor: proveedorPasarelaSchema,
  clienteNombre: z.string().trim().max(140).optional(),
  clienteEmail: z.email('Email inválido').max(160).optional(),
  origenTipo: z.enum(TIPOS_ORIGEN_COBRO).optional(),
  origenId: z.string().trim().max(100).optional(),
  urlVuelta: z
    .string()
    .trim()
    .url('URL de retorno inválida')
    .refine((u) => /^https?:\/\//i.test(u), 'La URL de retorno debe usar http o https')
    .optional(),
});

export type CrearCobroRapidoDto = z.infer<typeof crearCobroRapidoSchema>;
