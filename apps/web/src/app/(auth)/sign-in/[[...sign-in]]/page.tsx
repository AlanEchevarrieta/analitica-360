import { SignIn } from "@clerk/nextjs";
import { AuthShell } from "@/components/shared/AuthShell";
import { clerkAparienciaTarjetaEmbebida } from "@/lib/clerk-appearance";

// Catch-all opcional: Clerk necesita este patrón de ruta para su routing
// interno multi-paso (verificación, reset de password, etc.) cuando se usa
// path-based routing en vez de modal.
export default function Page() {
  return (
    <AuthShell modo="sign-in">
      <SignIn appearance={clerkAparienciaTarjetaEmbebida} />
    </AuthShell>
  );
}
