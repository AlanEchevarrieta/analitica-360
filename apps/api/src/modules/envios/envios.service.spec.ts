import { randomBytes } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import type { PrismaService } from '../../database/prisma.service.js';
import { AndreaniCliente } from './andreani.cliente.js';
import { CorreoArgentinoCliente } from './correo-argentino.cliente.js';
import { EnviosService } from './envios.service.js';
import type { ZipnovaCliente } from './zipnova.cliente.js';

function crearHarness() {
  let registro: Record<string, unknown> | null = null;
  const prisma = {
    envioConfig: {
      findUnique: vi.fn(async () => registro),
      upsert: vi.fn(async ({ create, update }: { create: Record<string, unknown>; update: Record<string, unknown> }) => {
        registro = registro ? { ...registro, ...update } : { ...create, verificadoEn: new Date() };
        return registro;
      }),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        registro = { ...registro, ...data };
        return registro;
      }),
      deleteMany: vi.fn(async () => {
        registro = null;
        return { count: 1 };
      }),
    },
    producto: {
      findMany: vi.fn(async () => [
        { id: 'prod-1', nombre: 'Mate', pesoGr: { toNumber: () => 500 }, altoCm: { toNumber: () => 15 }, anchoCm: { toNumber: () => 10 }, largoCm: { toNumber: () => 10 } },
      ]),
    },
  } as unknown as PrismaService;

  const clave = randomBytes(32).toString('base64');
  const config = {
    get: vi.fn((k: keyof Env) => {
      if (k === 'CLAVE_CIFRADO') return clave;
      if (k === 'API_URL_PUBLICA') return 'http://localhost:4000';
      return undefined;
    }),
  } as unknown as ConfigService<Env, true>;

  const zipnova = {
    verificar: vi.fn(async () => ({ nombre: 'ZipDemo' })),
    cotizar: vi.fn(async () => ({ results: {} })),
    crear: vi.fn(),
    envio: vi.fn(),
    etiqueta: vi.fn(),
  } as unknown as ZipnovaCliente;

  const andreani = {
    verificar: vi.fn(async () => ({ ok: true })),
    cotizar: vi.fn(async () => [
      { codigo: 'and:400001:domicilio', transportista: 'Andreani', servicio: 'Estándar a domicilio', precio: 5900, llegada: '2026-12-01' },
    ]),
    crear: vi.fn(async () => ({ numeroEnvio: '360001122', estado: 'Pendiente', seguimiento: '360001122', precio: 5200 })),
    envio: vi.fn(async () => ({ estado: 'En tránsito', seguimiento: '360001122' })),
    etiquetaPdf: vi.fn(async () => Buffer.from('%PDF-1.4 andreani')),
  } as unknown as AndreaniCliente;

  const correo = {
    verificar: vi.fn(async () => ({ ok: true })),
    cotizar: vi.fn(async () => [
      { codigo: 'ca:D:CP', transportista: 'Correo Argentino', servicio: 'Correo Argentino Clásico', precio: 4300, llegada: '2026-12-03' },
    ]),
    crear: vi.fn(async () => ({ tracking: 'CA000123AR', estado: 'PREIMPOSED', precio: 4100 })),
    envio: vi.fn(async () => ({ estado: 'Entregado', seguimiento: 'CA000123AR' })),
    etiquetaPdf: vi.fn(async () => null),
  } as unknown as CorreoArgentinoCliente;

  const servicio = new EnviosService(prisma, config, zipnova, andreani, correo);
  return { servicio, andreani, correo, zipnova, prisma };
}

const DUENO = { id: 'u-1', empresaId: 'emp-1', rol: 'dueno', email: 'dueno@example.com' } as never;
const EMPLEADO = { id: 'u-2', empresaId: 'emp-1', rol: 'operador', email: 'op@example.com' } as never;

