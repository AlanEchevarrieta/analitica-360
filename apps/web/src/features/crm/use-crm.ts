"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { useApiFetch } from "@/hooks/use-api";

export type EtapaCrm =
  | "nuevo"
  | "contactado"
  | "presupuestado"
  | "negociacion"
  | "ganado"
  | "perdido";

export type OrigenCrm = "whatsapp" | "instagram" | "web" | "referido" | "mostrador" | "otro";
export type TipoTareaCrm = "llamar" | "whatsapp" | "email" | "reunion" | "tarea";

export interface MetricasEmbudo {
  abiertasCount: number;
  valorAbierto: number;
  valorPonderado: number;
  ganadasCount: number;
  valorGanado: number;
  perdidasCount: number;
  tasaConversionPct: number;
}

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

export interface ColumnaEmbudo {
  id: EtapaCrm;
  nombre: string;
  probabilidadDefault: number;
  esCerrada: boolean;
  totalValor: number;
  items: OportunidadVista[];
}

export interface EmbudoResp {
  metricas: MetricasEmbudo;
  columnas: ColumnaEmbudo[];
  responsables: { id: string; nombre: string }[];
}

export interface TareaCrmVista {
  id: string;
  oportunidadId: string;
  oportunidadTitulo: string;
  oportunidadEtapa: EtapaCrm;
  clienteNombre: string;
  titulo: string;
  tipo: TipoTareaCrm;
  venceEn: string | null;
  vencida: boolean;
  completada: boolean;
  completadaEn: string | null;
  asignadoId: string | null;
  asignadoNombre: string | null;
  createdAt: string;
}

export interface OportunidadDetalle extends Omit<OportunidadVista, "tareasPendientes" | "tareasVencidas"> {
  tareas: TareaCrmVista[];
}

export const ETAPAS_LISTA: { id: EtapaCrm; nombre: string; color: string }[] = [
  { id: "nuevo", nombre: "Nuevo lead", color: "bg-slate-500/15 text-slate-700 dark:text-slate-300" },
  { id: "contactado", nombre: "Contactado", color: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  { id: "presupuestado", nombre: "Presupuestado", color: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300" },
  { id: "negociacion", nombre: "Negociación", color: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  { id: "ganado", nombre: "Ganado", color: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  { id: "perdido", nombre: "Perdido", color: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
];

export const ORIGENES_LABELS: Record<OrigenCrm, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  web: "Web / Tienda",
  referido: "Referido",
  mostrador: "Mostrador",
  otro: "Otro",
};

export const TAREAS_TIPOS_LABELS: Record<TipoTareaCrm, string> = {
  llamar: "Llamar",
  whatsapp: "WhatsApp",
  email: "Email",
  reunion: "Reunión",
  tarea: "Tarea",
};

export interface FiltrosEmbudo {
  q?: string;
  responsableId?: string;
  origen?: string;
  incluirCerradas?: boolean;
}

export function useEmbudoCrm(filtros: FiltrosEmbudo) {
  const api = useApiFetch();
  const { orgId } = useAuth();
  const qs = new URLSearchParams();
  if (filtros.q?.trim()) qs.set("q", filtros.q.trim());
  if (filtros.responsableId) qs.set("responsableId", filtros.responsableId);
  if (filtros.origen) qs.set("origen", filtros.origen);
  if (filtros.incluirCerradas === false) qs.set("cerradas", "0");
  const query = qs.toString();

  return useQuery({
    queryKey: ["crm-embudo", orgId, query],
    queryFn: () => api<EmbudoResp>(`/crm/embudo${query ? `?${query}` : ""}`),
    enabled: Boolean(orgId),
  });
}

export function useTareasCrm(todas = false) {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({
    queryKey: ["crm-tareas", orgId, todas],
    queryFn: () => api<TareaCrmVista[]>(`/crm/tareas${todas ? "?todas=1" : ""}`),
    enabled: Boolean(orgId),
  });
}

export function useDetalleOportunidad(id: string | null) {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({
    queryKey: ["crm-oportunidad", orgId, id],
    queryFn: () => api<OportunidadDetalle>(`/crm/oportunidades/${id}`),
    enabled: Boolean(orgId && id),
  });
}

export function useAccionesCrm() {
  const api = useApiFetch();
  const { orgId } = useAuth();
  const qc = useQueryClient();

  const invalidar = (oportunidadId?: string) => {
    void qc.invalidateQueries({ queryKey: ["crm-embudo", orgId] });
    void qc.invalidateQueries({ queryKey: ["crm-tareas", orgId] });
    if (oportunidadId) void qc.invalidateQueries({ queryKey: ["crm-oportunidad", orgId, oportunidadId] });
  };

  const crear = useMutation({
    mutationFn: (body: {
      titulo: string;
      clienteId?: string | null;
      contactoNombre?: string | null;
      contactoTelefono?: string | null;
      contactoEmail?: string | null;
      etapa?: EtapaCrm;
      valorEstimado?: number;
      origen?: OrigenCrm | null;
      responsableId?: string | null;
      cierreEstimado?: string | null;
      notas?: string | null;
    }) => api<OportunidadDetalle>("/crm/oportunidades", { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => invalidar(),
  });

  const actualizar = useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      titulo?: string;
      etapa?: EtapaCrm;
      valorEstimado?: number;
      probabilidad?: number;
      origen?: OrigenCrm | null;
      responsableId?: string | null;
      cierreEstimado?: string | null;
      motivoPerdida?: string | null;
      notas?: string | null;
    }) => api<OportunidadDetalle>(`/crm/oportunidades/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: (op) => invalidar(op.id),
  });

  const mover = useMutation({
    mutationFn: ({ id, etapa, motivoPerdida }: { id: string; etapa: EtapaCrm; motivoPerdida?: string | null }) =>
      api<OportunidadDetalle>(`/crm/oportunidades/${id}/mover`, {
        method: "POST",
        body: JSON.stringify({ etapa, motivoPerdida }),
      }),
    onSuccess: (op) => invalidar(op.id),
  });

  const eliminar = useMutation({
    mutationFn: (id: string) => api<{ ok: boolean }>(`/crm/oportunidades/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidar(),
  });

  const crearTarea = useMutation({
    mutationFn: ({
      oportunidadId,
      ...body
    }: {
      oportunidadId: string;
      titulo: string;
      tipo: TipoTareaCrm;
      venceEn?: string | null;
    }) => api<OportunidadDetalle>(`/crm/oportunidades/${oportunidadId}/tareas`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (op) => invalidar(op.id),
  });

  const toggleTarea = useMutation({
    mutationFn: ({ tareaId, completada }: { tareaId: string; completada: boolean }) =>
      api<OportunidadDetalle>(`/crm/tareas/${tareaId}`, { method: "PATCH", body: JSON.stringify({ completada }) }),
    onSuccess: (op) => invalidar(op.id),
  });

  const eliminarTarea = useMutation({
    mutationFn: (tareaId: string) => api<OportunidadDetalle>(`/crm/tareas/${tareaId}`, { method: "DELETE" }),
    onSuccess: (op) => invalidar(op.id),
  });

  const convertirACliente = useMutation({
    mutationFn: (id: string) =>
      api<{ clienteId: string; clienteNombre: string }>(`/crm/oportunidades/${id}/convertir-cliente`, { method: "POST" }),
    onSuccess: (_res, id) => {
      invalidar(id);
      void qc.invalidateQueries({ queryKey: ["clientes", orgId] });
    },
  });

  return { crear, actualizar, mover, eliminar, crearTarea, toggleTarea, eliminarTarea, convertirACliente };
}
