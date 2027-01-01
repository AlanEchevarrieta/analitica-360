import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { AutomatizacionesService } from './automatizaciones.service.js';

const CADA_MS = 30 * 60_000;

/**
 * Evaluador periódico de recetas de automatización por empresa (Etapa 2).
 * Encola eventos idempotentes en `eventos` para que `EventosTrabajador` los procese con reintentos.
 */
@Injectable()
export class AutomatizacionesProgramador implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('AutomatizacionesProgramador');
  private timers: NodeJS.Timeout[] = [];
  private corriendo = false;

  constructor(
    private readonly automatizaciones: AutomatizacionesService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get('EVENTOS_TRABAJADOR', { infer: true }) === '0' || process.env.VITEST) return;
    this.timers = [
      setTimeout(() => void this.vuelta(), 3 * 60_000),
      setInterval(() => void this.vuelta(), CADA_MS),
    ];
    for (const t of this.timers) t.unref();
  }

  onApplicationShutdown() {
    for (const t of this.timers) clearTimeout(t);
  }

  private async vuelta() {
    if (this.corriendo) return;
    this.corriendo = true;
    try {
      const n = await this.automatizaciones.evaluarTodasActivas();
      if (n > 0) this.logger.log(`Automatizaciones evaluadas: ${n} eventos encolados`);
    } catch (e) {
      this.logger.error(`Error evaluando automatizaciones: ${(e as Error).message}`);
    } finally {
      this.corriendo = false;
    }
  }
}
