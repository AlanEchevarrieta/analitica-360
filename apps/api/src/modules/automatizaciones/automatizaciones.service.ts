import { BadRequestException, Injectable, Logger, type OnModuleInit, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';
import { CorreoService } from '../eventos/correo.service.js';
import { ErrorEventoDefinitivo, EventosService, type ResultadoManejador } from '../eventos/eventos.service.js';
import type { ActualizarAutomatizacionInput } from './automatizaciones.dto.js';
import {
  armarHtmlCorreoAuto,
  fechaIsoAR,
  formatoFechaHoraAR,
  normalizarConfigReceta,
  obtenerRecetaDefinicion,
  RECETAS_AUTOMATIZACION,
  validarConfigReceta,
  type RecetaDefinicion,
  type RecetaId,
} from './automatizaciones.util.js';

export interface RecetaEstado extends RecetaDefinicion {
  activa: boolean;
  config: Record<string, unknown>;
  updatedAt: string | null;
  ultimaEjecucion: string | null;
  enviados30d: number;
}

export interface HistorialAutomatizacionItem {
  id: string;
  tipo: string;
  recetaTitulo: string;
  estado: string;
  intentos: number;
  ultimoError: string | null;
  creadoEn: string;
  procesadoEn: string | null;
  detalle: string | null;
}

@Injectable()
export class AutomatizacionesService implements OnModuleInit {
  private readonly logger = new Logger('Automatizaciones');

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eventos?: EventosService,
    @Optional() private readonly correo?: CorreoService,
  ) {}

  onModuleInit() {
    this.eventos?.registrar<{
      empresaId: string;
      turnoId: string;
      para: string;
      clienteNombre: string;
      empresaNombre: string;
      inicioIso: string;
      servicioNombre: string;
      recursoNombre: string;
      mensajeExtra?: string;
    }>('auto.turno_recordatorio', async (_ev, p) => {
      const { html, texto } = armarHtmlCorreoAuto({
        empresaNombre: p.empresaNombre,
        titulo: 'Recordatorio de tu turno',
        parrafos: [
          `Hola ${p.clienteNombre}, te recordamos tu próximo turno en ${p.empresaNombre}.`,
          `Fecha y hora: ${formatoFechaHoraAR(new Date(p.inicioIso))}`,
          `Servicio: ${p.servicioNombre} · Profesional: ${p.recursoNombre}`,
        ],
        notaExtra: p.mensajeExtra,
      });
      const res = await this.enviarCorreo(p.para, `Recordatorio de turno · ${p.empresaNombre}`, html, texto);
      if (res.resultado === 'ok') {
        await this.prisma.turno.updateMany({
          where: { id: p.turnoId, empresaId: p.empresaId, recordadoEn: null },
          data: { recordadoEn: new Date() },
        });
      }
      return res;
    });

    this.eventos?.registrar<{
      para: string;
      clienteNombre: string;
      empresaNombre: string;
      numero: string;
      validoHasta: string;
      mensajeExtra?: string;
    }>('auto.presupuesto_seguimiento', async (_ev, p) => {
      const { html, texto } = armarHtmlCorreoAuto({
        empresaNombre: p.empresaNombre,
        titulo: `Seguimiento de presupuesto ${p.numero}`,
        parrafos: [
          `Hola ${p.clienteNombre}, te escribimos de ${p.empresaNombre} para saber si pudiste revisar el presupuesto ${p.numero}.`,
          `La cotización sigue vigente hasta el ${p.validoHasta}. Si querés confirmarla o hacer ajustes, respondé a este mensaje.`,
        ],
        notaExtra: p.mensajeExtra,
      });
      return this.enviarCorreo(p.para, `Tu presupuesto ${p.numero} · ${p.empresaNombre}`, html, texto);
    });

    this.eventos?.registrar<{
      para: string;
      clienteNombre: string;
      empresaNombre: string;
      planNombre: string;
      venceEl: string;
      monto: number;
      mensajeExtra?: string;
    }>('auto.abono_vencimiento', async (_ev, p) => {
      const montoFmt = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(p.monto);
      const { html, texto } = armarHtmlCorreoAuto({
        empresaNombre: p.empresaNombre,
        titulo: 'Tu abono está próximo a vencer',
        parrafos: [
          `Hola ${p.clienteNombre}, te avisamos que tu abono "${p.planNombre}" en ${p.empresaNombre} vence el ${p.venceEl}.`,
          `Valor de renovación: ${montoFmt}. Podés acercarte o escribirnos para renovarlo sin interrupciones.`,
        ],
        notaExtra: p.mensajeExtra,
      });
      return this.enviarCorreo(p.para, `Renovación de abono · ${p.empresaNombre}`, html, texto);
    });

    this.eventos?.registrar<{
      para: string[];
      empresaNombre: string;
      umbral: number;
      productos: { nombre: string; stock: number }[];
    }>('auto.stock_minimo', async (_ev, p) => {
      if (!p.para.length) return { resultado: 'omitido', detalle: 'Sin email destino configurado' };
      const lista = p.productos
        .slice(0, 15)
        .map((x) => `${x.nombre} (stock: ${x.stock})`)
        .join(' · ');
      const extra = p.productos.length > 15 ? `y ${p.productos.length - 15} productos más.` : '';
      const { html, texto } = armarHtmlCorreoAuto({
        empresaNombre: p.empresaNombre,
        titulo: `Alerta de stock bajo (${p.productos.length} productos)`,
        parrafos: [
          `Los siguientes productos alcanzaron o bajaron del umbral configurado (${p.umbral} unidades):`,
          `${lista}${extra ? ` ${extra}` : ''}`,
          'Revisá Inventario o Compras en Analítica 360 para reponer a tiempo.',
        ],
      });
      return this.enviarCorreo(p.para, `Stock bajo (${p.productos.length}) · ${p.empresaNombre}`, html, texto);
    });

    this.eventos?.registrar<{
      para: string;
      clienteNombre: string;
      empresaNombre: string;
      diasSinCompra: number;
      mensajeExtra?: string;
    }>('auto.cliente_inactivo', async (_ev, p) => {
      const { html, texto } = armarHtmlCorreoAuto({
        empresaNombre: p.empresaNombre,
        titulo: `Te extrañamos en ${p.empresaNombre}`,
        parrafos: [
          `Hola ${p.clienteNombre}, hace más de ${p.diasSinCompra} días que no te vemos por ${p.empresaNombre}.`,
          'Queríamos saludarte y contarte que tenemos novedades disponibles cuando necesites.',
        ],
        notaExtra: p.mensajeExtra,
      });
      return this.enviarCorreo(p.para, `Novedades de ${p.empresaNombre}`, html, texto);
    });
  }

  private async enviarCorreo(para: string | string[], asunto: string, html: string, texto: string): Promise<ResultadoManejador> {
    if (!this.correo) return { resultado: 'sin_servicio', detalle: 'CorreoService no disponible' };
    const res = await this.correo.enviar({ para, asunto, html, texto });
    if (res.ok) {
      const dest = Array.isArray(para) ? para.join(', ') : para;
      return { resultado: 'ok', detalle: `email a ${dest}` };
    }
    if (res.sinClave) return { resultado: 'sin_servicio', detalle: res.error };
    if (!res.temporal) throw new ErrorEventoDefinitivo(res.error);
    throw new Error(res.error);
  }

  async listar(empresaId: string): Promise<RecetaEstado[]> {
    const hace30 = new Date(Date.now() - 30 * 86_400_000);
    const [filas, eventos] = await Promise.all([
      this.prisma.automatizacion.findMany({ where: { empresaId } }),
      this.prisma.evento.findMany({
        where: { empresaId, tipo: { startsWith: 'auto.' }, creadoEn: { gte: hace30 } },
        select: { tipo: true, estado: true, creadoEn: true },
        orderBy: { creadoEn: 'desc' },
      }),
    ]);

    const porReceta = new Map(filas.map((f) => [f.receta, f]));
    return RECETAS_AUTOMATIZACION.map((def) => {
      const fila = porReceta.get(def.id);
      const evs = eventos.filter((e) => e.tipo === def.tipoEvento);
      return {
        ...def,
        activa: fila?.activa ?? false,
        config: normalizarConfigReceta(def.id, fila?.config ?? def.configDefault),
        updatedAt: fila?.updatedAt.toISOString() ?? null,
        ultimaEjecucion: evs[0]?.creadoEn.toISOString() ?? null,
        enviados30d: evs.filter((e) => e.estado === 'hecho').length,
      };
    });
  }

  async actualizar(empresaId: string, recetaRaw: string, input: ActualizarAutomatizacionInput): Promise<RecetaEstado> {
    const def = obtenerRecetaDefinicion(recetaRaw);
    if (!def) throw new BadRequestException('Receta de automatización desconocida');

    const existente = await this.prisma.automatizacion.findUnique({
      where: { empresaId_receta: { empresaId, receta: def.id } },
    });

    const configBase = input.config !== undefined ? input.config : (existente?.config ?? def.configDefault);
    let configValidada: Record<string, unknown>;
    try {
      configValidada = validarConfigReceta(def.id, configBase);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : 'Configuración inválida');
    }

    const activa = input.activa ?? existente?.activa ?? false;
    await this.prisma.automatizacion.upsert({
      where: { empresaId_receta: { empresaId, receta: def.id } },
      create: {
        empresaId,
        receta: def.id,
        activa,
        config: configValidada as Prisma.InputJsonValue,
      },
      update: {
        activa,
        config: configValidada as Prisma.InputJsonValue,
      },
    });

    const todas = await this.listar(empresaId);
    return todas.find((r) => r.id === def.id)!;
  }

  async historial(empresaId: string, limite = 50): Promise<{
    resumen: { enviados: number; pendientes: number; fallos: number };
    items: HistorialAutomatizacionItem[];
  }> {
    const hace30 = new Date(Date.now() - 30 * 86_400_000);
    const [items, agrupado] = await Promise.all([
      this.prisma.evento.findMany({
        where: { empresaId, tipo: { startsWith: 'auto.' } },
        orderBy: { creadoEn: 'desc' },
        take: limite,
        include: { ejecuciones: { orderBy: { intento: 'desc' }, take: 1 } },
      }),
      this.prisma.evento.groupBy({
        by: ['estado'],
        where: { empresaId, tipo: { startsWith: 'auto.' }, creadoEn: { gte: hace30 } },
        _count: { _all: true },
      }),
    ]);

    const tituloPorTipo = new Map(RECETAS_AUTOMATIZACION.map((r) => [r.tipoEvento as string, r.titulo]));
    const conteo = new Map(agrupado.map((g) => [g.estado, g._count._all]));

    return {
      resumen: {
        enviados: conteo.get('hecho') ?? 0,
        pendientes: (conteo.get('pendiente') ?? 0) + (conteo.get('procesando') ?? 0),
        fallos: (conteo.get('fallo') ?? 0) + (conteo.get('descartado') ?? 0),
      },
      items: items.map((ev) => ({
        id: ev.id,
        tipo: ev.tipo,
        recetaTitulo: tituloPorTipo.get(ev.tipo) ?? ev.tipo,
        estado: ev.estado,
        intentos: ev.intentos,
        ultimoError: ev.ultimoError,
        creadoEn: ev.creadoEn.toISOString(),
        procesadoEn: ev.procesadoEn?.toISOString() ?? null,
        detalle: ev.ejecuciones[0]?.detalle ?? null,
      })),
    };
  }

  /** Evalúa todas las automatizaciones activas de todas las empresas activas. */
  async evaluarTodasActivas(ahora: Date = new Date()): Promise<number> {
    const activas = await this.prisma.automatizacion.findMany({
      where: { activa: true },
      select: { empresaId: true, receta: true, config: true },
    });
    if (!activas.length) return 0;

    const empresaIds = [...new Set(activas.map((a) => a.empresaId))];
    const empresas = await this.prisma.empresa.findMany({
      where: { id: { in: empresaIds }, activo: true, deletedAt: null, bajaEjecutadaEn: null },
      select: { id: true, nombre: true },
    });
    const empresaPorId = new Map(empresas.map((e) => [e.id, e]));

    let encolados = 0;
    for (const a of activas) {
      const emp = empresaPorId.get(a.empresaId);
      if (!emp) continue;
      const def = obtenerRecetaDefinicion(a.receta);
      if (!def) continue;
      try {
        const cfg = normalizarConfigReceta(def.id, a.config);
        encolados += await this.evaluarRecetaEmpresa(emp.id, emp.nombre, def.id, cfg, ahora);
      } catch (e) {
        this.logger.warn(`Error evaluando ${def.id} en empresa ${emp.id}: ${(e as Error).message}`);
      }
    }
    return encolados;
  }

  /** Ejecución manual bajo demanda para una receta puntual de la empresa. */
  async ejecutarManual(empresaId: string, recetaRaw: string, ahora: Date = new Date()): Promise<{ encolados: number }> {
    const def = obtenerRecetaDefinicion(recetaRaw);
    if (!def) throw new BadRequestException('Receta de automatización desconocida');

    const [emp, fila] = await Promise.all([
      this.prisma.empresa.findUnique({ where: { id: empresaId }, select: { id: true, nombre: true, deletedAt: true } }),
      this.prisma.automatizacion.findUnique({ where: { empresaId_receta: { empresaId, receta: def.id } } }),
    ]);
    if (!emp || emp.deletedAt) throw new BadRequestException('Empresa no encontrada');

    const cfg = normalizarConfigReceta(def.id, fila?.config ?? def.configDefault);
    const encolados = await this.evaluarRecetaEmpresa(emp.id, emp.nombre, def.id, cfg, ahora);
    return { encolados };
  }

  private async evaluarRecetaEmpresa(
    empresaId: string,
    empresaNombre: string,
    receta: RecetaId,
    config: Record<string, unknown>,
    ahora: Date,
  ): Promise<number> {
    if (!this.eventos) return 0;
    switch (receta) {
      case 'turnos_recordatorio_email':
        return this.evaluarTurnos(empresaId, empresaNombre, config, ahora);
      case 'presupuesto_seguimiento_email':
        return this.evaluarPresupuestos(empresaId, empresaNombre, config, ahora);
      case 'abono_vencimiento_email':
        return this.evaluarAbonos(empresaId, empresaNombre, config, ahora);
      case 'stock_minimo_alerta_email':
        return this.evaluarStockMinimo(empresaId, empresaNombre, config, ahora);
      case 'cliente_inactivo_email':
        return this.evaluarClientesInactivos(empresaId, empresaNombre, config, ahora);
    }
  }

  private async evaluarTurnos(
    empresaId: string,
    empresaNombre: string,
    config: Record<string, unknown>,
    ahora: Date,
  ): Promise<number> {
    const horasAntes = Number(config.horasAntes ?? 24);
    const mensajeExtra = String(config.mensajeExtra ?? '');
    const limite = new Date(ahora.getTime() + horasAntes * 3_600_000);

    const turnos = await this.prisma.turno.findMany({
      where: {
        empresaId,
        estado: { in: ['reservado', 'confirmado'] },
        recordadoEn: null,
        clienteId: { not: null },
        inicio: { gte: ahora, lte: limite },
      },
      take: 50,
    });
    if (!turnos.length) return 0;

    const clienteIds = [...new Set(turnos.map((t) => t.clienteId!).filter(Boolean))];
    const recursoIds = [...new Set(turnos.map((t) => t.recursoId))];
    const servicioIds = [...new Set(turnos.map((t) => t.servicioId).filter((x): x is string => Boolean(x)))];

    const [clientes, recursos, servicios] = await Promise.all([
      this.prisma.cliente.findMany({
        where: { id: { in: clienteIds }, empresaId, deletedAt: null, email: { not: null } },
        select: { id: true, nombre: true, email: true },
      }),
      this.prisma.agendaRecurso.findMany({
        where: { id: { in: recursoIds }, empresaId },
        select: { id: true, nombre: true },
      }),
      servicioIds.length
        ? this.prisma.producto.findMany({ where: { id: { in: servicioIds }, empresaId }, select: { id: true, nombre: true } })
        : Promise.resolve([]),
    ]);

    const cliMap = new Map(clientes.map((c) => [c.id, c]));
    const recMap = new Map(recursos.map((r) => [r.id, r.nombre]));
    const srvMap = new Map(servicios.map((s) => [s.id, s.nombre]));

    let encolados = 0;
    for (const t of turnos) {
      const cli = t.clienteId ? cliMap.get(t.clienteId) : null;
      const email = cli?.email?.trim();
      if (!email) continue;

      const r = await this.eventos!.emitir(this.prisma, {
        empresaId,
        tipo: 'auto.turno_recordatorio',
        clave: `auto:turno-rec:${t.id}`,
        payload: {
          empresaId,
          turnoId: t.id,
          para: email,
          clienteNombre: cli?.nombre ?? t.clienteNombre ?? 'Cliente',
          empresaNombre,
          inicioIso: t.inicio.toISOString(),
          servicioNombre: (t.servicioId ? srvMap.get(t.servicioId) : null) ?? 'Turno agendado',
          recursoNombre: recMap.get(t.recursoId) ?? 'Equipo',
          mensajeExtra,
        },
      });
      if (r) encolados++;
    }
    return encolados;
  }

  private async evaluarPresupuestos(
    empresaId: string,
    empresaNombre: string,
    config: Record<string, unknown>,
    ahora: Date,
  ): Promise<number> {
    const dias = Number(config.diasSinRespuesta ?? 3);
    const mensajeExtra = String(config.mensajeExtra ?? '');
    const corteCreacion = new Date(ahora.getTime() - dias * 86_400_000);
    const hoyDate = new Date(`${fechaIsoAR(ahora)}T00:00:00Z`);

    const presupuestos = await this.prisma.presupuesto.findMany({
      where: {
        empresaId,
        estado: 'pendiente',
        deletedAt: null,
        clienteId: { not: null },
        fecha: { lte: corteCreacion },
        validoHasta: { gte: hoyDate },
      },
      take: 50,
    });
    if (!presupuestos.length) return 0;

    const clienteIds = [...new Set(presupuestos.map((p) => p.clienteId!).filter(Boolean))];
    const clientes = await this.prisma.cliente.findMany({
      where: { id: { in: clienteIds }, empresaId, deletedAt: null, email: { not: null } },
      select: { id: true, nombre: true, email: true },
    });
    const cliMap = new Map(clientes.map((c) => [c.id, c]));

    let encolados = 0;
    for (const p of presupuestos) {
      const cli = p.clienteId ? cliMap.get(p.clienteId) : null;
      const email = cli?.email?.trim();
      if (!email) continue;

      const numero = `P-${String(p.numero).padStart(6, '0')}`;
      const validoHasta = p.validoHasta.toISOString().slice(0, 10).split('-').reverse().join('/');
      const r = await this.eventos!.emitir(this.prisma, {
        empresaId,
        tipo: 'auto.presupuesto_seguimiento',
        clave: `auto:pres-seg:${p.id}`,
        payload: {
          para: email,
          clienteNombre: cli?.nombre ?? p.clienteNombre ?? 'Cliente',
          empresaNombre,
          numero,
          validoHasta,
          mensajeExtra,
        },
      });
      if (r) encolados++;
    }
    return encolados;
  }

  private async evaluarAbonos(
    empresaId: string,
    empresaNombre: string,
    config: Record<string, unknown>,
    ahora: Date,
  ): Promise<number> {
    const diasAntes = Number(config.diasAntes ?? 3);
    const mensajeExtra = String(config.mensajeExtra ?? '');
    const hoyStr = fechaIsoAR(ahora);
    const desde = new Date(`${hoyStr}T00:00:00Z`);
    const hasta = new Date(desde.getTime() + diasAntes * 86_400_000);

    const abonos = await this.prisma.abono.findMany({
      where: { empresaId, estado: 'activo' },
      include: {
        plan: { select: { nombre: true } },
        periodos: { orderBy: { hasta: 'desc' }, take: 1 },
      },
      take: 100,
    });
    if (!abonos.length) return 0;

    const porVencer = abonos.filter((a) => {
      const ult = a.periodos[0];
      return ult && ult.hasta >= desde && ult.hasta <= hasta;
    });
    if (!porVencer.length) return 0;

    const clienteIds = [...new Set(porVencer.map((a) => a.clienteId))];
    const clientes = await this.prisma.cliente.findMany({
      where: { id: { in: clienteIds }, empresaId, deletedAt: null, email: { not: null } },
      select: { id: true, nombre: true, email: true },
    });
    const cliMap = new Map(clientes.map((c) => [c.id, c]));

    let encolados = 0;
    for (const a of porVencer) {
      const cli = cliMap.get(a.clienteId);
      const email = cli?.email?.trim();
      const periodo = a.periodos[0];
      if (!email || !periodo) continue;

      const venceEl = periodo.hasta.toISOString().slice(0, 10).split('-').reverse().join('/');
      const r = await this.eventos!.emitir(this.prisma, {
        empresaId,
        tipo: 'auto.abono_vencimiento',
        clave: `auto:abono-venc:${periodo.id}`,
        payload: {
          para: email,
          clienteNombre: cli?.nombre ?? 'Cliente',
          empresaNombre,
          planNombre: a.plan.nombre,
          venceEl,
          monto: a.precio.toNumber(),
          mensajeExtra,
        },
      });
      if (r) encolados++;
    }
    return encolados;
  }

  private async evaluarStockMinimo(
    empresaId: string,
    empresaNombre: string,
    config: Record<string, unknown>,
    ahora: Date,
  ): Promise<number> {
    const cfgEmpresa = await this.prisma.configuracionEmpresa.findUnique({ where: { empresaId } });
    const inv = cfgEmpresa?.inventario as Record<string, unknown> | null;
    const umbralRaw = Number(inv?.umbral_stock_bajo);
    const umbral = Number.isFinite(umbralRaw) && umbralRaw >= 0 ? umbralRaw : 5;

    const filas = await this.prisma.$queryRaw<{ nombre: string; stock: string }[]>(Prisma.sql`
      SELECT
        p.nombre,
        COALESCE((
          SELECT SUM(m.cantidad * m.signo) FROM movimientos_inventario m
          WHERE m.producto_id = p.id AND m.empresa_id = ${empresaId}::uuid AND m.deleted_at IS NULL
        ), 0) AS stock
      FROM productos p
      WHERE p.empresa_id = ${empresaId}::uuid AND p.deleted_at IS NULL AND p.activo = true AND NOT p.es_servicio
    `);

    const bajos = filas
      .map((f) => ({ nombre: f.nombre, stock: Number(f.stock) }))
      .filter((f) => f.stock <= umbral)
      .sort((a, b) => a.stock - b.stock);

    if (!bajos.length) return 0;

    const emailConfig = String(config.emailDestino ?? '').trim();
    let para: string[];
    if (emailConfig) {
      para = [emailConfig];
    } else {
      const duenos = await this.prisma.usuario.findMany({
        where: { empresaId, rolCrudo: 'dueno', activo: true, deletedAt: null },
        select: { email: true },
      });
      para = duenos.map((d) => d.email.trim()).filter(Boolean);
    }
    if (!para.length) return 0;

    const hoyStr = fechaIsoAR(ahora);
    const r = await this.eventos!.emitir(this.prisma, {
      empresaId,
      tipo: 'auto.stock_minimo',
      clave: `auto:stock-min:${hoyStr}`,
      payload: {
        para,
        empresaNombre,
        umbral,
        productos: bajos,
      },
    });
    return r ? 1 : 0;
  }

  private async evaluarClientesInactivos(
    empresaId: string,
    empresaNombre: string,
    config: Record<string, unknown>,
    ahora: Date,
  ): Promise<number> {
    const dias = Number(config.diasInactividad ?? 60);
    const mensajeExtra = String(config.mensajeExtra ?? '');
    const corte = new Date(ahora.getTime() - dias * 86_400_000);
    const mesActual = fechaIsoAR(ahora).slice(0, 7);

    const candidatos = await this.prisma.$queryRaw<{ id: string; nombre: string; email: string }[]>(Prisma.sql`
      SELECT c.id, c.nombre, c.email
      FROM clientes c
      LEFT JOIN ventas v ON v.cliente_id = c.id AND v.empresa_id = ${empresaId}::uuid AND v.deleted_at IS NULL
      WHERE c.empresa_id = ${empresaId}::uuid
        AND c.deleted_at IS NULL
        AND c.email IS NOT NULL
        AND trim(c.email) <> ''
        AND c.created_at <= ${corte}
      GROUP BY c.id, c.nombre, c.email
      HAVING COALESCE(MAX(v.fecha), c.created_at) <= ${corte}
      LIMIT 30
    `);
    if (!candidatos.length) return 0;

    let encolados = 0;
    for (const c of candidatos) {
      const r = await this.eventos!.emitir(this.prisma, {
        empresaId,
        tipo: 'auto.cliente_inactivo',
        clave: `auto:cli-inact:${c.id}:${mesActual}`,
        payload: {
          para: c.email.trim(),
          clienteNombre: c.nombre,
          empresaNombre,
          diasSinCompra: dias,
          mensajeExtra,
        },
      });
      if (r) encolados++;
    }
    return encolados;
  }
}
