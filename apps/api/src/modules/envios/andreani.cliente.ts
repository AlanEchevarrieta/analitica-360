import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import type { CredencialesAndreani } from './envios.types.js';
import { codigoAndreani, partirDireccion, type OpcionEnvio } from './envios.util.js';

export interface CotizarAndreaniInput {
  cpDestino: string;
  valorDeclarado: number;
  pesoGr: number;
  volumenCm3: number;
}

export interface CrearEnvioAndreaniInput {
  referencia: string;
  contrato: string;
  modalidad: 'domicilio' | 'sucursal';
  valorDeclarado: number;
  pesoGr: number;
  volumenCm3: number;
  remitenteNombre: string;
  remitenteEmail: string | null;
  remitenteTelefono: string | null;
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

export interface EnvioAndreani {
  numeroEnvio: string;
  estado: string | null;
  seguimiento: string;
  precio: number | null;
}

/**
 * Cliente para la API oficial de Andreani (v1 tarifas / v2 órdenes de envío y tracking).
 */
@Injectable()
export class AndreaniCliente {
  private readonly logger = new Logger('Andreani');

  constructor(private readonly config: ConfigService<Env, true>) {}

  private baseUrl(sandbox: boolean): string {
    return this.config.get(sandbox ? 'ANDREANI_SANDBOX_URL' : 'ANDREANI_URL', { infer: true });
  }

