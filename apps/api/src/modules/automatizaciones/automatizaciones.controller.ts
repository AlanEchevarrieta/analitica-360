import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { EmpresaContext } from '../../common/auth/request-context.types.js';
import { CurrentEmpresa } from '../../common/decorators/current-empresa.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { actualizarAutomatizacionSchema, type ActualizarAutomatizacionInput } from './automatizaciones.dto.js';
import { AutomatizacionesService } from './automatizaciones.service.js';

/** Recetas de automatización por empresa (Etapa 2): configuración e historial. */
@Controller('automatizaciones')
export class AutomatizacionesController {
  constructor(private readonly automatizaciones: AutomatizacionesService) {}

  @Get()
  listar(@CurrentEmpresa() empresa: EmpresaContext) {
    return this.automatizaciones.listar(empresa.id);
  }

  @Get('historial')
  historial(@CurrentEmpresa() empresa: EmpresaContext) {
    return this.automatizaciones.historial(empresa.id);
  }

  @Patch(':receta')
  @Roles('dueno')
  actualizar(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('receta') receta: string,
    @Body(new ZodValidationPipe(actualizarAutomatizacionSchema)) body: ActualizarAutomatizacionInput,
  ) {
    return this.automatizaciones.actualizar(empresa.id, receta, body);
  }

  @Post(':receta/ejecutar')
  @HttpCode(200)
  @Roles('dueno')
  ejecutar(
    @CurrentEmpresa() empresa: EmpresaContext,
    @Param('receta') receta: string,
  ) {
    return this.automatizaciones.ejecutarManual(empresa.id, receta);
  }
}
