"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { Paginacion } from "@/components/shared/paginacion";
import { formatoFechaHora, formatoPesos } from "@/lib/formato";
import { PEDIDOS_POR_PAGINA, useColaboradores, usePedidos } from "../hooks/use-pedidos";
import { ESTADOS, ORIGENES, type EstadoPedido, type OrigenPedido } from "../types";
import { EstadoPedidoBadge } from "./EstadoPedidoBadge";
import { PedidoQuickViewSheet } from "./PedidoQuickViewSheet";

export function PedidosListado() {
  const [pagina, setPagina] = useState(1);
  const [estado, setEstado] = useState<EstadoPedido | "">("");
  const [origen, setOrigen] = useState<OrigenPedido | "">("");
  const [pedidoSeleccionadoId, setPedidoSeleccionadoId] = useState<string | null>(null);
  const { data, isPending, isError, error, refetch, isFetching } = usePedidos(pagina, estado, origen);
  const colaboradores = useColaboradores();
  const nombreDe = (id: string | null) => colaboradores.data?.find((c) => c.id === id)?.nombre ?? null;

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Estado">
          {[{ valor: "" as const, etiqueta: "Todos" }, ...ESTADOS].map((e) => (
            <Button
              key={e.valor || "todos"}
              size="sm"
              variant={estado === e.valor ? "secondary" : "ghost"}
              aria-pressed={estado === e.valor}
              onClick={() => {
                setEstado(e.valor);
                setPagina(1);
              }}
            >
              {e.etiqueta}
            </Button>
          ))}
          <Select
            tamano="sm"
            contenedorClassName="ml-auto w-auto"
            aria-label="Origen"
            value={origen}
            onChange={(e) => {
              setOrigen(e.target.value as OrigenPedido | "");
              setPagina(1);
            }}
          >
            <option value="">Todos los orígenes</option>
            {Object.entries(ORIGENES).map(([valor, etiqueta]) => (
              <option key={valor} value={valor}>
                {etiqueta}
              </option>
            ))}
          </Select>
        </div>

        {isPending ? (
          <CargandoFilas filas={8} />
        ) : isError ? (
          <ErrorDatos error={error} onReintentar={() => refetch()} />
        ) : data.items.length === 0 ? (
          <SinDatos
            mensaje={estado || origen ? "No hay pedidos con esos filtros." : "Todavía no hay pedidos."}
            accion={
              estado || origen ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEstado("");
                    setOrigen("");
                    setPagina(1);
                  }}
                >
                  Limpiar filtros
                </Button>
              ) : (
                <Link href="/pedidos/nuevo" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground">
                  Crear primer pedido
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
                  <TableHead className="hidden md:table-cell">Fecha</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead className="hidden md:table-cell">Origen</TableHead>
                  <TableHead className="hidden md:table-cell">Asignado a</TableHead>
                  <TableHead className="hidden md:table-cell text-right">Total</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((p) => (
                  <TableRow
                    key={p.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a,button")) return;
                      setPedidoSeleccionadoId(p.id);
                    }}
                    className="cursor-pointer"
                  >
                    <TableCell className="font-medium tabular-nums">
                      <Link prefetch={false} href={`/pedidos/${p.id}`} className="hover:underline">
                        {p.numeroPedido}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden md:table-cell whitespace-nowrap tabular-nums">{formatoFechaHora(p.createdAt)}</TableCell>
                    <TableCell>{p.clienteNombre ?? <span className="text-muted-foreground">Sin nombre</span>}</TableCell>
                    <TableCell className="hidden md:table-cell text-muted-foreground">{ORIGENES[p.origen] ?? p.origen}</TableCell>
                    <TableCell className="hidden md:table-cell text-muted-foreground">{nombreDe(p.asignadoAId) ?? "—"}</TableCell>
                    <TableCell className="hidden md:table-cell text-right font-medium tabular-nums">{formatoPesos(p.total)}</TableCell>
                    <TableCell>
                      <EstadoPedidoBadge estado={p.estado} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {data && <Paginacion pagina={pagina} porPagina={PEDIDOS_POR_PAGINA} total={data.total} onCambiar={setPagina} />}
      </CardContent>
      <PedidoQuickViewSheet pedidoId={pedidoSeleccionadoId} onCerrar={() => setPedidoSeleccionadoId(null)} />
    </Card>
  );
}
