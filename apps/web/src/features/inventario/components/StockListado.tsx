"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { formatoNumero, formatoPesos } from "@/lib/formato";
import { useProductos } from "@/features/productos/hooks/use-productos";
import { useDashboard } from "@/features/dashboard/hooks/use-dashboard";
import { fechasDe } from "@/lib/periodos";
import { useAcceso } from "@/hooks/use-acceso";
import { usePerdidas } from "../hooks/use-kardex";

// La API pagina de a 200 como máximo; alcanza para el catálogo de una pyme.
const MAXIMO = 200;

/**
 * Stock actual de los productos activos, de menor a mayor, con el umbral de
 * alerta del dashboard (configuracion_empresa.inventario.umbral_stock_bajo).
 */
export function StockListado() {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [soloAlertas, setSoloAlertas] = useState(false);
  const productos = useProductos({ pagina: 1, pageSize: MAXIMO, busqueda: "", estado: "activos", orden: "nombre", tipo: "stock" });
  const dashboard = useDashboard();
  const mes = fechasDe("mes");
  const { puedeHacer } = useAcceso();
  const perdidas = usePerdidas(mes.desde, mes.hasta, puedeHacer("ver_costos"));

  const enAlerta = useMemo(
    () => new Set((dashboard.data?.alertasStock ?? []).map((a) => a.nombre)),
    [dashboard.data],
  );
  const filas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (productos.data?.items ?? [])
      .filter((p) => {
        if (q && !p.nombre.toLowerCase().includes(q)) return false;
        if (soloAlertas && p.stock > 0 && !enAlerta.has(p.nombre)) return false;
        return true;
      })
      .sort((a, b) => a.stock - b.stock || a.nombre.localeCompare(b.nombre, "es"));
  }, [productos.data, busqueda, soloAlertas, enAlerta]);

  const valorStock = filas.reduce((acc, p) => acc + Math.max(0, p.stock) * (p.costo ?? 0), 0);
  const sinStock = filas.filter((p) => p.stock <= 0).length;

  if (productos.isPending) return <CargandoFilas filas={10} />;
  if (productos.isError) return <ErrorDatos error={productos.error} onReintentar={() => productos.refetch()} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card size="sm">
          <CardHeader>
            <CardDescription>Productos activos</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{formatoNumero(productos.data.activos)}</CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>Stock bajo o sin stock</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatoNumero(enAlerta.size)}
              <span className="ml-2 text-sm font-normal text-muted-foreground">({sinStock} sin stock)</span>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>Valor del stock (a costo)</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{formatoPesos(valorStock)}</CardTitle>
          </CardHeader>
        </Card>
        {perdidas.data && (
          <Card size="sm">
            <CardHeader>
              <CardDescription>Mermas y roturas (este mes)</CardDescription>
              <CardTitle className={`text-2xl tabular-nums ${perdidas.data.total > 0 ? "text-destructive" : ""}`}>{formatoPesos(perdidas.data.total)}</CardTitle>
              {perdidas.data.porProducto[0] && (
                <p className="text-xs text-muted-foreground">
                  La mayor: {perdidas.data.porProducto[0].nombre} ({formatoPesos(perdidas.data.porProducto[0].valor)})
                </p>
              )}
            </CardHeader>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stock por producto</CardTitle>
          <CardDescription>Ordenado de menor a mayor stock. Tocá un producto para ver su kardex (entradas, salidas y valor) o registrar una merma.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              className="max-w-sm"
              placeholder="Buscar producto"
              aria-label="Buscar producto"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              variant={soloAlertas ? "secondary" : "outline"}
              onClick={() => setSoloAlertas((v) => !v)}
            >
              Solo alertas / sin stock
            </Button>
          </div>
          {filas.length === 0 ? (
            <SinDatos
              mensaje={soloAlertas ? "No hay productos con alerta o sin stock." : "Ningún producto coincide con la búsqueda."}
              accion={
                (busqueda || soloAlertas) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setBusqueda("");
                      setSoloAlertas(false);
                    }}
                  >
                    Limpiar filtros
                  </Button>
                )
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead className="hidden md:table-cell">Categoría</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filas.map((p) => (
                  <TableRow
                    key={p.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a,button")) return;
                      router.push(`/inventario/${p.id}`);
                    }}
                    className="cursor-pointer"
                  >
                    <TableCell className="font-medium whitespace-normal">
                      <Link href={`/inventario/${p.id}`} prefetch={false} className="hover:underline">
                        {p.nombre}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-muted-foreground">{p.categoriaNombre ?? "—"}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatoNumero(p.stock)}</TableCell>
                    <TableCell>
                      {p.stock <= 0 ? (
                        <span className="inline-flex items-center rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
                          Sin stock
                        </span>
                      ) : enAlerta.has(p.nombre) ? (
                        <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                          Stock bajo
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          OK
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
