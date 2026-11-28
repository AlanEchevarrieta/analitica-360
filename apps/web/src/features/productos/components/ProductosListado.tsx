"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { abreviaturaUnidad } from "@/lib/unidades";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { Paginacion } from "@/components/shared/paginacion";
import { formatoNumero, formatoPesos } from "@/lib/formato";
import { useProductos } from "../hooks/use-productos";
import type { EstadoProducto, FiltrosProductos, OrdenProductos } from "../types";

const POR_PAGINA = 25;
const ESTADOS: { valor: EstadoProducto; etiqueta: string }[] = [
  { valor: "activos", etiqueta: "Activos" },
  { valor: "inactivos", etiqueta: "Inactivos" },
  { valor: "todos", etiqueta: "Todos" },
];
const ORDENES: { valor: OrdenProductos; etiqueta: string }[] = [
  { valor: "demanda", etiqueta: "Más vendidos" },
  { valor: "nombre", etiqueta: "A-Z" },
];

const TIPOS = [
  { valor: "todos", etiqueta: "Todo tipo" },
  { valor: "venta", etiqueta: "Para vender" },
  { valor: "servicios", etiqueta: "Servicios" },
  { valor: "insumos", etiqueta: "Insumos" },
] as const;

function margen(precio: number | null, costo: number | null) {
  if (!precio || !costo) return null;
  return Math.round(((precio - costo) / precio) * 100);
}

export function ProductosListado() {
  const router = useRouter();
  const [filtros, setFiltros] = useState<FiltrosProductos>({
    pagina: 1,
    pageSize: POR_PAGINA,
    busqueda: "",
    estado: "activos",
    orden: "demanda",
    tipo: "todos",
  });
  const { data, isPending, isError, error, refetch, isFetching } = useProductos(filtros);
  const cambiar = (cambios: Partial<FiltrosProductos>) => setFiltros((f) => ({ ...f, pagina: 1, ...cambios }));

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            className="max-w-sm"
            placeholder="Buscar por nombre o código de barras"
            aria-label="Buscar productos"
            value={filtros.busqueda}
            onChange={(e) => cambiar({ busqueda: e.target.value })}
          />
          <div className="flex flex-wrap gap-1" role="group" aria-label="Estado">
            {ESTADOS.map((e) => (
              <Button
                key={e.valor}
                size="sm"
                variant={filtros.estado === e.valor ? "secondary" : "ghost"}
                aria-pressed={filtros.estado === e.valor}
                onClick={() => cambiar({ estado: e.valor })}
              >
                {e.etiqueta}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1 sm:border-l sm:pl-3" role="group" aria-label="Tipo">
            {TIPOS.map((t) => (
              <Button key={t.valor} size="sm" variant={filtros.tipo === t.valor ? "secondary" : "ghost"} aria-pressed={filtros.tipo === t.valor} onClick={() => cambiar({ tipo: t.valor })}>
                {t.etiqueta}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1 sm:border-l sm:pl-3" role="group" aria-label="Ordenar">
            {ORDENES.map((o) => (
              <Button
                key={o.valor}
                size="sm"
                variant={filtros.orden === o.valor ? "secondary" : "ghost"}
                aria-pressed={filtros.orden === o.valor}
                onClick={() => cambiar({ orden: o.valor })}
              >
                {o.etiqueta}
              </Button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3 text-sm text-muted-foreground">
            <Link href="/inventario" className="text-xs font-medium text-primary hover:underline">
              Ver faltantes en Inventario
            </Link>
            {data && <span>{formatoNumero(data.activos)} activos</span>}
          </div>
        </div>

        {isPending ? (
          <CargandoFilas filas={8} />
        ) : isError ? (
          <ErrorDatos error={error} onReintentar={() => refetch()} />
        ) : data.items.length === 0 ? (
          <SinDatos
            mensaje={filtros.busqueda ? "Ningún producto coincide con la búsqueda." : "No hay productos."}
            accion={
              filtros.busqueda ? (
                <Button variant="outline" size="sm" onClick={() => cambiar({ busqueda: "" })}>
                  Limpiar búsqueda
                </Button>
              ) : (
                <Link href="/productos/nuevo" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground">
                  Cargar primer producto
                </Link>
              )
            }
          />
        ) : (
          <div className={isFetching ? "opacity-60 transition-opacity" : undefined}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead className="hidden lg:table-cell">Categoría</TableHead>
                  <TableHead className="text-right">Precio</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Costo</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Margen</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Vendidos (90 días)</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((p) => {
                  const m = margen(p.precioVenta, p.costo);
                  return (
                    <TableRow
                      key={p.id}
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest("a,button")) return;
                        router.push(`/productos/${p.id}`);
                      }}
                      className={`cursor-pointer ${p.activo ? "" : "opacity-60"}`}
                    >
                      <TableCell className="font-medium whitespace-normal">
                        <Link prefetch={false} href={`/productos/${p.id}`} className="hover:underline">
                          {p.nombre}
                        </Link>
                        {!p.activo && <span className="ml-2 text-xs text-muted-foreground">(inactivo)</span>}
                        {p.esInsumo && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">Insumo</span>}
                        {p.esServicio && <span className="ml-2 rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-normal text-sky-700 dark:text-sky-300">Servicio</span>}
                        {p.esKit && <span className="ml-2 rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-normal text-primary">Kit</span>}
                        <span className="block text-xs font-normal text-muted-foreground">{p.usaVariantes ? "SKU por variante" : (p.sku ?? "")}</span>
                        {/* En celular y tablet la categoría va debajo del nombre. */}
                        {p.categoriaNombre && <span className="block text-xs font-normal text-muted-foreground lg:hidden">{p.categoriaNombre}</span>}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">{p.categoriaNombre ?? "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {p.esServicio && p.modoPrecio === "a_presupuestar" ? (
                          <span className="text-muted-foreground">A presupuestar</span>
                        ) : p.precioVenta == null ? (
                          "—"
                        ) : (
                          `${formatoPesos(p.precioVenta)}${p.esServicio && p.modoPrecio === "por_hora" ? " / h" : ""}`
                        )}
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums text-muted-foreground lg:table-cell">
                        {p.costo == null ? "—" : formatoPesos(p.costo)}
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums lg:table-cell">{m == null ? "—" : `${m}%`}</TableCell>
                      <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatoNumero(p.vendidos)}</TableCell>
                      {p.esServicio ? (
                        <TableCell className="text-right text-xs text-muted-foreground">{p.duracionMin ? `${p.duracionMin} min` : "—"}</TableCell>
                      ) : (
                        <TableCell className={`text-right font-medium tabular-nums ${p.stock <= 0 ? "text-destructive" : ""}`}>
                          {formatoNumero(p.stock)}
                          {p.unidad !== "unidad" && <span className="ml-1 text-xs font-normal text-muted-foreground">{abreviaturaUnidad(p.unidad)}</span>}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {data && (
          <Paginacion
            pagina={filtros.pagina}
            porPagina={POR_PAGINA}
            total={data.total}
            onCambiar={(pagina) => setFiltros((f) => ({ ...f, pagina }))}
          />
        )}
      </CardContent>
    </Card>
  );
}
