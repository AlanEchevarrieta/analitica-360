"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface OpcionSegmento<T extends string> {
  valor: T;
  etiqueta: string;
  icono?: LucideIcon;
}

/**
 * Pestañas segmentadas uniformes y responsivas (sin cortes ni saltos multilínea en 375px).
 */
export function SegmentedTabs<T extends string>({
  valor,
  onCambiar,
  opciones,
  className,
}: {
  valor: T;
  onCambiar: (valor: T) => void;
  opciones: OpcionSegmento<T>[];
  className?: string;
}) {
  const cols =
    opciones.length === 2
      ? "grid-cols-2"
      : opciones.length === 3
        ? "grid-cols-3"
        : "grid-cols-4";

  return (
    <div
      role="tablist"
      className={cn(
        "grid w-full lg:inline-flex lg:w-auto items-center gap-1 rounded-xl border border-border/70 bg-muted/50 p-1",
        cols,
        className,
      )}
    >
      {opciones.map((op) => {
        const Icono = op.icono;
        const activo = valor === op.valor;
        return (
          <button
            key={op.valor}
            type="button"
            role="tab"
            aria-selected={activo}
            onClick={() => onCambiar(op.valor)}
            className={cn(
              "flex flex-col lg:flex-row items-center justify-center gap-1 lg:gap-1.5 whitespace-nowrap rounded-lg px-2 lg:px-3 py-1.5 lg:py-2 text-[11px] lg:text-sm font-medium transition-all cursor-pointer min-w-0",
              activo ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {Icono && <Icono className="size-3.5 lg:size-4 shrink-0" aria-hidden />}
            <span className="truncate">{op.etiqueta}</span>
          </button>
        );
      })}
    </div>
  );
}
