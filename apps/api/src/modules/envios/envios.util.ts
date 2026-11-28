import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { ProveedorEnvio } from './envios.types.js';

// Utilidades puras de envíos: armado de bultos, códigos por proveedor, estados y rótulo PDF de respaldo.

export interface ProductoEnvio {
  cantidad: number;
  pesoGr: number | null;
  altoCm: number | null;
  anchoCm: number | null;
  largoCm: number | null;
  nombre?: string;
}

export interface ItemZipnova {
  weight: number;
  height: number;
  width: number;
  length: number;
  description?: string;
}

/** Una opción para el cliente. `codigo` identifica proveedor, servicio y modalidad para volver a cotizar y despachar. */
export interface OpcionEnvio {
  codigo: string;
  transportista: string;
  servicio: string;
  precio: number;
  /** Fecha estimada de entrega (AAAA-MM-DD) o null. */
  llegada: string | null;
  proveedor?: ProveedorEnvio;
}

const MAX_UNIDADES = 100;
const entre = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

/**
 * Un ítem por unidad (Zipnova arma las cajas con type_packaging "dynamic"). Sin peso, va el peso por defecto
 * de la empresa; sin medidas, una caja chica de 10 cm. Si son muchas unidades, se agrupan en 100 para no
 * mandar pedidos gigantes (mismo peso total).
 */
export function itemsZipnova(productos: ProductoEnvio[], pesoDefectoGr: number): ItemZipnova[] {
  const unidades: ItemZipnova[] = [];
  for (const p of productos) {
    const item: ItemZipnova = {
      weight: entre(p.pesoGr ?? pesoDefectoGr, 10, 10_000_000),
      height: entre(p.altoCm ?? 10, 1, 5000),
      width: entre(p.anchoCm ?? 10, 1, 5000),
      length: entre(p.largoCm ?? 10, 1, 5000),
      ...(p.nombre ? { description: p.nombre.slice(0, 60) } : {}),
    };
    for (let i = 0; i < p.cantidad; i++) unidades.push(item);
  }
  if (unidades.length <= MAX_UNIDADES) return unidades;
  const pesoTotal = unidades.reduce((a, u) => a + u.weight, 0);
  const grupo = Math.ceil(unidades.length / MAX_UNIDADES);
  return unidades
    .filter((_, i) => i % grupo === 0)
    .map((u) => ({ ...u, weight: entre(pesoTotal / Math.ceil(unidades.length / grupo), 10, 10_000_000) }));
}

/** Consolida peso total y volumen/dimensiones para cotizadores por paquete único (Andreani y Correo Argentino). */
export function paqueteConsolidado(productos: ProductoEnvio[], pesoDefectoGr: number) {
  let pesoGr = 0;
  let volumenCm3 = 0;
  let maxAlto = 10;
  let maxAncho = 10;
  let largoAcum = 0;
  for (const p of productos) {
    const cant = Math.max(1, Math.round(p.cantidad));
    const unitPeso = entre(p.pesoGr ?? pesoDefectoGr, 10, 10_000_000);
    const alto = entre(p.altoCm ?? 10, 1, 500);
    const ancho = entre(p.anchoCm ?? 10, 1, 500);
    const largo = entre(p.largoCm ?? 10, 1, 500);
    pesoGr += unitPeso * cant;
    volumenCm3 += alto * ancho * largo * cant;
    maxAlto = Math.max(maxAlto, alto);
    maxAncho = Math.max(maxAncho, ancho);
    largoAcum = Math.min(200, largoAcum + largo * Math.min(cant, 10));
  }
  return {
    pesoGr: Math.max(100, pesoGr),
    volumenCm3: Math.max(1000, volumenCm3),
    altoCm: maxAlto,
    anchoCm: maxAncho,
    largoCm: Math.max(10, largoAcum),
  };
}

/** Calle, número y el resto ("Av. San Martín 1234 piso 2" → San Martín 1234, extras "piso 2"). Sin número: "S/N". */
export function partirDireccion(direccion: string): { street: string; street_number: string; street_extras?: string } {
  const d = direccion.trim().replace(/\s+/g, ' ');
  const m = /^(.+?)\s+N[°ºo]\.?\s*(\d{1,6}[A-Za-z]?)\b\s*[,-]?\s*(.*)$/i.exec(d) ?? /^(.*?\D)\s*(\d{1,6}[A-Za-z]?)\b\s*[,-]?\s*(.*)$/.exec(d);
  if (!m || !m[1].trim()) return { street: d.slice(0, 100), street_number: 'S/N' };
  const extras = m[3].trim();
  return { street: m[1].trim().replace(/[,]$/, '').slice(0, 100), street_number: m[2], ...(extras ? { street_extras: extras.slice(0, 100) } : {}) };
}

