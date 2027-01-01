"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { formatoNumero, formatoPesos } from "@/lib/formato";
import { useListasPrecios } from "@/features/listas-precios/listas-precios";
import { linkWhatsApp, useClientesLista } from "../hooks/use-clientes";
import { ClienteQuickViewSheet } from "./ClienteQuickViewSheet";

type OrdenClientes = "gasto" | "reciente" | "nombre";

const fecha = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

export function ClientesListado() {
  const { data, isPending, isError, error, refetch } = useClientesLista();
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<OrdenClientes>("gasto");
  const [clienteSeleccionado, setClienteSeleccionado] = useState<{ id: string; listaNombre: string | null } | null>(null);
  const listasPrecios = useListasPrecios();
  const listas = useMemo(() => new Map((listasPrecios.data ?? []).map((l) => [l.id, l.nombre])), [listasPrecios.data]);
  const filas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtradas = (data ?? []).filter(
      (c) => !q || c.nombre.toLowerCase().includes(q) || (c.telefono ?? "").includes(q) || c.etiquetas.some((e) => e.toLowerCase().includes(q)),
    );
    return [...filtradas].sort((a, b) => {
      if (orden === "nombre") return a.nombre.localeCompare(b.nombre, "es");
      if (orden === "reciente") return (b.ultimaCompra ?? "").localeCompare(a.ultimaCompra ?? "");
      return b.totalGastado - a.totalGastado;
    });
  }, [data, busqueda, orden]);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            className="max-w-sm"
            placeholder="Buscar por nombre, teléfono o etiqueta"
            aria-label="Buscar clientes"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <div className="flex flex-wrap gap-1" role="group" aria-label="Ordenar clientes">
            {(
              [
                ["gasto", "Mayor gasto"],
                ["reciente", "Última compra"],
                ["nombre", "A-Z"],
              ] as const
            ).map(([clave, etiqueta]) => (
              <Button
                key={clave}
                type="button"
                size="sm"
                variant={orden === clave ? "secondary" : "ghost"}
                onClick={() => setOrden(clave)}
              >
                {etiqueta}
              </Button>
            ))}
          </div>
        </div>
        {isPending ? (
          <CargandoFilas filas={6} />
        ) : isError ? (
          <ErrorDatos error={error} onReintentar={() => refetch()} />
        ) : filas.length === 0 ? (
          <SinDatos
            mensaje={busqueda ? "Ningún cliente coincide." : "Todavía no hay clientes. Se crean desde acá o al cargar una venta con un cliente nuevo."}
            accion={
              busqueda ? (
                <Button variant="outline" size="sm" onClick={() => setBusqueda("")}>
                  Limpiar búsqueda
                </Button>
              ) : (
                <Link href="/clientes/nuevo" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground">
                  Cargar primer cliente
                </Link>
              )
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead className="hidden lg:table-cell">Teléfono</TableHead>
                <TableHead className="hidden lg:table-cell text-right">Compras</TableHead>
                <TableHead className="text-right">Total gastado</TableHead>
                <TableHead className="hidden xl:table-cell">Última compra</TableHead>
                <TableHead className="hidden xl:table-cell">Etiquetas</TableHead>
                <TableHead className="w-10 text-right">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filas.map((c) => {
                const waUrl = linkWhatsApp(c.telefono, `Hola ${c.nombre}!`);
                return (
                  <TableRow
                    key={c.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a,button")) return;
                      setClienteSeleccionado({
                        id: c.id,
                        listaNombre: c.listaPrecioId ? (listas.get(c.listaPrecioId) ?? null) : null,
                      });
                    }}
                    className="cursor-pointer"
                  >
                    <TableCell className="font-medium">
                      <Link prefetch={false} href={`/clientes/${c.id}`} className="hover:underline">
                        {c.nombre}
                      </Link>
                      {c.telefono && (
                        <span className="block text-xs font-normal tabular-nums text-muted-foreground lg:hidden">
                          {c.telefono}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell tabular-nums text-muted-foreground">{c.telefono ?? "—"}</TableCell>
                    <TableCell className="hidden lg:table-cell text-right tabular-nums">{formatoNumero(c.cantidadCompras)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatoPesos(c.totalGastado)}</TableCell>
                    <TableCell className="hidden xl:table-cell tabular-nums">{fecha(c.ultimaCompra)}</TableCell>
                    <TableCell className="hidden xl:table-cell text-xs text-muted-foreground">
                      {c.listaPrecioId && listas.has(c.listaPrecioId) && <span className="mr-1.5 rounded bg-primary/15 px-1.5 py-0.5 font-medium text-primary">{listas.get(c.listaPrecioId)}</span>}
                      {c.etiquetas.join(", ")}
                    </TableCell>
                    <TableCell className="text-right">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={`Escribir por WhatsApp a ${c.nombre}`}
                          aria-label={`Escribir por WhatsApp a ${c.nombre}`}
                          className="inline-flex size-7 items-center justify-center rounded-md text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                        >
                          <MessageCircle className="size-4" aria-hidden />
                        </a>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <ClienteQuickViewSheet
        clienteId={clienteSeleccionado?.id ?? null}
        listaNombre={clienteSeleccionado?.listaNombre}
        onCerrar={() => setClienteSeleccionado(null)}
      />
    </Card>
  );
}
