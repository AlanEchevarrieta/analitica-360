"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckSquare, FileText, Loader2, Plus, ShoppingCart, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { WhatsAppIcon } from "@/components/icons";
import { useConfirmar } from "@/components/shared/confirm-dialog";
import { CargandoFilas } from "@/components/shared/estado-datos";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { linkWhatsApp } from "@/features/clientes/hooks/use-clientes";
import { cn } from "@/lib/utils";
import {
  ETAPAS_LISTA,
  ORIGENES_LABELS,
  TAREAS_TIPOS_LABELS,
  useAccionesCrm,
  useDetalleOportunidad,
  type EtapaCrm,
  type OportunidadDetalle,
  type OrigenCrm,
  type TipoTareaCrm,
} from "./use-crm";

function ContenidoOportunidad({
  op,
  responsables,
  onCerrar,
}: {
  op: OportunidadDetalle;
  responsables: { id: string; nombre: string }[];
  onCerrar: () => void;
}) {
  const router = useRouter();
  const confirmar = useConfirmar();
  const { actualizar, eliminar, crearTarea, toggleTarea, eliminarTarea, convertirACliente } = useAccionesCrm();

  const [titulo, setTitulo] = useState(op.titulo);
  const [etapa, setEtapa] = useState<EtapaCrm>(op.etapa);
  const [valor, setValor] = useState(String(op.valorEstimado));
  const [probabilidad, setProbabilidad] = useState(String(op.probabilidad));
  const [origen, setOrigen] = useState(op.origen ?? "");
  const [responsableId, setResponsableId] = useState(op.responsableId ?? "");
  const [cierreEstimado, setCierreEstimado] = useState(op.cierreEstimado ?? "");
  const [motivoPerdida, setMotivoPerdida] = useState(op.motivoPerdida ?? "");
  const [notas, setNotas] = useState(op.notas ?? "");

  const [nuevaTareaTitulo, setNuevaTareaTitulo] = useState("");
  const [nuevaTareaTipo, setNuevaTareaTipo] = useState<TipoTareaCrm>("llamar");
  const [nuevaTareaVence, setNuevaTareaVence] = useState("");

  const waUrl = linkWhatsApp(
    op.contactoTelefono,
    `Hola ${op.clienteNombre ?? op.contactoNombre ?? ""}! Te escribo por ${op.titulo}.`,
  );

  function guardarCambios() {
    actualizar.mutate(
      {
        id: op.id,
        titulo: titulo.trim() || op.titulo,
        etapa,
        valorEstimado: Number(valor) || 0,
        probabilidad: Math.max(0, Math.min(100, Number(probabilidad) || 0)),
        origen: (origen || null) as OrigenCrm | null,
        responsableId: responsableId || null,
        cierreEstimado: cierreEstimado || null,
        motivoPerdida: etapa === "perdido" ? motivoPerdida.trim() || null : null,
        notas: notas.trim() || null,
      },
      {
        onSuccess: () => toast.success("Oportunidad actualizada"),
        onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
      },
    );
  }

  function agregarTarea(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevaTareaTitulo.trim()) return;
    crearTarea.mutate(
      {
        oportunidadId: op.id,
        titulo: nuevaTareaTitulo.trim(),
        tipo: nuevaTareaTipo,
        venceEn: nuevaTareaVence || null,
      },
      {
        onSuccess: () => {
          setNuevaTareaTitulo("");
          setNuevaTareaVence("");
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : "No se pudo crear la tarea"),
      },
    );
  }

  async function irADocumento(destino: "presupuesto" | "venta") {
    try {
      const cli = await convertirACliente.mutateAsync(op.id);
      const params = new URLSearchParams({
        oportunidadId: op.id,
        clienteNombre: cli.clienteNombre,
      });
      onCerrar();
      router.push(
        destino === "presupuesto"
          ? `/ventas/presupuestos/nuevo?${params.toString()}`
          : `/ventas/nueva?${params.toString()}`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo preparar el cliente");
    }
  }

  async function borrar() {
    if (
      await confirmar({
        titulo: "¿Eliminar oportunidad?",
        descripcion: `Se quitará "${op.titulo}" del embudo CRM.`,
        confirmarTexto: "Eliminar",
      })
    ) {
      eliminar.mutate(op.id, {
        onSuccess: () => {
          toast.success("Oportunidad eliminada");
          onCerrar();
        },
      });
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-5 px-4 pb-6 text-xs">
      {/* Acciones rápidas de conversión y contacto */}
      <div className="flex flex-wrap gap-2">
        {waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ size: "sm", variant: "outline" }), "text-emerald-600 dark:text-emerald-400")}
          >
            <WhatsAppIcon /> WhatsApp
          </a>
        )}
        {op.presupuestoId ? (
          <Link href={`/ventas/presupuestos/${op.presupuestoId}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            <FileText className="size-3.5" aria-hidden /> Ver presupuesto
          </Link>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={convertirACliente.isPending}
            onClick={() => void irADocumento("presupuesto")}
          >
            <FileText className="size-3.5" aria-hidden /> Crear presupuesto
          </Button>
        )}
        {op.ventaId ? (
          <Link href={`/ventas/${op.ventaId}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            <ShoppingCart className="size-3.5" aria-hidden /> Ver venta
          </Link>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={convertirACliente.isPending}
            onClick={() => void irADocumento("venta")}
          >
            <ShoppingCart className="size-3.5" aria-hidden /> Pasar a venta
          </Button>
        )}
      </div>

      {/* Datos editables */}
      <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-3.5">
        <div className="flex flex-col gap-1">
          <Label htmlFor="det-titulo" className="text-xs">Título</Label>
          <Input id="det-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} className="h-8 text-xs" />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <Label htmlFor="det-etapa" className="text-xs">Etapa</Label>
            <Select id="det-etapa" tamano="sm" value={etapa} onChange={(e) => setEtapa(e.target.value as EtapaCrm)}>
              {ETAPAS_LISTA.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.nombre}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="det-origen" className="text-xs">Origen</Label>
            <Select id="det-origen" tamano="sm" value={origen} onChange={(e) => setOrigen(e.target.value)}>
              <option value="">Sin especificar</option>
              {(Object.entries(ORIGENES_LABELS) as [OrigenCrm, string][]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="det-valor" className="text-xs">Valor estimado ($)</Label>
            <Input id="det-valor" type="number" min={0} value={valor} onChange={(e) => setValor(e.target.value)} className="h-8 text-xs" />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="det-prob" className="text-xs">Probabilidad (%)</Label>
            <Input id="det-prob" type="number" min={0} max={100} value={probabilidad} onChange={(e) => setProbabilidad(e.target.value)} className="h-8 text-xs" />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="det-cierre" className="text-xs">Cierre estimado</Label>
            <Input id="det-cierre" type="date" value={cierreEstimado} onChange={(e) => setCierreEstimado(e.target.value)} className="h-8 text-xs" />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="det-resp" className="text-xs">Responsable</Label>
            <Select id="det-resp" tamano="sm" value={responsableId} onChange={(e) => setResponsableId(e.target.value)}>
              <option value="">Sin asignar</option>
              {responsables.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {etapa === "perdido" && (
          <div className="flex flex-col gap-1">
            <Label htmlFor="det-motivo" className="text-xs">Motivo de pérdida</Label>
            <Input
              id="det-motivo"
              placeholder="Ej. Precio, eligió competencia, sin stock…"
              value={motivoPerdida}
              onChange={(e) => setMotivoPerdida(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        )}

        <div className="flex flex-col gap-1">
          <Label htmlFor="det-notas" className="text-xs">Notas</Label>
          <textarea
            id="det-notas"
            rows={2}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            className="rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <Button type="button" size="sm" variant="ghost" onClick={() => void borrar()} className="text-destructive">
            <Trash2 className="size-3.5" aria-hidden /> Eliminar
          </Button>
          <Button type="button" size="sm" disabled={actualizar.isPending} onClick={guardarCambios}>
            {actualizar.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
            Guardar cambios
          </Button>
        </div>
      </div>

      {/* Tareas de seguimiento */}
      <section className="flex flex-col gap-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Tareas de seguimiento ({op.tareas.filter((t) => !t.completada).length} pendientes)
        </h3>

        <form onSubmit={agregarTarea} className="flex flex-wrap gap-2">
          <Input
            placeholder="Nueva tarea (ej. Llamar a las 16h)"
            aria-label="Título de nueva tarea"
            value={nuevaTareaTitulo}
            onChange={(e) => setNuevaTareaTitulo(e.target.value)}
            className="h-8 min-w-44 flex-1 text-xs"
          />
          <Select aria-label="Tipo de tarea" tamano="sm" contenedorClassName="w-28" value={nuevaTareaTipo} onChange={(e) => setNuevaTareaTipo(e.target.value as TipoTareaCrm)}>
            {(Object.entries(TAREAS_TIPOS_LABELS) as [TipoTareaCrm, string][]).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Input
            type="date"
            aria-label="Fecha límite"
            value={nuevaTareaVence}
            onChange={(e) => setNuevaTareaVence(e.target.value)}
            className="h-8 w-36 text-xs"
          />
          <Button type="submit" size="sm" disabled={crearTarea.isPending}>
            <Plus className="size-3.5" aria-hidden /> Agregar
          </Button>
        </form>

        {op.tareas.length === 0 ? (
          <p className="rounded-lg border border-dashed p-3 text-center text-muted-foreground">
            Sin tareas cargadas para esta oportunidad.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {op.tareas.map((t) => (
              <li
                key={t.id}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2",
                  t.vencida && !t.completada && "border-red-500/40 bg-red-500/5",
                )}
              >
                <button
                  type="button"
                  onClick={() => toggleTarea.mutate({ tareaId: t.id, completada: !t.completada })}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  {t.completada ? (
                    <CheckSquare className="size-4 shrink-0 text-emerald-600" aria-hidden />
                  ) : (
                    <Square className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <span className={cn("truncate", t.completada && "line-through text-muted-foreground")}>
                    <strong className="mr-1 text-[10px] uppercase text-muted-foreground">
                      [{TAREAS_TIPOS_LABELS[t.tipo]}]
                    </strong>
                    {t.titulo}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-2">
                  {t.venceEn && (
                    <span className={cn("text-[11px] tabular-nums", t.vencida ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                      {t.venceEn.split("-").reverse().join("/")}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Eliminar tarea ${t.titulo}`}
                    onClick={() => eliminarTarea.mutate(t.id)}
                    className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function OportunidadSheet({
  oportunidadId,
  responsables,
  onCerrar,
}: {
  oportunidadId: string | null;
  responsables: { id: string; nombre: string }[];
  onCerrar: () => void;
}) {
  const detalle = useDetalleOportunidad(oportunidadId);

  return (
    <Sheet open={Boolean(oportunidadId)} onOpenChange={(v) => !v && onCerrar()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b border-border/70 pr-10">
          <SheetTitle className="truncate">{detalle.data?.titulo ?? "Oportunidad"}</SheetTitle>
          <SheetDescription>
            {detalle.data
              ? `${detalle.data.clienteNombre ?? detalle.data.contactoNombre ?? "Lead sin nombre"}${detalle.data.contactoTelefono ? ` · ${detalle.data.contactoTelefono}` : ""}`
              : "Cargando detalle…"}
          </SheetDescription>
        </SheetHeader>

        {detalle.isPending || !detalle.data ? (
          <div className="p-4">
            <CargandoFilas filas={5} />
          </div>
        ) : (
          <ContenidoOportunidad
            key={`${detalle.data.id}-${detalle.data.updatedAt}`}
            op={detalle.data}
            responsables={responsables}
            onCerrar={onCerrar}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
