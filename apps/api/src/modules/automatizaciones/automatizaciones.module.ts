import { Module } from '@nestjs/common';
import { AutomatizacionesController } from './automatizaciones.controller.js';
import { AutomatizacionesProgramador } from './automatizaciones.programador.js';
import { AutomatizacionesService } from './automatizaciones.service.js';

@Module({
  controllers: [AutomatizacionesController],
  providers: [AutomatizacionesService, AutomatizacionesProgramador],
  exports: [AutomatizacionesService],
})
export class AutomatizacionesModule {}