  private async login(cred: CredencialesAndreani): Promise<string> {
    const url = `${this.baseUrl(cred.sandbox)}/login`;
    const r = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Basic ${Buffer.from(`${cred.usuario}:${cred.clave}`).toString('base64')}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15_000),
    }).catch((e) => {
      this.logger.warn(`Andreani /login sin respuesta: ${String(e)}`);
      throw new ServiceUnavailableException('Andreani no respondió al autenticar. Probá en unos minutos.');
    });

    if (r.status === 401 || r.status === 403) {
      throw new BadRequestException('Andreani rechazó el usuario o la clave. Revisá tus credenciales en Configuración → Envíos.');
    }
    if (!r.ok) {
      const txt = (await r.text()).slice(0, 300);
      this.logger.warn(`Andreani /login ${r.status}: ${txt}`);
      throw new BadRequestException('No se pudo validar la cuenta de Andreani.');
    }

    const headerToken = r.headers.get('x-authorization-token') ?? r.headers.get('X-Authorization-Token');
    if (headerToken?.trim()) return headerToken.trim();
    const json = (await r.json().catch(() => null)) as { token?: string } | null;
    if (json?.token) return json.token;
    throw new BadRequestException('Andreani no devolvió un token de sesión válido.');
  }

  private async pedir<T>(cred: CredencialesAndreani, metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown, binario = false): Promise<{ data: T; contentType: string }> {
    const token = await this.login(cred);
    const r = await fetch(`${this.baseUrl(cred.sandbox)}${ruta}`, {
      method: metodo,
      headers: {
        'x-authorization-token': token,
        Accept: binario ? 'application/pdf, application/json' : 'application/json',
        ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(20_000),
    }).catch((e) => {
      this.logger.warn(`Andreani ${ruta} sin respuesta: ${String(e)}`);
      throw new ServiceUnavailableException('Andreani no respondió. Probá de nuevo en unos minutos.');
    });

    if (!r.ok) {
      const texto = (await r.text()).slice(0, 400);
      this.logger.warn(`Andreani ${r.status} en ${ruta}: ${texto}`);
      let msg = '';
      try {
        const j = JSON.parse(texto) as { detail?: string; message?: string; title?: string };
        msg = j.detail ?? j.message ?? j.title ?? '';
      } catch {
        /* sin cuerpo JSON */
      }
      throw new BadRequestException(`Andreani rechazó la solicitud${msg ? `: ${msg}` : ''}`);
    }

    const contentType = r.headers.get('content-type') ?? '';
    const data = (binario ? Buffer.from(await r.arrayBuffer()) : await r.json()) as T;
    return { data, contentType };
  }

  async verificar(cred: CredencialesAndreani): Promise<{ ok: true }> {
    await this.login(cred);
    // Consulta liviana de tarifa para verificar contrato/cliente cuando sea posible sin bloquear cuentas sin tarifa en sandbox.
    const qs = new URLSearchParams({
      cpDestino: cred.cpOrigen,
      contrato: cred.contratoDomicilio,
      cliente: cred.cliente,
      'bultos[0][valorDeclarado]': '1000',
      'bultos[0][kilos]': '1',
      'bultos[0][volumen]': '1000',
    });
    await this.pedir(cred, 'GET', `/v1/tarifas?${qs.toString()}`).catch((err) => {
      if (err instanceof BadRequestException && /contrato|cliente|404|400/i.test(err.message)) {
        throw err;
      }
    });
    return { ok: true };
  }

  async cotizar(cred: CredencialesAndreani, datos: CotizarAndreaniInput): Promise<OpcionEnvio[]> {
    const consultas: Array<{ contrato: string; modalidad: 'domicilio' | 'sucursal'; servicio: string }> = [
      { contrato: cred.contratoDomicilio, modalidad: 'domicilio', servicio: 'Estándar a domicilio' },
    ];
    if (cred.contratoSucursal) {
      consultas.push({ contrato: cred.contratoSucursal, modalidad: 'sucursal', servicio: 'Retiro en sucursal' });
    }

    const kilos = Math.max(0.1, Number((datos.pesoGr / 1000).toFixed(2)));
    const volumen = Math.max(100, Math.round(datos.volumenCm3));
    const valor = Math.max(100, Math.round(datos.valorDeclarado));

    const respuestas = await Promise.allSettled(
      consultas.map(async (q) => {
        const qs = new URLSearchParams({
          cpDestino: datos.cpDestino.trim(),
          contrato: q.contrato,
          cliente: cred.cliente,
          ...(cred.sucursalOrigen ? { sucursalOrigen: cred.sucursalOrigen } : {}),
          'bultos[0][valorDeclarado]': String(valor),
          'bultos[0][kilos]': String(kilos),
          'bultos[0][volumen]': String(volumen),
        });
        const { data } = await this.pedir<{
          tarifaConIva?: { total?: string | number };
          tarifaSinIva?: { total?: string | number };
          plazoEntrega?: number;
        }>(cred, 'GET', `/v1/tarifas?${qs.toString()}`);

        const total = Number(data?.tarifaConIva?.total ?? data?.tarifaSinIva?.total ?? 0);
        if (!Number.isFinite(total) || total <= 0) return null;

        let llegada: string | null = null;
        if (typeof data?.plazoEntrega === 'number' && data.plazoEntrega > 0) {
          const fecha = new Date(Date.now() + data.plazoEntrega * 86_400_000);
          llegada = fecha.toISOString().slice(0, 10);
        }

        const opcion: OpcionEnvio = {
          codigo: codigoAndreani(q.contrato, q.modalidad),
          transportista: 'Andreani',
          servicio: q.servicio,
          precio: Math.round(total),
          llegada,
        };
        return opcion;
      }),
    );

    return respuestas
      .flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []))
      .sort((a, b) => a.precio - b.precio);
  }

  async crear(cred: CredencialesAndreani, datos: CrearEnvioAndreaniInput): Promise<EnvioAndreani> {
    const dest = partirDireccion(datos.destinatario.direccion);
    const kilos = Math.max(0.1, Number((datos.pesoGr / 1000).toFixed(2)));
    const { data } = await this.pedir<Record<string, unknown>>(cred, 'POST', '/v2/ordenes-de-envio', {
      contrato: datos.contrato,
      origen: {
        postal: {
          codigoPostal: cred.cpOrigen,
          calle: cred.calleOrigen,
          numero: cred.numeroOrigen,
          localidad: cred.localidadOrigen,
          region: cred.provinciaOrigen,
          pais: 'Argentina',
        },
      },
      destino: {
        postal: {
          codigoPostal: datos.destinatario.codigoPostal,
          calle: dest.street,
          numero: dest.street_number,
          ...(dest.street_extras ? { pisoDepto: dest.street_extras } : {}),
          localidad: datos.destinatario.localidad,
          region: datos.destinatario.provincia,
          pais: 'Argentina',
        },
      },
      remitente: {
        nombreCompleto: datos.remitenteNombre || 'Remitente',
        ...(datos.remitenteEmail ? { email: datos.remitenteEmail } : {}),
        ...(datos.remitenteTelefono ? { telefonos: [{ tipo: 1, numero: datos.remitenteTelefono }] } : {}),
      },
      destinatario: [
        {
          nombreCompleto: datos.destinatario.nombre,
          ...(datos.destinatario.email ? { email: datos.destinatario.email } : {}),
          ...(datos.destinatario.telefono ? { telefonos: [{ tipo: 1, numero: datos.destinatario.telefono }] } : {}),
        },
      ],
      bultos: [
        {
          kilos,
          volumenCm: Math.max(100, Math.round(datos.volumenCm3)),
          valorDeclaradoSinImpuestos: Math.max(100, Math.round(datos.valorDeclarado)),
          valorDeclaradoConImpuestos: Math.max(100, Math.round(datos.valorDeclarado)),
          referencias: [{ meta: 'detalle', contenido: datos.referencia }],
        },
      ],
    });

    const bultos = Array.isArray(data?.bultos) ? (data.bultos as Array<Record<string, unknown>>) : [];
    const numeroEnvio = String(
      bultos[0]?.numeroDeEnvio ?? data?.numeroDeEnvio ?? data?.numeroAndreani ?? data?.agrupadorDeBultos ?? datos.referencia,
    );
    const precioRaw = Number(data?.importeTotal ?? bultos[0]?.total ?? 0);
    return {
      numeroEnvio,
      estado: typeof data?.estado === 'string' ? data.estado : 'Pendiente',
      seguimiento: numeroEnvio,
      precio: Number.isFinite(precioRaw) && precioRaw > 0 ? Math.round(precioRaw) : null,
    };
  }

  async envio(cred: CredencialesAndreani, numeroEnvio: string): Promise<{ estado: string | null; seguimiento: string | null }> {
    const { data } = await this.pedir<Record<string, unknown>>(cred, 'GET', `/v2/envios/${encodeURIComponent(numeroEnvio)}`);
    const estado = typeof data?.estado === 'string' ? data.estado : null;
    const tracking = typeof data?.numeroAndreani === 'string' ? data.numeroAndreani : numeroEnvio;
    return { estado, seguimiento: tracking };
  }

  async etiquetaPdf(cred: CredencialesAndreani, numeroEnvio: string): Promise<Buffer | null> {
    try {
      const { data, contentType } = await this.pedir<Buffer>(
        cred,
        'GET',
        `/v2/ordenes-de-envio/${encodeURIComponent(numeroEnvio)}/etiquetas`,
        undefined,
        true,
      );
      if (contentType.includes('pdf') || data.subarray(0, 4).toString() === '%PDF') {
        return data;
      }
      const txt = data.toString('utf8');
      const parsed = JSON.parse(txt) as { etiquetas?: Array<{ contenido?: string; url?: string }> };
      const primera = parsed?.etiquetas?.[0];
      if (primera?.contenido) {
        return Buffer.from(primera.contenido, 'base64');
      }
      return null;
    } catch {
      return null;
    }
  }
}
