import { Injectable } from '@nestjs/common';

const TTL_MS = 24 * 60 * 60_000;
const MAX_ENTRADAS = 5_000;
const MAX_CLAVE_LEN = 128;

interface EntradaCache {
  expiraEn: number;
  resultado: unknown;
}

/**
 * Evita duplicar mutaciones críticas (ventas, cobros, altas de clientes)
 * cuando el frontend reintenta por cortes de red o al sincronizar cola offline.
 * Combina coalescencia en vuelo y caché acotada con TTL de 24 h por empresa.
 */
@Injectable()
export class IdempotenciaService {
  private readonly completadas = new Map<string, EntradaCache>();
  private readonly enVuelo = new Map<string, Promise<unknown>>();

  async ejecutar<T>(
    empresaId: string,
    recurso: string,
    claveCruda: string | undefined,
    operacion: () => Promise<T>,
  ): Promise<T> {
    const clave = claveCruda?.trim();
    if (!clave || clave.length > MAX_CLAVE_LEN) {
      return operacion();
    }

    const id = `${empresaId}:${recurso}:${clave}`;
    const ahora = Date.now();
    const previa = this.completadas.get(id);
    if (previa && previa.expiraEn > ahora) {
      return previa.resultado as T;
    }
    if (previa) {
      this.completadas.delete(id);
    }

    const pendiente = this.enVuelo.get(id);
    if (pendiente) {
      return pendiente as Promise<T>;
    }

    const promesa = operacion()
      .then((resultado) => {
        this.guardar(id, resultado, Date.now() + TTL_MS);
        return resultado;
      })
      .finally(() => {
        this.enVuelo.delete(id);
      });

    this.enVuelo.set(id, promesa);
    return promesa;
  }

  private guardar(id: string, resultado: unknown, expiraEn: number): void {
    if (this.completadas.size >= MAX_ENTRADAS) {
      const primeraClave = this.completadas.keys().next().value;
      if (primeraClave) this.completadas.delete(primeraClave);
    }
    this.completadas.set(id, { expiraEn, resultado });
  }
}
