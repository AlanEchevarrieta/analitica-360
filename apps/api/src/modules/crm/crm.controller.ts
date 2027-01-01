import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import type { EmpresaContext, UsuarioContext } from '../../common/auth/request-context.types.js';
import { CurrentEmpresa } from '../../common/decorators/current-empresa.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequireModulo, RequirePermiso } from '../../common/decorators/permiso.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import {
  actualizarOportunidadSchema,
  actualizarTareaSchema,
  crearOportunidadSchema,
  crearTareaSchema,
  moverEtapaSchema,
  vincularDocumentoSchema,
  type ActualizarOportunidadInput,
  type ActualizarTareaInput,
  type CrearOportunidadInput,
  type CrearTareaInput,
  type MoverEtapaInput,
  type VincularDocumentoInput,
} from './crm.dto.js';
import { CrmService } from './crm.service.js';

@Controller('crm')
@RequireModulo('clientes')
export class CrmController {
  constructor(private readonly crm: CrmService) {}

  @Get('embudo')
  tablero(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Query('q') q?: string,
    @Query('responsableId') responsableId?: string,
    @Query('origen') origen?: string,
    @Query('cerradas') cerradas?: string,
  ) {
    return this.crm.tablero(empresa.id, {
      q,
      responsableId: responsableId || undefined,
      origen: origen || undefined,
      incluirCerradas: cerradas === '0' ? false : true,
    });
  }

  @Get('tareas')
  tareas(@CurrentEmpresa() empresa: EmpresaContext, @Query('todas') todas?: string) {
    return this.crm.listarTareas(empresa.id, todas !== '1');
  }

  @Get('oportunidades/:id')
  detalle(@CurrentEmpresa() empresa: EmpresaContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.crm.detalle(empresa.id, id);
  }

  @Post('oportunidades')
  @RequirePermiso('gestionar_clientes')
  crear(
    @CurrentEmpresa() empresa: EmpresaContext,
    @CurrentUser() usuario: UsuarioContext,
    @Body(new ZodValidationPipe(crearOportunidadSchema)) body: CrearOportunidadInput,
  ) {
    return this.crm.crear(empresa.id, usuario.id, body);
  }

  @Patch('oportunidades/:id')
  @RequirePermiso('gestionar_clientes')
  actualizar(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(actualizarOportunidadSchema)) body: ActualizarOportunidadInput,
  ) {
    return this.crm.actualizar(empresa.id, id, body);
  }

  @Post('oportunidades/:id/mover')
  @HttpCode(200)
  @RequirePermiso('gestionar_clientes')
  moverEtapa(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(moverEtapaSchema)) body: MoverEtapaInput,
  ) {
    return this.crm.moverEtapa(empresa.id, id, body);
  }

  @Delete('oportunidades/:id')
  @RequirePermiso('gestionar_clientes')
  eliminar(@CurrentEmpresa() empresa: EmpresaContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.crm.eliminar(empresa.id, id);
  }

  @Post('oportunidades/:id/tareas')
  @RequirePermiso('gestionar_clientes')
  crearTarea(
    @CurrentEmpresa() empresa: EmpresaContext,
    @CurrentUser() usuario: UsuarioContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(crearTareaSchema)) body: CrearTareaInput,
  ) {
    return this.crm.crearTarea(empresa.id, usuario.id, id, body);
  }

  @Patch('tareas/:tareaId')
  @RequirePermiso('gestionar_clientes')
  actualizarTarea(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('tareaId', new ParseUUIDPipe()) tareaId: string,
    @Body(new ZodValidationPipe(actualizarTareaSchema)) body: ActualizarTareaInput,
  ) {
    return this.crm.actualizarTarea(empresa.id, tareaId, body);
  }

  @Delete('tareas/:tareaId')
  @RequirePermiso('gestionar_clientes')
  eliminarTarea(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('tareaId', new ParseUUIDPipe()) tareaId: string,
  ) {
    return this.crm.eliminarTarea(empresa.id, tareaId);
  }

  @Post('oportunidades/:id/convertir-cliente')
  @HttpCode(200)
  @RequirePermiso('gestionar_clientes')
  convertirACliente(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.crm.convertirACliente(empresa.id, id);
  }

  @Post('oportunidades/:id/vincular')
  @HttpCode(200)
  @RequirePermiso('gestionar_clientes')
  vincularDocumento(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(vincularDocumentoSchema)) body: VincularDocumentoInput,
  ) {
    return this.crm.vincularDocumento(empresa.id, id, body);
  }
}
