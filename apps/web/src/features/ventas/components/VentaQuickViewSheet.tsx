"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ExternalLink, Printer, Receipt } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { InputPlata } from "@/components/shared/input-plata";
import { CargandoFilas, ErrorDatos } from "@/components/shared/estado-datos";
import { linkWhatsApp } from "@/features/clientes/hooks/use-clientes";
import { ticketConOrigenActual, useTicket } from "@/features/documentos/use-documentos";
import { formatoFechaHora, formatoPesos } from "@/lib/formato";
import { aNumero } from "@/lib/numeros";
import { useAccionesVenta, useVenta, type VentaDetalle } from "../hooks/use-venta";
import { etiquetaPago, FORMAS_PAGO } from "../types/nueva-venta";

const hoy = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Mendoza" });

function EstadoBadge({ v }: { v: VentaDetalle }) {
  if (v.anulada) {
    return (
      <span className="inline-flex items-center rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
        Anulada
      </span>
    );
  }
  if (v.saldoPendiente > 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
        Debe {formatoPesos(v.saldoPendiente)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
      Cobrada
    </span>
  );
}

function CobroSaldoRapido({ ventaId, saldo }: { ventaId: string; saldo: number }) {
  const { cobrarSaldo } = useAccionesVenta(ventaId);
  const [monto, setMonto] = useState(String(saldo));
  const [forma, setForma] = useState("efectivo");

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
      <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
        Cobrar saldo pendiente ({formatoPesos(saldo)})
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <InputPlata className="w-28" aria-label="Monto a cobrar" value={monto} onChange={(e) => setMonto(e.target.value)} />
        <select
          className="h-8 rounded-lg border bg-background px-2 text-xs"
          aria-label="Forma de pago"
          value={forma}
          onChange={(e) => setForma(e.target.value)}
        >
          {FORMAS_PAGO.map((f) => (
            <option key={f.valor} value={f.valor}>
              {f.etiqueta}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          disabled={cobrarSaldo.isPending}
          onClick={() =>
            cobrarSaldo.mutate(
              { monto: aNumero(monto), formaPago: forma, fecha: hoy() },
              {
                onSuccess: () => toast.success("Saldo cobrado"),
                onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo cobrar"),
              },
            )
          }
        >
          Cobrar
        </Button>
      </div>
    </div>
  );
}

/**
 * Vista rápida lateral de una venta para consultar ítems, cobrar saldo o enviar
 * el comprobante sin perder filtros ni posición en el listado.
 */
export function VentaQuickViewSheet({
  ventaId,
  onCerrar,
}: {
  ventaId: string | null;
  onCerrar: () => void;
}) {
  const { data: v, isPending, isError, error, refetch } = useVenta(ventaId);
  const { data: ticketCrudo } = useTicket("venta", ventaId && !v?.anulada ? ventaId : null);
  const ticket = ticketCrudo ? ticketConOrigenActual(ticketCrudo) : undefined;

  function abrirWhatsApp() {
    if (!ticket) return;
    const url =
      linkWhatsApp(ticket.cliente?.telefono ?? null, ticket.mensajeWhatsApp) ??
      `https://wa.me/?text=${encodeURIComponent(ticket.mensajeWhatsApp)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <Sheet open={Boolean(ventaId)} onOpenChange={(open) => !open && onCerrar()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b border-border/70 pr-10">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="tabular-nums">
              {v ? `Venta ${v.numeroVenta ?? ""}` : "Detalle de venta"}
            </SheetTitle>
            {v && <EstadoBadge v={v} />}
          </div>
          <SheetDescription>
            {v ? formatoFechaHora(v.fecha) : "Cargando comprobante…"}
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
                  <p className="truncate font-medium">{v.clienteNombre ?? "Consumidor final"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Forma de pago</span>
                  <p className="truncate font-medium">{etiquetaPago(v.formaPago)}</p>
                </div>
                {v.ubicacion && (
                  <div>
                    <span className="text-muted-foreground">Ubicación</span>
                    <p className="truncate font-medium">{v.ubicacion}</p>
                  </div>
                )}
                <div>
                  <span className="text-muted-foreground">Cargó</span>
                  <p className="truncate font-medium">{v.cargadoPor ?? "—"}</p>
                </div>
              </div>

              {!v.anulada && v.saldoPendiente > 0 && <CobroSaldoRapido key={v.id} ventaId={v.id} saldo={v.saldoPendiente} />}

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Productos ({v.items.length})
                </h3>
                <ul className="divide-y divide-border/70 rounded-lg border border-border/80">
                  {v.items.map((item, idx) => (
                    <li key={idx} className="flex items-start justify-between gap-3 px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-snug">
                          {item.varianteEtiqueta ? `${item.productoNombre} (${item.varianteEtiqueta})` : item.productoNombre}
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
                  {v.descuento > 0 && (
                    <div className="flex gap-4">
                      <dt className="text-muted-foreground">Descuento</dt>
                      <dd className="tabular-nums">−{formatoPesos(v.descuento)}</dd>
                    </div>
                  )}
                  {(v.costoEnvio ?? 0) > 0 && (
                    <div className="flex gap-4">
                      <dt className="text-muted-foreground">Envío</dt>
                      <dd className="tabular-nums">{formatoPesos(v.costoEnvio)}</dd>
                    </div>
                  )}
                  <div className="flex gap-4 text-sm font-semibold">
                    <dt>Total</dt>
                    <dd className="tabular-nums">{formatoPesos(v.total)}</dd>
                  </div>
                </dl>
              </div>

              {v.notas && (
                <p className="whitespace-pre-line rounded-md bg-muted/50 p-2.5 text-xs text-muted-foreground">
                  {v.notas}
                </p>
              )}

              {!v.anulada && ticket && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={abrirWhatsApp}
                    className="gap-1.5 border-emerald-600/30 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                  >
                    <WhatsAppIcon className="size-3.5" />
                    Enviar por WhatsApp
                  </Button>
                  <a
                    href={ticket.linkPublico}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
                  >
                    <Printer className="size-3.5" aria-hidden />
                    Ver ticket
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                </div>
              )}
            </>
          )}
        </div>

        {v && (
          <SheetFooter className="border-t border-border/70 sm:flex-row sm:justify-between">
            <Link
              href={`/ventas/${v.id}`}
              className={buttonVariants({ className: "w-full justify-center gap-1.5" })}
              onClick={onCerrar}
            >
              <Receipt className="size-4" aria-hidden />
              <span>Abrir ficha completa (factura / devolución)</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