describe('EnviosService multi-transportista (Andreani y Correo Argentino)', () => {
  it('solo el dueño puede conectar Andreani o Correo Argentino', async () => {
    const { servicio } = crearHarness();
    await expect(
      servicio.guardarAndreani('emp-1', EMPLEADO, {
        usuario: 'u',
        clave: 'p',
        cliente: 'CL1',
        contratoDomicilio: '400001',
        contratoSucursal: null,
        cpOrigen: '5500',
        provinciaOrigen: 'Mendoza',
        localidadOrigen: 'Mendoza',
        calleOrigen: 'San Martín',
        numeroOrigen: '100',
        sucursalOrigen: null,
        sandbox: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('conecta Andreani y Correo Argentino juntos, no expone claves y cotiza unificado ordenado por precio', async () => {
    const { servicio } = crearHarness();

    await servicio.guardarAndreani('emp-1', DUENO, {
      usuario: 'user_and',
      clave: 'secret_and_password',
      cliente: 'CL99',
      contratoDomicilio: '400001',
      contratoSucursal: '400002',
      cpOrigen: '5500',
      provinciaOrigen: 'Mendoza',
      localidadOrigen: 'Mendoza',
      calleOrigen: 'San Martín',
      numeroOrigen: '100',
      sucursalOrigen: null,
      sandbox: true,
    });

    const estado = await servicio.guardarCorreoArgentino('emp-1', DUENO, {
      usuario: 'user_ca',
      clave: 'secret_ca_password',
      customerId: '00001234',
      cpOrigen: '5500',
      remitenteNombre: 'Mi Comercio',
      remitenteEmail: 'tienda@example.com',
      provinciaOrigen: 'Mendoza',
      localidadOrigen: 'Mendoza',
      calleOrigen: 'San Martín',
      alturaOrigen: '100',
      sandbox: false,
    });

    expect(JSON.stringify(estado)).not.toContain('secret_and_password');
    expect(JSON.stringify(estado)).not.toContain('secret_ca_password');
    expect(estado.proveedores.andreani?.conectado).toBe(true);
    expect(estado.proveedores.correoArgentino?.conectado).toBe(true);

    const { opciones } = await servicio.cotizar(
      'emp-1',
      { codigoPostal: '1001', localidad: 'CABA', provincia: 'CABA' },
      [{ productoId: 'prod-1', cantidad: 1 }],
      25_000,
    );

    expect(opciones).toEqual([
      expect.objectContaining({ codigo: 'ca:D:CP', transportista: 'Correo Argentino', precio: 4300, proveedor: 'correo_argentino' }),
      expect.objectContaining({ codigo: 'and:400001:domicilio', transportista: 'Andreani', precio: 5900, proveedor: 'andreani' }),
    ]);
  });

  it('desconecta un solo transportista sin borrar los demás', async () => {
    const { servicio } = crearHarness();
    await servicio.guardarAndreani('emp-1', DUENO, {
      usuario: 'u',
      clave: 'pw',
      cliente: 'CL1',
      contratoDomicilio: '400001',
      contratoSucursal: null,
      cpOrigen: '5500',
      provinciaOrigen: 'Mendoza',
      localidadOrigen: 'Mendoza',
      calleOrigen: 'San Martín',
      numeroOrigen: '100',
      sucursalOrigen: null,
      sandbox: false,
    });
    await servicio.guardarCorreoArgentino('emp-1', DUENO, {
      usuario: 'u2',
      clave: 'pw2',
      customerId: 'CA1',
      cpOrigen: '5500',
      remitenteNombre: 'Tienda',
      remitenteEmail: 'tienda@example.com',
      provinciaOrigen: 'Mendoza',
      localidadOrigen: 'Mendoza',
      calleOrigen: 'San Martín',
      alturaOrigen: '100',
      sandbox: false,
    });

    await servicio.desconectar('emp-1', DUENO, 'andreani');
    const e = await servicio.estado('emp-1');
    expect(e.proveedores.andreani).toBeNull();
    expect(e.proveedores.correoArgentino?.conectado).toBe(true);
  });

  it('sincroniza tracking de envíos pendientes tolerando fallas parciales', async () => {
    const { servicio, prisma } = crearHarness();
    (prisma as unknown as Record<string, unknown>).pedido = {
      findMany: vi.fn(async () => [
        { id: 'ped-1', empresaId: 'emp-1' },
        { id: 'ped-2', empresaId: 'emp-1' },
      ]),
    };
    const spy = vi
      .spyOn(servicio, 'actualizar')
      .mockResolvedValueOnce({ id: 'and:1', estado: 'En tránsito', estadoNombre: 'En tránsito' })
      .mockRejectedValueOnce(new Error('timeout Correo Argentino'));

    const res = await servicio.sincronizarPendientes(10);
    expect(res).toEqual({ revisados: 2, actualizados: 1 });
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
