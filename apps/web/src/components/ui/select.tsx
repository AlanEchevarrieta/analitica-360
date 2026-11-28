import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectProps extends Omit<React.ComponentProps<"select">, "size"> {
  /** Alto estándar (h-9) o compacto (h-8). */
  tamano?: "default" | "sm";
  contenedorClassName?: string;
}

/**
 * Selector nativo unificado con el mismo borde, alto, foco y tema que `<Input>`,
 * manteniendo compatibilidad total con formularios y lectores de pantalla.
 */
function Select({ className, contenedorClassName, tamano = "default", children, ...props }: SelectProps) {
  return (
    <div className={cn("relative inline-flex w-full items-center", contenedorClassName)}>
      <select
        data-slot="select"
        className={cn(
          "w-full min-w-0 appearance-none rounded-lg border border-input bg-transparent pr-8 pl-2.5 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80",
          tamano === "sm" ? "h-8 text-sm" : "h-9",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground" aria-hidden />
    </div>
  );
}

export { Select };
