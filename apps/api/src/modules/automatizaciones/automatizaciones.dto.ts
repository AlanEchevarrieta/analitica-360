import { z } from 'zod';

export const actualizarAutomatizacionSchema = z.object({
  activa: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export type ActualizarAutomatizacionInput = z.infer<typeof actualizarAutomatizacionSchema>;
