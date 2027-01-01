export type EstadoCobro = 'pagado' | 'señado' | 'saldo_pendiente';

export interface VentaRecord {
  id: string;
  empresaId: string;
  numeroVenta: string | null;
  fecha: Date;
  formaPago: string;
  descuento: number;
  clienteId: string | null;
  clienteNombre: string | null;
  cuotas: number;
  coeficienteInteres: number;
  totalSinInteres: number | null;
  totalConInteres: number | null;
  /** Envío que pagó el cliente (pedidos de la tienda), ya incluido en los totales. */
  costoEnvio: number;
  notas: string | null;
  anulada: boolean;
  esSenia: boolean;
  montoSenia: number;
  saldoPendiente: number;
  estadoCobro: EstadoCobro;
  fechaCobroSaldo: Date | null;
  /** Concatenado ("Yerba × 2, Mate × 1"), para la lista - igual que VentaFila del legacy. */
  productos: string;
  /** totalConInteres || totalSinInteres || suma de items - descuento. */
  total: number;
  /** Nombre de quien la cargó (null si el usuario no tiene nombre). */
  cargadoPor: string | null;
  /** Ubicación de donde salió la mercadería (la del movimiento de stock de la venta). */
  ubicacion: string | null;
}

export interface VentaItemRecord {
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  /** Solo en la ficha: para armar devoluciones/cambios sobre esta venta. */
  productoId?: string;
  varianteId?: string | null;
  varianteEtiqueta?: string | null;
  /** Unidades ya devueltas en devoluciones no canceladas de esta venta. */
  devueltas?: number;
}

export interface VentaFicha extends VentaRecord {
  items: VentaItemRecord[];
  /** Nombre de la lista de precios con la que se vendió (null = precio normal). */
  listaPrecio: string | null;
}

export interface ItemVentaInput {
  productoId: string;
  varianteId?: string | null;
  loteId?: string | null;
  cantidad: number;
  precioUnitario: number;
}

export interface ConfirmarVentaInput {
  usuarioId: string;
  items: ItemVentaInput[];
  formaPago: string;
  descuento: number;
  clienteNombre: string | null;
  clienteId?: string | null;
  listaPrecioId?: string | null;
  cuotas: number;
  coeficienteInteres: number;
  ubicacionOrigen?: string | null;
  esSenia: boolean;
  montoSenia: number;
  notas?: string | null;
}

export type MotivoRechazoVenta =
  | 'sin_productos'
  | 'producto_invalido'
  | 'variante_invalida'
  | 'cliente_invalido'
  | 'cliente_requerido'
  | 'lista_invalida'
  | 'ubicacion_invalida'
  | 'senia_invalida'
  | 'descuento_invalido';

export type ResultadoConfirmarVenta = { ok: true; venta: VentaRecord } | { ok: false; motivo: MotivoRechazoVenta };

export type ResultadoAnularVenta = 'ok' | 'no_encontrada' | 'ya_anulada' | 'tiene_devoluciones' | 'tiene_cobros';

export type ResultadoCobrarSaldo =
  | { ok: true; venta: VentaRecord }
  | { ok: false; motivo: 'no_encontrada' | 'sin_saldo_pendiente' | 'monto_invalido' };

export interface ListaVentas {
  items: VentaRecord[];
  total: number;
}

export interface FiltrosVentas {
  pagina: number;
  pageSize: number;
  desde: string;
  hasta: string;
  forma: string;
  cliente: string;
  productoId: string;
  numeroVenta: string;
  mostrarAnuladas: boolean;
  soloDeuda?: boolean;
}

/** Lo que la pantalla de nueva venta necesita de configuracion_empresa. */
export interface ConfiguracionVenta {
  /** Medios habilitados, ya traducidos a los valores de formaPago de Venta. */
  mediosPago: string[];
  /** Planes de cuotas activos con su tasa de interés (%). */
  cuotas: { cuotas: number; tasa: number; etiqueta: string }[];
  ubicacionDefault: string | null;
  /** Configuración > Flujo de ventas: si el cliente se pide siempre, es opcional o no se muestra. */
  mostrarCliente: 'siempre' | 'opcional' | 'no_mostrar';
  /** Si un cliente escrito que no existe se crea al registrar la venta. */
  crearClienteDesdeVenta: boolean;
}

export const VENTAS_REPOSITORY = Symbol('VENTAS_REPOSITORY');

/**
 * Puerto de persistencia de Venta. Implementación real:
 * PrismaVentasRepository. confirmar() valida producto/variante/cliente/
 * ubicación contra la empresa (aislamiento multi-tenant) y crea, en una
 * sola transacción: la Venta, sus VentaItem, y un MovimientoInventario
 * (tipo 'venta', signo -1) por item. Los totales (totalSinInteres/
 * totalConInteres) se recalculan siempre server-side a partir de los
 * items - nunca se confía en un monto que mande el cliente.
 */
export interface VentasRepository {
  listar(empresaId: string, filtro: FiltrosVentas): Promise<ListaVentas>;
  ficha(empresaId: string, id: string): Promise<VentaFicha | null>;
  rango(empresaId: string): Promise<{ desde: string; hasta: string } | null>;
  confirmar(empresaId: string, input: ConfirmarVentaInput): Promise<ResultadoConfirmarVenta>;
  /** Revierte cada MovimientoInventario original (signo +1) y crea el registro de Anulacion. */
  anular(empresaId: string, usuarioId: string, id: string, motivo: string): Promise<ResultadoAnularVenta>;
  /** Quién atendió (comisiones). false = la venta o el profesional no son de la empresa. */
  asignarProfesional(empresaId: string, ventaId: string, profesionalId: string | null): Promise<boolean>;
  cobrarSaldo(
    empresaId: string,
    id: string,
    monto: number,
    formaPago: string,
    fecha: Date,
    usuarioId: string,
  ): Promise<ResultadoCobrarSaldo>;
  configuracion(empresaId: string): Promise<ConfiguracionVenta>;
}
