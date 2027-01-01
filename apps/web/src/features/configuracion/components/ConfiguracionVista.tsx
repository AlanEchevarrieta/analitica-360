"use client";

import { useMemo, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import {
  Blocks,
  ChevronLeft,
  ChevronRight,
  Compass,
  CreditCard,
  DollarSign,
  Download,
  FileText,
  Globe,
  Hammer,
  KanbanSquare,
  Layers,
  Lock,
  Mail,
  MapPin,
  Package,
  Palette,
  Percent,
  Plug,
  Search,
  SearchCheck,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Tag,
  Ticket,
  Trash2,
  Truck,
  Users,
  X,
  Zap,
} from "lucide-react";
import { ArcaIcon, MercadoPagoIcon } from "@/components/icons";
import { useApiFetch } from "@/hooks/use-api";
import { CargandoFilas, ErrorDatos, SinDatos } from "@/components/shared/estado-datos";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Configuracion } from "../hooks/use-configuracion";
import { useConfiguracion } from "../hooks/use-configuracion";
import { ActividadesConfig } from "./ActividadesConfig";
import { ModulosConfig } from "./ModulosConfig";
import { AparienciaConfig } from "./AparienciaConfig";
import { EquipoConfig, ExportarConfig } from "./EquipoExportarConfig";
import { AtributosConfig, CategoriasConfig, UbicacionesConfig } from "./ListasConfig";
import { ListasPreciosConfig } from "./ListasPreciosConfig";
import { ProduccionConfig } from "./ProduccionConfig";
import { TiendaOnlineConfig } from "./TiendaOnlineConfig";
import { CuotasConfig, MediosConfig } from "./MediosCuotasConfig";
import { FlujoVentasConfig, InventarioPedidosConfig } from "./OperacionConfig";
import { FiscalConfig, RemitenteConfig } from "./RemitenteFiscalConfig";
import { AuditoriaConfig } from "./AuditoriaConfig";
import { CuponesTiendaConfig } from "./CuponesTiendaConfig";
import { DocumentosConfig } from "./DocumentosConfig";
import { InformesConfig } from "./InformesConfig";
import { FacturaElectronicaConfig } from "@/features/facturacion/FacturaElectronicaConfig";
import { EnviosConfig } from "@/features/envios/EnviosConfig";
import { useEnvios } from "@/features/envios/use-envios";
import { MercadoPagoTiendaConfig } from "@/features/mercadopago-tienda/MercadoPagoTiendaConfig";
import { usePasarelasConfig } from "@/features/cobros/hooks/use-cobros";
import { useFacturacion } from "@/features/facturacion/use-facturacion";
import { WidgetWebConfig } from "./WidgetWebConfig";
import { AutomatizacionesConfig } from "./AutomatizacionesConfig";
import { BorrarCuentaConfig } from "./BorrarCuentaConfig";
import { PlantillasProyectoConfig } from "@/features/proyectos/PlantillasProyectoConfig";
import { MejorarPlan } from "@/components/shared/mejorar-plan";
import { usePlan } from "@/hooks/use-plan";

type IconoConfig = ComponentType<SVGProps<SVGSVGElement>>;

interface Opcion {
  clave: string;
  icono: IconoConfig;
  titulo: string;
  subtitulo: string;
  keywords?: string;
  panel: (config: Configuracion) => ReactNode;
  /** Función del plan que necesita (sin ella: aviso compacto y "mejorar plan"). */
  funcion?: string;
}

const PLAN_REQUERIDO: Record<string, string> = {
  tienda: "E-commerce",
  listas_precios: "Pro",
  auditoria: "Pro",
  pedidos: "Pro",
  proyectos: "Pro",
};

