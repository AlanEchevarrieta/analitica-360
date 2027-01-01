"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "@clerk/nextjs";
import { Camera, Layers, Loader2, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatoNumero, formatoPesos } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { useApiFetch } from "@/hooks/use-api";
import { guardarCatalogoOffline, leerCatalogoOffline } from "@/features/ventas/lib/pos-offline";
import { useProductos } from "../hooks/use-productos";
import { useVariantes } from "../hooks/use-variantes";
import { etiquetaVariante, type LineaProducto, type ProductoFila, type VarianteProducto } from "../types";
import { EscanerCamara } from "./EscanerCamara";
import { NuevaVarianteInline } from "./NuevaVarianteInline";

const MAX_RESULTADOS = 8;
const MAS_VENDIDOS = 8;
const CLAVE_FIJADOS_PREFIX = "a360-pos-fijados:";
const SIN_FIJADOS: string[] = [];
const oyentesFijados = new Set<() => void>();
let cacheFijados: { clave: string; raw: string | null; valor: string[] } = { clave: "", raw: null, valor: SIN_FIJADOS };

function leerFijados(orgId: string | null | undefined): string[] {
  if (!orgId) return SIN_FIJADOS;
  const clave = `${CLAVE_FIJADOS_PREFIX}${orgId}`;
  try {
    const raw = localStorage.getItem(clave);
    if (cacheFijados.clave !== clave || cacheFijados.raw !== raw) {
      const parsed = raw ? (JSON.parse(raw) as unknown) : SIN_FIJADOS;
      cacheFijados = {
        clave,
        raw,
        valor: Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : SIN_FIJADOS,
      };
    }
    return cacheFijados.valor;
  } catch {
    return SIN_FIJADOS;
  }
}

function alternarFijado(orgId: string | null | undefined, productoId: string) {
  if (!orgId) return;
  const clave = `${CLAVE_FIJADOS_PREFIX}${orgId}`;
  const actuales = leerFijados(orgId);
  const existe = actuales.includes(productoId);
  const siguientes = existe ? actuales.filter((id) => id !== productoId) : [productoId, ...actuales].slice(0, MAS_VENDIDOS);
  try {
    if (siguientes.length === 0) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify(siguientes));
  } catch {
    /* sin storage */
  }
  for (const fn of oyentesFijados) fn();
}

function suscribirFijados(fn: () => void) {
  oyentesFijados.add(fn);
  return () => {
    oyentesFijados.delete(fn);
  };
}

/**
 * Busca por nombre, código de barras o SKU (un lector de código escribe el
 * código y manda Enter: si coincide exacto se agrega directo; el SKU de una
 * variante agrega directo esa variante). Resultados y accesos
 * rápidos ordenados por demanda (más vendidos de los últimos 90 días primero).
 */
