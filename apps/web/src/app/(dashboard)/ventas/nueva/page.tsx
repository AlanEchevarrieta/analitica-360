import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { NuevaVentaForm } from "@/features/ventas/components/NuevaVentaForm";

export default async function Page(props: PageProps<"/ventas/nueva">) {
  const { presupuesto, turno, fecha, oportunidadId, clienteNombre } = await props.searchParams;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Link href="/ventas" className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label="Volver a ventas">
          <ArrowLeft />
        </Link>
        <h1 className="text-xl font-semibold">Nueva venta</h1>
      </div>
      <NuevaVentaForm
        presupuestoId={typeof presupuesto === "string" ? presupuesto : null}
        turno={typeof turno === "string" && typeof fecha === "string" ? { id: turno, fecha } : null}
        oportunidad={typeof oportunidadId === "string" ? { id: oportunidadId, clienteNombre: typeof clienteNombre === "string" ? clienteNombre : null } : null}
      />
    </div>
  );
}
