import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";
import { AuthShell } from "@/components/shared/AuthShell";
import { GuardarCodigoDelLink } from "@/features/registro/codigo-guardado";
import { clerkAparienciaTarjetaEmbebida } from "@/lib/clerk-appearance";

export default function Page() {
  return (
    <AuthShell
      modo="sign-up"
      antesDelFormulario={
        /* Link de recomendación (?codigo=): queda guardado para la bienvenida. */
        <Suspense>
          <GuardarCodigoDelLink />
        </Suspense>
      }
    >
      {/* Después de crear la cuenta: datos del negocio (bienvenida) y adentro. */}
      <SignUp
        forceRedirectUrl="/bienvenida"
        signInUrl="/sign-in"
        appearance={clerkAparienciaTarjetaEmbebida}
      />
    </AuthShell>
  );
}
