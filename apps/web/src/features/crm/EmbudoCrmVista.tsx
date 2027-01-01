"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckSquare, ChevronDown, ChevronLeft, ChevronRight, Clock, Plus, Square } from "lucide-react";
import { toast } from "sonner";
import { WhatsAppIcon } from "@/components/icons";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { linkWhatsApp } from "@/features/clientes/hooks/use-clientes";
import { formatoPesos } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { NuevaOportunidadDialog } from "./NuevaOportunidadDialog";
import { OportunidadSheet } from "./OportunidadSheet";
import {
  ETAPAS_LISTA,
  ORIGENES_LABELS,
  TAREAS_TIPOS_LABELS,
  useAccionesCrm,
  useEmbudoCrm,
  useTareasCrm,
  type EtapaCrm,
  type FiltrosEmbudo,
  type OportunidadVista,
  type OrigenCrm,
} from "./use-crm";

const ORDEN_ETAPAS: EtapaCrm[] = ["nuevo", "contactado", "presupuestado", "negociacion", "ganado", "perdido"];

function TarjetaOportunidad({
  op,
  onAbrir,
  onMover,
  onDragStart,
}: {
  op: OportunidadVista;
  onAbrir: () => void;
  onMover: (etapa: EtapaCrm) => void;
  onDragStart: (id: string) => void;
}) {
  const idx = ORDEN_ETAPAS.indexOf(op.etapa);
  const etapaAnterior = idx > 0 ? ORDEN_ETAPAS[idx - 1] : null;
  const etapaSiguiente = idx < ORDEN_ETAPAS.length - 1 ? ORDEN_ETAPAS[idx + 1] : null;
  const wa = linkWhatsApp(op.contactoTelefono, `Hola ${op.clienteNombre ?? op.contactoNombre ?? ""}!`);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", op.id);
        onDragStart(op.id);
      }}
      className={cn(
        "flex flex-col gap-2 rounded-xl border bg-card p-3 text-xs shadow-xs transition-colors hover:border-primary/40",
        op.tareasVencidas > 0 && "border-red-500/40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onAbrir} className="min-w-0 flex-1 text-left cursor-pointer">
          <p className="font-semibold leading-snug text-foreground hover:underline">{op.titulo}</p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {op.clienteNombre ?? op.contactoNombre ?? "Lead sin nombre"}
          </p>
        </button>
        {op.responsableNombre && (
          <span
            title={op.responsableNombre}
            className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary"
          >
            {op.responsableNombre.slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 tabular-nums">
        <span className="font-semibold text-foreground">{formatoPesos(op.valorEstimado)}</span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          {op.probabilidad}%
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        {op.origen && (
          <span className="rounded-full border px-1.5 py-0.5 text-muted-foreground">
            {ORIGENES_LABELS[op.origen as OrigenCrm] ?? op.origen}
          </span>
        )}
        {op.tareasVencidas > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-1.5 py-0.5 font-medium text-red-600 dark:text-red-400">
            <Clock className="size-3" aria-hidden /> {op.tareasVencidas} vencida{op.tareasVencidas === 1 ? "" : "s"}
          </span>
        ) : op.tareasPendientes > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-300">
            <CheckSquare className="size-3" aria-hidden /> {op.tareasPendientes} tarea{op.tareasPendientes === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-1 border-t border-border/60 pt-2">
        <div className="flex items-center gap-1">
          {etapaAnterior && (
            <button
              type="button"
              title={`Mover a ${ETAPAS_LISTA.find((e) => e.id === etapaAnterior)?.nombre}`}
              aria-label={`Mover a etapa anterior`}
              onClick={() => onMover(etapaAnterior)}
              className="rounded border px-1.5 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <ChevronLeft className="size-3.5" aria-hidden />
            </button>
          )}
          {etapaSiguiente && (
            <button
              type="button"
              title={`Mover a ${ETAPAS_LISTA.find((e) => e.id === etapaSiguiente)?.nombre}`}
              aria-label={`Mover a etapa siguiente`}
              onClick={() => onMover(etapaSiguiente)}
              className="rounded border px-1.5 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <ChevronRight className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`WhatsApp a ${op.clienteNombre ?? op.contactoNombre ?? op.titulo}`}
              className="rounded p-1 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
            >
              <WhatsAppIcon className="size-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onAbrir}
            className="rounded px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10 cursor-pointer"
          >
            Abrir
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmbudoCrmVista() {
  const [vista, setVista] = useState<"kanban" | "tareas">("kanban");
  const [filtros, setFiltros] = useState<FiltrosEmbudo>({ q: "", responsableId: "", origen: "", incluirCerradas: true });
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [seleccionadaId, setSeleccionadaId] = useState<string | null>(null);
  const [arrastrandoId, setArrastrandoId] = useState<string | null>(null);
  const [columnaHover, setColumnaHover] = useState<EtapaCrm | null>(null);
  const [plegadas, setPlegadas] = useState<Record<string, boolean>>({});

  const embudo = useEmbudoCrm(filtros);
  const tareas = useTareasCrm(false);
  const { mover, toggleTarea } = useAccionesCrm();

  const responsables = embudo.data?.responsables ?? [];
  const metricas = embudo.data?.metricas;

  function moverOportunidad(id: string, etapa: EtapaCrm) {
    mover.mutate(
      { id, etapa },
      { onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo mover") },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href="/clientes" className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label="Volver a clientes">
            <ArrowLeft aria-hidden />
          </Link>
          <div>
            <h1 className="text-xl font-semibold">Embudo CRM</h1>
            <p className="text-sm text-muted-foreground">
              Seguimiento visual de leads, tareas comerciales y paso a presupuesto o venta.
            </p>
          </div>
        </div>
        <Button type="button" onClick={() => setNuevoAbierto(true)}>
          <Plus className="size-4" aria-hidden /> Nueva oportunidad
        </Button>
      </div>

      {/* KPIs resumen */}
      {metricas && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">En juego ({metricas.abiertasCount})</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums">{formatoPesos(metricas.valorAbierto)}</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">Ponderado por prob.</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-primary">{formatoPesos(metricas.valorPonderado)}</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">Ganado ({metricas.ganadasCount})</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatoPesos(metricas.valorGanado)}
            </p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">Tasa de cierre</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums">{metricas.tasaConversionPct}%</p>
          </div>
          <div className="rounded-xl border bg-card p-3 col-span-2 sm:col-span-1">
            <p className="text-[11px] text-muted-foreground">Tareas pendientes</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums">{tareas.data?.length ?? 0}</p>
          </div>
        </div>
      )}

      {/* Barra de vista y filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg border p-1" role="tablist" aria-label="Vista CRM">
          <button
            type="button"
            role="tab"
            aria-selected={vista === "kanban"}
            onClick={() => setVista("kanban")}
            className={cn(
              "rounded-md px-3 py-1 text-sm font-medium transition-colors cursor-pointer",
              vista === "kanban" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            Tablero Kanban
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={vista === "tareas"}
            onClick={() => setVista("tareas")}
            className={cn(
              "rounded-md px-3 py-1 text-sm font-medium transition-colors cursor-pointer",
              vista === "tareas" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            Tareas ({tareas.data?.length ?? 0})
          </button>
        </div>

        {vista === "kanban" && (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Buscar lead o título…"
              aria-label="Buscar oportunidades"
              value={filtros.q ?? ""}
              onChange={(e) => setFiltros((f) => ({ ...f, q: e.target.value }))}
              className="h-8 w-44 text-xs"
            />
            <Select
              aria-label="Filtrar por origen"
              tamano="sm"
              contenedorClassName="w-36"
              value={filtros.origen ?? ""}
              onChange={(e) => setFiltros((f) => ({ ...f, origen: e.target.value }))}
            >
              <option value="">Todos los canales</option>
              {(Object.entries(ORIGENES_LABELS) as [OrigenCrm, string][]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            {responsables.length > 0 && (
              <Select
                aria-label="Filtrar por responsable"
                tamano="sm"
                contenedorClassName="w-40"
                value={filtros.responsableId ?? ""}
                onChange={(e) => setFiltros((f) => ({ ...f, responsableId: e.target.value }))}
              >
                <option value="">Todos los vendedores</option>
                {responsables.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre}
                  </option>
                ))}
              </Select>
            )}
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={filtros.incluirCerradas !== false}
                onChange={(e) => setFiltros((f) => ({ ...f, incluirCerradas: e.target.checked }))}
              />
              Ver cerradas
            </label>
          </div>
        )}
      </div>

      {/* Tablero Kanban */}
      {vista === "kanban" && (
        embudo.isPending ? (
          <CargandoFilas filas={6} />
        ) : embudo.isError ? (
          <ErrorDatos error={embudo.error} onReintentar={() => embudo.refetch()} />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {(embudo.data?.columnas ?? []).map((col) => {
              const cerrada = Boolean(plegadas[col.id]);
              return (
                <div
                  key={col.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (columnaHover !== col.id) setColumnaHover(col.id);
                  }}
                  onDragLeave={() => {
                    if (columnaHover === col.id) setColumnaHover(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData("text/plain") || arrastrandoId;
                    setColumnaHover(null);
                    setArrastrandoId(null);
                    if (id) moverOportunidad(id, col.id);
                  }}
                  className={cn(
                    "flex min-h-40 flex-col gap-2.5 rounded-xl border bg-muted/20 p-2.5 transition-colors",
                    columnaHover === col.id && "border-primary bg-primary/5",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setPlegadas((p) => ({ ...p, [col.id]: !cerrada }))}
                    className="flex flex-col gap-0.5 text-left"
                  >
                    <div className="flex w-full items-center justify-between gap-2 text-xs font-semibold">
                      <span className="flex items-center gap-1">
                        <span className="md:hidden">
                          {cerrada ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                        </span>
                        <span>{col.nombre}</span>
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                        {col.items.length}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {formatoPesos(col.totalValor)}
                    </span>
                  </button>

                  <div className={cn("flex flex-col gap-2", cerrada && "max-md:hidden")}>
                    {col.items.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border/70 p-3 text-center text-[11px] text-muted-foreground">
                        Sin oportunidades
                      </p>
                    ) : (
                      col.items.map((op) => (
                        <TarjetaOportunidad
                          key={op.id}
                          op={op}
                          onAbrir={() => setSeleccionadaId(op.id)}
                          onMover={(etapa) => moverOportunidad(op.id, etapa)}
                          onDragStart={setArrastrandoId}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Vista de Tareas Pendientes */}
      {vista === "tareas" && (
        tareas.isPending ? (
          <CargandoFilas filas={5} />
        ) : tareas.isError ? (
          <ErrorDatos error={tareas.error} onReintentar={() => tareas.refetch()} />
        ) : !tareas.data?.length ? (
          <SinDatos mensaje="No tenés tareas comerciales pendientes. Abrí cualquier oportunidad para agendar un seguimiento." />
        ) : (
          <div className="divide-y divide-border/70 rounded-xl border bg-card">
            {tareas.data.map((t) => (
              <div
                key={t.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs",
                  t.vencida && "bg-red-500/5",
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <button
                    type="button"
                    aria-label={`Completar tarea ${t.titulo}`}
                    onClick={() => toggleTarea.mutate({ tareaId: t.id, completada: true })}
                    className="mt-0.5 text-muted-foreground hover:text-emerald-600 cursor-pointer"
                  >
                    <Square className="size-4" aria-hidden />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">
                      <span className="mr-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                        {TAREAS_TIPOS_LABELS[t.tipo]}
                      </span>
                      {t.titulo}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t.oportunidadTitulo} · {t.clienteNombre}
                      {t.asignadoNombre ? ` · ${t.asignadoNombre}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {t.venceEn && (
                    <span className={cn("tabular-nums", t.vencida ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                      {t.vencida ? "Vencida · " : ""}
                      {t.venceEn.split("-").reverse().join("/")}
                    </span>
                  )}
                  <Button type="button" size="sm" variant="outline" onClick={() => setSeleccionadaId(t.oportunidadId)}>
                    Ver lead
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      <NuevaOportunidadDialog
        abierto={nuevoAbierto}
        onOpenChange={setNuevoAbierto}
        responsables={responsables}
      />

      <OportunidadSheet
        oportunidadId={seleccionadaId}
        responsables={responsables}
        onCerrar={() => setSeleccionadaId(null)}
      />
    </div>
  );
}
