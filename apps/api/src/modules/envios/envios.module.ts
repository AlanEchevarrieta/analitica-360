import { Module } from '@nestjs/common';
import { AndreaniCliente } from './andreani.cliente.js';
import { CorreoArgentinoCliente } from './correo-argentino.cliente.js';
import { AvisosZipnovaController, EnviosController, PedidoEnvioController } from './envios.controller.js';
import { EnviosService } from './envios.service.js';
import { EnviosTrabajador } from './envios.trabajador.js';
import { ZipnovaCliente } from './zipnova.cliente.js';

@Module({
  controllers: [EnviosController, PedidoEnvioController, AvisosZipnovaController],
  providers: [ZipnovaCliente, AndreaniCliente, CorreoArgentinoCliente, EnviosService, EnviosTrabajador],
  exports: [EnviosService],
})
export class EnviosModule {}
