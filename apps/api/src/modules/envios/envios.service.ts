import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { UsuarioContext } from '../../common/auth/request-context.types.js';
import { cifrar, descifrar } from '../../common/cifrado.js';
import type { Env } from '../../config/env.validation.js';
import { PrismaService } from '../../database/prisma.service.js';
import { fechaHoyAR } from '../analytics/analytics.util.js';
import { AndreaniCliente } from './andreani.cliente.js';
import { CorreoArgentinoCliente } from './correo-argentino.cliente.js';
import {
  leerBoveda,
  proveedoresActivos,
  type BovedaEnvios,
  type CredencialesAndreani,
  type CredencialesCorreoArgentino,
  type CredencialesZipnova,
  type ProveedorEnvio,
} from './envios.types.js';
import {
  estadoPedidoDesde,
  generarEtiquetaPdfFallback,
  itemsZipnova,
  leerCodigoMulti,
  leerCotizacion,
  NOMBRE_ESTADO,
  paqueteConsolidado,
  partirDireccion,
  proveedorDeEnvioId,
  type OpcionEnvio,
  type ProductoEnvio,
} from './envios.util.js';
import { ZipnovaCliente, type Credenciales, type Destino } from './zipnova.cliente.js';

export interface ConfigEnviosInput {
  cuentaId: number;
  origenId: number | null;
  /** Vacíos = se mantienen las credenciales guardadas. */
  token: string | null;
  secreto: string | null;
  enTienda: boolean;
  gratisDesde: number | null;
  pesoDefectoGr: number;
}

export interface ConfigAndreaniInput {
  usuario: string;
  clave: string | null;
  cliente: string;
  contratoDomicilio: string;
  contratoSucursal: string | null;
  cpOrigen: string;
  provinciaOrigen: string;
  localidadOrigen: string;
  calleOrigen: string;
  numeroOrigen: string;
  sucursalOrigen: string | null;
  sandbox: boolean;
  enTienda?: boolean;
  gratisDesde?: number | null;
  pesoDefectoGr?: number;
}

export interface ConfigCorreoArgentinoInput {
  usuario: string;
  clave: string | null;
  customerId: string;
  cpOrigen: string;
  remitenteNombre: string;
  remitenteEmail: string;
  provinciaOrigen: string;
  localidadOrigen: string;
  calleOrigen: string;
  alturaOrigen: string;
  sandbox: boolean;
  enTienda?: boolean;
  gratisDesde?: number | null;
  pesoDefectoGr?: number;
}

export interface PreferenciasEnviosInput {
  enTienda: boolean;
  gratisDesde: number | null;
  pesoDefectoGr: number;
}

export interface DestinoEnvio {
  codigoPostal: string;
  localidad: string;
  provincia: string;
}

export interface ProductoACotizar {
  productoId: string;
  cantidad: number;
}

/** Lo que queda guardado en el pedido: la opción que eligió el cliente. */
export interface OpcionGuardada {
  codigo: string;
  transportista: string;
  servicio: string;
  precio: number;
}

/**
 * Envíos multi-transportista (Andreani, Correo Argentino y Zipnova): conexión cifrada por empresa,
 * cotización en tienda, generación de envíos en pedidos, etiquetas PDF y seguimiento de estados.
 */
