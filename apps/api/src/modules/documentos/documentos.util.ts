import { createHmac, timingSafeEqual } from 'node:crypto';

export type TipoDocumento = 'venta' | 'recibo' | 'presupuesto' | 'orden_compra' | 'remito' | 'orden_trabajo';
export const TIPOS_DOCUMENTO: TipoDocumento[] = ['venta', 'recibo', 'presupuesto', 'orden_compra', 'remito', 'orden_trabajo'];

export const TITULO: Record<TipoDocumento, string> = { venta: 'Comprobante de venta', recibo: 'Recibo', presupuesto: 'Presupuesto', orden_compra: 'Orden de compra', remito: 'Remito', orden_trabajo: 'Orden de trabajo' };
export const LEYENDA_NO_FACTURA = 'Documento no válido como factura.';

/** Días que dura el link que se manda por WhatsApp. */
export const DIAS_LINK = 60;

/** "R-000012", "P-000003". */
export const numeroDocumento = (prefijo: 'R' | 'P', n: number) => `${prefijo}-${String(n).padStart(6, '0')}`;

const NOMBRE_PAGO: Record<string, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  debito: 'Tarjeta de débito',
  credito: 'Tarjeta de crédito',
  qr: 'Mercado Pago QR',
  mp_qr: 'Mercado Pago QR',
  cuenta_corriente: 'Cuenta corriente',
};
export const nombrePago = (forma: string) => NOMBRE_PAGO[forma] ?? forma.charAt(0).toUpperCase() + forma.slice(1).replace(/_/g, ' ');

/** "comprobante-V-000654.pdf" */
export function nombreArchivo(tipo: TipoDocumento, numero: string): string {
  const base = { venta: 'comprobante', recibo: 'recibo', presupuesto: 'presupuesto', orden_compra: 'orden-de-compra', remito: 'remito', orden_trabajo: 'orden-de-trabajo' }[tipo];
  return `${base}-${numero.replace(/[^\w-]/g, '')}.pdf`;
}

// ---- Link público firmado (para mandar el PDF por WhatsApp sin sesión) ----

const firma = (secreto: string, datos: string) => createHmac('sha256', `documentos:${secreto}`).update(datos).digest('base64url');

/** `vence` en AAAA-MM-DD: después de esa fecha el link deja de andar. */
export function tokenDocumento(secreto: string, empresaId: string, tipo: TipoDocumento, id: string, vence: string): string {
  const datos = Buffer.from(JSON.stringify([empresaId, tipo, id, vence])).toString('base64url');
  return `${datos}.${firma(secreto, datos)}`;
}

export function leerTokenDocumento(secreto: string, token: string, hoy: string): { empresaId: string; tipo: TipoDocumento; id: string } | null {
  const [datos, f] = token.split('.');
  if (!datos || !f) return null;
  const esperada = Buffer.from(firma(secreto, datos));
  const recibida = Buffer.from(f);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  try {
    const [empresaId, tipo, id, vence] = JSON.parse(Buffer.from(datos, 'base64url').toString()) as [string, TipoDocumento, string, string];
    if (!TIPOS_DOCUMENTO.includes(tipo) || typeof empresaId !== 'string' || typeof id !== 'string' || typeof vence !== 'string') return null;
    if (vence < hoy) return null;
    return { empresaId, tipo, id };
  } catch {
    return null;
  }
}

/** wa.me necesita el número internacional: un celular argentino de 10 dígitos pasa a 549 + número (el 0 de larga distancia se saca). */
export function telefonoWhatsApp(telefono: string | null | undefined): string | null {
  let d = (telefono ?? '').replace(/\D/g, '');
  if (d.length < 8) return null;
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) return `549${d}`;
  if (d.length === 12 && d.startsWith('54') && !d.startsWith('549')) return `549${d.slice(2)}`;
  return d;
}

