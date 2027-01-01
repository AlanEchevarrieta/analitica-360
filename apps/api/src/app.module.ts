import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { UsuariosModule } from './modules/usuarios/usuarios.module.js';
import { ProductosModule } from './modules/productos/productos.module.js';
import { VariantesModule } from './modules/productos/variantes.module.js';
import { UbicacionesModule } from './modules/ubicaciones/ubicaciones.module.js';
import { InventarioModule } from './modules/inventario/inventario.module.js';
import { ProveedoresModule } from './modules/proveedores/proveedores.module.js';
import { ComprasModule } from './modules/compras/compras.module.js';
import { VentasModule } from './modules/ventas/ventas.module.js';
import { DocumentosModule } from './modules/documentos/documentos.module.js';
import { PresupuestosModule } from './modules/presupuestos/presupuestos.module.js';
import { ArchivoModule } from './modules/archivo/archivo.module.js';
import { OrdenesTrabajoModule } from './modules/ordenes-trabajo/ordenes-trabajo.module.js';
import { ProyectosModule } from './modules/proyectos/proyectos.module.js';
import { AgendaModule } from './modules/agenda/agenda.module.js';
import { AbonosModule } from './modules/abonos/abonos.module.js';
import { ComisionesModule } from './modules/comisiones/comisiones.module.js';
import { DevolucionesModule } from './modules/devoluciones/devoluciones.module.js';
import { PedidosModule } from './modules/pedidos/pedidos.module.js';
import { InformesModule } from './modules/informes/informes.module.js';
import { CacheLecturasModule } from './common/cache/cache-lecturas.module.js';
import { IdempotenciaModule } from './common/idempotencia/idempotencia.module.js';
import { CotizacionesModule } from './modules/cotizaciones/cotizaciones.module.js';
import { BajasModule } from './modules/bajas/bajas.module.js';
import { VencimientosModule } from './modules/vencimientos/vencimientos.module.js';
import { ObjetivosModule } from './modules/objetivos/objetivos.module.js';
import { MercadoPagoModule } from './modules/mercadopago/mercadopago.module.js';
import { ArcaModule } from './modules/arca/arca.module.js';
import { EnviosModule } from './modules/envios/envios.module.js';
import { MpTiendaModule } from './modules/mercadopago-tienda/mp-tienda.module.js';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { LimitePedidosGuard } from './common/limites/limite-pedidos.guard.js';
import { ArchivosModule } from './common/archivos/archivos.module.js';
import { CuentaCorrienteModule } from './modules/cuenta-corriente/cuenta-corriente.module.js';
import { ProduccionModule } from './modules/produccion/produccion.module.js';
import { RegistroModule } from './modules/registro/registro.module.js';
import { AlianzasModule } from './modules/alianzas/alianzas.module.js';
import { ListasPreciosModule } from './modules/listas-precios/listas-precios.module.js';
import { ClientesModule } from './modules/clientes/clientes.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { ContabilidadModule } from './modules/contabilidad/contabilidad.module.js';
import { ImportExportModule } from './modules/import-export/import-export.module.js';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module.js';
import { SoporteModule } from './modules/soporte/soporte.module.js';
import { PlanesModule } from './modules/planes/planes.module.js';
import { AdminSaasModule } from './modules/admin-saas/admin-saas.module.js';
import { UsoModule } from './modules/uso/uso.module.js';
import { AuditoriaModule } from './modules/auditoria/auditoria.module.js';
import { TiendaModule } from './modules/tienda/tienda.module.js';
import { ConfiguracionModule } from './modules/configuracion/configuracion.module.js';
import { CopilotIaModule } from './modules/copilot-ia/copilot-ia.module.js';
import { LakeModule } from './modules/lake/lake.module.js';
import { RadarPreciosModule } from './modules/radar-precios/radar-precios.module.js';
import { PasarelasModule } from './modules/pasarelas/pasarelas.module.js';
import { CajasModule } from './modules/cajas/cajas.module.js';
import { EventosModule } from './modules/eventos/eventos.module.js';
import { AutomatizacionesModule } from './modules/automatizaciones/automatizaciones.module.js';
import { CrmModule } from './modules/crm/crm.module.js';

@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    UsuariosModule,
    AuthModule,
    ProductosModule,
    VariantesModule,
    UbicacionesModule,
    InventarioModule,
    ProveedoresModule,
    ComprasModule,
    VentasModule,
    DocumentosModule,
    PresupuestosModule,
    ArchivoModule,
    OrdenesTrabajoModule,
    ProyectosModule,
    AgendaModule,
    AbonosModule,
    ComisionesModule,
    DevolucionesModule,
    PedidosModule,
    ClientesModule,
    ListasPreciosModule,
    RegistroModule,
    AlianzasModule,
    ProduccionModule,
    CuentaCorrienteModule,
    ArchivosModule,
    AnalyticsModule,
    ContabilidadModule,
    ImportExportModule,
    NotificacionesModule,
    SoporteModule,
    PlanesModule,
    AdminSaasModule,
    UsoModule,
    AuditoriaModule,
    TiendaModule,
    ConfiguracionModule,
    InformesModule,
    CacheLecturasModule,
    IdempotenciaModule,
    CotizacionesModule,
    BajasModule,
    VencimientosModule,
    ObjetivosModule,
    MercadoPagoModule,
    ArcaModule,
    EnviosModule,
    MpTiendaModule,
    LakeModule,
    CopilotIaModule,
    RadarPreciosModule,
    PasarelasModule,
    CajasModule,
    EventosModule,
    AutomatizacionesModule,
    CrmModule,
  ],
  controllers: [AppController],
  // Filtro global de Sentry (solo envía si SENTRY_DSN está configurado) + límite general de pedidos.
  providers: [
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    { provide: APP_GUARD, useClass: LimitePedidosGuard },
    AppService,
  ],
})
export class AppModule {}
