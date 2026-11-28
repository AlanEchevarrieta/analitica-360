import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import type { EmpresaContext, UsuarioContext } from '../../common/auth/request-context.types.js';
import { CurrentEmpresa } from '../../common/decorators/current-empresa.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequireModulo, RequirePermiso } from '../../common/decorators/permiso.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import {
  EnviosService,
  type ConfigAndreaniInput,
  type ConfigCorreoArgentinoInput,
  type ConfigEnviosInput,
  type PreferenciasEnviosInput,
} from './envios.service.js';

const credencial = z.string().trim().max(200).nullable().default(null).transform((v) => v || null);
const textoReq = (max = 120) => z.string().trim().min(1).max(max);
const textoOpc = (max = 120) => z.string().trim().max(max).nullable().default(null).transform((v) => v || null);

const configSchema = z.object({
  cuentaId: z.number().int().positive(),
  origenId: z.number().int().positive().nullable().default(null),
  token: credencial,
  secreto: credencial,
  enTienda: z.boolean().default(true),
  gratisDesde: z.number().min(0).max(1_000_000_000).nullable().default(null),
  pesoDefectoGr: z.number().int().min(10).max(100_000).default(1000),
});

const andreaniSchema = z.object({
  usuario: textoReq(120),
  clave: credencial,
  cliente: textoReq(60),
  contratoDomicilio: textoReq(60),
  contratoSucursal: textoOpc(60),
  cpOrigen: textoReq(12),
  provinciaOrigen: textoReq(80),
  localidadOrigen: textoReq(100),
  calleOrigen: textoReq(120),
  numeroOrigen: textoReq(20),
  sucursalOrigen: textoOpc(40),
  sandbox: z.boolean().default(false),
  enTienda: z.boolean().optional(),
  gratisDesde: z.number().min(0).max(1_000_000_000).nullable().optional(),
  pesoDefectoGr: z.number().int().min(10).max(100_000).optional(),
});

const correoArgentinoSchema = z.object({
  usuario: textoReq(120),
  clave: credencial,
  customerId: textoReq(60),
  cpOrigen: textoReq(12),
  remitenteNombre: textoReq(120),
  remitenteEmail: z.string().trim().email().max(160),
  provinciaOrigen: textoReq(80),
  localidadOrigen: textoReq(100),
  calleOrigen: textoReq(120),
  alturaOrigen: textoReq(20),
  sandbox: z.boolean().default(false),
  enTienda: z.boolean().optional(),
  gratisDesde: z.number().min(0).max(1_000_000_000).nullable().optional(),
  pesoDefectoGr: z.number().int().min(10).max(100_000).optional(),
});

const preferenciasSchema = z.object({
  enTienda: z.boolean(),
  gratisDesde: z.number().min(0).max(1_000_000_000).nullable(),
  pesoDefectoGr: z.number().int().min(10).max(100_000),
});

const crearEnvioSchema = z
  .object({
    codigo: z.string().trim().max(120).optional(),
  })
  .optional();

/** Configuración → Envíos (Andreani, Correo Argentino y Zipnova). */
@Controller('envios')
@RequireModulo('pedidos')
export class EnviosController {
  constructor(private readonly envios: EnviosService) {}

  @Get()
  estado(@CurrentEmpresa() empresa: EmpresaContext) {
    return this.envios.estado(empresa.id);
  }

  @Put()
  guardar(@CurrentEmpresa() empresa: EmpresaContext, @CurrentUser() usuario: UsuarioContext, @Body(new ZodValidationPipe(configSchema)) body: ConfigEnviosInput) {
    return this.envios.guardar(empresa.id, usuario, body);
  }

  @Put('andreani')
  guardarAndreani(
    @CurrentEmpresa() empresa: EmpresaContext,
    @CurrentUser() usuario: UsuarioContext,
    @Body(new ZodValidationPipe(andreaniSchema)) body: ConfigAndreaniInput,
  ) {
    return this.envios.guardarAndreani(empresa.id, usuario, body);
  }

