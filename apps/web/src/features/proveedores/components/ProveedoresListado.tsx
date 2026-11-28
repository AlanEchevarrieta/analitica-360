"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { linkWhatsApp } from "@/features/clientes/hooks/use-clientes";
import { useProveedoresLista } from "../hooks/use-proveedores";

export function ProveedoresListado() {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const { data, isPending, isError, error, refetch } = useProveedoresLista(busqueda);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <Input className="max-w-sm" placeholder="Buscar proveedor" aria-label="Buscar proveedor" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        {isPending ? (
          <CargandoFilas filas={5} />
        ) : isError ? (
          <ErrorDatos error={error} onReintentar={() => refetch()} />
        ) : data.items.length === 0 ? (
          <SinDatos
            mensaje={busqueda ? "Ningún proveedor coincide." : "Todavía no hay proveedores."}
            accion={
              busqueda ? (
                <Button variant="outline" size="sm" onClick={() => setBusqueda("")}>
                  Limpiar búsqueda
                </Button>
              ) : (
                <Link href="/proveedores/nuevo" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground">
                  Cargar primer proveedor
                </Link>
              )
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Proveedor</TableHead>
                <TableHead className="hidden md:table-cell">Qué provee</TableHead>
                <TableHead className="hidden md:table-cell">Vendedor</TableHead>
                <TableHead className="hidden md:table-cell">Condiciones de pago</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((p) => {
                const wa = linkWhatsApp(p.telefono, "Hola! ");
                return (
                  <TableRow
                    key={p.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a,button")) return;
                      router.push(`/proveedores/${p.id}`);
                    }}
                    className={`cursor-pointer ${p.activo ? "" : "opacity-50"}`}
                  >
                    <TableCell className="font-medium">
                      <Link prefetch={false} href={`/proveedores/${p.id}`} className="hover:underline">
                        {p.nombre}
                      </Link>
                      {!p.activo && <span className="ml-2 text-xs text-muted-foreground">(inactivo)</span>}
                    </TableCell>
                    <TableCell className="hidden md:table-cell max-w-64 truncate text-muted-foreground">{p.productosQueProvee ?? "—"}</TableCell>
                    <TableCell className="hidden md:table-cell">{p.nombreVendedor ?? "—"}</TableCell>
                    <TableCell className="hidden md:table-cell text-muted-foreground">{p.condicionesPago ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      {wa && (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label={`WhatsApp a ${p.nombre}`}>
                          <MessageCircle aria-hidden />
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
    </Card>
  );
}