interface ResultadoCotizacion {
  selectable?: boolean;
  logistic_type?: string;
  carrier?: { id?: number; name?: string };
  service_type?: { code?: string; name?: string };
  amounts?: { price?: number; price_incl_tax?: number };
  delivery_time?: { estimated_delivery?: string | null };
}

export const codigoOpcion = (r: { carrierId: number; servicio: string; logistica: string }) => `${r.carrierId}:${r.servicio}:${r.logistica}`;
export const codigoAndreani = (contrato: string, modalidad: 'domicilio' | 'sucursal') => `and:${contrato}:${modalidad}`;
export const codigoCorreoArgentino = (modalidad: 'D' | 'S', producto: string) => `ca:${modalidad}:${producto}`;

export type CodigoEnvioLeido =
  | { proveedor: 'zipnova'; carrierId: number; servicio: string; logistica: string }
  | { proveedor: 'andreani'; contrato: string; modalidad: 'domicilio' | 'sucursal' }
  | { proveedor: 'correo_argentino'; modalidad: 'D' | 'S'; producto: string };

export function leerCodigo(codigo: string): { carrierId: number; servicio: string; logistica: string } | null {
  const limpio = codigo.startsWith('zn:') ? codigo.slice(3) : codigo;
  const m = /^(\d{1,9}):([a-z0-9_]{1,60}):([a-z0-9_]{1,60})$/.exec(limpio);
  return m ? { carrierId: Number(m[1]), servicio: m[2], logistica: m[3] } : null;
}

export function leerCodigoMulti(codigo: string): CodigoEnvioLeido | null {
  if (codigo.startsWith('and:')) {
    const m = /^and:([A-Za-z0-9_-]{1,40}):(domicilio|sucursal)$/.exec(codigo);
    return m ? { proveedor: 'andreani', contrato: m[1], modalidad: m[2] as 'domicilio' | 'sucursal' } : null;
  }
  if (codigo.startsWith('ca:')) {
    const m = /^ca:(D|S):([A-Za-z0-9_-]{1,30})$/.exec(codigo);
    return m ? { proveedor: 'correo_argentino', modalidad: m[1] as 'D' | 'S', producto: m[2] } : null;
  }
  const zn = leerCodigo(codigo);
  return zn ? { proveedor: 'zipnova', ...zn } : null;
}

export function proveedorDeEnvioId(envioId: string, transportista?: string | null): { proveedor: ProveedorEnvio; idExterno: string } {
  if (envioId.startsWith('and:')) return { proveedor: 'andreani', idExterno: envioId.slice(4) };
  if (envioId.startsWith('ca:')) return { proveedor: 'correo_argentino', idExterno: envioId.slice(3) };
  if (/andreani/i.test(transportista ?? '') && !/^\d+$/.test(envioId)) return { proveedor: 'andreani', idExterno: envioId };
  if (/correo argentino/i.test(transportista ?? '') && !/^\d+$/.test(envioId)) return { proveedor: 'correo_argentino', idExterno: envioId };
  return { proveedor: 'zipnova', idExterno: envioId };
}

/**
 * Las opciones elegibles de Zipnova, de la más barata a la más cara (domicilio).
 */
export function leerCotizacion(respuesta: unknown): OpcionEnvio[] {
  const resultados = (respuesta as { results?: Record<string, ResultadoCotizacion> | ResultadoCotizacion[] })?.results;
  const lista = Array.isArray(resultados) ? resultados : Object.values(resultados ?? {});
  return lista
    .filter((r) => r.selectable !== false && r.carrier?.id && r.service_type?.code && r.logistic_type)
    .filter((r) => !/pickup_point|sucursal/i.test(r.service_type!.code!))
    .map((r) => ({
      codigo: codigoOpcion({ carrierId: r.carrier!.id!, servicio: r.service_type!.code!, logistica: r.logistic_type! }),
      transportista: r.carrier!.name ?? 'Correo',
      servicio: r.service_type!.name ?? r.service_type!.code!,
      precio: Math.round(Number(r.amounts?.price_incl_tax ?? r.amounts?.price ?? 0)),
      llegada: r.delivery_time?.estimated_delivery ? r.delivery_time.estimated_delivery.slice(0, 10) : null,
    }))
    .filter((o) => o.precio > 0)
    .sort((a, b) => a.precio - b.precio);
}

