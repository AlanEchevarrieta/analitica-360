"use client";

import Link from "next/link";
import { ArrowUpRight, Mail, Phone, PlusCircle, Tag, User } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CargandoFilas, ErrorDatos } from "@/components/shared/estado-datos";
import { formatoNumero, formatoPesos } from "@/lib/formato";
import { linkWhatsApp, useCliente } from "../hooks/use-clientes";

const fechaBonita = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

/**
 * Vista rápida lateral de un cliente: resumen de compras, notas, últimas ventas
 * y acceso directo a WhatsApp o ficha completa sin perder el listado.
 */
export function ClienteQuickViewSheet({
  clienteId,
  listaNombre,
  onCerrar,
}: {
  clienteId: string | null;
  listaNombre?: string | null;
  onCerrar: () => void;
}) {
  const { data: c, isPending, isError, error, refetch } = useCliente(clienteId);
  const waUrl = c ? linkWhatsApp(c.telefono, `Hola ${c.nombre}!`) : null;

  return (
    <Sheet open={Boolean(clienteId)} onOpenChange={(open) => !open && onCerrar()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="border-b border-border/70 pr-10">
          <div className="flex items-center gap-2">
            <User className="size-4 text-muted-foreground" aria-hidden />
            <SheetTitle>{c ? c.nombre : "Ficha de cliente"}</SheetTitle>
          </div>
          <SheetDescription>
            {c
              ? `${formatoNumero(c.cantidadCompras)} ${c.cantidadCompras === 1 ? "compra" : "compras"} · Total ${formatoPesos(c.totalGastado)}`
              : "Cargando historial…"}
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
                <div className="flex items-center gap-1.5">
                  <Phone className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate tabular-nums">{c.telefono ?? "Sin teléfono"}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Mail className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">{c.email ?? "Sin email"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Última compra</span>
                  <p className="font-medium tabular-nums">{fechaBonita(c.ultimaCompra)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Lista de precios</span>
                  <p className="truncate font-medium">{listaNombre ?? "Precio normal"}</p>
                </div>
              </div>

              {c.etiquetas.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag className="size-3.5 text-muted-foreground" aria-hidden />
                  {c.etiquetas.map((et) => (
                    <span key={et} className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                      {et}
                    </span>
                  ))}
                </div>
              )}

              {c.notasLibres && (
                <p className="whitespace-pre-line rounded-md bg-muted/50 p-2.5 text-xs text-muted-foreground">
                  {c.notasLibres}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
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
                    Escribir por WhatsApp
                  </a>
                )}
                <Link
                  href="/ventas/nueva"
                  className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
                >
                  <PlusCircle className="size-3.5" aria-hidden />
                  Nueva venta
                </Link>
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Últimas compras ({c.ventas.length})
                </h3>
                {c.ventas.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Todavía no registra compras.</p>
                ) : (
                  <ul className="divide-y divide-border/70 rounded-lg border border-border/80">
                    {c.ventas.slice(0, 6).map((v) => (
                      <li key={v.id}>
                        <Link
                          href={`/ventas/${v.id}`}
                          className="flex items-start justify-between gap-3 px-3 py-2 text-xs transition-colors hover:bg-muted/50"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{v.productos}</p>
                            <p className="text-muted-foreground tabular-nums">
                              {fechaBonita(v.fecha.slice(0, 10))} · {v.formaPago}
                            </p>
                          </div>
                          <span className="shrink-0 font-medium tabular-nums">{formatoPesos(v.total)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>

        {c && (
          <SheetFooter className="border-t border-border/70">
            <Link
              href={`/clientes/${c.id}`}
              className={buttonVariants({ className: "w-full justify-center gap-1.5" })}
              onClick={onCerrar}
            >
              <span>Abrir ficha completa (editar / interacciones)</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
