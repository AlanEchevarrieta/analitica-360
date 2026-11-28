"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import {
  Activity,
  ArrowLeft,
  Building2,
  CreditCard,
  DollarSign,
  Handshake,
  LayoutDashboard,
  SearchCheck,
  Server,
  Shield,
  ShieldAlert,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import { AppBreadcrumbs } from "@/components/shared/AppBreadcrumbs";
import { CommandPalette } from "@/components/shared/CommandPalette";
import { SelectorTema } from "@/components/shared/selector-tema";
import { SoloCliente } from "@/components/shared/solo-cliente";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useAvisosAdmin, useEsAdmin, useResumenEventosAdmin, useTicketsAdmin } from "../hooks/use-admin";

interface ItemConsola {
  href: string;
  etiqueta: string;
  icono: LucideIcon;
  exact?: boolean;
}

const GRUPOS_CONSOLA: { id: string; titulo: string; items: ItemConsola[] }[] = [
  {
    id: "plataforma",
    titulo: "Plataforma",
    items: [
      { href: "/admin", etiqueta: "Resumen", icono: LayoutDashboard, exact: true },
      { href: "/admin/clientes", etiqueta: "Clientes", icono: Building2 },
      { href: "/admin/pagos", etiqueta: "Pagos", icono: CreditCard },
    ],
  },
  {
    id: "crecimiento",
    titulo: "Crecimiento y uso",
    items: [
      { href: "/admin/alianzas", etiqueta: "Alianzas", icono: Handshake },
      { href: "/admin/precios", etiqueta: "Precios", icono: DollarSign },
      { href: "/admin/uso", etiqueta: "Uso", icono: Activity },
    ],
  },
  {
    id: "operacion",
    titulo: "Operación",
    items: [
      { href: "/admin/soporte", etiqueta: "Soporte", icono: Ticket },
      { href: "/admin/auditoria", etiqueta: "Auditoría", icono: SearchCheck },
      { href: "/admin/sistema", etiqueta: "Sistema", icono: Server },
    ],
  },
];

function SidebarConsola() {
  const pathname = usePathname();
  const tickets = useTicketsAdmin();
  const avisos = useAvisosAdmin();
  const eventos = useResumenEventosAdmin();

  const abiertos = (tickets.data ?? []).filter((t) => t.estado === "abierto").length;
  const nuevos = avisos.data?.sinLeer ?? 0;
  const fallos = eventos.data?.fallos24h ?? 0;

  const estaActivo = (item: ItemConsola) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const badgeDe = (href: string): number => {
    if (href === "/admin") return nuevos;
    if (href === "/admin/soporte") return abiertos;
    if (href === "/admin/sistema") return fallos;
    return 0;
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border/60">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/admin" />}
              tooltip="Consola Superadmin"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Shield className="size-4" aria-hidden />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">Consola Superadmin</span>
                <span className="truncate text-[11px] text-muted-foreground">Analítica 360 · interno</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-1">
        {GRUPOS_CONSOLA.map((grupo) => (
          <SidebarGroup key={grupo.id} className="py-1.5">
            <SidebarGroupLabel className="text-[11px] tracking-wider uppercase text-sidebar-foreground/60">
              {grupo.titulo}
            </SidebarGroupLabel>
            <SidebarMenu className="gap-0.5">
              {grupo.items.map((item) => {
                const Icono = item.icono;
                const badge = badgeDe(item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      render={<Link href={item.href} />}
                      isActive={estaActivo(item)}
                      tooltip={item.etiqueta}
                    >
                      <Icono />
                      <span>{item.etiqueta}</span>
                    </SidebarMenuButton>
                    {badge > 0 && <SidebarMenuBadge>{badge > 99 ? "99+" : badge}</SidebarMenuBadge>}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}

        <SidebarGroup className="mt-auto border-t border-sidebar-border/60 py-1.5">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton render={<Link href="/inicio" />} tooltip="Volver a la app">
                <ArrowLeft />
                <span>Volver a la app</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border/60">
        <div className="flex items-center justify-between gap-2 px-1 py-0.5">
          <SoloCliente reserva={<span className="size-7 rounded-full bg-muted" aria-hidden />}>
            <UserButton />
          </SoloCliente>
          <SelectorTema />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/**
 * Marco de la Consola Superadmin coherente con el layout principal de la app:
 * mismo sistema de barra lateral colapsable, cabecera pegajosa, paleta y modo claro/oscuro.
 */
export function ConsolaShell({ children }: { children: ReactNode }) {
  const acceso = useEsAdmin();
  const esAdmin = acceso.data?.admin === true;

  if (acceso.isPending) {
    return (
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-5 p-6">
        <div className="flex items-center justify-between border-b pb-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-8 w-32" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!esAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center shadow-xs">
          <ShieldAlert className="size-10 text-muted-foreground" aria-hidden />
          <h1 className="text-lg font-semibold">Esta consola es solo para el equipo de Analítica 360</h1>
          <p className="text-sm text-muted-foreground">Tu usuario no tiene permiso de administrador de la aplicación.</p>
          <Link href="/inicio" className={buttonVariants()}>
            <ArrowLeft className="size-4" aria-hidden />
            Volver a la app
          </Link>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <SidebarConsola />
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-md">
          <SidebarTrigger className="-ml-1" aria-label="Mostrar u ocultar menú de consola" />
          <Separator orientation="vertical" className="mr-1 h-4" />
          <AppBreadcrumbs />
          <div className="ml-auto flex items-center gap-2">
            <CommandPalette />
            <Link
              href="/inicio"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Volver a la app</span>
              <span className="sm:hidden">App</span>
            </Link>
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 p-4 md:p-6">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