/** Opciones agrupadas por tema; la clave va en la URL (?s=tienda) para poder linkear directo. */
const GRUPOS: { titulo: string; opciones: Opcion[] }[] = [
  {
    titulo: "Ventas y cobros",
    opciones: [
      { clave: "medios", icono: CreditCard, titulo: "Medios de pago", subtitulo: "Cómo aceptás pagos", keywords: "efectivo transferencia tarjeta qr", panel: (c) => <MediosConfig config={c} /> },
      { clave: "cuotas", icono: Percent, titulo: "Cuotas y tasas", subtitulo: "Intereses por cantidad de cuotas", keywords: "financiacion tarjeta interes", panel: (c) => <CuotasConfig config={c} /> },
      { clave: "flujo", icono: SlidersHorizontal, titulo: "Flujo de ventas", subtitulo: "Qué se pide al cargar una venta", keywords: "cliente pos venta rapida", panel: (c) => <FlujoVentasConfig config={c} /> },
      { clave: "precios", icono: DollarSign, titulo: "Listas de precios", subtitulo: "Mayorista, revendedor: precios distintos por cliente", keywords: "descuento recargo redondeo", panel: () => <ListasPreciosConfig />, funcion: "listas_precios" },
    ],
  },
  {
    titulo: "Productos y stock",
    opciones: [
      { clave: "inventario", icono: Package, titulo: "Inventario y pedidos", subtitulo: "Stock bajo, ubicación de venta y asignación de pedidos", keywords: "umbral alerta deposito", panel: (c) => <InventarioPedidosConfig config={c} /> },
      { clave: "categorias", icono: Tag, titulo: "Categorías", subtitulo: "Organizá tus productos", keywords: "rubro familias catalogo", panel: () => <CategoriasConfig /> },
      { clave: "variantes", icono: Layers, titulo: "Variantes", subtitulo: "Color, talle, material y más", keywords: "atributos talles colores", panel: () => <AtributosConfig /> },
      { clave: "ubicaciones", icono: MapPin, titulo: "Ubicaciones", subtitulo: "Depósitos, locales y stands", keywords: "sucursal stock deposito", panel: () => <UbicacionesConfig /> },
      { clave: "produccion", icono: Hammer, titulo: "Producción", subtitulo: "Valor de la hora de trabajo para el costo de fabricar", keywords: "mano de obra receta fabricacion", panel: (c) => <ProduccionConfig config={c} /> },
    ],
  },
  {
    titulo: "Tienda online",
    opciones: [
      { clave: "tienda", icono: ShoppingBag, titulo: "Tienda online", subtitulo: "Tu catálogo en internet: marca, contacto y datos para cobrar", keywords: "ecommerce web catalogo", panel: () => <TiendaOnlineConfig />, funcion: "tienda" },
      { clave: "widget", icono: Plug, titulo: "Integrar en mi web", subtitulo: "Widget de turnos, compras y SDK para tu WordPress, Wix o SPA", keywords: "wordpress embed sdk iframe", panel: () => <WidgetWebConfig /> },
      { clave: "cupones", icono: Ticket, titulo: "Cupones de la tienda", subtitulo: "Códigos de descuento para el checkout", keywords: "promo descuento codigo", panel: () => <CuponesTiendaConfig />, funcion: "tienda" },
      { clave: "mercadopago", icono: MercadoPagoIcon, titulo: "Cobros con Mercado Pago", subtitulo: "Que tus clientes paguen la tienda con tarjeta o dinero en cuenta", keywords: "oauth mp checkout pago", panel: () => <MercadoPagoTiendaConfig />, funcion: "tienda" },
      { clave: "envios", icono: Truck, titulo: "Envíos y correos", subtitulo: "Andreani, Correo Argentino y Zipnova: cotizar, etiquetas y tracking", keywords: "andreani correo argentino zipnova oca transporte logistica", panel: () => <EnviosConfig />, funcion: "pedidos" },
    ],
  },
  {
    titulo: "Mi negocio",
    opciones: [
      { clave: "actividades", icono: Compass, titulo: "Qué hace mi negocio", subtitulo: "Vendo productos, fabrico o doy servicios: arma el menú", keywords: "rubro actividad", panel: (c) => <ActividadesConfig config={c} /> },
      { clave: "modulos", icono: Blocks, titulo: "Módulos", subtitulo: "Prendé o escondé módulos del menú según lo que uses", keywords: "menu sidebar funcionalidades", panel: (c) => <ModulosConfig config={c} /> },
      { clave: "proyectos", icono: KanbanSquare, titulo: "Proyectos", subtitulo: "Plantillas de etapas, plazos y aprobaciones para tus proyectos", keywords: "etapas tareas entregas", panel: () => <PlantillasProyectoConfig />, funcion: "proyectos" },
      { clave: "remitente", icono: Store, titulo: "Datos del remitente", subtitulo: "Quién figura en el remito y en los documentos", keywords: "direccion telefono empresa", panel: (c) => <RemitenteConfig config={c} /> },
      { clave: "documentos", icono: FileText, titulo: "Documentos", subtitulo: "Logo y textos del comprobante, el recibo y el presupuesto", keywords: "logo pdf remito presupuesto", panel: () => <DocumentosConfig /> },
      { clave: "fiscal", icono: Globe, titulo: "Configuración fiscal", subtitulo: "País, moneda, dólar e IVA", keywords: "monotributo iva moneda dolar", panel: (c) => <FiscalConfig config={c} /> },
      { clave: "factura", icono: ArcaIcon, titulo: "Factura electrónica", subtitulo: "Factura C de ARCA desde cada venta", keywords: "afip arca cae comprobante", panel: () => <FacturaElectronicaConfig /> },
      { clave: "informes", icono: Mail, titulo: "Informes por email", subtitulo: "El resumen de la semana y del mes, en PDF, a tu email", keywords: "reporte semanal mensual pdf", panel: () => <InformesConfig /> },
      { clave: "automatizaciones", icono: Zap, titulo: "Automatizaciones", subtitulo: "Recordatorios de turnos, presupuestos, abonos, stock y clientes", keywords: "avisos automaticos recetas email recordatorio", panel: () => <AutomatizacionesConfig /> },
      { clave: "apariencia", icono: Palette, titulo: "Apariencia", subtitulo: "Modo claro u oscuro y paleta de colores de la app", keywords: "tema oscuro claro colores paleta", panel: () => <AparienciaConfig /> },
    ],
  },
  {
    titulo: "Equipo y datos",
    opciones: [
      { clave: "equipo", icono: Users, titulo: "Equipo", subtitulo: "Invitá al equipo y asigná roles y permisos", keywords: "usuarios roles permisos invitaciones", panel: () => <EquipoConfig /> },
      { clave: "auditoria", icono: SearchCheck, titulo: "Auditoría", subtitulo: "Quién cambió qué y cuándo, con el antes y el después", keywords: "historial cambios seguridad", panel: () => <AuditoriaConfig />, funcion: "auditoria" },
      { clave: "exportar", icono: Download, titulo: "Exportar mis datos", subtitulo: "Descargá tu historial. Tus datos son tuyos, siempre.", keywords: "backup csv respaldo descargar", panel: () => <ExportarConfig /> },
      { clave: "borrar", icono: Trash2, titulo: "Borrar mi cuenta", subtitulo: "Todos los datos del negocio, con 30 días para arrepentirte", keywords: "eliminar baja cuenta", panel: () => <BorrarCuentaConfig /> },
    ],
  },
];
const OPCIONES = GRUPOS.flatMap((g) => g.opciones.map((o) => ({ ...o, grupo: g.titulo })));

