"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { Paginacion } from "@/components/shared/paginacion";
import { formatoPesos } from "@/lib/formato";
import { COMPRAS_POR_PAGINA, useCompras } from "../hooks/use-compras";

/** "2026-09-25" -> "25/09/2026" sin pasar por Date (evita el corrimiento de zona horaria). */
function fechaCorta(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function ComprasListado() {
  const [pagina, setPagina] = useState(1);
  const [proveedor, setProveedor] = useState("");
  const [soloCredito, setSoloCredito] = useState(false);
  const { data, isPending, isError, error, refetch, isFetching } = useCompras(pagina, proveedor);
  const items = soloCredito ? (data?.items ?? []).filter((c) => c.aCredito) : (data?.items ?? []);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            className="max-w-sm"
            placeholder="Buscar por proveedor"
            aria-label="Buscar por proveedor"
            value={proveedor}
            onChange={(e) => {
              setProveedor(e.target.value);
              setPagina(1);
            }}
          />
          <Button
            type="button"
            size="sm"
            variant={soloCredito ? "secondary" : "outline"}
            onClick={() => setSoloCredito((v) => !v)}
          >
            Solo a crédito
          </Button>
        </div>

        {isPending ? (
          <CargandoFilas filas={8} />
        ) : isError ? (
          <ErrorDatos error={error} onReintentar={() => refetch()} />
        ) : items.length === 0 ? (
          <SinDatos
            mensaje={
              soloCredito
                ? "No hay compras a crédito en esta página."
                : proveedor
                  ? "No hay compras de ese proveedor."
                  : "Todavía no hay compras."
            }
            accion={
              proveedor || soloCredito ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setProveedor("");
                    setSoloCredito(false);
                  }}
                >
                  Limpiar filtros
                </Button>
              ) : (
                <Link href="/compras/nueva" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground">
                  Cargar primera compra
                </Link>
              )
            }
          />
        ) : (
          <div className={isFetching ? "opacity-60 transition-opacity" : undefined}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Proveedor</TableHead>
                  <TableHead className="hidden md:table-cell text-right">Mercadería</TableHead>
                  <TableHead className="hidden md:table-cell text-right">Flete / impuestos / otros</TableHead>
                  <TableHead className="text-right">Total real</TableHead>
                  <TableHead className="hidden md:table-cell">Notas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="tabular-nums">{fechaCorta(c.fecha)}</TableCell>
                    <TableCell>{c.proveedorNombre ?? <span className="text-muted-foreground">Sin proveedor</span>}</TableCell>
                    <TableCell className="hidden md:table-cell text-right tabular-nums">{formatoPesos(c.total)}</TableCell>
                    <TableCell className="hidden md:table-cell text-right tabular-nums text-muted-foreground">
                      {c.totalCostosAdicionales > 0 ? formatoPesos(c.totalCostosAdicionales) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {c.aCredito && <span className="mr-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-normal text-amber-600">A crédito</span>}
                      {formatoPesos(c.totalReal)}
                    </TableCell>
                    <TableCell className="hidden md:table-cell max-w-64 truncate text-muted-foreground" title={c.notas ?? undefined}>
                      {c.notas ?? ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {data && <Paginacion pagina={pagina} porPagina={COMPRAS_POR_PAGINA} total={data.total} onCambiar={setPagina} />}
      </CardContent>
    </Card>
  );
}
