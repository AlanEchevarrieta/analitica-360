"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useApiFetch } from "@/hooks/use-api";
import { PresupuestoForm } from "./PresupuestoForm";

/** Alta: al guardar, va a la ficha para mandarlo al cliente. Si viene desde CRM, vincula la oportunidad. */
export function NuevoPresupuesto() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const api = useApiFetch();
  const oportunidadId = searchParams.get("oportunidadId");
  const clienteNombre = searchParams.get("clienteNombre");

  return (
    <PresupuestoForm
      clienteInicial={clienteNombre}
      onListo={async (id) => {
        if (oportunidadId) {
          await api(`/crm/oportunidades/${oportunidadId}/vincular`, {
            method: "POST",
            body: JSON.stringify({ presupuestoId: id }),
          }).catch(() => undefined);
        }
        router.push(`/ventas/presupuestos/${id}`);
      }}
    />
  );
}
