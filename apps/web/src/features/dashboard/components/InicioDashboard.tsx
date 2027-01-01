"use client";

import Link from "next/link";

import { AlertTriangle, ArrowRight, BookOpen, Cake, CalendarDays, ClipboardList, Download, FileSpreadsheet, FolderOpen, Landmark, PackageX, Plus, Scale, ShoppingCart, Sparkles, TrendingDown, TrendingUp, Truck, Wallet } from "lucide-react";
import { calcularModulosEfectivos } from "@analitica360/shared-types";
import { useConfiguracion } from "@/features/configuracion/hooks/use-configuracion";
import { useAcceso } from "@/hooks/use-acceso";
import { useRol } from "@/hooks/use-rol";
import { ACTIVIDADES_POR_DEFECTO } from "@/lib/rubros";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { buttonVariants } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { formatoNumero, formatoMoneda } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { useDashboard } from "../hooks/use-dashboard";
import { AvisoMonotributo } from "@/features/analytics/components/MonotributoCard";

const GRAFICO_7_DIAS = { total: { label: "Total", color: "var(--chart-1)" } } satisfies ChartConfig;

/** Los más urgentes (la API los ordena por stock); el resto, en Inventario. */
const MAX_STOCK_BAJO = 10;

function VariacionBadge({ actual, anterior, etiqueta }: { actual: number; anterior?: number; etiqueta: string }) {
  if (anterior === undefined || (actual === 0 && anterior === 0)) return null;
  if (anterior <= 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
        <TrendingUp className="size-3" aria-hidden />
        <span>Con movimiento {etiqueta}</span>
      </span>
    );
  }
  const pct = Math.round(((actual - anterior) / anterior) * 100);
  const sube = pct >= 0;
  const Icono = sube ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-medium tabular-nums",
        sube ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400",
      )}
    >
      <Icono className="size-3" aria-hidden />
      <span>
        {sube ? "+" : ""}
        {pct}% {etiqueta}
      </span>
    </span>
  );
}

function Kpi({
  titulo,
  valor,
  detalle,
  comparativa,
}: {
  titulo: string;
  valor: string;
  detalle?: string;
  comparativa?: React.ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{titulo}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{valor}</CardTitle>
        {(detalle || comparativa) && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            {detalle && <p className="text-xs text-muted-foreground">{detalle}</p>}
            {comparativa}
          </div>
        )}
      </CardHeader>
    </Card>
  );
}

