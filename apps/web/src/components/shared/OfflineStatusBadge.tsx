"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { CloudOff, RefreshCw, Trash2, Wifi } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useApiFetch } from "@/hooks/use-api";
import { ApiError } from "@/lib/api-client";
import {
  eliminarOperacionOutbox,
  listarOutboxOffline,
  marcarErrorOutbox,
  suscribirOutboxOffline,
  type OperacionOffline,
} from "@/lib/offline-outbox";
import {
  actualizarErrorCola,
  eliminarVentaEnCola,
  listarColaOffline,
  suscribirColaOffline,
  type VentaEnCola,
} from "@/features/ventas/lib/pos-offline";
import { formatoPesos } from "@/lib/formato";
import { cn } from "@/lib/utils";

function suscribirRed(fn: () => void) {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
}

/**
 * Indicador global de red y cola offline en el header del panel.
 * Sincroniza ventas POS y operaciones pendientes desde cualquier pantalla al recuperar conexión.
 */
export function OfflineStatusBadge() {
  const { orgId } = useAuth();
  const api = useApiFetch();
  const queryClient = useQueryClient();
  const enLinea = useSyncExternalStore(suscribirRed, () => navigator.onLine, () => true);
  const [ventasCola, setVentasCola] = useState<VentaEnCola[]>([]);
  const [outboxCola, setOutboxCola] = useState<OperacionOffline[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const sincronizandoRef = useRef(false);

  const recargar = useCallback(async () => {
    if (!orgId) return;
    const [ventas, ops] = await Promise.all([listarColaOffline(orgId), listarOutboxOffline(orgId)]);
    setVentasCola(ventas);
    setOutboxCola(ops);
  }, [orgId]);

  const sincronizarTodo = useCallback(async () => {
    if (!orgId || sincronizandoRef.current || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    const [ventas, ops] = await Promise.all([listarColaOffline(orgId), listarOutboxOffline(orgId)]);
    if (ventas.length === 0 && ops.length === 0) return;

    sincronizandoRef.current = true;
    setSincronizando(true);
    let completadas = 0;

    try {
      for (const op of ops) {
        if (typeof navigator !== "undefined" && !navigator.onLine) break;
        try {
          await api(op.ruta, {
            method: op.method,
            headers: { "Idempotency-Key": op.id },
            body: op.body ? JSON.stringify(op.body) : undefined,
          });
          await eliminarOperacionOutbox(op.id);
          completadas += 1;
        } catch (err) {
          if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
            await marcarErrorOutbox(op.id, err.message);
            continue;
          }
          break;
        }
      }

      for (const v of ventas) {
        if (typeof navigator !== "undefined" && !navigator.onLine) break;
        try {
          let clienteId = v.payload.clienteId;
          if (!clienteId && v.nuevoCliente) {
            const nuevo = await api<{ id: string }>("/clientes", {
              method: "POST",
              headers: { "Idempotency-Key": `${v.id}:cliente` },
              body: JSON.stringify(v.nuevoCliente),
            });
            clienteId = nuevo.id;
          }
          await api("/ventas", {
            method: "POST",
            headers: { "Idempotency-Key": v.id },
            body: JSON.stringify({ ...v.payload, clienteId }),
          });
          await eliminarVentaEnCola(v.id);
          completadas += 1;
        } catch (err) {
          if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
            await actualizarErrorCola(v.id, err.message);
            continue;
          }
          break;
        }
      }

      if (completadas > 0) {
        for (const key of ["ventas", "venta", "productos", "dashboard", "pedidos", "pedido", "agenda", "caja", "clientes"]) {
          void queryClient.invalidateQueries({ queryKey: [key] });
        }
        toast.success(`${completadas} ${completadas === 1 ? "operación sincronizada" : "operaciones sincronizadas"}`);
      }
    } finally {
      sincronizandoRef.current = false;
      setSincronizando(false);
      await recargar();
    }
  }, [orgId, api, queryClient, recargar]);

  useEffect(() => {
    let vivo = true;
    if (orgId) {
      void Promise.all([listarColaOffline(orgId), listarOutboxOffline(orgId)]).then(([ventas, ops]) => {
        if (!vivo) return;
        setVentasCola(ventas);
        setOutboxCola(ops);
      });
    }
    const unsubV = suscribirColaOffline(() => void recargar());
    const unsubO = suscribirOutboxOffline(() => void recargar());
    const onOnline = () => void sincronizarTodo();
    const onVis = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void sincronizarTodo();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      vivo = false;
      unsubV();
      unsubO();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [orgId, recargar, sincronizarTodo]);

  const ventasVisibles = orgId ? ventasCola : [];
  const outboxVisibles = orgId ? outboxCola : [];
  const totalPendientes = ventasVisibles.length + outboxVisibles.length;
  if (enLinea && totalPendientes === 0 && !sincronizando) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label={enLinea ? `${totalPendientes} operaciones pendientes de sincronizar` : "Modo sin conexión"}
        className={cn(
          "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
          !enLinea
            ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
            : "border-primary/40 bg-primary/10 text-primary",
        )}
      >
        {!enLinea ? (
          <CloudOff className="size-3.5 shrink-0" aria-hidden />
        ) : sincronizando ? (
          <RefreshCw className="size-3.5 shrink-0 animate-spin" aria-hidden />
        ) : (
          <Wifi className="size-3.5 shrink-0" aria-hidden />
        )}
        <span className="hidden sm:inline">
          {!enLinea
            ? totalPendientes > 0
              ? `Sin conexión (${totalPendientes})`
              : "Sin conexión"
            : sincronizando
              ? "Sincronizando…"
              : `${totalPendientes} pendiente${totalPendientes === 1 ? "" : "s"}`}
        </span>
        {totalPendientes > 0 && <span className="tabular-nums sm:hidden">{totalPendientes}</span>}
      </button>

      <Sheet open={abierto} onOpenChange={setAbierto}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="border-b border-border/70 pr-10">
            <SheetTitle>{enLinea ? "Sincronización pendiente" : "Modo sin conexión"}</SheetTitle>
            <SheetDescription>
              {enLinea
                ? "Operaciones guardadas localmente listas para subirse al servidor."
                : "Podés consultar datos guardados y cargar operaciones; se enviarán al recuperar señal."}
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-1 flex-col gap-3 px-4 py-3 text-xs">
            {enLinea && totalPendientes > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={sincronizando}
                onClick={() => void sincronizarTodo()}
                className="w-full gap-1.5"
              >
                <RefreshCw className={cn("size-3.5", sincronizando && "animate-spin")} aria-hidden />
                {sincronizando ? "Sincronizando…" : "Sincronizar ahora"}
              </Button>
            )}

            {totalPendientes === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-muted-foreground">
                No hay operaciones pendientes en la cola local.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {ventasVisibles.map((v) => (
                  <li key={v.id} className="flex items-start justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">Venta · {v.clienteLabel}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {v.unidades} u. · {formatoPesos(v.total)}
                      </p>
                      {v.ultimoError && <p className="mt-1 text-[11px] text-destructive">{v.ultimoError}</p>}
                    </div>
                    <button
                      type="button"
                      aria-label={`Descartar venta de ${v.clienteLabel}`}
                      onClick={() => void eliminarVentaEnCola(v.id)}
                      className="cursor-pointer p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
                {outboxVisibles.map((op) => (
                  <li key={op.id} className="flex items-start justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{op.etiqueta}</p>
                      <p className="text-[11px] text-muted-foreground">{op.tipo}</p>
                      {op.ultimoError && <p className="mt-1 text-[11px] text-destructive">{op.ultimoError}</p>}
                    </div>
                    <button
                      type="button"
                      aria-label={`Descartar ${op.etiqueta}`}
                      onClick={() => void eliminarOperacionOutbox(op.id)}
                      className="cursor-pointer p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
