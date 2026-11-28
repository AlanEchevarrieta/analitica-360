"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface OpcionesConfirmacion {
  titulo: string;
  descripcion?: string;
  confirmarTexto?: string;
  cancelarTexto?: string;
  variante?: "destructive" | "default";
}

type Resolver = (ok: boolean) => void;

const ConfirmarContext = React.createContext<((opciones: OpcionesConfirmacion) => Promise<boolean>) | null>(null);

/**
 * Proveedor global de diálogos de confirmación accesibles (reemplaza `window.confirm`).
 */
export function ConfirmarProvider({ children }: { children: React.ReactNode }) {
  const [actual, setActual] = React.useState<OpcionesConfirmacion | null>(null);
  const resolverRef = React.useRef<Resolver | null>(null);

  const confirmar = React.useCallback((opciones: OpcionesConfirmacion) => {
    resolverRef.current?.(false);
    return new Promise<boolean>((resolver) => {
      resolverRef.current = resolver;
      setActual(opciones);
    });
  }, []);

  const responder = React.useCallback((ok: boolean) => {
    const fn = resolverRef.current;
    resolverRef.current = null;
    setActual(null);
    fn?.(ok);
  }, []);

  const variante = actual?.variante ?? "destructive";

  return (
    <ConfirmarContext.Provider value={confirmar}>
      {children}
      <Dialog open={Boolean(actual)} onOpenChange={(abierto) => !abierto && responder(false)}>
        <DialogContent className="max-w-sm" showCloseButton={false}>
          <DialogHeader>
            <div className="flex items-start gap-3">
              {variante === "destructive" && (
                <div className="mt-0.5 rounded-lg bg-destructive/10 p-2 text-destructive shrink-0">
                  <AlertTriangle className="size-4" aria-hidden />
                </div>
              )}
              <div className="flex flex-col gap-1">
                <DialogTitle>{actual?.titulo}</DialogTitle>
                {actual?.descripcion && (
                  <DialogDescription>{actual.descripcion}</DialogDescription>
                )}
              </div>
            </div>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => responder(false)}>
              {actual?.cancelarTexto ?? "Cancelar"}
            </Button>
            <Button
              type="button"
              variant={variante === "destructive" ? "destructive" : "default"}
              onClick={() => responder(true)}
            >
              {actual?.confirmarTexto ?? "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmarContext.Provider>
  );
}

/**
 * Hook para pedir confirmación mediante diálogo modal consistente (`await confirmar(...)`).
 */
export function useConfirmar() {
  const fn = React.useContext(ConfirmarContext);
  if (!fn) {
    throw new Error("useConfirmar debe usarse dentro de ConfirmarProvider");
  }
  return fn;
}
