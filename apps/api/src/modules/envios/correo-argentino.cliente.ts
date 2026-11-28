import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import type { CredencialesCorreoArgentino } from './envios.types.js';
import { codigoCorreoArgentino, partirDireccion, type OpcionEnvio } from './envios.util.js';

export interface CotizarCorreoInput {
  cpDestino: string;
  pesoGr: number;
  altoCm: number;
  anchoCm: number;
  largoCm: number;
}

export interface CrearEnvioCorreoInput {
  referencia: string;
  modalidad: 'D' | 'S';
  producto: string;
  valorDeclarado: number;
  pesoGr: number;
  altoCm: number;
  anchoCm: number;
  largoCm: number;
  destinatario: {
    nombre: string;
    email?: string | null;
    telefono?: string | null;
    direccion: string;
    codigoPostal: string;
    localidad: string;
    provincia: string;
  };
}

export interface EnvioCorreoArgentino {
  tracking: string;
  estado: string | null;
  precio: number | null;
}

const CODIGO_PROVINCIA_CA: Record<string, string> = {
  salta: 'A',
  'buenos aires': 'B',
  caba: 'C',
  'ciudad autonoma de buenos aires': 'C',
  'capital federal': 'C',
  'san luis': 'D',
  'entre rios': 'E',
  'la rioja': 'F',
  'santiago del estero': 'G',
  chaco: 'H',
  'san juan': 'J',
  catamarca: 'K',
  'la pampa': 'L',
  mendoza: 'M',
  misiones: 'N',
  formosa: 'P',
  neuquen: 'Q',
  'rio negro': 'R',
  'santa fe': 'S',
  tucuman: 'T',
  chubut: 'U',
  'tierra del fuego': 'V',
  corrientes: 'W',
  cordoba: 'X',
  jujuy: 'Y',
  'santa cruz': 'Z',
};

function provinciaCode(nombre: string): string {
  const limpio = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (/^[a-z]$/i.test(limpio)) return limpio.toUpperCase();
  return CODIGO_PROVINCIA_CA[limpio] ?? 'B';
}

/**
 * Cliente para la API oficial MiCorreo de Correo Argentino (/token, /rates, /shipping/import, /shipping/tracking, /labels).
 */
@Injectable()
export class CorreoArgentinoCliente {
  private readonly logger = new Logger('CorreoArgentino');

  constructor(private readonly config: ConfigService<Env, true>) {}

  private baseUrl(sandbox: boolean): string {
    return this.config.get(sandbox ? 'CORREO_ARGENTINO_SANDBOX_URL' : 'CORREO_ARGENTINO_URL', { infer: true });
  }

