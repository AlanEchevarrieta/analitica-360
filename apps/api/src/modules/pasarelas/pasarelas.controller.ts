import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { EmpresaContext } from '../../common/auth/request-context.types.js';
import { CurrentEmpresa } from '../../common/decorators/current-empresa.decorator.js';
import { RequireModulo } from '../../common/decorators/permiso.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import {
  configurarPasarelaSchema,
  crearCobroRapidoSchema,
  proveedorPasarelaSchema,
  type ConfigurarPasarelaDto,
  type CrearCobroRapidoDto,
} from './dto/configurar-pasarela.dto.js';
import { PasarelasCoordinadorService } from './pasarelas-coordinador.service.js';
import type {
  EstadoTransaccion,
  OrigenCobroTipo,
  ProveedorPasarela,
} from './pasarelas.types.js';

const ProveedorPipe = new ZodValidationPipe(proveedorPasarelaSchema);

@Controller('pasarelas')
@RequireModulo('ventas')
export class PasarelasController {
  constructor(private readonly coordinador: PasarelasCoordinadorService) {}

  @Get('config')
  obtenerConfiguracion(@CurrentEmpresa() empresa: EmpresaContext) {
    return this.coordinador.obtenerConfiguracion(empresa.id);
  }

  @Post('config')
  @Roles('dueno')
  guardarConfiguracion(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Body(new ZodValidationPipe(configurarPasarelaSchema)) dto: ConfigurarPasarelaDto,
  ) {
    return this.coordinador.guardarConfiguracion(empresa.id, dto);
  }

  @Delete('config/:proveedor')
  @Roles('dueno')
  desconectar(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('proveedor', ProveedorPipe) proveedor: ProveedorPasarela,
  ) {
    return this.coordinador.desconectar(empresa.id, proveedor);
  }

  @Post('cobros')
  crearCobro(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Body(new ZodValidationPipe(crearCobroRapidoSchema)) dto: CrearCobroRapidoDto,
  ) {
    return this.coordinador.crearCobro(empresa.id, dto);
  }

  @Post('transacciones/:id/verificar')
  verificarTransaccion(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.coordinador.verificarTransaccion(empresa.id, id);
  }

  @Get('transacciones')
  listarTransacciones(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Query('proveedor') proveedor?: ProveedorPasarela,
    @Query('estado') estado?: EstadoTransaccion,
    @Query('origenTipo') origenTipo?: OrigenCobroTipo,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.coordinador.listarTransacciones(empresa.id, {
      proveedor,
      estado,
      origenTipo,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }

  @Get('metricas')
  obtenerMetricas(@CurrentEmpresa() empresa: EmpresaContext) {
    return this.coordinador.obtenerMetricas(empresa.id);
  }
}

/** Controlador público para recepción de webhooks de Mercado Pago, Ualá Bis y Stripe. */
@Controller('pasarelas/webhook')
@Public()
export class PasarelasWebhookController {
  constructor(private readonly coordinador: PasarelasCoordinadorService) {}

  @Post(':proveedor')
  @HttpCode(200)
  async recibirWebhook(
    @Param('proveedor', ProveedorPipe) proveedor: ProveedorPasarela,
    @Body() payload: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Query() query: Record<string, string | string[] | undefined>,
    @Req() req?: { rawBody?: Buffer },
  ) {
    return this.coordinador.procesarWebhook({
      proveedor,
      payload: req?.rawBody ? req.rawBody.toString('utf8') : payload,
      headers,
      query,
    });
  }

  @Post(':negocio/:proveedor')
  @HttpCode(200)
  async recibirWebhookNegocio(
    @Param('negocio') negocio: string,
    @Param('proveedor', ProveedorPipe) proveedor: ProveedorPasarela,
    @Body() payload: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Query() query: Record<string, string | string[] | undefined>,
    @Req() req?: { rawBody?: Buffer },
  ) {
    return this.coordinador.procesarWebhook({
      negocio,
      proveedor,
      payload: req?.rawBody ? req.rawBody.toString('utf8') : payload,
      headers,
      query,
    });
  }
}

/** Controlador simplificado directo /webhook/:negocio y /webhook/:negocio/:proveedor */
@Controller('webhook')
@Public()
export class WebhookDinamicoController {
  constructor(private readonly coordinador: PasarelasCoordinadorService) {}

  @Post(':negocio/:proveedor')
  @HttpCode(200)
  async recibirWebhook(
    @Param('negocio') negocio: string,
    @Param('proveedor', ProveedorPipe) proveedor: ProveedorPasarela,
    @Body() payload: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Query() query: Record<string, string | string[] | undefined>,
    @Req() req?: { rawBody?: Buffer },
  ) {
    return this.coordinador.procesarWebhook({
      negocio,
      proveedor,
      payload: req?.rawBody ? req.rawBody.toString('utf8') : payload,
      headers,
      query,
    });
  }

  @Post(':negocio')
  @HttpCode(200)
  async recibirWebhookPorDefecto(
    @Param('negocio') negocio: string,
    @Body() payload: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Query() query: Record<string, string | string[] | undefined>,
    @Req() req?: { rawBody?: Buffer },
  ) {
    // Si viene stripe-signature asumimos stripe; si no, mercadopago
    const proveedor: ProveedorPasarela =
      headers['stripe-signature'] ? 'stripe' : 'mercadopago';

    return this.coordinador.procesarWebhook({
      negocio,
      proveedor,
      payload: req?.rawBody ? req.rawBody.toString('utf8') : payload,
      headers,
      query,
    });
  }
}
