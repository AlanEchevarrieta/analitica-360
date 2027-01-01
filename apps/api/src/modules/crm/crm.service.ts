import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';
import { fechaHoyAR } from '../analytics/analytics.util.js';
import type {
  ActualizarOportunidadInput,
  ActualizarTareaInput,
  CrearOportunidadInput,
  CrearTareaInput,
  MoverEtapaInput,
  VincularDocumentoInput,
} from './crm.dto.js';
import {
  calcularMetricasEmbudo,
  esEtapaCerrada,
  ETAPAS_CRM,
  probabilidadPorDefecto,
  tareaEstaVencida,
  type EtapaCrm,
  type MetricasEmbudo,
} from './crm.util.js';

export interface OportunidadVista {
  id: string;
  titulo: string;
  clienteId: string | null;
  clienteNombre: string | null;
  contactoNombre: string | null;
  contactoTelefono: string | null;
  contactoEmail: string | null;
  etapa: EtapaCrm;
  valorEstimado: number;
  probabilidad: number;
  origen: string | null;
  responsableId: string | null;
  responsableNombre: string | null;
  cierreEstimado: string | null;
  motivoPerdida: string | null;
  notas: string | null;
  presupuestoId: string | null;
  ventaId: string | null;
  cerradoEn: string | null;
  createdAt: string;
  updatedAt: string;
  tareasPendientes: number;
  tareasVencidas: number;
}

export interface TareaVista {
  id: string;
  oportunidadId: string;
  oportunidadTitulo: string;
  oportunidadEtapa: EtapaCrm;
  clienteNombre: string;
  titulo: string;
  tipo: string;
  venceEn: string | null;
  vencida: boolean;
  completada: boolean;
  completadaEn: string | null;
  asignadoId: string | null;
  asignadoNombre: string | null;
  createdAt: string;
}

const fechaStr = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

@Injectable()
export class CrmService {
  constructor(private readonly prisma: PrismaService) {}

  async tablero(
    empresaId: string,
    filtros: { q?: string; responsableId?: string; origen?: string; incluirCerradas?: boolean },
  ): Promise<{
    metricas: MetricasEmbudo;
    columnas: {
      id: EtapaCrm;
      nombre: string;
      probabilidadDefault: number;
      esCerrada: boolean;
      totalValor: number;
      items: OportunidadVista[];
    }[];
    responsables: { id: string; nombre: string }[];
  }> {
    const hoy = fechaHoyAR();
    const [oportunidades, usuarios] = await Promise.all([
      this.prisma.oportunidad.findMany({
        where: {
          empresaId,
          deletedAt: null,
          ...(filtros.responsableId ? { responsableId: filtros.responsableId } : {}),
          ...(filtros.origen ? { origen: filtros.origen } : {}),
        },
        include: {
          cliente: { select: { id: true, nombre: true, telefono: true, email: true } },
          responsable: { select: { id: true, nombre: true } },
          tareas: { where: { completada: false }, select: { id: true, venceEn: true } },
        },
        orderBy: [{ updatedAt: 'desc' }],
      }),
      this.prisma.usuario.findMany({
        where: { empresaId, activo: true, deletedAt: null },
        select: { id: true, nombre: true },
        orderBy: { nombre: 'asc' },
      }),
    ]);

    const q = (filtros.q ?? '').trim().toLowerCase();
    const filtradas = q
      ? oportunidades.filter((o) => {
          const cli = o.cliente?.nombre ?? o.contactoNombre ?? '';
          const tel = o.cliente?.telefono ?? o.contactoTelefono ?? '';
          return (
            o.titulo.toLowerCase().includes(q) ||
            cli.toLowerCase().includes(q) ||
            tel.toLowerCase().includes(q)
          );
        })
      : oportunidades;

    const vistas: OportunidadVista[] = filtradas.map((o) => {
      const tareasVencidas = o.tareas.filter((t) =>
        tareaEstaVencida(fechaStr(t.venceEn), false, hoy),
      ).length;
      return {
        id: o.id,
        titulo: o.titulo,
        clienteId: o.clienteId,
        clienteNombre: o.cliente?.nombre ?? null,
        contactoNombre: o.contactoNombre,
        contactoTelefono: o.contactoTelefono ?? o.cliente?.telefono ?? null,
        contactoEmail: o.contactoEmail ?? o.cliente?.email ?? null,
        etapa: o.etapa as EtapaCrm,
        valorEstimado: o.valorEstimado.toNumber(),
        probabilidad: o.probabilidad,
        origen: o.origen,
        responsableId: o.responsableId,
        responsableNombre: o.responsable?.nombre ?? null,
        cierreEstimado: fechaStr(o.cierreEstimado),
        motivoPerdida: o.motivoPerdida,
        notas: o.notas,
        presupuestoId: o.presupuestoId,
        ventaId: o.ventaId,
        cerradoEn: o.cerradoEn?.toISOString() ?? null,
        createdAt: o.createdAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
        tareasPendientes: o.tareas.length,
        tareasVencidas,
      };
    });

    const metricas = calcularMetricasEmbudo(vistas);
    const etapasVisibles = filtros.incluirCerradas === false
      ? ETAPAS_CRM.filter((e) => !e.esCerrada)
      : ETAPAS_CRM;

    const columnas = etapasVisibles.map((e) => {
      const items = vistas.filter((v) => v.etapa === e.id);
      const totalValor = items.reduce((s, x) => s + x.valorEstimado, 0);
      return {
        ...e,
        totalValor: Math.round(totalValor * 100) / 100,
        items,
      };
    });

    return { metricas, columnas, responsables: usuarios };
  }

