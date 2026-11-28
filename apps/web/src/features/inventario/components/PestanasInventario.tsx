"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const PESTANAS = [
  { href: "/inventario", etiqueta: "Stock" },
  { href: "/inventario/movimientos", etiqueta: "Movimientos" },
];

/** Inventario: stock actual o todos los movimientos juntos. */
export function PestanasInventario() {
  const pathname = usePathname();
  return (
    <nav
      className="inline-flex w-fit items-center gap-1 rounded-xl border border-border/70 bg-muted/50 p-1"
      aria-label="Secciones de inventario"
    >
      {PESTANAS.map((p) => (
        <Link
          key={p.href}
          href={p.href}
          aria-current={pathname === p.href ? "page" : undefined}
          className={cn(
            "rounded-lg px-3 py-1.5 text-sm font-medium transition-all",
            pathname === p.href ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {p.etiqueta}
        </Link>
      ))}
    </nav>
  );
}