/**
 * Configuración unificada con buscador instantáneo, navegación agrupada por dominio y
 * transición lista → detalle en pantallas chicas.
 */
export function ConfiguracionVista() {
  const router = useRouter();
  const s = useSearchParams().get("s");
  const [filtro, setFiltro] = useState("");
  const [soloPendientes, setSoloPendientes] = useState(false);
  const pedida = OPCIONES.find((o) => o.clave === s);
  const actual = pedida ?? OPCIONES[0];
  const { data: config, isPending, isError, error, refetch } = useConfiguracion();
  const plan = usePlan();
  const api = useApiFetch();
  const { orgId } = useAuth();
  const pasarelas = usePasarelasConfig();
  const envios = useEnvios();
  const facturacion = useFacturacion();
  const automatizaciones = useQuery({
    queryKey: ["automatizaciones", orgId],
    queryFn: () => api<{ activa: boolean }[]>("/automatizaciones"),
    enabled: Boolean(orgId),
  });

  const estadoIntegracion = useMemo<Record<string, boolean | undefined>>(
    () => ({
      medios: config ? config.mediosPago.length > 0 : undefined,
      mercadopago: pasarelas.data ? pasarelas.data.pasarelas.some((p) => p.proveedor === "mercadopago" && p.conectado) : undefined,
      envios: envios.data
        ? Boolean(envios.data.proveedores?.andreani || envios.data.proveedores?.correoArgentino || envios.data.proveedores?.zipnova)
        : undefined,
      factura: facturacion.data ? Boolean(facturacion.data.config?.cuit) : undefined,
      automatizaciones: automatizaciones.data ? automatizaciones.data.some((a) => a.activa) : undefined,
    }),
    [config, pasarelas.data, envios.data, facturacion.data, automatizaciones.data],
  );

  const integracionesVisibles = OPCIONES.filter((o) => {
    const bloqueado = Boolean(o.funcion && plan.listo && !plan.incluye(o.funcion));
    return !bloqueado && estadoIntegracion[o.clave] !== undefined;
  });
  const integracionesListas = integracionesVisibles.filter((o) => estadoIntegracion[o.clave] === true).length;
  const integracionesPendientes = integracionesVisibles.length - integracionesListas;

  const gruposFiltrados = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    return GRUPOS.map((g) => ({
      ...g,
      opciones: g.opciones.filter((o) => {
        if (soloPendientes) {
          const bloqueado = Boolean(o.funcion && plan.listo && !plan.incluye(o.funcion));
          if (bloqueado || estadoIntegracion[o.clave] !== false) return false;
        }
        if (!q) return true;
        return `${g.titulo} ${o.titulo} ${o.subtitulo} ${o.keywords ?? ""}`.toLowerCase().includes(q);
      }),
    })).filter((g) => g.opciones.length > 0);
  }, [filtro, soloPendientes, plan, estadoIntegracion]);

  if (isPending) return <CargandoFilas filas={8} />;
  if (isError) return <ErrorDatos error={error} onReintentar={() => refetch()} />;
  const ir = (clave: string | null) => router.replace(clave ? `/configuracion?s=${clave}` : "/configuracion", { scroll: false });

  const bloqueada = Boolean(actual.funcion && plan.listo && !plan.incluye(actual.funcion));

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[17.5rem_minmax(0,1fr)]">
      <aside className={cn("flex flex-col gap-3 lg:sticky lg:top-18", pedida && "max-lg:hidden")}>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Buscar ajuste…"
            aria-label="Buscar opciones de configuración"
            className="h-9 bg-card pl-8 pr-8 text-sm"
          />
          {filtro && (
            <button
              type="button"
              onClick={() => setFiltro("")}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>

        {integracionesVisibles.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-card/60 px-2.5 py-1.5 text-xs">
            <span className="text-muted-foreground tabular-nums">
              Esenciales: <strong className="font-medium text-foreground">{integracionesListas}/{integracionesVisibles.length}</strong>
            </span>
            {integracionesPendientes > 0 && (
              <button
                type="button"
                aria-pressed={soloPendientes}
                onClick={() => setSoloPendientes((v) => !v)}
                className={cn(
                  "cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                  soloPendientes
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                Pendientes ({integracionesPendientes})
              </button>
            )}
          </div>
        )}

        {gruposFiltrados.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-card/50 p-4">
            <SinDatos mensaje={`Sin resultados para "${filtro.trim()}".`} />
          </div>
        ) : (
          <nav aria-label="Opciones de configuración" className="flex flex-col gap-4 rounded-xl border bg-card/60 p-2.5">
            {gruposFiltrados.map((g) => (
              <div key={g.titulo} className="flex flex-col gap-1">
                <p className="px-2 pt-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {g.titulo}
                </p>
                <ul className="flex flex-col gap-0.5">
                  {g.opciones.map((o) => {
                    const Icono = o.icono;
                    const activo = o.clave === actual.clave;
                    const bloqueado = Boolean(o.funcion && plan.listo && !plan.incluye(o.funcion));
                    return (
                      <li key={o.clave}>
                        <button
                          type="button"
                          onClick={() => ir(o.clave)}
                          aria-current={activo ? "page" : undefined}
                          className={cn(
                            "flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:py-1.5",
                            activo
                              ? "lg:bg-primary/10 lg:font-medium lg:text-primary"
                              : "text-foreground/90 hover:bg-muted/70",
                            o.clave === "borrar" && !activo && "text-destructive/90 hover:bg-destructive/10 hover:text-destructive",
                          )}
                        >
                          <Icono
                            className={cn(
                              "size-4 shrink-0",
                              activo ? "lg:text-primary text-muted-foreground" : "text-muted-foreground",
                              o.clave === "borrar" && !activo && "text-destructive/80",
                            )}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 truncate">{o.titulo}</span>
                          {!bloqueado && estadoIntegracion[o.clave] !== undefined && (
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                                estadoIntegracion[o.clave]
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "bg-muted text-muted-foreground",
                              )}
                            >
                              {estadoIntegracion[o.clave] ? "Activo" : "Pendiente"}
                            </span>
                          )}
                          {bloqueado && (
                            <Lock className="size-3.5 shrink-0 text-muted-foreground/75" aria-label="Requiere mejorar el plan" />
                          )}
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground lg:hidden" aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        )}
      </aside>

      <section
        aria-labelledby="config-titulo"
        className={cn("overflow-hidden rounded-xl border bg-card shadow-xs", !pedida && "max-lg:hidden")}
      >
        <header className="flex items-start gap-3 border-b bg-muted/20 px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => ir(null)}
            className="-ml-1.5 mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            aria-label="Volver a todas las opciones"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl border bg-background text-primary shadow-xs",
              actual.clave === "borrar" && "text-destructive",
            )}
            aria-hidden
          >
            <actual.icono className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                {actual.grupo}
              </span>
              {bloqueada && actual.funcion && (
                <span className="inline-flex items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  <Lock className="size-3" aria-hidden />
                  Plan {PLAN_REQUERIDO[actual.funcion] ?? "superior"}
                </span>
              )}
            </div>
            <h2 id="config-titulo" className="text-lg font-semibold tracking-tight">
              {actual.titulo}
            </h2>
            <p className="text-sm text-muted-foreground">{actual.subtitulo}</p>
          </div>
        </header>
        <div className="p-4 sm:p-6">
          {actual.funcion && !plan.listo ? (
            <CargandoFilas filas={4} />
          ) : bloqueada && actual.funcion ? (
            <MejorarPlan funcion={actual.funcion} compacto />
          ) : (
            actual.panel(config)
          )}
        </div>
      </section>
    </div>
  );
}