/** `debajoDeCifras`: lo que va justo debajo de las ventas de hoy, semana y mes (punto de equilibrio y objetivos). */
export function InicioDashboard({ debajoDeCifras }: { debajoDeCifras?: React.ReactNode } = {}) {
  const { data, isPending, isError, error, refetch } = useDashboard();
  const { puede } = useAcceso();
  const rol = useRol();
  const configData = useConfiguracion().data;
  const actividades = configData?.actividades ?? ACTIVIDADES_POR_DEFECTO;
  const modulosEfectivos =
    configData?.modulosEfectivos ?? calcularModulosEfectivos(actividades, configData?.modulos);

  if (isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Cargando resumen">
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-32 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-4 flex flex-col gap-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-28" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }
  if (isError) return <ErrorDatos error={error} onReintentar={() => refetch()} />;

  const comp = data.comparativas;
  const pend = data.pendientes;
  const ticketPromHoy = data.hoy.cantidad > 0 ? data.hoy.total / data.hoy.cantidad : 0;
  const verVentasDeuda = Boolean(pend && pend.ventasConSaldo > 0 && puede("ventas"));
  const verPedidosPend = Boolean(
    pend &&
      pend.pedidosPendientes > 0 &&
      puede("pedidos") &&
      modulosEfectivos.pedidos !== false &&
      (actividades.includes("productos") || actividades.includes("produccion")),
  );
  const verTurnosHoy = Boolean(
    pend &&
      pend.turnosHoySinCobrar > 0 &&
      puede("ventas") &&
      modulosEfectivos.agenda !== false &&
      actividades.includes("servicios"),
  );
  const sinStockCount = data.alertasStock.filter((s) => s.stock <= 0).length;
  const verSinStock = sinStockCount > 0 && puede("inventario");
  const puedeOrdenCompra = puede("compras") && modulosEfectivos.compras !== false;
  const hrefReponer = puedeOrdenCompra ? "/compras/ordenes/nueva" : puede("compras") ? "/compras/nueva" : "/inventario";
  const hayPendientes = verVentasDeuda || verPedidosPend || verTurnosHoy || verSinStock;

  return (
    <div className="flex flex-col gap-4">
      <AvisoMonotributo />

      {/* Accesos rápidos operativos (o portal de estudio contable para contador) + Copilot IA */}
      {rol === "contador" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Scale className="size-3.5 text-primary" aria-hidden />
              <span>Modo Contador · solo lectura</span>
            </span>
            <Link href="/analytics/libro" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 text-xs")}>
              <BookOpen className="size-3.5" aria-hidden /> Libro diario
            </Link>
            <Link href="/analytics/estados" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 text-xs")}>
              <FileSpreadsheet className="size-3.5" aria-hidden /> Estados contables
            </Link>
            <Link href="/documentos" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 text-xs")}>
              <FolderOpen className="size-3.5" aria-hidden /> Comprobantes
            </Link>
            <Link href="/configuracion?s=exportar" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 text-xs")}>
              <Download className="size-3.5" aria-hidden /> Exportar
            </Link>
          </div>
          <span className="text-[11px] text-muted-foreground">Cambiá de empresa desde el selector arriba a la derecha.</span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/ventas/nueva" className={cn(buttonVariants({ size: "sm" }), "gap-1.5 shadow-xs")}>
              <Plus className="size-3.5" aria-hidden /> Nueva venta
            </Link>
            <Link href="/pedidos/nuevo" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}>
              <ClipboardList className="size-3.5" aria-hidden /> Nuevo pedido
            </Link>
            <Link href="/caja" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}>
              <Landmark className="size-3.5" aria-hidden /> Caja
            </Link>
            <Link href="/compras/nueva" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "hidden gap-1.5 sm:inline-flex")}>
              <ShoppingCart className="size-3.5" aria-hidden /> Cargar compra
            </Link>
          </div>

          <Link
            href="/ia"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
          >
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            <span>Analítica Copilot</span>
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        </div>
      )}

      {hayPendientes && pend && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2" aria-label="Pendientes de atención">
          <span className="text-xs font-medium text-muted-foreground">Requiere atención:</span>
          {verVentasDeuda && (
            <Link
              href="/ventas?estado=deuda"
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
            >
              <Wallet className="size-3.5" aria-hidden />
              <span>
                {pend.ventasConSaldo} {pend.ventasConSaldo === 1 ? "venta con saldo" : "ventas con saldo"}
              </span>
            </Link>
          )}
          {verPedidosPend && (
            <Link
              href="/pedidos"
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300"
            >
              <Truck className="size-3.5" aria-hidden />
              <span>
                {pend.pedidosPendientes} {pend.pedidosPendientes === 1 ? "pedido pendiente" : "pedidos pendientes"}
              </span>
            </Link>
          )}
          {verTurnosHoy && (
            <Link
              href="/agenda"
              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              <CalendarDays className="size-3.5" aria-hidden />
              <span>
                {pend.turnosHoySinCobrar} {pend.turnosHoySinCobrar === 1 ? "turno hoy sin cobrar" : "turnos hoy sin cobrar"}
              </span>
            </Link>
          )}
          {verSinStock && (
            <Link
              href={hrefReponer}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
            >
              <PackageX className="size-3.5" aria-hidden />
              <span>
                {sinStockCount} {sinStockCount === 1 ? "producto sin stock" : "productos sin stock"}
              </span>
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi
          titulo="Ventas de hoy"
          valor={formatoMoneda(data.hoy.total)}
          detalle={
            data.hoy.cantidad > 0
              ? `${data.hoy.cantidad} ${data.hoy.cantidad === 1 ? "venta" : "ventas"} · prom. ${formatoMoneda(ticketPromHoy)}`
              : "Sin ventas hoy"
          }
          comparativa={<VariacionBadge actual={data.hoy.total} anterior={comp?.ayerTotal} etiqueta="vs ayer" />}
        />
        <Kpi
          titulo="Esta semana"
          valor={formatoMoneda(data.semana)}
          comparativa={<VariacionBadge actual={data.semana} anterior={comp?.semanaAnteriorTotal} etiqueta="vs sem. ant." />}
        />
        <Kpi
          titulo="Este mes"
          valor={formatoMoneda(data.mes)}
          comparativa={<VariacionBadge actual={data.mes} anterior={comp?.mesAnteriorTotal} etiqueta="vs mes ant." />}
        />
        <Kpi titulo="Compras del mes" valor={formatoMoneda(data.comprasMes)} />
      </div>

      {debajoDeCifras}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Últimos 7 días</CardTitle>
            <CardDescription>Total vendido por día</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ChartContainer config={GRAFICO_7_DIAS} className="aspect-auto h-full w-full">
              <BarChart data={data.ultimos7} margin={{ left: 8, right: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="dia" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                  width={70}
                  tickFormatter={(v: number) => formatoMoneda(v)}
                />
                <ChartTooltip content={<ChartTooltipContent valueFormatter={(v) => formatoMoneda(Number(v))} />} />
                <Bar dataKey="total" fill="var(--color-total)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Más vendidos</CardTitle>
            <CardDescription>Unidades vendidas esta semana</CardDescription>
          </CardHeader>
          <CardContent>
            {data.top5.length === 0 ? (
              <SinDatos mensaje="Todavía no hay ventas esta semana." />
            ) : (
              <ol className="flex flex-col gap-2">
                {data.top5.map((p, i) => (
                  <li key={p.nombre} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      <span className="mr-2 text-muted-foreground tabular-nums">{i + 1}.</span>
                      {p.nombre}
                    </span>
                    <span className="font-medium tabular-nums">{formatoNumero(p.unidades)}</span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-amber-500" aria-hidden />
                Stock bajo
              </CardTitle>
              <CardDescription>Productos activos en el umbral de alerta o por debajo</CardDescription>
            </div>
            {data.alertasStock.length > 0 && puede("compras") && (
              <Link
                href={hrefReponer}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 gap-1.5 text-xs")}
              >
                <ShoppingCart className="size-3.5" aria-hidden />
                <span>{puedeOrdenCompra ? "Orden de compra" : "Cargar compra"}</span>
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {data.alertasStock.length === 0 ? (
              <SinDatos mensaje="Ningún producto con stock bajo." />
            ) : (
              <>
              <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {data.alertasStock.slice(0, MAX_STOCK_BAJO).map((p) => (
                  <li key={p.productoId ?? p.nombre}>
                    <Link
                      href={p.productoId ? `/productos/${p.productoId}` : "/inventario"}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-muted/60"
                    >
                      <span className="truncate">{p.nombre}</span>
                      <span
                        className={`font-medium tabular-nums ${p.stock <= 0 ? "text-destructive" : "text-amber-500"}`}
                      >
                        {formatoNumero(p.stock)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {data.alertasStock.length > MAX_STOCK_BAJO && (
                <Link href="/inventario" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                  <span>Ver {data.alertasStock.length - MAX_STOCK_BAJO} más en Inventario</span>
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cake className="size-4" aria-hidden />
              Cumpleaños próximos
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.cumples.length === 0 ? (
              <SinDatos mensaje="No hay cumpleaños próximos." />
            ) : (
              <ul className="flex flex-col gap-1.5">
                {data.cumples.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/clientes/${c.id}`}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-muted/60"
                    >
                      <span className="truncate">{c.nombre}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{c.dias === 0 ? "Hoy" : `en ${c.dias} d`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