  async detalle(empresaId: string, id: string) {
    const hoy = fechaHoyAR();
    const o = await this.prisma.oportunidad.findFirst({
      where: { id, empresaId, deletedAt: null },
      include: {
        cliente: { select: { id: true, nombre: true, telefono: true, email: true } },
        responsable: { select: { id: true, nombre: true } },
        tareas: {
          include: { asignado: { select: { id: true, nombre: true } } },
          orderBy: [{ completada: 'asc' }, { venceEn: 'asc' }, { createdAt: 'desc' }],
        },
      },
    });
    if (!o) throw new NotFoundException('Oportunidad no encontrada');

    return {
      id: o.id,
      titulo: o.titulo,
      clienteId: o.clienteId,
      clienteNombre: o.cliente?.nombre ?? null,
      contactoNombre: o.contactoNombre,
      contactoTelefono: o.contactoTelefono ?? o.cliente?.telefono ?? null,
      contactoEmail: o.contactoEmail ?? o.cliente?.email ?? null,
      etapa: o.etapa as EtapaCrm,
      valorEstimado: o.valorEstimado.toNumber(),
      probabilidad: o.probabilidad,
      origen: o.origen,
      responsableId: o.responsableId,
      responsableNombre: o.responsable?.nombre ?? null,
      cierreEstimado: fechaStr(o.cierreEstimado),
      motivoPerdida: o.motivoPerdida,
      notas: o.notas,
      presupuestoId: o.presupuestoId,
      ventaId: o.ventaId,
      cerradoEn: o.cerradoEn?.toISOString() ?? null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      tareas: o.tareas.map((t) => {
        const vence = fechaStr(t.venceEn);
        return {
          id: t.id,
          oportunidadId: o.id,
          oportunidadTitulo: o.titulo,
          oportunidadEtapa: o.etapa as EtapaCrm,
          clienteNombre: o.cliente?.nombre ?? o.contactoNombre ?? 'Sin contacto',
          titulo: t.titulo,
          tipo: t.tipo,
          venceEn: vence,
          vencida: tareaEstaVencida(vence, t.completada, hoy),
          completada: t.completada,
          completadaEn: t.completadaEn?.toISOString() ?? null,
          asignadoId: t.asignadoId,
          asignadoNombre: t.asignado?.nombre ?? null,
          createdAt: t.createdAt.toISOString(),
        };
      }),
    };
  }

