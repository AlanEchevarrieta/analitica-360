import Link from "next/link";
import { redirect } from "next/navigation";
import { OrganizationList } from "@clerk/nextjs";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { Logo } from "@/features/sitio/components/Logo";
import { clerkAparienciaTarjetaEmbebida } from "@/lib/clerk-appearance";

// Toda la API está scopeada a la organización activa de Clerk (EmpresaScopeGuard):
// sin una empresa elegida en la sesión, el dashboard no puede cargar datos.
export default async function Page() {
  const { userId } = await auth({ treatPendingAsSignedOut: false });
  if (!userId) redirect("/sign-in");
  // Cuenta nueva sin ninguna empresa: va directo al alta con prueba gratis.
  const { totalCount } = await (await clerkClient()).users.getOrganizationMembershipList({ userId, limit: 1 });
  if (totalCount === 0) redirect("/bienvenida");

  return (
    <div className="flex min-h-screen flex-1 flex-col items-center justify-center gap-6 bg-background px-4 py-12">
      <Link href="/" aria-label="Analítica 360">
        <Logo />
      </Link>
      <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-slate-950/5 dark:shadow-black/35">
        <OrganizationList
          hidePersonal
          afterSelectOrganizationUrl="/inicio"
          appearance={{
            ...clerkAparienciaTarjetaEmbebida,
            elements: {
              ...clerkAparienciaTarjetaEmbebida.elements,
              organizationListCreateOrganizationActionButton: { display: "none" },
            },
          }}
        />
      </div>
    </div>
  );
}
