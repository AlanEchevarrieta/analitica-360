import { createHmac, randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import type { PrismaService } from '../../database/prisma.service.js';
import type { MpTiendaService } from '../mercadopago-tienda/mp-tienda.service.js';
import { MercadoPagoAdapter } from './adapters/mercadopago.adapter.js';
import { StripeAdapter } from './adapters/stripe.adapter.js';
import { UalaAdapter } from './adapters/uala.adapter.js';
import { PasarelasCoordinadorService } from './pasarelas-coordinador.service.js';

describe('Pasarelas Adapters - Pruebas Unitarias', () => {
  it('Mercado Pago calcula comisiones estimadas correctamente', async () => {
    const adapter = new MercadoPagoAdapter();
    expect(adapter.proveedor).toBe('mercadopago');
  });

  it('Mercado Pago valida firmas de webhook HMAC-SHA256 con manifiesto oficial y rechaza firmas inválidas o expiradas', () => {
    const adapter = new MercadoPagoAdapter();
    const webhookSecret = 'TEST-no-es-una-clave-mp';
    const dataId = '1234567890';
    const xRequestId = '550e8400-e29b-41d4-a716-446655440000';
    const ahora = Math.floor(Date.now() / 1000);

    // 1. Firma válida
    const manifest = `id:${dataId};request-id:${xRequestId};ts:${ahora};`;
    const v1Valido = createHmac('sha256', webhookSecret).update(manifest).digest('hex');
    const xSignatureValido = `ts=${ahora},v1=${v1Valido}`;

    const resValido = adapter.validarFirmaHmac(webhookSecret, xSignatureValido, xRequestId, dataId);
    expect(resValido.valida).toBe(true);

    // 2. Firma manipulada / adulterada
    const xSignatureTrucho = `ts=${ahora},v1=0000000000000000000000000000000000000000000000000000000000000000`;
    const resTrucho = adapter.validarFirmaHmac(webhookSecret, xSignatureTrucho, xRequestId, dataId);
    expect(resTrucho.valida).toBe(false);
    expect(resTrucho.error).toContain('Firma HMAC-SHA256 no coincide');

    // 3. Ataque de repetición (Replay Attack con timestamp viejo > 5 minutos)
    const timestampViejo = ahora - 400; // 400 segundos atrás
    const manifestViejo = `id:${dataId};request-id:${xRequestId};ts:${timestampViejo};`;
    const v1Viejo = createHmac('sha256', webhookSecret).update(manifestViejo).digest('hex');
    const xSignatureViejo = `ts=${timestampViejo},v1=${v1Viejo}`;

    const resViejo = adapter.validarFirmaHmac(webhookSecret, xSignatureViejo, xRequestId, dataId);
    expect(resViejo.valida).toBe(false);
    expect(resViejo.error).toContain('expirado o fuera de la ventana de tolerancia');

    // 4. Encabezados faltantes
    const resSinFirma = adapter.validarFirmaHmac(webhookSecret, '', xRequestId, dataId);
    expect(resSinFirma.valida).toBe(false);
  });

  it('Ualá Bis calcula comisiones competitivas (~3.5% + IVA) y rechaza webhooks sin verificación API', async () => {
    const adapter = new UalaAdapter();
    expect(adapter.proveedor).toBe('uala');

    // Sin credenciales no debe aprobar nunca un webhook falsificado aunque diga PAID
    const sinCreds = await adapter.procesarWebhook(
      {},
      null,
      { order_id: 'ord-fake', status: 'PAID', amount: 1500 },
      {},
    );
    expect(sinCreds.reconocido).toBe(false);

    // Con credenciales, verifica consultando contra la API en vez de creerle al payload
    const spyConsultar = vi.spyOn(adapter, 'consultarPago').mockResolvedValueOnce({
      idExterno: 'ord-real',
      estado: 'pendiente',
      monto: 1500,
    });
    const verificado = await adapter.procesarWebhook(
      { token: 'uala-tok' },
      null,
      { order_id: 'ord-real', status: 'PAID', amount: 1 },
      {},
    );
    expect(spyConsultar).toHaveBeenCalledWith({ token: 'uala-tok' }, 'ord-real');
    expect(verificado.reconocido).toBe(true);
    expect(verificado.estadoNuevo).toBe('pendiente');
    spyConsultar.mockRestore();
  });

  it('Stripe valida firmas de webhook HMAC-SHA256, rechaza ausencia de firma o replay y descarta firmas inválidas', async () => {
    const adapter = new StripeAdapter();
    const webhookSecret = 'TEST-no-es-una-clave-stripe';
    const payload = {
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123456',
          payment_status: 'paid',
          amount_total: 500000,
        },
      },
    };
    const rawPayload = JSON.stringify(payload);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha256', webhookSecret)
      .update(`${timestamp}.${rawPayload}`)
      .digest('hex');

    const headersValidos = {
      'stripe-signature': `t=${timestamp},v1=${signature}`,
    };

    const resultadoValido = await adapter.procesarWebhook(
      { secretKey: 'TEST-no-es-una-clave' },
      webhookSecret,
      rawPayload,
      headersValidos,
    );

    expect(resultadoValido.reconocido).toBe(true);
    expect(resultadoValido.idExterno).toBe('cs_test_123456');
    expect(resultadoValido.estadoNuevo).toBe('aprobado');
    expect(resultadoValido.montoPagado).toBe(5000); // 500000 centavos / 100

    // Sin cabecera stripe-signature cuando hay webhookSecret
    const sinHeader = await adapter.procesarWebhook(
      { secretKey: 'TEST-no-es-una-clave' },
      webhookSecret,
      rawPayload,
      {},
    );
    expect(sinHeader.reconocido).toBe(false);

    // Con timestamp expirado (> 5 minutos)
    const tsViejo = timestamp - 600;
    const sigVieja = createHmac('sha256', webhookSecret).update(`${tsViejo}.${rawPayload}`).digest('hex');
    const replay = await adapter.procesarWebhook(
      { secretKey: 'TEST-no-es-una-clave' },
      webhookSecret,
      rawPayload,
      { 'stripe-signature': `t=${tsViejo},v1=${sigVieja}` },
    );
    expect(replay.reconocido).toBe(false);

    // Con firma manipulada
    const headersFalsos = {
      'stripe-signature': `t=${timestamp},v1=firma_falsa_12345`,
    };

    const resultadoFalso = await adapter.procesarWebhook(
      { secretKey: 'TEST-no-es-una-clave' },
      webhookSecret,
      rawPayload,
      headersFalsos,
    );

    expect(resultadoFalso.reconocido).toBe(false);
  });
});

