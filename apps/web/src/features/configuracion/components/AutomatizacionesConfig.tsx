"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { CheckCircle2, Clock, Loader2, Play, Power, XCircle, Zap } from "lucide-react";
import { toast } from "sonner";
import { CargandoFilas, ErrorDatos } from "@/components/shared/estado-datos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApiFetch } from "@/hooks/use-api";
import { useRol } from "@/hooks/use-rol";
import { cn } from "@/lib/utils";

type RecetaId =
  | "turnos_recordatorio_email"
  | "presupuesto_seguimiento_email"
  | "abono_vencimiento_email"
  | "stock_minimo_alerta_email"
  | "cliente_inactivo_email";

interface RecetaEstado {
  id: RecetaId;
  tipoEvento: string;
  titulo: string;
  descripcion: string;
  disparador: string;
  categoria: "agenda" | "ventas" | "abonos" | "inventario" | "clientes";
  activa: boolean;
  config: Record<string, unknown>;
  updatedAt: string | null;
  ultimaEjecucion: string | null;
  enviados30d: number;
}

interface HistorialItem {
  id: string;
  tipo: string;
  recetaTitulo: string;
  estado: "pendiente" | "procesando" | "hecho" | "fallo" | "descartado";
  intentos: number;
  ultimoError: string | null;
  creadoEn: string;
  procesadoEn: string | null;
  detalle: string | null;
}

interface HistorialResp {
  resumen: { enviados: number; pendientes: number; fallos: number };
  items: HistorialItem[];
}

const CATEGORIA_LABEL: Record<RecetaEstado["categoria"], string> = {
  agenda: "Agenda",
  ventas: "Presupuestos",
  abonos: "Abonos",
  inventario: "Inventario",
  clientes: "Clientes",
};

