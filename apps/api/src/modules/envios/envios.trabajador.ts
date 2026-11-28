import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { EnviosService } from './envios.service.js';

const CADA_MS = 30 * 60_000;
const ARRANQUE_MS = 2 * 60_000;

/**
 * Sincronizador en segundo plano de estados de envío para transportistas sin webhook
 * push (Andreani y Correo Argentino) y respaldo de Zipnova.
 * Se desactiva con `ENVIOS_SINCRONIZADOR=0` o durante `VITEST`.
 */
@Injectable()
export class EnviosTrabajador implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('EnviosTrabajador');
  private timers: NodeJS.Timeout[] = [];
  private corriendo = false;

  constructor(
    private readonly envios: EnviosService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get('ENVIOS_SINCRONIZADOR', { infer: true }) === '0' || process.env.VITEST) return;
    this.timers = [
      setInterval(() => void this.vuelta(), CADA_MS),
      setTimeout(() => void this.vuelta(), ARRANQUE_MS),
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
      const { revisados, actualizados } = await this.envios.sincronizarPendientes();
      if (revisados > 0) {
        this.logger.log(`Tracking de envíos sincronizado: ${actualizados}/${revisados}`);
      }
    } catch (e) {
      this.logger.error(`Error sincronizando tracking de envíos: ${(e as Error).message}`);
    } finally {
      this.corriendo = false;
    }
  }
}