  async crear(empresaId: string, usuarioId: string, input: CrearOportunidadInput) {
    await this.validarReferencias(empresaId, input.clienteId, input.responsableId);
    const etapa: EtapaCrm = input.etapa ?? 'nuevo';
    const probabilidad = input.probabilidad ?? probabilidadPorDefecto(etapa);

    const creada = await this.prisma.oportunidad.create({
      data: {
        empresaId,
        titulo: input.titulo,
        clienteId: input.clienteId ?? null,
        contactoNombre: input.contactoNombre?.trim() || null,
        contactoTelefono: input.contactoTelefono?.trim() || null,
        contactoEmail: input.contactoEmail?.trim() || null,
        etapa,
        valorEstimado: new Prisma.Decimal(input.valorEstimado ?? 0),
        probabilidad,
        origen: input.origen ?? null,
        responsableId: input.responsableId === undefined ? usuarioId : input.responsableId,
        cierreEstimado: input.cierreEstimado ? new Date(`${input.cierreEstimado}T00:00:00Z`) : null,
        notas: input.notas?.trim() || null,
        cerradoEn: esEtapaCerrada(etapa) ? new Date() : null,
      },
    });
    return this.detalle(empresaId, creada.id);
  }

  async actualizar(empresaId: string, id: string, input: ActualizarOportunidadInput) {
    const actual = await this.prisma.oportunidad.findFirst({ where: { id, empresaId, deletedAt: null } });
    if (!actual) throw new NotFoundException('Oportunidad no encontrada');
    await this.validarReferencias(empresaId, input.clienteId, input.responsableId);

    const nuevaEtapa = (input.etapa ?? actual.etapa) as EtapaCrm;
    const cambioEtapa = input.etapa !== undefined && input.etapa !== actual.etapa;
    const probabilidad =
      input.probabilidad !== undefined
        ? input.probabilidad
        : cambioEtapa
          ? probabilidadPorDefecto(nuevaEtapa)
          : actual.probabilidad;

    await this.prisma.oportunidad.update({
      where: { id },
      data: {
        ...(input.titulo !== undefined ? { titulo: input.titulo } : {}),
        ...(input.clienteId !== undefined ? { clienteId: input.clienteId } : {}),
        ...(input.contactoNombre !== undefined ? { contactoNombre: input.contactoNombre?.trim() || null } : {}),
        ...(input.contactoTelefono !== undefined ? { contactoTelefono: input.contactoTelefono?.trim() || null } : {}),
        ...(input.contactoEmail !== undefined ? { contactoEmail: input.contactoEmail?.trim() || null } : {}),
        ...(input.etapa !== undefined ? { etapa: nuevaEtapa } : {}),
        ...(input.valorEstimado !== undefined ? { valorEstimado: new Prisma.Decimal(input.valorEstimado) } : {}),
        probabilidad,
        ...(input.origen !== undefined ? { origen: input.origen } : {}),
        ...(input.responsableId !== undefined ? { responsableId: input.responsableId } : {}),
        ...(input.cierreEstimado !== undefined
          ? { cierreEstimado: input.cierreEstimado ? new Date(`${input.cierreEstimado}T00:00:00Z`) : null }
          : {}),
        ...(input.motivoPerdida !== undefined ? { motivoPerdida: input.motivoPerdida?.trim() || null } : {}),
        ...(input.notas !== undefined ? { notas: input.notas?.trim() || null } : {}),
        ...(cambioEtapa ? { cerradoEn: esEtapaCerrada(nuevaEtapa) ? new Date() : null } : {}),
      },
    });
    return this.detalle(empresaId, id);
  }