const ESTADO_BADGE: Record<HistorialItem["estado"], [string, string]> = {
  hecho: ["Enviado", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"],
  pendiente: ["En cola", "bg-sky-500/15 text-sky-700 dark:text-sky-300"],
  procesando: ["Enviando", "bg-sky-500/15 text-sky-700 dark:text-sky-300"],
  fallo: ["Error", "bg-red-500/15 text-red-700 dark:text-red-300"],
  descartado: ["Descartado", "bg-muted text-muted-foreground"],
};

function formatoFecha(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

function TarjetaReceta({
  receta,
  esDueno,
  guardando,
  ejecutando,
  onGuardar,
  onEjecutar,
}: {
  receta: RecetaEstado;
  esDueno: boolean;
  guardando: boolean;
  ejecutando: boolean;
  onGuardar: (cambios: { activa?: boolean; config?: Record<string, unknown> }) => void;
  onEjecutar: () => void;
}) {
  const [borrador, setBorrador] = useState<Record<string, unknown>>(receta.config);
  const [editado, setEditado] = useState(false);

  const valor = editado ? borrador : receta.config;
  const cambiar = (clave: string, v: unknown) => {
    setBorrador((prev) => ({ ...(editado ? prev : receta.config), [clave]: v }));
    setEditado(true);
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-4 transition-colors",
        receta.activa ? "border-primary/40 bg-primary/5" : "border-border/80 bg-card",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {CATEGORIA_LABEL[receta.categoria]}
            </span>
            <h3 className="text-sm font-semibold text-foreground">{receta.titulo}</h3>
            {receta.enviados30d > 0 && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                {receta.enviados30d} enviados (30d)
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{receta.descripcion}</p>
          <p className="mt-1 text-[11px] text-muted-foreground/80">
            <strong>Cuándo corre:</strong> {receta.disparador}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={receta.activa ? "default" : "outline"}
            disabled={!esDueno || guardando}
            aria-pressed={receta.activa}
            onClick={() => onGuardar({ activa: !receta.activa })}
            className="gap-1.5"
          >
            <Power className="size-3.5" aria-hidden />
            {receta.activa ? "Activa" : "Activar"}
          </Button>
        </div>
      </div>

      <div className="grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-2">
        {receta.id === "turnos_recordatorio_email" && (
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${receta.id}-horas`} className="text-xs">
              Anticipación (horas antes del turno)
            </Label>
            <Input
              id={`${receta.id}-horas`}
              type="number"
              min={1}
              max={72}
              disabled={!esDueno}
              value={String(valor.horasAntes ?? 24)}
              onChange={(e) => cambiar("horasAntes", Number(e.target.value))}
              className="h-8 text-xs"
            />
          </div>
        )}

        {receta.id === "presupuesto_seguimiento_email" && (
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${receta.id}-dias`} className="text-xs">
              Días sin respuesta antes del aviso
            </Label>
            <Input
              id={`${receta.id}-dias`}
              type="number"
              min={1}
              max={30}
              disabled={!esDueno}
              value={String(valor.diasSinRespuesta ?? 3)}
              onChange={(e) => cambiar("diasSinRespuesta", Number(e.target.value))}
              className="h-8 text-xs"
            />
          </div>
        )}

        {receta.id === "abono_vencimiento_email" && (
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${receta.id}-dias`} className="text-xs">
              Días de anticipación al vencimiento
            </Label>
            <Input
              id={`${receta.id}-dias`}
              type="number"
              min={1}
              max={15}
              disabled={!esDueno}
              value={String(valor.diasAntes ?? 3)}
              onChange={(e) => cambiar("diasAntes", Number(e.target.value))}
              className="h-8 text-xs"
            />
          </div>
        )}

        {receta.id === "cliente_inactivo_email" && (
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${receta.id}-dias`} className="text-xs">
              Días sin compras para considerar inactivo
            </Label>
            <Input
              id={`${receta.id}-dias`}
              type="number"
              min={15}
              max={365}
              disabled={!esDueno}
              value={String(valor.diasInactividad ?? 60)}
              onChange={(e) => cambiar("diasInactividad", Number(e.target.value))}
              className="h-8 text-xs"
            />
          </div>
        )}

        {receta.id === "stock_minimo_alerta_email" ? (
          <div className="flex flex-col gap-1 sm:col-span-2">
            <Label htmlFor={`${receta.id}-email`} className="text-xs">
              Email destino (opcional; si queda vacío se envía a los dueños)
            </Label>
            <Input
              id={`${receta.id}-email`}
              type="email"
              placeholder="compras@tunegocio.com"
              disabled={!esDueno}
              value={String(valor.emailDestino ?? "")}
              onChange={(e) => cambiar("emailDestino", e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${receta.id}-msg`} className="text-xs">
              Nota adicional en el email (opcional)
            </Label>
            <Input
              id={`${receta.id}-msg`}
              maxLength={400}
              placeholder="Ej. Escribinos por WhatsApp para coordinar."
              disabled={!esDueno}
              value={String(valor.mensajeExtra ?? "")}
              onChange={(e) => cambiar("mensajeExtra", e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        )}
      </div>

      {esDueno && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-muted-foreground">
            {receta.ultimaEjecucion ? `Último envío: ${formatoFecha(receta.ultimaEjecucion)}` : "Todavía sin ejecuciones"}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={ejecutando}
              onClick={onEjecutar}
              className="h-7 gap-1 px-2 text-xs"
            >
              {ejecutando ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Play className="size-3" aria-hidden />}
              Evaluar ahora
            </Button>
            {editado && (
              <Button
                type="button"
                size="sm"
                disabled={guardando}
                onClick={() => {
                  onGuardar({ config: borrador });
                  setEditado(false);
                }}
                className="h-7 px-2.5 text-xs"
              >
                Guardar ajuste
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Configuración → Automatizaciones: recetas automáticas por email sobre la cola de eventos. */
export function AutomatizacionesConfig() {
  const api = useApiFetch();
  const { orgId } = useAuth();
  const esDueno = useRol() === "dueno";
  const queryClient = useQueryClient();

  const recetas = useQuery({
    queryKey: ["automatizaciones", orgId],
    queryFn: () => api<RecetaEstado[]>("/automatizaciones"),
    enabled: Boolean(orgId),
  });

  const historial = useQuery({
    queryKey: ["automatizaciones-historial", orgId],
    queryFn: () => api<HistorialResp>("/automatizaciones/historial"),
    enabled: Boolean(orgId),
  });

  const guardar = useMutation({
    mutationFn: ({ id, ...body }: { id: RecetaId; activa?: boolean; config?: Record<string, unknown> }) =>
      api<RecetaEstado>(`/automatizaciones/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: (actualizada) => {
      queryClient.setQueryData<RecetaEstado[]>(["automatizaciones", orgId], (prev) =>
        prev ? prev.map((r) => (r.id === actualizada.id ? actualizada : r)) : [actualizada],
      );
      toast.success(actualizada.activa ? `${actualizada.titulo}: activada` : `${actualizada.titulo}: guardada`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });

  const ejecutar = useMutation({
    mutationFn: (id: RecetaId) => api<{ encolados: number }>(`/automatizaciones/${id}/ejecutar`, { method: "POST" }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["automatizaciones", orgId] });
      void queryClient.invalidateQueries({ queryKey: ["automatizaciones-historial", orgId] });
      toast.success(
        res.encolados > 0
          ? `Se encolaron ${res.encolados} ${res.encolados === 1 ? "aviso" : "avisos"} para enviar.`
          : "Sin destinatarios nuevos para notificar en este momento.",
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo ejecutar"),
  });

  if (recetas.isPending) return <CargandoFilas filas={5} />;
  if (recetas.isError) return <ErrorDatos error={recetas.error} onReintentar={() => recetas.refetch()} />;

  const lista = recetas.data ?? [];
  const activasCount = lista.filter((r) => r.activa).length;
  const resumen = historial.data?.resumen ?? { enviados: 0, pendientes: 0, fallos: 0 };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border/80 bg-card p-3">
          <p className="text-[11px] text-muted-foreground">Recetas activas</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-lg font-semibold tabular-nums">
            <Zap className="size-4 text-primary" aria-hidden />
            {activasCount}/{lista.length}
          </p>
        </div>
        <div className="rounded-lg border border-border/80 bg-card p-3">
          <p className="text-[11px] text-muted-foreground">Enviados (30d)</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-4" aria-hidden />
            {resumen.enviados}
          </p>
        </div>
        <div className="rounded-lg border border-border/80 bg-card p-3">
          <p className="text-[11px] text-muted-foreground">En cola</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-lg font-semibold tabular-nums text-sky-600 dark:text-sky-400">
            <Clock className="size-4" aria-hidden />
            {resumen.pendientes}
          </p>
        </div>
        <div className="rounded-lg border border-border/80 bg-card p-3">
          <p className="text-[11px] text-muted-foreground">Errores (30d)</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-lg font-semibold tabular-nums text-muted-foreground">
            <XCircle className="size-4" aria-hidden />
            {resumen.fallos}
          </p>
        </div>
      </div>

      {!esDueno && (
        <p className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Solo el dueño de la cuenta puede activar o modificar automatizaciones.
        </p>
      )}

      <div className="flex flex-col gap-3">
        {lista.map((r) => (
          <TarjetaReceta
            key={r.id}
            receta={r}
            esDueno={esDueno}
            guardando={guardar.isPending && guardar.variables?.id === r.id}
            ejecutando={ejecutar.isPending && ejecutar.variables === r.id}
            onGuardar={(cambios) => guardar.mutate({ id: r.id, ...cambios })}
            onEjecutar={() => ejecutar.mutate(r.id)}
          />
        ))}
      </div>

      <section className="flex flex-col gap-2 pt-2">
        <h3 className="text-sm font-semibold">Historial reciente</h3>
        {!historial.data?.items.length ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
            Todavía no hay envíos automáticos registrados.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border/80">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Receta</th>
                  <th className="px-3 py-2 font-medium">Estado</th>
                  <th className="px-3 py-2 font-medium">Detalle</th>
                  <th className="px-3 py-2 font-medium">Fecha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {historial.data.items.map((item) => {
                  const [etiqueta, cls] = ESTADO_BADGE[item.estado];
                  return (
                    <tr key={item.id}>
                      <td className="px-3 py-2 font-medium">{item.recetaTitulo}</td>
                      <td className="px-3 py-2">
                        <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium", cls)}>
                          {etiqueta}
                        </span>
                      </td>
                      <td className="max-w-xs truncate px-3 py-2 text-muted-foreground">
                        {item.ultimoError ?? item.detalle ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground tabular-nums">
                        {formatoFecha(item.procesadoEn ?? item.creadoEn)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
