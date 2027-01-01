"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { Paginacion } from "@/components/shared/paginacion";
import { formatoFechaHora, formatoPesos } from "@/lib/formato";
import { useVentas, VENTAS_POR_PAGINA } from "../hooks/use-ventas";
import type { EstadoFiltroVentas, FiltrosVentas, VentaFila } from "../types";
import { VentaQuickViewSheet } from "./VentaQuickViewSheet";

const FILTROS_INICIALES: FiltrosVentas = { pagina: 1, desde: "", hasta: "", cliente: "", estado: "todas" };

const ETIQUETA_FORMA: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  debito: "Débito",
  credito: "Crédito",
  qr: "Mercado Pago QR",
};

function EstadoVenta({ venta }: { venta: VentaFila }) {
  if (venta.anulada) {
    return (
      <span className="inline-flex items-center rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
        Anulada
      </span>
    );
  }
  if (venta.saldoPendiente > 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
        Debe {formatoPesos(venta.saldoPendiente)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
      Cobrada
    </span>
  );
}

function isoLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function presetFechas(clave: "hoy" | "ayer" | "7dias" | "mes"): { desde: string; hasta: string } {
  const hoy = new Date();
  if (clave === "hoy") return { desde: isoLocal(hoy), hasta: isoLocal(hoy) };
  if (clave === "ayer") {
    const ayer = new Date(hoy);
    ayer.setDate(ayer.getDate() - 1);
    const f = isoLocal(ayer);
    return { desde: f, hasta: f };
  }
  if (clave === "7dias") {
    const d = new Date(hoy);
    d.setDate(d.getDate() - 6);
    return { desde: isoLocal(d), hasta: isoLocal(hoy) };
  }
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  return { desde: isoLocal(inicioMes), hasta: isoLocal(hoy) };
}

export function VentasListado() {
  const searchParams = useSearchParams();
  const estadoInicial = ((): EstadoFiltroVentas => {
    const q = searchParams.get("estado");
    return q === "deuda" || q === "anuladas" ? q : "todas";
  })();
  const [filtros, setFiltros] = useState<FiltrosVentas>({ ...FILTROS_INICIALES, estado: estadoInicial });
  const [ventaSeleccionadaId, setVentaSeleccionadaId] = useState<string | null>(null);
  const { data, isPending, isError, error, refetch, isFetching } = useVentas(filtros);

  const cambiar = (cambios: Partial<FiltrosVentas>) => setFiltros((f) => ({ ...f, pagina: 1, ...cambios }));
  const rangoIncompleto = Boolean(filtros.desde) !== Boolean(filtros.hasta);
  const estadoActual: EstadoFiltroVentas = filtros.estado ?? "todas";
  const hayFiltros = Boolean(filtros.desde || filtros.hasta || filtros.cliente || estadoActual !== "todas");

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["hoy", "Hoy"],
                ["ayer", "Ayer"],
                ["7dias", "7 días"],
                ["mes", "Este mes"],
              ] as const
            ).map(([clave, etiqueta]) => {
              const p = presetFechas(clave);
              const activo = filtros.desde === p.desde && filtros.hasta === p.hasta;
              return (
                <Button
                  key={clave}
                  type="button"
                  size="sm"
                  variant={activo ? "secondary" : "ghost"}
                  onClick={() => cambiar(activo ? { desde: "", hasta: "" } : p)}
                >
                  {etiqueta}
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por estado">
            {(
              [
                ["todas", "Todas"],
                ["deuda", "Con saldo"],
                ["anuladas", "Anuladas"],
              ] as const
            ).map(([clave, etiqueta]) => (
              <Button
                key={clave}
                type="button"
                size="sm"
                variant={estadoActual === clave ? "secondary" : "ghost"}
                onClick={() => cambiar({ estado: clave })}
              >
                {etiqueta}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-0 flex-1 basis-[calc(50%-0.75rem)] flex-col gap-1.5 sm:flex-none sm:basis-auto">
            <Label htmlFor="ventas-desde">Desde</Label>
            <Input id="ventas-desde" type="date" value={filtros.desde} onChange={(e) => cambiar({ desde: e.target.value })} />
          </div>
          <div className="flex min-w-0 flex-1 basis-[calc(50%-0.75rem)] flex-col gap-1.5 sm:flex-none sm:basis-auto">
            <Label htmlFor="ventas-hasta">Hasta</Label>
            <Input id="ventas-hasta" type="date" value={filtros.hasta} onChange={(e) => cambiar({ hasta: e.target.value })} />
          </div>
          <div className="flex min-w-48 flex-1 flex-col gap-1.5">
            <Label htmlFor="ventas-cliente">Cliente</Label>
            <Input
              id="ventas-cliente"
              placeholder="Buscar por nombre"
              value={filtros.cliente}
              onChange={(e) => cambiar({ cliente: e.target.value })}
            />
          </div>
          {hayFiltros && (
            <Button variant="ghost" onClick={() => setFiltros(FILTROS_INICIALES)}>
              Limpiar
            </Button>
          )}
        </div>
        {rangoIncompleto && <p className="text-xs text-muted-foreground">Elegí las dos fechas para filtrar por rango.</p>}

        {isPending ? (
          <CargandoFilas filas={8} />
        ) : isError ? (
          <ErrorDatos error={error} onReintentar={() => refetch()} />
        ) : data.items.length === 0 ? (
          <SinDatos
            mensaje={hayFiltros ? "No hay ventas con esos filtros." : "Todavía no hay ventas."}
            accion={
              hayFiltros ? (
                <Button variant="outline" size="sm" onClick={() => setFiltros(FILTROS_INICIALES)}>
                  Limpiar filtros
                </Button>
              ) : (
                <Link href="/ventas/nueva" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground">
                  Registrar primera venta
                </Link>
              )
            }
          />
        ) : (
          <div className={isFetching ? "opacity-60 transition-opacity" : undefined}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>N°</TableHead>
                  <TableHead className="hidden lg:table-cell">Fecha</TableHead>
                  <TableHead className="hidden lg:table-cell">Cliente</TableHead>
                  <TableHead className="hidden lg:table-cell">Productos</TableHead>
                  <TableHead className="hidden lg:table-cell">Pago</TableHead>
                  <TableHead className="hidden xl:table-cell">Ubicación</TableHead>
                  <TableHead className="hidden xl:table-cell">Cargó</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="hidden lg:table-cell">Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((v) => (
                  <TableRow
                    key={v.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a,button")) return;
                      setVentaSeleccionadaId(v.id);
                    }}
                    className={`cursor-pointer ${v.anulada ? "opacity-60" : ""}`}
                  >
                    <TableCell className="tabular-nums">
                      <Link prefetch={false} href={`/ventas/${v.id}`} className="font-medium hover:underline">
                        {v.numeroVenta ?? "Ver"}
                      </Link>
                      {/* En celular y tablet las columnas secundarias van debajo del número. */}
                      <div className="mt-0.5 max-w-[55vw] truncate text-xs text-muted-foreground md:max-w-[280px] lg:hidden">
                        {formatoFechaHora(v.fecha)}
                        {v.clienteNombre ? ` · ${v.clienteNombre}` : ""}
                        {v.ubicacion ? ` · ${v.ubicacion}` : ""}
                        {v.cargadoPor ? ` · ${v.cargadoPor}` : ""}
                      </div>
                      <div className="max-w-[55vw] truncate text-xs text-muted-foreground md:max-w-[280px] lg:hidden">{v.productos}</div>
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap tabular-nums lg:table-cell">{formatoFechaHora(v.fecha)}</TableCell>
                    <TableCell className="hidden max-w-28 truncate lg:table-cell" title={v.clienteNombre ?? undefined}>
                      {v.clienteNombre ?? <span className="text-muted-foreground/60">—</span>}
                    </TableCell>
                    <TableCell className="hidden max-w-56 truncate lg:table-cell xl:max-w-40" title={v.productos}>
                      {v.productos}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell whitespace-nowrap">{ETIQUETA_FORMA[v.formaPago] ?? v.formaPago}</TableCell>
                    <TableCell className="hidden max-w-32 truncate xl:table-cell" title={v.ubicacion ?? undefined}>
                      {v.ubicacion ?? <span className="text-muted-foreground/60">—</span>}
                    </TableCell>
                    <TableCell className="hidden max-w-28 truncate xl:table-cell" title={v.cargadoPor ?? undefined}>
                      {v.cargadoPor ?? <span className="text-muted-foreground/60">—</span>}
                    </TableCell>
                    <TableCell className="text-right align-top font-medium tabular-nums lg:align-middle">
                      {formatoPesos(v.total)}
                      <div className="mt-0.5 text-xs font-normal lg:hidden">
                        <EstadoVenta venta={v} />
                      </div>
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap lg:table-cell">
                      <EstadoVenta venta={v} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {data && (
          <Paginacion
            pagina={filtros.pagina}
            porPagina={VENTAS_POR_PAGINA}
            total={data.total}
            onCambiar={(pagina) => setFiltros((f) => ({ ...f, pagina }))}
          />
        )}
      </CardContent>
      <VentaQuickViewSheet ventaId={ventaSeleccionadaId} onCerrar={() => setVentaSeleccionadaId(null)} />
    </Card>
  );
}