  async moverEtapa(empresaId: string, id: string, input: MoverEtapaInput) {
    const actual = await this.prisma.oportunidad.findFirst({ where: { id, empresaId, deletedAt: null } });
    if (!actual) throw new NotFoundException('Oportunidad no encontrada');

    const cerrada = esEtapaCerrada(input.etapa);
    await this.prisma.oportunidad.update({
      where: { id },
      data: {
        etapa: input.etapa,
        probabilidad: probabilidadPorDefecto(input.etapa),
        cerradoEn: cerrada ? new Date() : null,
        motivoPerdida: input.etapa === 'perdido' ? (input.motivoPerdida?.trim() || actual.motivoPerdida) : null,
      },
    });
    return this.detalle(empresaId, id);
  }

  async eliminar(empresaId: string, id: string) {
    const actual = await this.prisma.oportunidad.findFirst({ where: { id, empresaId, deletedAt: null } });
    if (!actual) throw new NotFoundException('Oportunidad no encontrada');
    await this.prisma.oportunidad.update({ where: { id }, data: { deletedAt: new Date() } });
    return { ok: true };
  }

  async listarTareas(empresaId: string, soloPendientes = true): Promise<TareaVista[]> {
    const hoy = fechaHoyAR();
    const tareas = await this.prisma.oportunidadTarea.findMany({
      where: {
        empresaId,
        ...(soloPendientes ? { completada: false } : {}),
        oportunidad: { deletedAt: null },
      },
      include: {
        oportunidad: {
          select: {
            id: true,
            titulo: true,
            etapa: true,
            contactoNombre: true,
            cliente: { select: { nombre: true } },
          },
        },
        asignado: { select: { id: true, nombre: true } },
      },
      orderBy: [{ completada: 'asc' }, { venceEn: 'asc' }, { createdAt: 'desc' }],
      take: 100,
    });

    return tareas.map((t) => {
      const vence = fechaStr(t.venceEn);
      return {
        id: t.id,
        oportunidadId: t.oportunidad.id,
        oportunidadTitulo: t.oportunidad.titulo,
        oportunidadEtapa: t.oportunidad.etapa as EtapaCrm,
        clienteNombre: t.oportunidad.cliente?.nombre ?? t.oportunidad.contactoNombre ?? 'Sin contacto',
        titulo: t.titulo,
        tipo: t.tipo,
        venceEn: vence,
        vencida: tareaEstaVencida(vence, t.completada, hoy),
        completada: t.completada,
        completadaEn: t.completadaEn?.toISOString() ?? null,
        asignadoId: t.asignadoId,
        asignadoNombre: t.asignado?.nombre ?? null,
        createdAt: t.createdAt.toISOString(),
      };
    });
  }

  async crearTarea(empresaId: string, usuarioId: string, oportunidadId: string, input: CrearTareaInput) {
    const op = await this.prisma.oportunidad.findFirst({ where: { id: oportunidadId, empresaId, deletedAt: null } });
    if (!op) throw new NotFoundException('Oportunidad no encontrada');
    if (input.asignadoId) await this.validarReferencias(empresaId, undefined, input.asignadoId);

    await this.prisma.oportunidadTarea.create({
      data: {
        empresaId,
        oportunidadId,
        titulo: input.titulo,
        tipo: input.tipo,
        venceEn: input.venceEn ? new Date(`${input.venceEn}T00:00:00Z`) : null,
        asignadoId: input.asignadoId === undefined ? usuarioId : input.asignadoId,
      },
    });
    return this.detalle(empresaId, oportunidadId);
  }

  async actualizarTarea(empresaId: string, tareaId: string, input: ActualizarTareaInput) {
    const t = await this.prisma.oportunidadTarea.findFirst({ where: { id: tareaId, empresaId } });
    if (!t) throw new NotFoundException('Tarea no encontrada');

    await this.prisma.oportunidadTarea.update({
      where: { id: tareaId },
      data: {
        ...(input.titulo !== undefined ? { titulo: input.titulo } : {}),
        ...(input.venceEn !== undefined
          ? { venceEn: input.venceEn ? new Date(`${input.venceEn}T00:00:00Z`) : null }
          : {}),
        ...(input.completada !== undefined
          ? { completada: input.completada, completadaEn: input.completada ? new Date() : null }
          : {}),
      },
    });
    return this.detalle(empresaId, t.oportunidadId);
  }