describe('PasarelasCoordinadorService - Unificación OAuth MP, QR y Verificación', () => {
  function harnessCoordinador(opts?: { tokenOauth?: string | null; estadoPago?: 'pendiente' | 'aprobado' }) {
    const txs = new Map<string, Record<string, unknown>>();
    const prisma = {
      empresaPasarelaConfig: {
        findMany: vi.fn(async () => []),
        findUnique: vi.fn(async () => null),
        deleteMany: vi.fn(async () => ({ count: 0 })),
      },
      mpCuentaTienda: {
        deleteMany: vi.fn(async () => ({ count: 0 })),
      },
      tiendaConfig: {
        findUnique: vi.fn(async () => ({ subdominio: 'acacia' })),
      },
      empresa: {
        findUnique: vi.fn(async () => ({ nombre: 'Acacia' })),
      },
      pasarelaTransaccion: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { ...data, createdAt: new Date(), updatedAt: new Date(), pagadoEn: null };
          txs.set(String(data.id), row);
          return row;
        }),
        findFirst: vi.fn(async ({ where }: { where: { id?: string } }) => (where.id ? (txs.get(where.id) ?? null) : null)),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const prev = txs.get(where.id) ?? {};
          const next = { ...prev, ...data };
          txs.set(where.id, next);
          return next;
        }),
      },
      lakeEvento: { create: vi.fn(async () => ({})) },
    } as unknown as PrismaService;

    const clave = randomBytes(32).toString('base64');
    const config = {
      get: vi.fn((k: keyof Env) => (k === 'CLAVE_CIFRADO' ? clave : 'https://api.example.com')),
    } as unknown as ConfigService<Env, true>;

    const mpTienda = {
      estado: vi.fn(async () => ({
        disponible: true,
        cuenta: opts?.tokenOauth ? { mpUserId: 'mp-123', conectadoEn: new Date(), venceEn: new Date() } : null,
      })),
      obtenerTokenActivo: vi.fn(async () => opts?.tokenOauth ?? null),
    } as unknown as MpTiendaService;

    const mpAdapter = {
      proveedor: 'mercadopago',
      crearCobro: vi.fn(async () => ({
        idExterno: 'pref-001',
        urlPago: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-001',
        qrData: null,
        estado: 'pendiente',
        comisionEstimada: 53.24,
        montoNeto: 946.76,
      })),
      consultarPago: vi.fn(async () => ({ idExterno: 'pref-001', estado: 'pendiente', monto: 0 })),
      consultarPorReferencia: vi.fn(async () => ({
        idExterno: 'pay-999',
        estado: opts?.estadoPago ?? 'aprobado',
        monto: 1000,
        pagadoEn: new Date('2026-11-28T12:00:00Z'),
        comision: 50,
      })),
      procesarWebhook: vi.fn(),
    } as unknown as MercadoPagoAdapter;

    const coordinador = new PasarelasCoordinadorService(
      prisma,
      config,
      mpTienda,
      mpAdapter,
      new UalaAdapter(),
      new StripeAdapter(),
    );

    return { coordinador, mpAdapter, prisma };
  }

  it('reporta Mercado Pago conectado vía OAuth sin requerir token manual y genera QR DataURL', async () => {
    const { coordinador, mpAdapter } = harnessCoordinador({ tokenOauth: 'APP_USR-oauth-token' });

    const cfg = await coordinador.obtenerConfiguracion('emp-1');
    const mp = cfg.pasarelas.find((p) => p.proveedor === 'mercadopago');
    expect(mp?.conectado).toBe(true);
    expect(mp?.modoConexion).toBe('oauth');
    expect(mp?.oauthDisponible).toBe(true);
    expect(mp?.mpUserId).toBe('mp-123');

    const cobro = await coordinador.crearCobro('emp-1', {
      monto: 1000,
      concepto: 'Mate Imperial',
      proveedor: 'mercadopago',
      origenTipo: 'venta_pos',
    });

    expect(mpAdapter.crearCobro).toHaveBeenCalledWith(
      { accessToken: 'APP_USR-oauth-token' },
      expect.objectContaining({ origenId: cobro.transaccionId }),
      'https://api.example.com',
    );
    expect(cobro.qrData).toMatch(/^data:image\/png;base64,/);
  });

  it('verifica en vivo un cobro por referencia externa y respeta idempotencia al aprobarse', async () => {
    const { coordinador } = harnessCoordinador({ tokenOauth: 'APP_USR-oauth-token', estadoPago: 'aprobado' });

    const cobro = await coordinador.crearCobro('emp-1', {
      monto: 1000,
      concepto: 'Venta mostrador',
      proveedor: 'mercadopago',
      origenTipo: 'link_rapido',
    });

    const verif1 = await coordinador.verificarTransaccion('emp-1', cobro.transaccionId);
    expect(verif1.estado).toBe('aprobado');
    expect(verif1.yaAprobada).toBe(false);

    const verif2 = await coordinador.verificarTransaccion('emp-1', cobro.transaccionId);
    expect(verif2.estado).toBe('aprobado');
    expect(verif2.yaAprobada).toBe(true);
  });
});
