import Link from "next/link";
import { ArrowLeft, BarChart3, LockKeyhole, PackageCheck, ReceiptText, Wallet } from "lucide-react";
import { Logo } from "@/features/sitio/components/Logo";
import { DIAS_PRUEBA, WHATSAPP, linkWhatsApp } from "@/features/sitio/contenido";

type ModoAuth = "sign-in" | "sign-up";

const PILARES = [
  {
    icono: Wallet,
    titulo: "POS y Caja en tiempo real",
    bajada: "Registrá ventas en segundos, controlá turnos, vuelto y cobros mixtos.",
  },
  {
    icono: PackageCheck,
    titulo: "Stock y alertas automáticas",
    bajada: "Movimientos por sucursal, variantes y reposición antes de quedarte sin mercadería.",
  },
  {
    icono: ReceiptText,
    titulo: "Comprobantes y WhatsApp",
    bajada: "Tickets térmicos, link público digital, PDF y facturación electrónica ARCA.",
  },
  {
    icono: BarChart3,
    titulo: "Números claros del comercio",
    bajada: "Margen real, productos más vendidos y salud financiera en una sola vista.",
  },
] as const;

const COPIES: Record<ModoAuth, { badge: string; titulo: string; bajada: string }> = {
  "sign-in": {
    badge: "Acceso al sistema",
    titulo: "Tu comercio ordenado, desde donde estés.",
    bajada: "Ingresá con tu cuenta para seguir vendiendo, controlar la caja y revisar tus métricas al instante.",
  },
  "sign-up": {
    badge: `${DIAS_PRUEBA} días gratis · sin tarjeta`,
    titulo: "Probá Analítica 360 en tu negocio hoy.",
    bajada: "Creá tu cuenta en menos de un minuto y empezá con ventas, stock, clientes y tienda online listos.",
  },
};

/**
 * Contenedor editorial de autenticación con identidad Analítica 360 para `/sign-in` y `/sign-up`.
 */
export function AuthShell({
  modo,
  children,
  antesDelFormulario,
}: {
  modo: ModoAuth;
  children: React.ReactNode;
  antesDelFormulario?: React.ReactNode;
}) {
  const copy = COPIES[modo];

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* Halo sutil de marca cian + índigo */}
      <div
        className="pointer-events-none absolute inset-x-0 -top-48 h-[32rem] bg-[radial-gradient(ellipse_at_top_left,rgba(0,229,201,0.14),transparent_55%),radial-gradient(ellipse_at_top_right,rgba(79,70,229,0.16),transparent_60%)]"
        aria-hidden
      />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-5 pb-2 sm:px-6">
        <Link href="/" aria-label="Analítica 360, volver al sitio" className="text-foreground">
          <Logo />
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Volver al sitio
        </Link>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-6 sm:px-6 lg:grid-cols-[1.05fr_minmax(0,440px)] lg:gap-14 lg:py-10">
        {/* Columna editorial (oculta detalle largo en móvil para ir directo al acceso) */}
        <section className="hidden flex-col gap-7 lg:flex">
          <div className="space-y-4">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              <span className="size-1.5 rounded-full bg-[#00e5c9]" aria-hidden />
              {copy.badge}
            </span>
            <h1 className="max-w-lg text-4xl font-bold tracking-tight text-balance leading-[1.08]">
              {copy.titulo}
            </h1>
            <p className="max-w-lg text-base text-pretty text-muted-foreground">
              {copy.bajada}
            </p>
          </div>

          <div className="grid max-w-xl grid-cols-2 gap-3.5">
            {PILARES.map(({ icono: Icono, titulo, bajada }) => (
              <div
                key={titulo}
                className="rounded-xl border border-border/80 bg-card/85 p-4 shadow-xs backdrop-blur-xs"
              >
                <div className="mb-2.5 inline-flex size-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <Icono className="size-4" aria-hidden />
                </div>
                <p className="text-sm font-semibold">{titulo}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{bajada}</p>
              </div>
            ))}
          </div>

          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <LockKeyhole className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden />
            Datos aislados por comercio · Copias de seguridad automáticas diarias
          </p>
        </section>

        {/* Columna formulario */}
        <section className="mx-auto flex w-full max-w-[440px] flex-col items-center gap-4">
          <div className="text-center lg:hidden">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
              {copy.badge}
            </span>
          </div>

          {antesDelFormulario}

          <div className="w-full overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-slate-950/5 dark:shadow-black/35">
            {children}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <Link href="/terminos" className="hover:text-foreground hover:underline">
              Términos
            </Link>
            <Link href="/privacidad" className="hover:text-foreground hover:underline">
              Privacidad
            </Link>
            {WHATSAPP && (
              <a
                href={linkWhatsApp("Hola, necesito ayuda para ingresar a Analítica 360")}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-foreground hover:underline"
              >
                Soporte por WhatsApp
              </a>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