  async eliminarTarea(empresaId: string, tareaId: string) {
    const t = await this.prisma.oportunidadTarea.findFirst({ where: { id: tareaId, empresaId } });
    if (!t) throw new NotFoundException('Tarea no encontrada');
    await this.prisma.oportunidadTarea.delete({ where: { id: tareaId } });
    return this.detalle(empresaId, t.oportunidadId);
  }

  /** Si el lead no tiene Cliente vinculado, crea el Cliente con sus datos de contacto y lo asocia. */
  async convertirACliente(empresaId: string, id: string): Promise<{ clienteId: string; clienteNombre: string }> {
    const op = await this.prisma.oportunidad.findFirst({
      where: { id, empresaId, deletedAt: null },
      include: { cliente: { select: { id: true, nombre: true } } },
    });
    if (!op) throw new NotFoundException('Oportunidad no encontrada');
    if (op.cliente) return { clienteId: op.cliente.id, clienteNombre: op.cliente.nombre };

    const nombre = (op.contactoNombre ?? op.titulo).trim().slice(0, 140);
    const nuevo = await this.prisma.$transaction(async (tx) => {
      const cli = await tx.cliente.create({
        data: {
          empresaId,
          nombre,
          telefono: op.contactoTelefono,
          email: op.contactoEmail,
        },
        select: { id: true, nombre: true },
      });
      await tx.oportunidad.update({
        where: { id: op.id },
        data: { clienteId: cli.id },
      });
      return cli;
    });

    return { clienteId: nuevo.id, clienteNombre: nuevo.nombre };
  }

  /** Vincula un presupuesto o venta recién creada y avanza la etapa automáticamente. */
  async vincularDocumento(empresaId: string, id: string, input: VincularDocumentoInput) {
    const op = await this.prisma.oportunidad.findFirst({ where: { id, empresaId, deletedAt: null } });
    if (!op) throw new NotFoundException('Oportunidad no encontrada');

    if (input.presupuestoId) {
      const p = await this.prisma.presupuesto.findFirst({
        where: { id: input.presupuestoId, empresaId, deletedAt: null },
        select: { id: true, clienteId: true },
      });
      if (!p) throw new BadRequestException('Presupuesto inválido');
      await this.prisma.oportunidad.update({
        where: { id },
        data: {
          presupuestoId: p.id,
          ...(p.clienteId && !op.clienteId ? { clienteId: p.clienteId } : {}),
          ...(!esEtapaCerrada(op.etapa as EtapaCrm) && (op.etapa === 'nuevo' || op.etapa === 'contactado')
            ? { etapa: 'presupuestado', probabilidad: probabilidadPorDefecto('presupuestado') }
            : {}),
        },
      });
    }

    if (input.ventaId) {
      const v = await this.prisma.venta.findFirst({
        where: { id: input.ventaId, empresaId, deletedAt: null },
        select: { id: true, clienteId: true },
      });
      if (!v) throw new BadRequestException('Venta inválida');
      await this.prisma.oportunidad.update({
        where: { id },
        data: {
          ventaId: v.id,
          ...(v.clienteId && !op.clienteId ? { clienteId: v.clienteId } : {}),
          etapa: 'ganado',
          probabilidad: 100,
          cerradoEn: new Date(),
        },
      });
    }

    return this.detalle(empresaId, id);
  }

  private async validarReferencias(
    empresaId: string,
    clienteId?: string | null,
    responsableId?: string | null,
  ) {
    if (clienteId) {
      const c = await this.prisma.cliente.findFirst({ where: { id: clienteId, empresaId, deletedAt: null }, select: { id: true } });
      if (!c) throw new BadRequestException('El cliente seleccionado no pertenece a esta empresa');
    }
    if (responsableId) {
      const u = await this.prisma.usuario.findFirst({ where: { id: responsableId, empresaId, activo: true, deletedAt: null }, select: { id: true } });
      if (!u) throw new BadRequestException('El responsable seleccionado no pertenece a esta empresa');
    }
  }
}
