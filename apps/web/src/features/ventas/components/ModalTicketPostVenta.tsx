"use client";

import { useState } from "react";
import { CheckCircle2, CloudOff, Download, Printer } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useTicket, ticketConOrigenActual, type DatosTicket } from "@/features/documentos/use-documentos";
import { TicketTermico } from "./TicketTermico";
import { linkWhatsApp } from "@/features/clientes/hooks/use-clientes";

interface Props {
  ventaId: string | null;
  ticketOffline?: DatosTicket | null;
  onCerrar: () => void;
}

export function ModalTicketPostVenta({ ventaId, ticketOffline = null, onCerrar }: Props) {
  const { data: ticketCrudo, isPending } = useTicket("venta", ticketOffline ? null : ventaId);
  const ticket = ticketOffline ?? (ticketCrudo ? ticketConOrigenActual(ticketCrudo) : undefined);
  const esOffline = Boolean(ticketOffline);
  const [telefonoExtra, setTelefonoExtra] = useState("");

  function imprimir() {
    window.print();
  }

  function abrirWhatsApp() {
    if (!ticket) return;
    const tel = telefonoExtra || ticket.cliente?.telefono;
    const url = linkWhatsApp(tel ?? null, ticket.mensajeWhatsApp) ?? `https://wa.me/?text=${encodeURIComponent(ticket.mensajeWhatsApp)}`;
    window.open(url, "_blank");
  }

  return (
    <Dialog open={Boolean(ventaId || ticketOffline)} onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="max-w-xl p-0 overflow-hidden">
        <DialogHeader className="px-5 py-4">
          <div className="flex items-center gap-2">
            {esOffline ? (
              <CloudOff className="size-5 text-amber-500" aria-hidden />
            ) : (
              <CheckCircle2 className="size-5 text-emerald-500" aria-hidden />
            )}
            <DialogTitle>{esOffline ? "Venta guardada sin conexión" : "¡Venta registrada con éxito!"}</DialogTitle>
          </div>
          {esOffline && (
            <p className="text-xs text-muted-foreground">
              Comprobante provisorio. Se enviará al servidor automáticamente cuando vuelva internet.
            </p>
          )}
        </DialogHeader>

        {/* Contenido: Ticket y acciones */}
        <div className="grid flex-1 gap-6 overflow-y-auto p-5 sm:grid-cols-[1.1fr_1fr]">
          {/* Previsualización del Ticket */}
          <div className="flex justify-center bg-muted/40 p-4 rounded-xl overflow-y-auto max-h-[60vh]">
            {(!esOffline && isPending) || !ticket ? (
              <div className="flex flex-col items-center justify-center p-8 text-center text-xs text-muted-foreground animate-pulse">
                Generando comprobante digital...
              </div>
            ) : (
              <TicketTermico ticket={ticket} />
            )}
          </div>

          {/* Botonera de Despacho Inmediato */}
          <div className="flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Entregar al cliente
              </span>

              {/* Botón Imprimir Comandera */}
              <Button
                size="lg"
                onClick={imprimir}
                className="w-full justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
              >
                <Printer className="size-4" aria-hidden /> Imprimir Ticket (80mm)
              </Button>

              {/* WhatsApp */}
              <div className="flex flex-col gap-1.5 pt-1">
                <Button
                  size="lg"
                  variant="outline"
                  onClick={abrirWhatsApp}
                  disabled={!ticket}
                  className="w-full justify-center gap-2 border-emerald-600/30 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                >
                  <WhatsAppIcon className="size-4 text-emerald-600" /> Enviar por WhatsApp
                </Button>

                {!ticket?.telefonoCliente && (
                  <div className="flex gap-2 mt-1">
                    <Input
                      placeholder="WhatsApp (ej. 261...)"
                      value={telefonoExtra}
                      onChange={(e) => setTelefonoExtra(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Descargar PDF */}
              {ticket && !esOffline && (
                <a
                  href={ticket.linkPublico}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    variant: "ghost",
                    size: "sm",
                    className: "justify-center gap-1.5 text-xs text-muted-foreground",
                  })}
                >
                  <Download className="size-3.5" /> Ver en nueva pestaña
                </a>
              )}
            </div>

            {/* Botón de Nueva Venta */}
            <div className="border-t pt-3">
              <Button
                size="lg"
                variant="secondary"
                onClick={onCerrar}
                className="w-full font-semibold"
              >
                Nueva Venta (Esc)
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