  private async token(cred: CredencialesCorreoArgentino): Promise<string> {
    const r = await fetch(`${this.baseUrl(cred.sandbox)}/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${cred.usuario}:${cred.clave}`).toString('base64')}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15_000),
    }).catch((e) => {
      this.logger.warn(`Correo Argentino /token sin respuesta: ${String(e)}`);
      throw new ServiceUnavailableException('Correo Argentino no respondió al autenticar. Probá en unos minutos.');
    });

    if (r.status === 401 || r.status === 403) {
      throw new BadRequestException('Correo Argentino rechazó el usuario o la contraseña de MiCorreo.');
    }
    if (!r.ok) {
      const txt = (await r.text()).slice(0, 300);
      this.logger.warn(`Correo Argentino /token ${r.status}: ${txt}`);
      throw new BadRequestException('No se pudo validar la cuenta de Correo Argentino.');
    }

    const json = (await r.json().catch(() => null)) as { token?: string } | null;
    if (!json?.token) throw new BadRequestException('Correo Argentino no devolvió un token válido.');
    return json.token;
  }

  private async pedir<T>(cred: CredencialesCorreoArgentino, metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown): Promise<T> {
    const jwt = await this.token(cred);
    const r = await fetch(`${this.baseUrl(cred.sandbox)}${ruta}`, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: 'application/json',
        ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(20_000),
    }).catch((e) => {
      this.logger.warn(`Correo Argentino ${ruta} sin respuesta: ${String(e)}`);
      throw new ServiceUnavailableException('Correo Argentino no respondió. Probá de nuevo en unos minutos.');
    });

    if (!r.ok) {
      const txt = (await r.text()).slice(0, 400);
      this.logger.warn(`Correo Argentino ${r.status} en ${ruta}: ${txt}`);
      let msg = '';
      try {
        const j = JSON.parse(txt) as { message?: string; error?: string };
        msg = j.message ?? j.error ?? '';
      } catch {
        /* sin cuerpo JSON */
      }
      throw new BadRequestException(`Correo Argentino rechazó la solicitud${msg ? `: ${msg}` : ''}`);
    }
    return (await r.json()) as T;
  }

  async verificar(cred: CredencialesCorreoArgentino): Promise<{ ok: true }> {
    await this.token(cred);
    await this.pedir(cred, 'POST', '/rates', {
      customerId: cred.customerId,
      postalCodeOrigin: cred.cpOrigen,
      postalCodeDestination: cred.cpOrigen,
      deliveredType: 'D',
      dimensions: { weight: 1000, height: 10, width: 10, length: 10 },
    }).catch((err) => {
      if (err instanceof BadRequestException && /customer|cliente|acuerdo|auth/i.test(err.message)) {
        throw err;
      }
    });
    return { ok: true };
  }

  async cotizar(cred: CredencialesCorreoArgentino, datos: CotizarCorreoInput): Promise<OpcionEnvio[]> {
    const resp = await this.pedir<{
      rates?: Array<{
        deliveredType?: string;
        productType?: string;
        productName?: string;
        price?: number;
        deliveryTimeMax?: string;
      }>;
    }>(cred, 'POST', '/rates', {
      customerId: cred.customerId,
      postalCodeOrigin: cred.cpOrigen,
      postalCodeDestination: datos.cpDestino.trim(),
      deliveredType: 'D',
      dimensions: {
        weight: Math.min(25_000, Math.max(100, Math.round(datos.pesoGr))),
        height: Math.min(200, Math.max(1, Math.round(datos.altoCm))),
        width: Math.min(200, Math.max(1, Math.round(datos.anchoCm))),
        length: Math.min(200, Math.max(1, Math.round(datos.largoCm))),
      },
    });

    const rates = Array.isArray(resp?.rates) ? resp.rates : [];
    return rates
      .filter((r) => typeof r.price === 'number' && r.price > 0 && r.productType)
      .map((r) => {
        const tipo = r.deliveredType === 'S' ? 'S' : 'D';
        const dias = Number(r.deliveryTimeMax);
        const llegada = Number.isFinite(dias) && dias > 0 ? new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10) : null;
        return {
          codigo: codigoCorreoArgentino(tipo, r.productType!),
          transportista: 'Correo Argentino',
          servicio: r.productName ?? (tipo === 'S' ? 'Sucursal' : 'Clásico a domicilio'),
          precio: Math.round(Number(r.price)),
          llegada,
        };
      })
      .sort((a, b) => a.precio - b.precio);
  }

  async crear(cred: CredencialesCorreoArgentino, datos: CrearEnvioCorreoInput): Promise<EnvioCorreoArgentino> {
    const dest = partirDireccion(datos.destinatario.direccion);
    const resp = await this.pedir<Record<string, unknown>>(cred, 'POST', '/shipping/import', {
      customerId: cred.customerId,
      extOrderId: datos.referencia,
      orderNumber: datos.referencia,
      sender: {
        name: cred.remitenteNombre,
        email: cred.remitenteEmail,
        address: {
          streetName: cred.calleOrigen,
          streetNumber: cred.alturaOrigen,
          city: cred.localidadOrigen,
          provinceCode: provinciaCode(cred.provinciaOrigen),
          postalCode: cred.cpOrigen,
        },
      },
      recipient: {
        name: datos.destinatario.nombre,
        ...(datos.destinatario.email ? { email: datos.destinatario.email } : {}),
        ...(datos.destinatario.telefono ? { cellPhone: datos.destinatario.telefono } : {}),
      },
      shipping: {
        deliveryType: datos.modalidad,
        productType: datos.producto,
        address: {
          streetName: dest.street,
          streetNumber: dest.street_number,
          ...(dest.street_extras ? { apartment: dest.street_extras } : {}),
          city: datos.destinatario.localidad,
          provinceCode: provinciaCode(datos.destinatario.provincia),
          postalCode: datos.destinatario.codigoPostal,
        },
        weight: Math.min(25_000, Math.max(100, Math.round(datos.pesoGr))),
        declaredValue: Math.max(100, Math.round(datos.valorDeclarado)),
        height: Math.min(200, Math.max(1, Math.round(datos.altoCm))),
        length: Math.min(200, Math.max(1, Math.round(datos.largoCm))),
        width: Math.min(200, Math.max(1, Math.round(datos.anchoCm))),
      },
    });

    const tracking = String(resp?.trackingNumber ?? resp?.shippingId ?? resp?.id ?? datos.referencia);
    const precioRaw = Number(resp?.price ?? resp?.amount ?? 0);
    return {
      tracking,
      estado: typeof resp?.status === 'string' ? resp.status : 'PREIMPOSED',
      precio: Number.isFinite(precioRaw) && precioRaw > 0 ? Math.round(precioRaw) : null,
    };
  }

  async envio(cred: CredencialesCorreoArgentino, tracking: string): Promise<{ estado: string | null; seguimiento: string | null }> {
    const resp = await this.pedir<Record<string, unknown>>(
      cred,
      'GET',
      `/shipping/tracking?shippingId=${encodeURIComponent(tracking)}`,
    );
    const events = Array.isArray(resp?.events) ? (resp.events as Array<{ status?: string }>) : [];
    const ultimoEstado = events[events.length - 1]?.status ?? (typeof resp?.status === 'string' ? resp.status : null);
    return { estado: ultimoEstado, seguimiento: tracking };
  }

  async etiquetaPdf(cred: CredencialesCorreoArgentino, tracking: string): Promise<Buffer | null> {
    try {
      const resp = await this.pedir<Array<{ fileBase64?: string }> | { fileBase64?: string; labels?: Array<{ fileBase64?: string }> }>(
        cred,
        'POST',
        '/labels',
        { shippingIds: [tracking] },
      );
      const b64 = Array.isArray(resp)
        ? resp[0]?.fileBase64
        : resp?.fileBase64 ?? resp?.labels?.[0]?.fileBase64;
      if (typeof b64 === 'string' && b64.length > 20) {
        return Buffer.from(b64, 'base64');
      }
      return null;
    } catch {
      return null;
    }
  }
}
