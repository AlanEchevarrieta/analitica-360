import { Suspense } from "react";
import { CargandoFilas } from "@/components/shared/estado-datos";
import { ConfiguracionVista } from "@/features/configuracion/components/ConfiguracionVista";

export default function Page() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Configuración</h1>
        <p className="text-sm text-muted-foreground">
          Ajustá tu operación, tienda online, envíos, facturación, apariencia y permisos del equipo.
        </p>
      </div>
      <Suspense fallback={<CargandoFilas filas={8} />}>
        <ConfiguracionVista />
      </Suspense>
    </div>
  );
}
