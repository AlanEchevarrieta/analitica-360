import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { VentasListado } from "@/features/ventas/components/VentasListado";

export default function Page() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Ventas</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/ventas/presupuestos" className={buttonVariants({ variant: "outline" })}>
            Presupuestos
          </Link>
          <Link href="/ventas/devoluciones" className={buttonVariants({ variant: "outline" })}>
            Devoluciones
          </Link>
          <Link href="/ventas/nueva" className={buttonVariants()}>
            <Plus aria-hidden /> Nueva venta
          </Link>
        </div>
      </div>
      <Suspense fallback={null}>
        <VentasListado />
      </Suspense>
    </div>
  );
}
