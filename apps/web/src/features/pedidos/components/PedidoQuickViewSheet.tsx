"use client";

import Link from "next/link";
import { ArrowUpRight, Check, CheckCircle2, ClipboardCheck, Printer, Truck } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CargandoFilas, ErrorDatos } from "@/components/shared/estado-datos";
import { linkWhatsApp } from "@/features/clientes/hooks/use-clientes";
import { formatoFechaHora, formatoPesos } from "@/lib/formato";
import { useAccionesPedido, usePedido } from "../hooks/use-pedidos";
import { ORIGENES, etiquetaItem } from "../types";
import { EstadoPedidoBadge } from "./EstadoPedidoBadge";

/**
 * Vista rápida lateral de un pedido para revisar ítems, avanzar estado operativo,
 * imprimir remito o escribir al cliente por WhatsApp sin salir del listado.
 */
export function PedidoQuickViewSheet({
  pedidoId,
  onCerrar,
}: {
  pedidoId: string | null;
  onCerrar: () => void;
}) {
  const { data: p, isPending, isError, error, refetch } = usePedido(pedidoId);
  const acciones = useAccionesPedido(pedidoId ?? "");

  const waUrl = p
    ? linkWhatsApp(
        p.clienteTelefono,
        p.estado === "despachado" || p.estado === "con_transportista"
          ? `Hola${p.clienteNombre ? ` ${p.clienteNombre.split(" ")[0]}` : ""}! Tu pedido ${p.numeroPedido} ya está en camino${p.transportista ? ` con ${p.transportista}` : ""}.${p.numeroSeguimiento ? ` N° de seguimiento: ${p.numeroSeguimiento}.` : ""}`
          : `Hola${p.clienteNombre ? ` ${p.clienteNombre.split(" ")[0]}` : ""}! Te escribimos por tu pedido ${p.numeroPedido}.`,
      )
    : null;

  const direccion = p
    ? [p.direccionEnvio, p.localidad, p.provincia, p.codigoPostal ? `CP ${p.codigoPostal}` : null].filter(Boolean).join(", ")
    : "";

  return (
    <Sheet open={Boolean(pedidoId)} onOpenChange={(open) => !open && onCerrar()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b border-border/70 pr-10">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="tabular-nums">
              {p ? `Pedido ${p.numeroPedido}` : "Detalle de pedido"}
            </SheetTitle>
            {p && <EstadoPedidoBadge estado={p.estado} />}
          </div>
          <SheetDescription>
            {p ? `${ORIGENES[p.origen] ?? p.origen} · ${formatoFechaHora(p.createdAt)}` : "Cargando pedido…"}
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 px-4 py-2">
          {isPending ? (
            <CargandoFilas filas={5} />
          ) : isError ? (
            <ErrorDatos error={error} onReintentar={() => refetch()} />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/80 bg-muted/30 p-3 text-xs">
                <div>
                  <span className="text-muted-foreground">Cliente</span>
                  <p className="truncate font-medium">{p.clienteNombre ?? "Sin nombre"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Teléfono</span>
                  <p className="truncate font-medium tabular-nums">{p.clienteTelefono ?? "—"}</p>
                </div>
                {direccion && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Envío</span>
                    <p className="font-medium leading-snug">{direccion}</p>
                  </div>
                )}
                {p.transportista && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Transporte / Seguimiento</span>
                    <p className="font-medium">
                      {p.transportista}
                      {p.numeroSeguimiento ? ` · ${p.numeroSeguimiento}` : ""}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Productos ({p.items.length})
                </h3>
                <ul className="divide-y divide-border/70 rounded-lg border border-border/80">
                  {p.items.map((item) => (
                    <li key={item.id} className="flex items-start justify-between gap-3 px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-snug">
                          {item.preparado && <Check className="mr-1 inline size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden />}
                          {etiquetaItem(item)}
                        </p>
                        <p className="text-muted-foreground tabular-nums">
                          {item.cantidad} × {formatoPesos(item.precioUnitario)}
                        </p>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatoPesos(item.cantidad * item.precioUnitario)}
                      </span>
                    </li>
                  ))}
                </ul>

                <dl className="flex flex-col items-end gap-1 pt-1 text-xs">
                  {p.costoEnvio > 0 && (
                    <div className="flex gap-4">
                      <dt className="text-muted-foreground">Envío</dt>
                      <dd className="tabular-nums">{formatoPesos(p.costoEnvio)}</dd>
                    </div>
                  )}
                  <div className="flex gap-4 text-sm font-semibold">
                    <dt>Total</dt>
                    <dd className="tabular-nums">{formatoPesos(p.total)}</dd>
                  </div>
                </dl>
              </div>

              {p.notas && (
                <p className="whitespace-pre-line rounded-md bg-muted/50 p-2.5 text-xs text-muted-foreground">
                  {p.notas}
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {(p.estado === "nuevo" || p.estado === "en_preparacion") && p.items.some((i) => !i.preparado) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={acciones.marcarTodo.isPending}
                    onClick={() =>
                      acciones.marcarTodo.mutate(undefined, {
                        onSuccess: () => toast.success("Todo marcado como preparado"),
                        onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo actualizar"),
                      })
                    }
                    className="gap-1.5"
                  >
                    <ClipboardCheck className="size-3.5" aria-hidden />
                    Marcar todo preparado
                  </Button>
                )}
                {p.estado === "en_preparacion" && p.items.every((i) => i.preparado) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={acciones.confirmarListo.isPending}
                    onClick={() =>
                      acciones.confirmarListo.mutate(undefined, {
                        onSuccess: () => toast.success("Pedido listo para despacho"),
                        onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo actualizar"),
                      })
                    }
                    className="gap-1.5"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    Confirmar listo para despachar
                  </Button>
                )}
                {(p.estado === "despachado" || p.estado === "con_transportista") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={acciones.entregado.isPending}
                    onClick={() =>
                      acciones.entregado.mutate(undefined, {
                        onSuccess: () => toast.success("Pedido marcado como entregado"),
                        onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo actualizar"),
                      })
                    }
                    className="gap-1.5"
                  >
                    <Truck className="size-3.5" aria-hidden />
                    Marcar entregado
                  </Button>
                )}
                <Link
                  href={`/pedidos/${p.id}/remito`}
                  className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
                >
                  <Printer className="size-3.5" aria-hidden />
                  Remito
                </Link>
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                      className: "gap-1.5 border-emerald-600/30 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30",
                    })}
                  >
                    <WhatsAppIcon className="size-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>
            </>
          )}
        </div>

        {p && (
          <SheetFooter className="border-t border-border/70">
            <Link
              href={`/pedidos/${p.id}`}
              className={buttonVariants({ className: "w-full justify-center gap-1.5" })}
              onClick={onCerrar}
            >
              <span>Abrir ficha completa (picking / despacho)</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
