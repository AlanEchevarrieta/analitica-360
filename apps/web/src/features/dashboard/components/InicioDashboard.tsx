"use client";

import Link from "next/link";

import { AlertTriangle, ArrowRight, Cake, ClipboardList, Landmark, Plus, ShoppingCart, Sparkles } from "lucide-react";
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

function Kpi({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{titulo}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{valor}</CardTitle>
        {detalle && <p className="text-xs text-muted-foreground">{detalle}</p>}
      </CardHeader>
    </Card>
  );
}

/** `debajoDeCifras`: lo que va justo debajo de las ventas de hoy, semana y mes (punto de equilibrio y objetivos). */
export function InicioDashboard({ debajoDeCifras }: { debajoDeCifras?: React.ReactNode } = {}) {
  const { data, isPending, isError, error, refetch } = useDashboard();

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

  return (
    <div className="flex flex-col gap-4">
      <AvisoMonotributo />

      {/* Accesos rápidos operativos + acceso discreto a Copilot IA */}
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
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi
          titulo="Ventas de hoy"
          valor={formatoMoneda(data.hoy.total)}
          detalle={`${data.hoy.cantidad} ${data.hoy.cantidad === 1 ? "venta" : "ventas"}`}
        />
        <Kpi titulo="Esta semana" valor={formatoMoneda(data.semana)} />
        <Kpi titulo="Este mes" valor={formatoMoneda(data.mes)} />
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
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500" aria-hidden />
              Stock bajo
            </CardTitle>
            <CardDescription>Productos activos en el umbral de alerta o por debajo</CardDescription>
          </CardHeader>
          <CardContent>
            {data.alertasStock.length === 0 ? (
              <SinDatos mensaje="Ningún producto con stock bajo." />
            ) : (
              <>
              <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {data.alertasStock.slice(0, MAX_STOCK_BAJO).map((p) => (
                  <li key={p.nombre}>
                    <Link
                      href="/inventario"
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