@Injectable()
export class EnviosService {
  private readonly logger = new Logger('Envios');

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly zipnova: ZipnovaCliente,
    private readonly andreani: AndreaniCliente,
    private readonly correoArgentino: CorreoArgentinoCliente,
  ) {}

  private get clave(): string | undefined {
    return this.config.get('CLAVE_CIFRADO', { infer: true });
  }

  async estado(empresaId: string) {
    const c = await this.prisma.envioConfig.findUnique({ where: { empresaId } });
    const api = this.config.get('API_URL_PUBLICA', { infer: true });
    let boveda: BovedaEnvios = { version: 2 };
    if (c && this.clave) {
      try {
        boveda = this.bovedaDe(c);
      } catch (e) {
        this.logger.warn(`No se pudo descifrar envios_config de ${empresaId}: ${String(e)}`);
      }
    }

    return {
      disponible: Boolean(this.clave),
      // Campo `config` preservado para compatibilidad con integraciones existentes (Zipnova / preferencia general).
      config: c && {
        proveedor: c.proveedor,
        cuentaId: boveda.zipnova?.cuentaId ?? c.cuentaId,
        origenId: boveda.zipnova?.origenId ?? c.origenId,
        enTienda: c.enTienda,
        gratisDesde: c.gratisDesde == null ? null : Number(c.gratisDesde),
        pesoDefectoGr: c.pesoDefectoGr,
        verificadoEn: c.verificadoEn,
        urlAvisos: api ? `${api}/webhooks/zipnova/${c.avisoClave}` : null,
      },
      preferencias: {
        enTienda: c?.enTienda ?? true,
        gratisDesde: c?.gratisDesde == null ? null : Number(c.gratisDesde),
        pesoDefectoGr: c?.pesoDefectoGr ?? 1000,
      },
      proveedores: {
        zipnova: boveda.zipnova
          ? {
              conectado: true,
              cuentaId: boveda.zipnova.cuentaId,
              origenId: boveda.zipnova.origenId,
              verificadoEn: boveda.zipnova.verificadoEn ?? c?.verificadoEn?.toISOString() ?? null,
              urlAvisos: api && c ? `${api}/webhooks/zipnova/${c.avisoClave}` : null,
            }
          : null,
        andreani: boveda.andreani
          ? {
              conectado: true,
              usuario: boveda.andreani.usuario,
              cliente: boveda.andreani.cliente,
              contratoDomicilio: boveda.andreani.contratoDomicilio,
              contratoSucursal: boveda.andreani.contratoSucursal,
              cpOrigen: boveda.andreani.cpOrigen,
              provinciaOrigen: boveda.andreani.provinciaOrigen,
              localidadOrigen: boveda.andreani.localidadOrigen,
              calleOrigen: boveda.andreani.calleOrigen,
              numeroOrigen: boveda.andreani.numeroOrigen,
              sucursalOrigen: boveda.andreani.sucursalOrigen,
              sandbox: boveda.andreani.sandbox,
              verificadoEn: boveda.andreani.verificadoEn ?? c?.verificadoEn?.toISOString() ?? null,
            }
          : null,
        correoArgentino: boveda.correo_argentino
          ? {
              conectado: true,
              usuario: boveda.correo_argentino.usuario,
              customerId: boveda.correo_argentino.customerId,
              cpOrigen: boveda.correo_argentino.cpOrigen,
              remitenteNombre: boveda.correo_argentino.remitenteNombre,
              remitenteEmail: boveda.correo_argentino.remitenteEmail,
              provinciaOrigen: boveda.correo_argentino.provinciaOrigen,
              localidadOrigen: boveda.correo_argentino.localidadOrigen,
              calleOrigen: boveda.correo_argentino.calleOrigen,
              alturaOrigen: boveda.correo_argentino.alturaOrigen,
              sandbox: boveda.correo_argentino.sandbox,
              verificadoEn: boveda.correo_argentino.verificadoEn ?? c?.verificadoEn?.toISOString() ?? null,
            }
          : null,
      },
    };
  }

  /** Guarda/verifica Zipnova (compatible con PUT /envios existente). */
  async guardar(empresaId: string, usuario: UsuarioContext, input: ConfigEnviosInput) {
    if (usuario.rol !== 'dueno') throw new ForbiddenException('Solo el dueño puede conectar los envíos');
    const clave = this.exigirClave();
    const actual = await this.prisma.envioConfig.findUnique({ where: { empresaId } });
    const bovedaActual = actual ? this.bovedaDe(actual) : ({ version: 2 } satisfies BovedaEnvios);
    const prevZip = bovedaActual.zipnova;

    let credZip: Credenciales;
    if (input.token && input.secreto) credZip = { token: input.token, secreto: input.secreto };
    else if (prevZip) credZip = { token: prevZip.token, secreto: prevZip.secreto };
    else throw new BadRequestException('Pegá el token y el secreto de la API de Zipnova');

    await this.zipnova.verificar(credZip, input.cuentaId);

    const ahora = new Date();
    const nuevaBoveda: BovedaEnvios = {
      ...bovedaActual,
      version: 2,
      zipnova: {
        cuentaId: input.cuentaId,
        origenId: input.origenId,
        token: credZip.token,
        secreto: credZip.secreto,
        verificadoEn: ahora.toISOString(),
      },
    };

    const activos = proveedoresActivos(nuevaBoveda);
    const datos = {
      proveedor: activos.length > 1 ? 'multi' : 'zipnova',
      cuentaId: input.cuentaId,
      origenId: input.origenId,
      credenciales: cifrar(JSON.stringify(nuevaBoveda), clave),
      enTienda: input.enTienda,
      gratisDesde: input.gratisDesde,
      pesoDefectoGr: input.pesoDefectoGr,
      verificadoEn: ahora,
    };

    await this.prisma.envioConfig.upsert({
      where: { empresaId },
      create: { empresaId, ...datos, avisoClave: randomBytes(24).toString('base64url') },
      update: datos,
    });
    return this.estado(empresaId);
  }

  async guardarAndreani(empresaId: string, usuario: UsuarioContext, input: ConfigAndreaniInput) {
    if (usuario.rol !== 'dueno') throw new ForbiddenException('Solo el dueño puede conectar Andreani');
    const clave = this.exigirClave();
    const actual = await this.prisma.envioConfig.findUnique({ where: { empresaId } });
    const bovedaActual = actual ? this.bovedaDe(actual) : ({ version: 2 } satisfies BovedaEnvios);
    const prev = bovedaActual.andreani;

    const secretPassword = input.clave ?? prev?.clave;
    if (!secretPassword) throw new BadRequestException('Ingresá la contraseña de tu cuenta de Andreani');

    const credAndreani: CredencialesAndreani = {
      usuario: input.usuario,
      clave: secretPassword,
      cliente: input.cliente,
      contratoDomicilio: input.contratoDomicilio,
      contratoSucursal: input.contratoSucursal,
      cpOrigen: input.cpOrigen,
      provinciaOrigen: input.provinciaOrigen,
      localidadOrigen: input.localidadOrigen,
      calleOrigen: input.calleOrigen,
      numeroOrigen: input.numeroOrigen,
      sucursalOrigen: input.sucursalOrigen,
      sandbox: input.sandbox,
      verificadoEn: new Date().toISOString(),
    };

    await this.andreani.verificar(credAndreani);

    const ahora = new Date();
    const nuevaBoveda: BovedaEnvios = { ...bovedaActual, version: 2, andreani: credAndreani };
    const activos = proveedoresActivos(nuevaBoveda);

    const datos = {
      proveedor: activos.length > 1 ? 'multi' : 'andreani',
      cuentaId: actual?.cuentaId ?? 0,
      origenId: actual?.origenId ?? null,
      credenciales: cifrar(JSON.stringify(nuevaBoveda), clave),
      enTienda: input.enTienda ?? actual?.enTienda ?? true,
      gratisDesde: input.gratisDesde !== undefined ? input.gratisDesde : actual?.gratisDesde ?? null,
      pesoDefectoGr: input.pesoDefectoGr ?? actual?.pesoDefectoGr ?? 1000,
      verificadoEn: ahora,
    };

    await this.prisma.envioConfig.upsert({
      where: { empresaId },
      create: { empresaId, ...datos, avisoClave: randomBytes(24).toString('base64url') },
      update: datos,
    });
    return this.estado(empresaId);
  }

  async guardarCorreoArgentino(empresaId: string, usuario: UsuarioContext, input: ConfigCorreoArgentinoInput) {
    if (usuario.rol !== 'dueno') throw new ForbiddenException('Solo el dueño puede conectar Correo Argentino');
    const clave = this.exigirClave();
    const actual = await this.prisma.envioConfig.findUnique({ where: { empresaId } });
    const bovedaActual = actual ? this.bovedaDe(actual) : ({ version: 2 } satisfies BovedaEnvios);
    const prev = bovedaActual.correo_argentino;

    const secretPassword = input.clave ?? prev?.clave;
    if (!secretPassword) throw new BadRequestException('Ingresá la contraseña de MiCorreo (Correo Argentino)');

    const credCorreo: CredencialesCorreoArgentino = {
      usuario: input.usuario,
      clave: secretPassword,
      customerId: input.customerId,
      cpOrigen: input.cpOrigen,
      remitenteNombre: input.remitenteNombre,
      remitenteEmail: input.remitenteEmail,
      provinciaOrigen: input.provinciaOrigen,
      localidadOrigen: input.localidadOrigen,
      calleOrigen: input.calleOrigen,
      alturaOrigen: input.alturaOrigen,
      sandbox: input.sandbox,
      verificadoEn: new Date().toISOString(),
    };

    await this.correoArgentino.verificar(credCorreo);

    const ahora = new Date();
    const nuevaBoveda: BovedaEnvios = { ...bovedaActual, version: 2, correo_argentino: credCorreo };
    const activos = proveedoresActivos(nuevaBoveda);

    const datos = {
      proveedor: activos.length > 1 ? 'multi' : 'correo_argentino',
      cuentaId: actual?.cuentaId ?? 0,
      origenId: actual?.origenId ?? null,
      credenciales: cifrar(JSON.stringify(nuevaBoveda), clave),
      enTienda: input.enTienda ?? actual?.enTienda ?? true,
      gratisDesde: input.gratisDesde !== undefined ? input.gratisDesde : actual?.gratisDesde ?? null,
      pesoDefectoGr: input.pesoDefectoGr ?? actual?.pesoDefectoGr ?? 1000,
      verificadoEn: ahora,
    };

    await this.prisma.envioConfig.upsert({
      where: { empresaId },
      create: { empresaId, ...datos, avisoClave: randomBytes(24).toString('base64url') },
      update: datos,
    });
    return this.estado(empresaId);
  }

  async guardarPreferencias(empresaId: string, usuario: UsuarioContext, input: PreferenciasEnviosInput) {
    if (usuario.rol !== 'dueno') throw new ForbiddenException('Solo el dueño puede editar las preferencias de envío');
    const actual = await this.prisma.envioConfig.findUnique({ where: { empresaId } });
    if (!actual) throw new BadRequestException('Primero conectá al menos un transportista');
    await this.prisma.envioConfig.update({
      where: { empresaId },
      data: {
        enTienda: input.enTienda,
        gratisDesde: input.gratisDesde,
        pesoDefectoGr: input.pesoDefectoGr,
      },
    });
    return this.estado(empresaId);
  }

  async desconectar(empresaId: string, usuario: UsuarioContext, proveedor?: ProveedorEnvio): Promise<void> {
    if (usuario.rol !== 'dueno') throw new ForbiddenException('Solo el dueño puede desconectar los envíos');
    if (!proveedor) {
      await this.prisma.envioConfig.deleteMany({ where: { empresaId } });
      return;
    }
    const clave = this.exigirClave();
    const actual = await this.prisma.envioConfig.findUnique({ where: { empresaId } });
    if (!actual) return;

    const boveda = this.bovedaDe(actual);
    delete boveda[proveedor];
    const restantes = proveedoresActivos(boveda);
    if (restantes.length === 0) {
      await this.prisma.envioConfig.deleteMany({ where: { empresaId } });
      return;
    }
    await this.prisma.envioConfig.update({
      where: { empresaId },
      data: {
        proveedor: restantes.length > 1 ? 'multi' : restantes[0],
        cuentaId: boveda.zipnova?.cuentaId ?? 0,
        origenId: boveda.zipnova?.origenId ?? null,
        credenciales: cifrar(JSON.stringify(boveda), clave),
      },
    });
  }

  /** Para el checkout de la tienda. Sin envíos conectados (o apagados en la tienda) no hay opciones: queda "a coordinar". */
  async cotizar(empresaId: string, destino: DestinoEnvio, productos: ProductoACotizar[], subtotal: number): Promise<{ opciones: OpcionEnvio[] }> {
    const c = await this.prisma.envioConfig.findUnique({ where: { empresaId } });
    if (!c?.enTienda || !c.verificadoEn || !this.clave) return { opciones: [] };
    const boveda = this.bovedaDe(c);
    const items = await this.productosParaEnvio(empresaId, productos);
    const opciones = await this.cotizarBoveda(boveda, c.pesoDefectoGr, destino, items, subtotal);
    // Envío gratis desde cierto monto: la opción más barata sale $0 (el comercio paga ese envío).
    if (opciones.length > 0 && c.gratisDesde != null && subtotal >= Number(c.gratisDesde)) {
      opciones[0] = { ...opciones[0], precio: 0 };
    }
    return { opciones };
  }

  /** Cotiza opciones desde la ficha de un pedido manual o tienda para elegir con qué correo despacharlo. */
  async cotizarPedido(empresaId: string, pedidoId: string): Promise<{ opciones: OpcionEnvio[] }> {
    const c = await this.configConectada(empresaId);
    const p = await this.prisma.pedido.findFirst({ where: { id: pedidoId, empresaId }, include: { items: true } });
    if (!p) throw new NotFoundException('Pedido no encontrado');
    if (!p.codigoPostal || !p.localidad || !p.provincia) {
      throw new BadRequestException('El pedido necesita código postal, localidad y provincia para cotizar');
    }
    const productos = p.items.map((i) => ({ productoId: i.productoId, cantidad: Math.max(1, Math.round(i.cantidad.toNumber())) }));
    const valor = Math.max(100, Math.round(p.items.reduce((a, i) => a + i.cantidad.toNumber() * i.precioUnitario.toNumber(), 0)));
    const items = await this.productosParaEnvio(empresaId, productos);
    const boveda = this.bovedaDe(c);
    const opciones = await this.cotizarBoveda(
      boveda,
      c.pesoDefectoGr,
      { codigoPostal: p.codigoPostal, localidad: p.localidad, provincia: p.provincia },
      items,
      valor,
    );
    return { opciones };
  }

  /** Al confirmar el pedido: se vuelve a cotizar en el servidor (el precio que manda el navegador no vale). */
  async opcionElegida(empresaId: string, codigo: string, destino: DestinoEnvio, productos: ProductoACotizar[], subtotal: number): Promise<OpcionGuardada> {
    const { opciones } = await this.cotizar(empresaId, destino, productos, subtotal);
    const o = opciones.find((x) => x.codigo === codigo);
    if (!o) throw new BadRequestException('Esa forma de envío ya no está disponible: volvé a elegir el envío');
    return { codigo: o.codigo, transportista: o.transportista, servicio: o.servicio, precio: o.precio };
  }

  /**
   * Crea el envío en el transportista correspondiente (Andreani, Correo Argentino o Zipnova) una sola vez
   * y deja transportista, seguimiento y gasto variable de logística en el pedido.
   */
  async crearEnvio(empresaId: string, pedidoId: string, usuarioId: string | null = null, codigoElegido?: string) {
    const c = await this.configConectada(empresaId);
    const boveda = this.bovedaDe(c);

    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'envio:' + pedidoId}))`;
        const p = await tx.pedido.findFirst({ where: { id: pedidoId, empresaId }, include: { items: true } });
        if (!p) throw new NotFoundException('Pedido no encontrado');
        if (p.envioId) throw new ConflictException('Este pedido ya tiene su envío creado');
        if (p.estado === 'cancelado' || p.estado === 'entregado') throw new BadRequestException('El pedido está cancelado o ya entregado');
        if (!p.direccionEnvio || !p.codigoPostal || !p.localidad || !p.provincia) {
          throw new BadRequestException('Completá la dirección, el código postal, la localidad y la provincia del pedido');
        }

        const productos = p.items.map((i) => ({ productoId: i.productoId, cantidad: Math.max(1, Math.round(i.cantidad.toNumber())) }));
        const valor = Math.round(p.items.reduce((a, i) => a + i.cantidad.toNumber() * i.precioUnitario.toNumber(), 0));
        const destino: DestinoEnvio = { codigoPostal: p.codigoPostal, localidad: p.localidad, provincia: p.provincia };
        const itemsRaw = await this.productosParaEnvio(empresaId, productos, tx);

        let codigo = codigoElegido?.trim() || (p.envioOpcion as OpcionGuardada | null)?.codigo || null;
        if (!codigo) {
          const opciones = await this.cotizarBoveda(boveda, c.pesoDefectoGr, destino, itemsRaw, valor);
          if (opciones.length === 0) throw new BadRequestException('Ningún transportista conectado devolvió opciones de envío a ese destino');
          codigo = opciones[0].codigo;
        }

        const parsed = leerCodigoMulti(codigo);
        if (!parsed) throw new BadRequestException('La forma de envío elegida no es válida');

        let envioId: string;
        let estadoEnvio: string | null = null;
        let transportista: string | null = null;
        let seguimiento: string | null = null;
        let costoReal: number | null = null;

        if (parsed.proveedor === 'andreani') {
          const cred = boveda.andreani;
          if (!cred) throw new BadRequestException('Conectá tu cuenta de Andreani en Configuración → Envíos');
          const bulto = paqueteConsolidado(itemsRaw, c.pesoDefectoGr);
          const empresa = await tx.empresa.findUnique({ where: { id: empresaId }, select: { nombre: true, email: true, telefono: true } });
          const res = await this.andreani.crear(cred, {
            referencia: p.numeroPedido,
            contrato: parsed.contrato,
            modalidad: parsed.modalidad,
            valorDeclarado: valor,
            pesoGr: bulto.pesoGr,
            volumenCm3: bulto.volumenCm3,
            remitenteNombre: empresa?.nombre ?? 'Remitente',
            remitenteEmail: empresa?.email ?? null,
            remitenteTelefono: empresa?.telefono ?? null,
            destinatario: {
              nombre: p.clienteNombre ?? 'Destinatario',
              email: p.clienteEmail,
              telefono: p.clienteTelefono,
              direccion: p.direccionEnvio,
              codigoPostal: p.codigoPostal,
              localidad: p.localidad,
              provincia: p.provincia,
            },
          });
          envioId = `and:${res.numeroEnvio}`;
          estadoEnvio = res.estado;
          transportista = 'Andreani';
          seguimiento = res.seguimiento;
          costoReal = res.precio;
        } else if (parsed.proveedor === 'correo_argentino') {
          const cred = boveda.correo_argentino;
          if (!cred) throw new BadRequestException('Conectá tu cuenta de Correo Argentino en Configuración → Envíos');
          const bulto = paqueteConsolidado(itemsRaw, c.pesoDefectoGr);
          const res = await this.correoArgentino.crear(cred, {
            referencia: p.numeroPedido,
            modalidad: parsed.modalidad,
            producto: parsed.producto,
            valorDeclarado: valor,
            pesoGr: bulto.pesoGr,
            altoCm: bulto.altoCm,
            anchoCm: bulto.anchoCm,
            largoCm: bulto.largoCm,
            destinatario: {
              nombre: p.clienteNombre ?? 'Destinatario',
              email: p.clienteEmail,
              telefono: p.clienteTelefono,
              direccion: p.direccionEnvio,
              codigoPostal: p.codigoPostal,
              localidad: p.localidad,
              provincia: p.provincia,
            },
          });
          envioId = `ca:${res.tracking}`;
          estadoEnvio = res.estado;
          transportista = 'Correo Argentino';
          seguimiento = res.tracking;
          costoReal = res.precio;
        } else {
          const cred = boveda.zipnova;
          if (!cred) throw new BadRequestException('Conectá tu cuenta de Zipnova en Configuración → Envíos');
          const dest: Destino = {
            name: p.clienteNombre ?? undefined,
            email: p.clienteEmail ?? undefined,
            phone: p.clienteTelefono ?? undefined,
            ...partirDireccion(p.direccionEnvio),
            city: p.localidad,
            state: p.provincia,
            zipcode: p.codigoPostal,
          };
          const envio = await this.zipnova.crear(
            { token: cred.token, secreto: cred.secreto },
            {
              cuentaId: cred.cuentaId,
              origenId: cred.origenId,
              referencia: p.numeroPedido,
              valor,
              destino: dest,
              items: itemsZipnova(itemsRaw, c.pesoDefectoGr),
              carrierId: parsed.carrierId,
              servicio: parsed.servicio,
              logistica: parsed.logistica,
            },
          );
          envioId = String(envio.id);
          estadoEnvio = envio.status;
          transportista = envio.carrier;
          seguimiento = envio.seguimiento;
          costoReal = envio.precio;
        }

        await tx.pedido.update({
          where: { id: p.id },
          data: {
            envioId,
            envioEstado: estadoEnvio,
            transportista: transportista ?? p.transportista,
            numeroSeguimiento: seguimiento ?? p.numeroSeguimiento,
          },
        });
        if (costoReal && costoReal > 0) {
          await tx.gasto.create({
            data: {
              empresaId,
              usuarioId,
              categoria: 'logistica',
              descripcion: `Envío del pedido ${p.numeroPedido}${transportista ? ` (${transportista})` : ''}`,
              monto: costoReal,
              fecha: new Date(`${fechaHoyAR()}T00:00:00Z`),
              tipoCosto: 'variable',
            },
          });
        }
        return { ...this.resumen(envioId, estadoEnvio), costo: costoReal };
      },
      { timeout: 45_000 },
    );
  }

  async etiqueta(empresaId: string, pedidoId: string): Promise<{ pdf: Buffer; nombre: string }> {
    const c = await this.configConectada(empresaId);
    const boveda = this.bovedaDe(c);
    const p = await this.pedidoConEnvio(empresaId, pedidoId);
    const { proveedor, idExterno } = proveedorDeEnvioId(p.envioId, p.transportista);

    if (proveedor === 'andreani') {
      const cred = boveda.andreani;
      if (!cred) throw new BadRequestException('Conectá Andreani en Configuración → Envíos para imprimir esta etiqueta');
      const directo = await this.andreani.etiquetaPdf(cred, idExterno);
      if (directo) return { pdf: directo, nombre: `etiqueta-${p.numeroPedido}.pdf` };
      const pdf = await generarEtiquetaPdfFallback({
        transportista: 'Andreani',
        numeroPedido: p.numeroPedido,
        tracking: p.numeroSeguimiento ?? idExterno,
        remitente: cred.localidadOrigen ? `${cred.calleOrigen} ${cred.numeroOrigen}, ${cred.localidadOrigen}` : 'Remitente',
        destinatario: p.clienteNombre ?? 'Destinatario',
        direccion: p.direccionEnvio ?? '',
        localidad: p.localidad ?? '',
        provincia: p.provincia ?? '',
        codigoPostal: p.codigoPostal ?? '',
      });
      return { pdf, nombre: `etiqueta-${p.numeroPedido}.pdf` };
    }

    if (proveedor === 'correo_argentino') {
      const cred = boveda.correo_argentino;
      if (!cred) throw new BadRequestException('Conectá Correo Argentino en Configuración → Envíos para imprimir esta etiqueta');
      const directo = await this.correoArgentino.etiquetaPdf(cred, idExterno);
      if (directo) return { pdf: directo, nombre: `etiqueta-${p.numeroPedido}.pdf` };
      const pdf = await generarEtiquetaPdfFallback({
        transportista: 'Correo Argentino',
        numeroPedido: p.numeroPedido,
        tracking: p.numeroSeguimiento ?? idExterno,
        remitente: cred.remitenteNombre,
        destinatario: p.clienteNombre ?? 'Destinatario',
        direccion: p.direccionEnvio ?? '',
        localidad: p.localidad ?? '',
        provincia: p.provincia ?? '',
        codigoPostal: p.codigoPostal ?? '',
      });
      return { pdf, nombre: `etiqueta-${p.numeroPedido}.pdf` };
    }

    const cred = boveda.zipnova;
    if (!cred) throw new BadRequestException('Conectá Zipnova en Configuración → Envíos para imprimir esta etiqueta');
    return {
      pdf: await this.zipnova.etiqueta({ token: cred.token, secreto: cred.secreto }, idExterno),
      nombre: `etiqueta-${p.numeroPedido}.pdf`,
    };
  }

  /** Consulta el estado en el transportista correspondiente y mueve el pedido (con el transportista / entregado). */
  async actualizar(empresaId: string, pedidoId: string) {
    const c = await this.configConectada(empresaId);
    const boveda = this.bovedaDe(c);
    const p = await this.pedidoConEnvio(empresaId, pedidoId);
    const { proveedor, idExterno } = proveedorDeEnvioId(p.envioId, p.transportista);

    if (proveedor === 'andreani') {
      const cred = boveda.andreani;
      if (!cred) throw new BadRequestException('Conectá Andreani en Configuración → Envíos');
      const info = await this.andreani.envio(cred, idExterno);
      await this.aplicarEstado(p.id, p.estado, info.estado, info.seguimiento);
      return this.resumen(p.envioId, info.estado);
    }

    if (proveedor === 'correo_argentino') {
      const cred = boveda.correo_argentino;
      if (!cred) throw new BadRequestException('Conectá Correo Argentino en Configuración → Envíos');
      const info = await this.correoArgentino.envio(cred, idExterno);
      await this.aplicarEstado(p.id, p.estado, info.estado, info.seguimiento);
      return this.resumen(p.envioId, info.estado);
    }

    const cred = boveda.zipnova;
    if (!cred) throw new BadRequestException('Conectá Zipnova en Configuración → Envíos');
    const envio = await this.zipnova.envio({ token: cred.token, secreto: cred.secreto }, idExterno);
    await this.aplicarEstado(p.id, p.estado, envio.status, envio.seguimiento);
    return this.resumen(p.envioId, envio.status);
  }

  /**
   * Sincroniza periódicamente el tracking de pedidos en curso (despachado / con_transportista)
   * que tengan un envío creado en Andreani, Correo Argentino o Zipnova.
   */
  async sincronizarPendientes(limite = 25): Promise<{ revisados: number; actualizados: number }> {
    if (!this.clave) return { revisados: 0, actualizados: 0 };

    const pendientes = await this.prisma.pedido.findMany({
      where: {
        envioId: { not: null },
        estado: { in: ['despachado', 'con_transportista'] },
        empresa: { envioConfig: { verificadoEn: { not: null } } },
      },
      select: { id: true, empresaId: true },
      orderBy: { createdAt: 'asc' },
      take: limite,
    });

    if (pendientes.length === 0) return { revisados: 0, actualizados: 0 };

    const resultados = await Promise.allSettled(
      pendientes.map((p) => this.actualizar(p.empresaId, p.id)),
    );

    let actualizados = 0;
    for (const r of resultados) {
      if (r.status === 'fulfilled') actualizados++;
      else this.logger.warn(`Error sincronizando envío pendiente: ${String(r.reason)}`);
    }
    return { revisados: pendientes.length, actualizados };
  }

  /**
   * Aviso de Zipnova. La clave de la URL dice de qué empresa es, y el estado se consulta con sus credenciales.
   */
  async aviso(clave: string, cuerpo: unknown): Promise<boolean> {
    const c = await this.prisma.envioConfig.findUnique({ where: { avisoClave: clave } });
    if (!c) return false;
    const b = cuerpo as { id?: unknown; shipment_id?: unknown; shipment?: { id?: unknown }; data?: { id?: unknown } } | null;
    const id = [b?.shipment_id, b?.shipment?.id, b?.data?.id, b?.id].find((x) => typeof x === 'number' || (typeof x === 'string' && /^\d{1,15}$/.test(x)));
    if (id == null) return true;
    const p = await this.prisma.pedido.findFirst({ where: { empresaId: c.empresaId, envioId: String(id) }, select: { id: true, estado: true } });
    if (!p) return true;
    try {
      const zip = this.bovedaDe(c).zipnova;
      if (!zip) return true;
      const envio = await this.zipnova.envio({ token: zip.token, secreto: zip.secreto }, String(id));
      await this.aplicarEstado(p.id, p.estado, envio.status, envio.seguimiento);
    } catch (e) {
      this.logger.warn(`Aviso de Zipnova sin procesar (envío ${String(id)}): ${String(e)}`);
    }
    return true;
  }

  private async cotizarBoveda(
    boveda: BovedaEnvios,
    pesoDefectoGr: number,
    destino: DestinoEnvio,
    productos: ProductoEnvio[],
    valorDeclarado: number,
  ): Promise<OpcionEnvio[]> {
    const tareas: Array<Promise<OpcionEnvio[]>> = [];
    const bulto = paqueteConsolidado(productos, pesoDefectoGr);

    if (boveda.andreani) {
      tareas.push(
        this.andreani
          .cotizar(boveda.andreani, {
            cpDestino: destino.codigoPostal,
            valorDeclarado,
            pesoGr: bulto.pesoGr,
            volumenCm3: bulto.volumenCm3,
          })
          .then((ops) => ops.map((o) => ({ ...o, proveedor: 'andreani' as const }))),
      );
    }

    if (boveda.correo_argentino) {
      tareas.push(
        this.correoArgentino
          .cotizar(boveda.correo_argentino, {
            cpDestino: destino.codigoPostal,
            pesoGr: bulto.pesoGr,
            altoCm: bulto.altoCm,
            anchoCm: bulto.anchoCm,
            largoCm: bulto.largoCm,
          })
          .then((ops) => ops.map((o) => ({ ...o, proveedor: 'correo_argentino' as const }))),
      );
    }

    if (boveda.zipnova) {
      const zip = boveda.zipnova;
      tareas.push(
        this.zipnova
          .cotizar(
            { token: zip.token, secreto: zip.secreto },
            {
              cuentaId: zip.cuentaId,
              origenId: zip.origenId,
              valor: valorDeclarado,
              destino: { city: destino.localidad, state: destino.provincia, zipcode: destino.codigoPostal },
              items: itemsZipnova(productos, pesoDefectoGr),
            },
          )
          .then((r) => leerCotizacion(r).map((o) => ({ ...o, proveedor: 'zipnova' as const }))),
      );
    }

    const resultados = await Promise.allSettled(tareas);
    const todas: OpcionEnvio[] = [];
    for (const r of resultados) {
      if (r.status === 'fulfilled') todas.push(...r.value);
      else this.logger.warn(`Falla parcial al cotizar envío: ${String(r.reason)}`);
    }
    return todas.sort((a, b) => a.precio - b.precio);
  }

  private async aplicarEstado(pedidoId: string, estadoPedido: string, estadoEnvio: string | null, seguimiento: string | null) {
    const destino = estadoPedidoDesde(estadoEnvio);
    const puede =
      (destino === 'con_transportista' && estadoPedido === 'despachado') ||
      (destino === 'entregado' && (estadoPedido === 'despachado' || estadoPedido === 'con_transportista'));
    await this.prisma.pedido.update({
      where: { id: pedidoId },
      data: {
        envioEstado: estadoEnvio,
        ...(seguimiento ? { numeroSeguimiento: seguimiento } : {}),
        ...(puede ? { estado: destino! } : {}),
      },
    });
  }

  private resumen(id: string, estado: string | null) {
    return { id, estado, estadoNombre: estado ? (NOMBRE_ESTADO[estado] ?? estado) : null };
  }

  private async pedidoConEnvio(empresaId: string, pedidoId: string) {
    const p = await this.prisma.pedido.findFirst({
      where: { id: pedidoId, empresaId },
      select: {
        id: true,
        estado: true,
        envioId: true,
        numeroPedido: true,
        transportista: true,
        numeroSeguimiento: true,
        clienteNombre: true,
        direccionEnvio: true,
        localidad: true,
        provincia: true,
        codigoPostal: true,
      },
    });
    if (!p) throw new NotFoundException('Pedido no encontrado');
    if (!p.envioId) throw new BadRequestException('Este pedido todavía no tiene envío');
    return { ...p, envioId: p.envioId };
  }

  private async configConectada(empresaId: string) {
    this.exigirClave();
    const c = await this.prisma.envioConfig.findUnique({ where: { empresaId } });
    if (!c?.verificadoEn) throw new BadRequestException('Conectá al menos un transporte en Configuración → Envíos');
    return c;
  }

  private exigirClave(): string {
    const clave = this.clave;
    if (!clave) throw new ServiceUnavailableException('Los envíos todavía no están habilitados en Analítica 360');
    return clave;
  }

  private bovedaDe(c: { credenciales: string; cuentaId: number; origenId: number | null; verificadoEn: Date | null }): BovedaEnvios {
    return leerBoveda(descifrar(c.credenciales, this.exigirClave()), c.cuentaId, c.origenId, c.verificadoEn);
  }

  private async productosParaEnvio(
    empresaId: string,
    productos: ProductoACotizar[],
    db: Pick<PrismaService, 'producto'> = this.prisma,
  ): Promise<ProductoEnvio[]> {
    const datos = await db.producto.findMany({
      where: { empresaId, id: { in: [...new Set(productos.map((p) => p.productoId))] } },
      select: { id: true, nombre: true, pesoGr: true, altoCm: true, anchoCm: true, largoCm: true },
    });
    const porId = new Map(datos.map((d) => [d.id, d]));
    const num = (v: { toNumber(): number } | null) => (v == null ? null : v.toNumber());
    return productos.map((p) => {
      const d = porId.get(p.productoId);
      return {
        cantidad: p.cantidad,
        nombre: d?.nombre,
        pesoGr: num(d?.pesoGr ?? null),
        altoCm: num(d?.altoCm ?? null),
        anchoCm: num(d?.anchoCm ?? null),
        largoCm: num(d?.largoCm ?? null),
      };
    });
  }
}
