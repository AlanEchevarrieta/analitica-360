import { Body, Controller, Get, Headers, Optional, Param, Patch, Post, Query } from '@nestjs/common';
import type { EmpresaContext, UsuarioContext } from '../../common/auth/request-context.types.js';
import { CurrentEmpresa } from '../../common/decorators/current-empresa.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequireModulo, RequirePermiso } from '../../common/decorators/permiso.decorator.js';
import { IdempotenciaService } from '../../common/idempotencia/idempotencia.service.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { ListasPreciosService } from '../listas-precios/listas-precios.service.js';
import { ClientesService } from './clientes.service.js';
import {
  agregarInteraccionSchema,
  cumpleanosProximosQuerySchema,
  guardarClienteSchema,
  type AgregarInteraccionInput,
  type CumpleanosProximosQuery,
  type GuardarClienteInput,
} from './clientes.dto.js';
import { RequireFuncion } from '../../common/decorators/funcion.decorator.js';

@Controller('clientes')
@RequireModulo('clientes')
export class ClientesController {
  constructor(
    private readonly clientesService: ClientesService,
    private readonly listasPrecios: ListasPreciosService,
    @Optional() private readonly idempotencia?: IdempotenciaService,
  ) {}

  @Get()
  listar(@CurrentEmpresa() empresa: EmpresaContext) {
    return this.clientesService.listar(empresa.id);
  }

  @Get('segmentos')
  @RequireFuncion('difusiones')
  segmentos(@CurrentEmpresa() empresa: EmpresaContext) {
    return this.clientesService.segmentos(empresa.id);
  }

  @Get('cumpleanos-proximos')
  cumpleanosProximos(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Query(new ZodValidationPipe(cumpleanosProximosQuerySchema)) query: CumpleanosProximosQuery,
  ) {
    return this.clientesService.cumpleanosProximos(empresa.id, query.horizonteDias);
  }

  @Get(':id')
  ficha(@CurrentEmpresa() empresa: EmpresaContext, @Param('id') id: string) {
    return this.clientesService.ficha(empresa.id, id);
  }

  @Post()
  @RequirePermiso('gestionar_clientes')
  async crear(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Body(new ZodValidationPipe(guardarClienteSchema)) body: GuardarClienteInput,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const ejecutar = async () => {
      await this.listasPrecios.validar(empresa.id, body.listaPrecioId);
      return this.clientesService.crear(empresa.id, body);
    };
    return this.idempotencia ? this.idempotencia.ejecutar(empresa.id, 'clientes:crear', idempotencyKey, ejecutar) : ejecutar();
  }

  @Patch(':id')
  @RequirePermiso('gestionar_clientes')
  async actualizar(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(guardarClienteSchema)) body: GuardarClienteInput,
  ) {
    await this.listasPrecios.validar(empresa.id, body.listaPrecioId);
    return this.clientesService.actualizar(empresa.id, id, body);
  }

  @Post(':id/interacciones')
  @RequirePermiso('gestionar_clientes')
  agregarInteraccion(
    @CurrentEmpresa() empresa: EmpresaContext,
    @CurrentUser() usuario: UsuarioContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(agregarInteraccionSchema)) body: AgregarInteraccionInput,
  ) {
    return this.clientesService.agregarInteraccion(empresa.id, usuario.id, id, body);
  }
}