/** Mensaje de WhatsApp que acompaña el link. */
export function mensajeWhatsApp(d: { tipo: TipoDocumento; numero: string; cliente: string | null; negocio: string; total: string; url: string }): string {
  const saludo = `Hola${d.cliente ? ` ${d.cliente.split(' ')[0]}` : ''}!`;
  if (d.tipo === 'orden_trabajo') return `${saludo} Te mandamos el comprobante de la orden ${d.numero}. Lo podés ver y descargar acá: ${d.url}\n${d.negocio}`;
  if (d.tipo === 'remito') return `${saludo} Te mandamos el remito de tu pedido ${d.numero}. Lo podés ver y descargar acá: ${d.url}\n${d.negocio}`;
  const que = {
    venta: `el comprobante de tu compra ${d.numero}`,
    recibo: `el recibo ${d.numero} de tu pago`,
    presupuesto: `el presupuesto ${d.numero}`,
    orden_compra: `la orden de compra ${d.numero}`,
  }[d.tipo];
  return `${saludo} Te mandamos ${que} por ${d.total}. Lo podés ver y descargar acá: ${d.url}\n${d.negocio}`;
}

export interface ContextoUrlDocumento {
  originHeader?: string | string[];
  refererHeader?: string | string[];
  forwardedProto?: string | string[];
  forwardedHost?: string | string[];
  hostHeader?: string | string[];
  protocol?: string;
}

const primerValor = (v: string | string[] | undefined): string | null => {
  const crudo = Array.isArray(v) ? v[0] : v;
  const primero = crudo?.split(',')[0]?.trim();
  return primero || null;
};

/** Parsea una URL o cabecera HTTP devolviendo su origen `scheme://host[:port]` solo si es http/https. */
export function parsearOrigenHttp(valor: string | string[] | undefined): string | null {
  const texto = primerValor(valor);
  if (!texto) return null;
  try {
    const u = new URL(texto);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : null;
  } catch {
    return null;
  }
}

export function esOrigenLocal(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname === '::1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

/**
 * Determina el origen público de la app web para armar links compartibles (WhatsApp / QR).
 * Evita devolver `http://localhost:4001` en despliegues donde APP_URL_PUBLICA quedó con su default,
 * usando solo orígenes validados contra CORS_ORIGINS o variantes localhost en desarrollo.
 */
export function resolverOrigenWeb(opts: {
  appUrlPublica: string;
  corsOriginsRaw?: string;
  contexto?: ContextoUrlDocumento;
}): string {
  const configApp = parsearOrigenHttp(opts.appUrlPublica) ?? opts.appUrlPublica.replace(/\/$/, '');
  const corsOrigins = (opts.corsOriginsRaw ?? '')
    .split(',')
    .map((o) => parsearOrigenHttp(o))
    .filter((o): o is string => Boolean(o));

  const origenReq =
    parsearOrigenHttp(opts.contexto?.originHeader) ??
    parsearOrigenHttp(opts.contexto?.refererHeader);

  const reqValidado =
    origenReq && (corsOrigins.includes(origenReq) || (esOrigenLocal(configApp) && esOrigenLocal(origenReq)))
      ? origenReq
      : null;

  if (!esOrigenLocal(configApp)) {
    return reqValidado && !esOrigenLocal(reqValidado) ? reqValidado : configApp;
  }
  if (reqValidado) return reqValidado;
  if (corsOrigins.length > 0 && corsOrigins.every((c) => !esOrigenLocal(c))) {
    return corsOrigins[0];
  }
  return configApp;
}

/** Determina el origen público de la API para links directos al PDF (`/documentos/ver/:token`). */
export function resolverOrigenApi(opts: {
  apiUrlPublica?: string;
  port: number;
  contexto?: ContextoUrlDocumento;
}): string {
  if (opts.apiUrlPublica) return opts.apiUrlPublica.replace(/\/$/, '');
  const host = primerValor(opts.contexto?.forwardedHost) ?? primerValor(opts.contexto?.hostHeader);
  if (host) {
    const protoCrudo = primerValor(opts.contexto?.forwardedProto) ?? opts.contexto?.protocol ?? 'http';
    const proto = protoCrudo === 'https' ? 'https' : 'http';
    const origen = parsearOrigenHttp(`${proto}://${host}`);
    if (origen && !esOrigenLocal(origen)) return origen;
  }
  return `http://localhost:${opts.port}`;
}