const CON_TRANSPORTISTA = new Set([
  'shipped',
  'in_transit_to_crossdock',
  'admitted',
  'xd_pending',
  'crossdock',
  'in_transit_to_carrier',
  'received_by_carrier',
  'in_transit',
  'delivery_attempt',
  'out_for_delivery',
  'available_for_pickup',
  'not_delivered',
  // Andreani / Correo Argentino normalizados
  'en transito',
  'en tránsito',
  'en distribucion',
  'en distribución',
  'en reparto',
  'en sucursal',
  'pendiente de retiro',
  'en viaje',
  'ingresado',
  'admitido',
  'dispatched',
  'on_the_way',
]);
const ENTREGADO = new Set(['delivered', 'delivered_with_damage', 'entregado', 'entrega realizada']);

/** A qué estado del pedido lleva un estado del correo (null = no cambia nada). */
export function estadoPedidoDesde(estadoEnvio: string | null | undefined): 'con_transportista' | 'entregado' | null {
  if (!estadoEnvio) return null;
  const normal = estadoEnvio.trim().toLowerCase();
  if (ENTREGADO.has(normal) || /\bentregad[oa]\b|\bdelivered\b/.test(normal)) return 'entregado';
  if (CON_TRANSPORTISTA.has(normal) || /transit|reparto|sucursal|distribuc|viaje/.test(normal)) return 'con_transportista';
  return null;
}

/** Nombre en criollo del estado de Zipnova / Andreani / Correo Argentino, para la ficha del pedido. */
export const NOMBRE_ESTADO: Record<string, string> = {
  new: 'Creado',
  documentation_ready: 'Etiqueta lista',
  ready_to_ship: 'Listo para retirar',
  cancelled: 'Cancelado',
  expired: 'Vencido sin despachar',
  shipped: 'Despachado',
  in_transit_to_crossdock: 'Retirado',
  admitted: 'Entregado en sucursal',
  crossdock: 'En el centro de distribución',
  received_by_carrier: 'Recibido por el correo',
  in_transit: 'En camino',
  delivery_attempt: 'Intento de entrega',
  out_for_delivery: 'En reparto',
  available_for_pickup: 'Para retirar en sucursal',
  delivered: 'Entregado',
  delivered_with_damage: 'Entregado (con daños)',
  not_delivered: 'No entregado',
  rejected: 'Rechazado por el correo',
  returned_to_seller: 'Devuelto',
  lost: 'Perdido',
  lost_in_carrier: 'Perdido por el correo',
  PREIMPOSED: 'Pre-imposición generada',
};

/** Rótulo 100×150 mm PDF de respaldo cuando el correo no devuelve etiqueta binaria directa. */
export async function generarEtiquetaPdfFallback(datos: {
  transportista: string;
  numeroPedido: string;
  tracking: string;
  remitente: string;
  destinatario: string;
  direccion: string;
  localidad: string;
  provincia: string;
  codigoPostal: string;
}): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(datos.tracking, { width: 120, margin: 1 });
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: [283.46, 425.2], margin: 14 }); // 100 x 150 mm
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(14).font('Helvetica-Bold').text(datos.transportista.toUpperCase());
    doc.fontSize(9).font('Helvetica').text(`Pedido ${datos.numeroPedido}`, { align: 'left' });
    doc.moveDown(0.5);
    doc.rect(14, doc.y, 255, 1).fill('#111111');
    doc.moveDown(0.6);

    doc.fontSize(8).font('Helvetica-Bold').text('DESTINATARIO');
    doc.fontSize(10).font('Helvetica').text(datos.destinatario);
    doc.fontSize(9).text(datos.direccion);
    doc.text(`${datos.localidad}, ${datos.provincia}`);
    doc.fontSize(12).font('Helvetica-Bold').text(`CP ${datos.codigoPostal}`);

    doc.moveDown(0.8);
    doc.fontSize(8).font('Helvetica-Bold').text('SEGUIMIENTO');
    doc.fontSize(11).font('Helvetica-Bold').text(datos.tracking);
    doc.image(qrBuffer, 175, 210, { width: 90, height: 90 });

    doc.moveDown(3);
    doc.fontSize(7).font('Helvetica').text(`Remitente: ${datos.remitente}`, 14, 375);
    doc.end();
  });
}
