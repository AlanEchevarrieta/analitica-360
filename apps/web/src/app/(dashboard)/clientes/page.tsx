import Link from "next/link";
import { KanbanSquare, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ClientesListado } from "@/features/clientes/components/ClientesListado";

export default function Page() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Clientes</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/clientes/embudo" className={buttonVariants({ variant: "outline" })}>
            <KanbanSquare aria-hidden /> Embudo CRM
          </Link>
          <Link href="/clientes/cuenta-corriente" className={buttonVariants({ variant: "outline" })}>
            Cuenta corriente
          </Link>
          <Link href="/clientes/segmentos" className={buttonVariants({ variant: "outline" })}>
            Segmentos y difusiones
          </Link>
          <Link href="/clientes/nuevo" className={buttonVariants()}>
            <Plus aria-hidden /> Nuevo cliente
          </Link>
        </div>
      </div>
      <ClientesListado />
    </div>
  );
}
