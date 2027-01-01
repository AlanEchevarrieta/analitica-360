import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  VENTAS_REPOSITORY,
  type ConfiguracionVenta,
  type FiltrosVentas,
  type ListaVentas,
  type MotivoRechazoVenta,
  type VentaFicha,
  type VentaRecord,
  type VentasRepository,
} from './ventas.repository.js';
import type {
  AnularVentaInput,
  CobrarSaldoVentaInput,
  ConfirmarVentaInput,
  ListarVentasQuery,
} from './ventas.dto.js';
import { LakeService } from '../lake/lake.service.js';

const MOTIVO_MENSAJE: Record<MotivoRechazoVenta, string> = {
  sin_productos: 'Agregá al menos un producto',
  producto_invalido: 'Hay un producto que no existe o no pertenece a esta empresa',
  variante_invalida: 'Hay una variante que no existe o no pertenece a ese producto',
  cliente_invalido: 'Ese cliente no existe o no pertenece a esta empresa',
  lista_invalida: 'Esa lista de precios no existe en tu empresa',
  cliente_requerido: 'Para vender a cuenta corriente elegí o cargá el cliente',
  ubicacion_invalida: 'Esa ubicación no existe o no pertenece a esta empresa',
  senia_invalida: 'La seña tiene que ser mayor a 0 y menor que el total',
  descuento_invalido: 'El descuento no puede ser mayor que el total de los productos',
};

@Injectable()
export class VentasService {
  constructor(
    @Inject(VENTAS_REPOSITORY) private readonly ventasRepository: VentasRepository,
    @Optional() private readonly lakeService?: LakeService,
  ) {}

  listar(empresaId: string, query: ListarVentasQuery): Promise<ListaVentas> {
    const filtro: FiltrosVentas = {
      pagina: query.pagina,
      pageSize: query.pageSize,
      desde: query.desde,
      hasta: query.hasta,
      forma: query.forma,
      cliente: query.cliente,
      productoId: query.productoId,
      numeroVenta: query.numeroVenta,
      mostrarAnuladas: query.mostrarAnuladas,
      soloDeuda: query.soloDeuda,
    };
    return this.ventasRepository.listar(empresaId, filtro);
  }

  async ficha(empresaId: string, id: string): Promise<VentaFicha> {
    const ficha = await this.ventasRepository.ficha(empresaId, id);
    if (!ficha) throw new NotFoundException('Venta no encontrada');
    return ficha;
  }

  rango(empresaId: string): Promise<{ desde: string; hasta: string } | null> {
    return this.ventasRepository.rango(empresaId);
  }

  async confirmar(empresaId: string, usuarioId: string, input: ConfirmarVentaInput): Promise<VentaRecord> {
    const resultado = await this.ventasRepository.confirmar(empresaId, {
      usuarioId,
      items: input.items,
      formaPago: input.formaPago,
      descuento: input.descuento,
      clienteNombre: input.clienteNombre ?? null,
      clienteId: input.clienteId ?? null,
      listaPrecioId: input.listaPrecioId ?? null,
      cuotas: input.cuotas,
      coeficienteInteres: input.coeficienteInteres,
      ubicacionOrigen: input.ubicacionOrigen ?? null,
      esSenia: input.esSenia,
      montoSenia: input.montoSenia,
    });
    if (!resultado.ok) throw new BadRequestException(MOTIVO_MENSAJE[resultado.motivo]);
    // Quién atendió: si no es de la empresa, se ignora (la venta ya está hecha).
    if (input.profesionalId) await this.ventasRepository.asignarProfesional(empresaId, resultado.venta.id, input.profesionalId);

    // Ingesta al Data Lakehouse asíncrono
    this.lakeService?.ingestarEvento({
      empresaId,
      tipoEvento: 'venta.registrada',
      entidadId: resultado.venta.id,
      payload: {
        totalSinInteres: Number(resultado.venta.totalSinInteres),
        totalConInteres: Number(resultado.venta.totalConInteres),
        formaPago: resultado.venta.formaPago,
        cuotas: input.cuotas,
        coeficienteInteres: input.coeficienteInteres,
        descuento: Number(resultado.venta.descuento ?? 0),
        clienteId: input.clienteId ?? null,
        itemsCount: input.items.length,
      },
    }).catch(() => {});

    return resultado.venta;
  }

  async asignarProfesional(empresaId: string, ventaId: string, profesionalId: string | null): Promise<void> {
    if (!(await this.ventasRepository.asignarProfesional(empresaId, ventaId, profesionalId))) throw new NotFoundException('No encontramos la venta o el profesional');
  }

  async anular(empresaId: string, usuarioId: string, id: string, input: AnularVentaInput): Promise<void> {
    const resultado = await this.ventasRepository.anular(empresaId, usuarioId, id, input.motivo);
    if (resultado === 'no_encontrada') throw new NotFoundException('Venta no encontrada');
    if (resultado === 'ya_anulada') throw new BadRequestException('Esa venta ya fue anulada');
    if (resultado === 'tiene_cobros') throw new BadRequestException('Esta venta tiene cobros registrados: anulá primero esos cobros (en la cuenta corriente del cliente).');
    if (resultado === 'tiene_devoluciones') {
      throw new BadRequestException('La venta tiene devoluciones o cambios: cancelalos antes de anularla');
    }

    // Ingesta de anulación en el Data Lakehouse
    this.lakeService?.ingestarEvento({
      empresaId,
      tipoEvento: 'venta.anulada',
      entidadId: id,
      payload: { motivo: input.motivo, usuarioId },
    }).catch(() => {});
  }

  async cobrarSaldo(empresaId: string, id: string, input: CobrarSaldoVentaInput, usuarioId: string): Promise<VentaRecord> {
    const resultado = await this.ventasRepository.cobrarSaldo(
      empresaId,
      id,
      input.monto,
      input.formaPago,
      new Date(input.fecha),
      usuarioId,
    );
    if (!resultado.ok) {
      if (resultado.motivo === 'no_encontrada') throw new NotFoundException('Venta no encontrada');
      if (resultado.motivo === 'sin_saldo_pendiente') {
        throw new BadRequestException('Esa venta no tiene saldo para cobrar');
      }
      throw new BadRequestException('El monto tiene que ser mayor a 0 y no superar el saldo pendiente');
    }
    return resultado.venta;
  }

  configuracion(empresaId: string): Promise<ConfiguracionVenta> {
    return this.ventasRepository.configuracion(empresaId);
  }
}
