import { Module } from '@nestjs/common';
import { MpTiendaModule } from '../mercadopago-tienda/mp-tienda.module.js';
import { MercadoPagoAdapter } from './adapters/mercadopago.adapter.js';
import { StripeAdapter } from './adapters/stripe.adapter.js';
import { UalaAdapter } from './adapters/uala.adapter.js';
import { PasarelasCoordinadorService } from './pasarelas-coordinador.service.js';
import {
  PasarelasController,
  PasarelasWebhookController,
  WebhookDinamicoController,
} from './pasarelas.controller.js';

@Module({
  imports: [MpTiendaModule],
  controllers: [
    PasarelasController,
    PasarelasWebhookController,
    WebhookDinamicoController,
  ],
  providers: [
    MercadoPagoAdapter,
    UalaAdapter,
    StripeAdapter,
    PasarelasCoordinadorService,
  ],
  exports: [PasarelasCoordinadorService],
})
export class PasarelasModule {}