export function BuscadorProductos({
  onAgregar,
  precioDe = (producto, variante) => variante?.precioVenta ?? producto.precioVenta ?? 0,
  mostrar = "precio",
  permitirNuevaVariante = false,
  tipo = "venta",
}: {
  onAgregar: (linea: Omit<LineaProducto, "cantidad">) => void;
  /** Precio inicial de la línea: venta por defecto; en compras, el costo. */
  precioDe?: (producto: ProductoFila, variante: VarianteProducto | null) => number;
  /** Qué valor mostrar en los resultados de búsqueda. */
  mostrar?: "precio" | "costo";
  /** Compras: permite crear una variante que todavía no existe (ej. un color nuevo). */
  permitirNuevaVariante?: boolean;
  /** Qué ofrecer: para vender (productos y servicios, sin insumos), stock (compras: sin servicios) o todos. */
  tipo?: "venta" | "todos" | "stock" | "mercaderia";
}) {
  const [busqueda, setBusqueda] = useState("");
  const [categoriaActiva, setCategoriaActiva] = useState<string | null>(null);
  // convertir = producto sin variantes al que se le van a crear (desde una compra).
  const [eligiendo, setEligiendo] = useState<{ producto: ProductoFila; variantes: VarianteProducto[]; convertir?: boolean } | null>(null);
  const api = useApiFetch();
  const [cargandoId, setCargandoId] = useState<string | null>(null);
  // Opcional: la cámara solo se abre si alguien toca "Escanear".
  const [camara, setCamara] = useState(false);
  const { orgId } = useAuth();
  const fijadosIds = useSyncExternalStore(
    suscribirFijados,
    () => leerFijados(tipo === "venta" ? orgId : null),
    () => SIN_FIJADOS,
  );
  const fijadosSet = useMemo(() => new Set(fijadosIds), [fijadosIds]);
  const catalogo = useProductos({ pagina: 1, pageSize: 200, busqueda: "", estado: "activos", orden: "demanda", tipo });
  const [respaldoOffline, setRespaldoOffline] = useState<ProductoFila[]>([]);
  const variantesDe = useVariantes();

  useEffect(() => {
    if (!orgId || tipo !== "venta") return;
    const items = catalogo.data?.items;
    if (items && items.length > 0) {
      void guardarCatalogoOffline(orgId, items);
    } else if (catalogo.isError || (typeof navigator !== "undefined" && !navigator.onLine)) {
      void leerCatalogoOffline(orgId).then((cache) => {
        if (cache?.productos?.length) setRespaldoOffline(cache.productos);
      });
    }
  }, [orgId, tipo, catalogo.data, catalogo.isError]);

  const itemsCatalogo = useMemo(
    () => (catalogo.data?.items?.length ? catalogo.data.items : respaldoOffline),
    [catalogo.data, respaldoOffline],
  );

  const categorias = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const p of itemsCatalogo) {
      const cat = p.categoriaNombre?.trim();
      if (cat) conteo.set(cat, (conteo.get(cat) ?? 0) + 1);
    }
    return [...conteo.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
      .slice(0, 8)
      .map(([nombre]) => nombre);
  }, [itemsCatalogo]);

  const resultados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return [];
    return itemsCatalogo
      .filter((p) => p.nombre.toLowerCase().includes(q) || p.codigoBarra === busqueda.trim() || p.sku?.toLowerCase() === q)
      .slice(0, MAX_RESULTADOS);
  }, [busqueda, itemsCatalogo]);

  // El catálogo ya viene ordenado por demanda: fijados primero cuando no hay filtro activo.
  const masVendidos = useMemo(() => {
    if (categoriaActiva === "__fijados__") {
      return itemsCatalogo.filter((p) => fijadosSet.has(p.id)).slice(0, MAS_VENDIDOS);
    }
    if (categoriaActiva) {
      return itemsCatalogo.filter((p) => p.categoriaNombre?.trim() === categoriaActiva).slice(0, MAS_VENDIDOS);
    }
    const fijados = itemsCatalogo.filter((p) => fijadosSet.has(p.id));
    const resto = itemsCatalogo.filter((p) => !fijadosSet.has(p.id) && p.vendidos > 0);
    return [...fijados, ...resto].slice(0, MAS_VENDIDOS);
  }, [itemsCatalogo, categoriaActiva, fijadosSet]);

  function agregar(producto: ProductoFila, variante: VarianteProducto | null) {
    onAgregar({
      clave: `${producto.id}:${variante?.id ?? ""}`,
      productoId: producto.id,
      varianteId: variante?.id ?? null,
      nombre: producto.nombre,
      variante: variante ? etiquetaVariante(variante.atributos) : null,
      // "A presupuestar": el precio se escribe en cada venta.
      precioUnitario: producto.esServicio && producto.modoPrecio === "a_presupuestar" ? 0 : precioDe(producto, variante),
      // Un servicio no tiene stock: nunca avisa que falta.
      stock: producto.esServicio ? Number.POSITIVE_INFINITY : producto.stock,
      unidad: producto.unidad,
    });
    setBusqueda("");
    setEligiendo(null);
  }

  async function elegir(producto: ProductoFila) {
    if (typeof navigator !== "undefined" && !navigator.onLine && !producto.usaVariantes) {
      agregar(producto, null);
      return;
    }
    setCargandoId(producto.id);
    try {
      const activas = (await variantesDe(producto.id)).filter((v) => v.activo);
      if (activas.length === 0) agregar(producto, null);
      else setEligiendo({ producto, variantes: activas });
    } catch {
      if (!producto.usaVariantes) agregar(producto, null);
      else toast.error("Sin conexión para cargar las variantes de este producto");
    } finally {
      setCargandoId(null);
    }
  }

  /** Código exacto (barras o SKU de producto o variante): lo resuelve la API. */
  async function porCodigo(codigo: string): Promise<boolean> {
    try {
      const r = await api<{ productoId: string; varianteId: string | null }>(`/productos/por-codigo/${encodeURIComponent(codigo)}`);
      const producto = itemsCatalogo.find((p) => p.id === r.productoId);
      if (!producto) return false;
      if (!r.varianteId) {
        void elegir(producto);
        return true;
      }
      const variante = (await variantesDe(producto.id)).find((v) => v.id === r.varianteId);
      if (variante) agregar(producto, variante);
      else void elegir(producto);
      return true;
    } catch {
      return false;
    }
  }

  async function onCodigoCamara(codigo: string) {
    if (!(await porCodigo(codigo))) toast.error(`El código ${codigo} no corresponde a ningún producto activo`);
  }

  async function onEnter() {
    const q = busqueda.trim();
    const exacto = itemsCatalogo.find((p) => (p.codigoBarra && p.codigoBarra === q) || p.sku?.toLowerCase() === q.toLowerCase());
    if (exacto && !exacto.usaVariantes) return void elegir(exacto);
    // Puede ser el SKU de una variante (o un código que el catálogo local no tiene).
    if (q && (await porCodigo(q))) return;
    const unico = resultados.length === 1 ? resultados[0] : undefined;
    if (unico) void elegir(unico);
  }

  if (eligiendo) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm">
          {eligiendo.convertir ? "Creá las variantes que llegaron de " : "Elegí la variante de "}
          <span className="font-medium">{eligiendo.producto.nombre}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {eligiendo.variantes.map((v) => (
            <Button key={v.id} variant="outline" onClick={() => agregar(eligiendo.producto, v)}>
              {etiquetaVariante(v.atributos) || v.sku || "Variante"}
            </Button>
          ))}
          <Button variant="ghost" onClick={() => setEligiendo(null)}>
            Cancelar
          </Button>
          {permitirNuevaVariante && (
            <NuevaVarianteInline
              productoId={eligiendo.producto.id}
              atributoSugerido={Object.keys(eligiendo.variantes[0]?.atributos ?? {})[0] ?? "Color"}
              abiertoInicial={eligiendo.convertir}
              onCreada={(v) => agregar(eligiendo.producto, v)}
              onCancelar={eligiendo.convertir ? () => setEligiendo(null) : undefined}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {camara && <EscanerCamara onCodigo={(c) => void onCodigoCamara(c)} onCerrar={() => setCamara(false)} />}
      <div className="relative flex gap-2">
        <div className="flex-1">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input
              id="pos-buscador-productos"
              className="pl-8"
              placeholder={catalogo.isPending && itemsCatalogo.length === 0 ? "Cargando productos…" : "Buscar producto o código (F2)"}
              aria-label="Buscar producto"
              value={busqueda}
              disabled={catalogo.isPending && itemsCatalogo.length === 0}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void onEnter();
                } else if (e.key === "Escape" && busqueda) {
                  e.preventDefault();
                  setBusqueda("");
                }
              }}
              autoFocus
            />
          </div>
          {busqueda.trim() && (
            <ul className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-md border bg-popover shadow-md">
              {resultados.length === 0 ? (
                <li className="px-3 py-2 text-sm text-muted-foreground">Sin resultados</li>
              ) : (
                resultados.map((p) => (
                  <li key={p.id} className="flex items-center">
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 flex-col items-start gap-0.5 px-3 py-2 text-left text-sm hover:bg-muted sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      onClick={() => void elegir(p)}
                    >
                      <span className="w-full truncate font-medium sm:w-auto sm:font-normal">{p.nombre}</span>
                      <span className="flex shrink-0 items-center gap-3 text-xs tabular-nums sm:text-sm">
                        {p.esServicio ? (
                          <span className="text-muted-foreground">servicio{p.duracionMin ? ` · ${p.duracionMin} min` : ""}</span>
                        ) : (
                          <span className={p.stock <= 0 ? "text-destructive" : "text-muted-foreground"}>stock {formatoNumero(p.stock)}</span>
                        )}
                        <span className="font-medium">
                          {mostrar === "costo"
                            ? `costo ${formatoPesos(p.costo)}`
                            : p.esServicio && p.modoPrecio === "a_presupuestar"
                              ? "a presupuestar"
                              : `${formatoPesos(p.precioVenta)}${p.esServicio && p.modoPrecio === "por_hora" ? " / hora" : ""}`}
                        </span>
                        {cargandoId === p.id && <Loader2 className="size-4 animate-spin" aria-label="Cargando" />}
                      </span>
                    </button>
                    {permitirNuevaVariante && !p.usaVariantes && (
                      <button
                        type="button"
                        className="flex shrink-0 items-center gap-1 self-stretch border-l px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                        title="Llegó en distintos colores, talles…: crear variantes"
                        onClick={() => {
                          setBusqueda("");
                          setEligiendo({ producto: p, variantes: [], convertir: true });
                        }}
                      >
                        <Layers className="size-3.5" aria-hidden /> Con variantes
                      </button>
                    )}
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
        {!camara && (
          <Button variant="outline" onClick={() => setCamara(true)} disabled={catalogo.isPending}>
            <Camera aria-hidden /> Escanear
          </Button>
        )}
      </div>
      {(categorias.length >= 2 || (tipo === "venta" && fijadosSet.size > 0)) && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar accesos rápidos por categoría">
          <button
            type="button"
            role="tab"
            aria-selected={categoriaActiva === null}
            onClick={() => setCategoriaActiva(null)}
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
              categoriaActiva === null
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/80 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            Más vendidos
          </button>
          {tipo === "venta" && fijadosSet.size > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={categoriaActiva === "__fijados__"}
              onClick={() => setCategoriaActiva(categoriaActiva === "__fijados__" ? null : "__fijados__")}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                categoriaActiva === "__fijados__"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border/80 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Star className="size-3 fill-current" aria-hidden />
              <span>Fijados ({fijadosSet.size})</span>
            </button>
          )}
          {categorias.map((cat) => {
            const activa = categoriaActiva === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={activa}
                onClick={() => setCategoriaActiva(activa ? null : cat)}
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  activa
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border/80 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}
      {masVendidos.length > 0 && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Más vendidos">
          {masVendidos.map((p) => {
            const precio = precioDe(p, null);
            const esPresupuesto = p.esServicio && p.modoPrecio === "a_presupuestar";
            const esFijado = tipo === "venta" && fijadosSet.has(p.id);
            const mostrarEstrella = tipo === "venta" && Boolean(orgId);
            return (
              <div key={p.id} className="relative flex min-w-0 items-stretch">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className={cn(
                    "h-auto min-h-14 w-full min-w-0 flex-1 flex-col items-start justify-between gap-1 overflow-hidden whitespace-normal border border-border/70 px-3 py-2 text-left transition-transform active:scale-[0.98]",
                    permitirNuevaVariante && !p.usaVariantes && "rounded-r-none border-r-0",
                  )}
                  disabled={cargandoId === p.id}
                  onClick={() => void elegir(p)}
                  title={`${p.vendidos} vendidos en 90 días · stock ${p.stock}`}
                >
                  <span className={cn("flex w-full min-w-0 items-start justify-between gap-1 text-xs font-medium leading-tight", mostrarEstrella && "pr-5")}>
                    <span className="line-clamp-2 break-words">{p.nombre}</span>
                    {cargandoId === p.id && <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />}
                  </span>
                  <span className="flex w-full items-center justify-between gap-1 text-[11px] tabular-nums text-muted-foreground">
                    <span className="font-semibold text-foreground/90">
                      {esPresupuesto ? "A presupuestar" : formatoPesos(precio)}
                    </span>
                    {!p.esServicio && <span>{p.stock} u.</span>}
                  </span>
                </Button>
                {mostrarEstrella && (
                  <button
                    type="button"
                    onClick={() => alternarFijado(orgId, p.id)}
                    aria-label={esFijado ? `Quitar ${p.nombre} de fijados` : `Fijar ${p.nombre} en accesos rápidos`}
                    aria-pressed={esFijado}
                    title={esFijado ? "Quitar de fijados" : "Fijar primero"}
                    className={cn(
                      "absolute top-1.5 right-1.5 rounded p-0.5 transition-colors cursor-pointer",
                      esFijado
                        ? "text-amber-500 hover:text-amber-600"
                        : "text-muted-foreground/50 hover:text-foreground",
                    )}
                  >
                    <Star className={cn("size-3.5", esFijado && "fill-current")} aria-hidden />
                  </button>
                )}
                {permitirNuevaVariante && !p.usaVariantes && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-auto rounded-l-none border border-l-border/50 border-border/70 px-2"
                    aria-label={`${p.nombre} con variantes`}
                    title="Llegó en distintos colores, talles…: crear variantes"
                    onClick={() => setEligiendo({ producto: p, variantes: [], convertir: true })}
                  >
                    <Layers className="size-3.5" aria-hidden />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