  @Put('correo-argentino')
  guardarCorreoArgentino(
    @CurrentEmpresa() empresa: EmpresaContext,
    @CurrentUser() usuario: UsuarioContext,
    @Body(new ZodValidationPipe(correoArgentinoSchema)) body: ConfigCorreoArgentinoInput,
  ) {
    return this.envios.guardarCorreoArgentino(empresa.id, usuario, body);
  }

  @Patch('preferencias')
  guardarPreferencias(
    @CurrentEmpresa() empresa: EmpresaContext,
    @CurrentUser() usuario: UsuarioContext,
    @Body(new ZodValidationPipe(preferenciasSchema)) body: PreferenciasEnviosInput,
  ) {
    return this.envios.guardarPreferencias(empresa.id, usuario, body);
  }

  @Delete('andreani')
  @HttpCode(204)
  async desconectarAndreani(@CurrentEmpresa() empresa: EmpresaContext, @CurrentUser() usuario: UsuarioContext) {
    await this.envios.desconectar(empresa.id, usuario, 'andreani');
  }

  @Delete('correo-argentino')
  @HttpCode(204)
  async desconectarCorreoArgentino(@CurrentEmpresa() empresa: EmpresaContext, @CurrentUser() usuario: UsuarioContext) {
    await this.envios.desconectar(empresa.id, usuario, 'correo_argentino');
  }

  @Delete('zipnova')
  @HttpCode(204)
  async desconectarZipnova(@CurrentEmpresa() empresa: EmpresaContext, @CurrentUser() usuario: UsuarioContext) {
    await this.envios.desconectar(empresa.id, usuario, 'zipnova');
  }

  @Delete()
  @HttpCode(204)
  async desconectar(@CurrentEmpresa() empresa: EmpresaContext, @CurrentUser() usuario: UsuarioContext) {
    await this.envios.desconectar(empresa.id, usuario);
  }
}

/** El envío de cada pedido: cotizar, crear, imprimir etiqueta y seguir el estado. */
@Controller('pedidos/:id/envio')
@RequireModulo('pedidos')
export class PedidoEnvioController {
  constructor(private readonly envios: EnviosService) {}

  @Get('cotizar')
  @RequirePermiso('hacer_picking')
  cotizar(@CurrentEmpresa() empresa: EmpresaContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.envios.cotizarPedido(empresa.id, id);
  }

  @Post()
  @RequirePermiso('hacer_picking')
  crear(
    @CurrentEmpresa() empresa: EmpresaContext,
    @CurrentUser() usuario: UsuarioContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(crearEnvioSchema)) body?: { codigo?: string },
  ) {
    return this.envios.crearEnvio(empresa.id, id, usuario.id, body?.codigo);
  }

  @Get('etiqueta')
  async etiqueta(@CurrentEmpresa() empresa: EmpresaContext, @Param('id', new ParseUUIDPipe()) id: string) {
    const { pdf, nombre } = await this.envios.etiqueta(empresa.id, id);
    return new StreamableFile(pdf, { type: 'application/pdf', disposition: `inline; filename="${nombre}"` });
  }

  @Post('actualizar')
  @HttpCode(200)
  actualizar(@CurrentEmpresa() empresa: EmpresaContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.envios.actualizar(empresa.id, id);
  }
}

/** Avisos de cambio de estado de Zipnova (sin sesión: los identifica la clave de la URL). */
@Controller('webhooks/zipnova')
@Public()
export class AvisosZipnovaController {
  constructor(private readonly envios: EnviosService) {}

  @Post(':clave')
  @HttpCode(200)
  async aviso(@Param('clave') clave: string, @Body() cuerpo: unknown) {
    if (!/^[\w-]{20,64}$/.test(clave) || !(await this.envios.aviso(clave, cuerpo))) throw new NotFoundException();
    return { ok: true };
  }
}
