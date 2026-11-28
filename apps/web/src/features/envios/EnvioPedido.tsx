"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { Calculator, Copy, Loader2, RefreshCw, Tag, Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatoPesos } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { abrirEtiqueta, NOMBRE_ESTADO, useAccionesEnvioPedido, useEnvios, type OpcionEnvioPedido } from "./use-envios";

interface Props {
  pedidoId: string;
  estado: string;
  envio: { id: string; estado: string | null } | null;
  seguimiento?: string | null;
}

/** En la ficha del pedido: cotizar Andreani / Correo Argentino / Zipnova, generar envío, imprimir etiqueta y seguir el estado. */
export function EnvioPedido({ pedidoId, estado, envio, seguimiento }: Props) {
  const { data } = useEnvios();
  const { cotizar, crear, actualizar } = useAccionesEnvioPedido(pedidoId);
  const { getToken } = useAuth();
  const [opciones, setOpcioneS] = useState<OpcionEnvioPedido[] | null>(null);
  const [elegida, setElegida] = useState<string>("");

  const hayCorreo = Boolean(
    data?.proveedores?.andreani || data?.proveedores?.correoArgentino || data?.proveedores?.zipnova || data?.config?.verificadoEn,
  );

  if (!data?.disponible || (!hayCorreo && !envio)) {
    if (!data?.disponible) return null;
    return (
      <p className="text-xs text-muted-foreground">
        ¿Despachás por correo?{" "}
        <Link href="/configuracion?s=envios" className="font-medium text-foreground underline">
          Conectá Andreani, Correo Argentino o Zipnova
        </Link>{" "}
        y generá el envío y la etiqueta desde acá.
      </p>
    );
  }
  if (!envio && (estado === "cancelado" || estado === "entregado")) return null;

  const etiqueta = async () => {
    try {
      await abrirEtiqueta(pedidoId, await getToken());
    } catch {
      toast.error("No se pudo abrir la etiqueta");
    }
  };
  const error = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo completar", { duration: 10_000 });

  const pedirCotizaciones = () => {
    cotizar.mutate(undefined, {
      onSuccess: (res) => {
        setOpcioneS(res.opciones);
        setElegida(res.opciones[0]?.codigo ?? "");
        if (res.opciones.length === 0) toast.info("Ningún transportista devolvió tarifas para ese destino");
      },
      onError: error,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="size-4 text-primary" aria-hidden /> Envío por correo
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {envio ? (
          <>
            <p>
              Envío <b>{envio.id}</b> · <span className="font-medium">{envio.estado ? (NOMBRE_ESTADO[envio.estado] ?? envio.estado) : "Creado"}</span>
            </p>
            {seguimiento && (
              <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-xs">
                <span className="truncate font-mono">{seguimiento}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 gap-1 px-2 text-xs"
                  onClick={() => {
                    void navigator.clipboard.writeText(seguimiento);
                    toast.success("Código de seguimiento copiado");
                  }}
                >
                  <Copy className="size-3" aria-hidden /> Copiar
                </Button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => void etiqueta()}>
                <Tag className="size-4" aria-hidden /> Imprimir etiqueta
              </Button>
              <Button size="sm" variant="ghost" disabled={actualizar.isPending} onClick={() => actualizar.mutate(undefined, { onError: error })}>
                <RefreshCw className={cn("size-4", actualizar.isPending && "animate-spin")} aria-hidden /> Actualizar estado
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Cuando el correo lo retira o entrega, el pedido avanza automáticamente si ya fue marcado como despachado.
            </p>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">
              Cotizá Andreani, Correo Argentino o Zipnova según tus transportistas conectados, o creá el envío directo con la opción elegida en la venta.
            </p>

            {opciones && opciones.length > 0 && (
              <div className="flex flex-col gap-1.5 rounded-lg border bg-muted/20 p-2.5">
                {opciones.map((op) => (
                  <label
                    key={op.codigo}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors",
                      elegida === op.codigo ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted/60",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`env-${pedidoId}`}
                        className="accent-primary"
                        checked={elegida === op.codigo}
                        onChange={() => setElegida(op.codigo)}
                      />
                      <span>
                        <strong className="font-medium">{op.transportista}</strong> · {op.servicio}
                        {op.llegada && <span className="block text-[11px] text-muted-foreground">Estima {op.llegada}</span>}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatoPesos(op.precio)}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={cotizar.isPending || crear.isPending} onClick={pedirCotizaciones}>
                {cotizar.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Calculator className="size-4" aria-hidden />}
                {opciones ? "Recotizar" : "Cotizar transportes"}
              </Button>
              <Button
                size="sm"
                disabled={crear.isPending}
                onClick={() =>
                  crear.mutate(elegida || undefined, {
                    onSuccess: () => toast.success("Envío creado: ya podés imprimir la etiqueta"),
                    onError: error,
                  })
                }
              >
                {crear.isPending ? "Creando envío…" : elegida ? "Crear envío elegido" : "Crear envío y etiqueta"}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
