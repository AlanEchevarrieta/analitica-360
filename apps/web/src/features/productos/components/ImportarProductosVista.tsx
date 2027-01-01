"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApiFetch } from "@/hooks/use-api";
import { descargarCsv } from "@/lib/csv";
import { formatoNumero, formatoPesos } from "@/lib/formato";

type Celda = string | number | null;
const COLUMNAS = ["Nombre", "Categoría", "Precio de venta", "Costo", "Stock inicial"] as const;
/** La API acepta hasta 5000 filas por pedido; se manda de a 1000 para mostrar avance. */
const TANDA = 1000;

type CampoImport = "nombre" | "categoria" | "precioVenta" | "costo" | "stockInicial";
type MapeoColumnas = Record<CampoImport, number>;

const CAMPOS: { clave: CampoImport; etiqueta: string; obligatorio?: boolean; ayuda: string }[] = [
  { clave: "nombre", etiqueta: "Nombre del producto", obligatorio: true, ayuda: "Obligatorio" },
  { clave: "categoria", etiqueta: "Categoría / Rubro", ayuda: "Opcional" },
  { clave: "precioVenta", etiqueta: "Precio de venta", ayuda: "Opcional (por defecto 0)" },
  { clave: "costo", etiqueta: "Costo", ayuda: "Opcional (por defecto 0)" },
  { clave: "stockInicial", etiqueta: "Stock inicial", ayuda: "Opcional (entero)" },
];

function normalizarHeader(v: Celda): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function detectarMapeo(titulos: Celda[]): MapeoColumnas {
  const norm = titulos.map(normalizarHeader);
  const buscar = (criterios: ((h: string) => boolean)[], fallback: number): number => {
    for (const criterio of criterios) {
      const idx = norm.findIndex(criterio);
      if (idx !== -1) return idx;
    }
    return fallback >= 0 && fallback < titulos.length ? fallback : -1;
  };

  return {
    nombre: buscar(
      [(h) => h === "nombre", (h) => h.includes("nombre") || h.includes("producto") || h.includes("articulo") || h === "descripcion" || h === "titulo"],
      0,
    ),
    categoria: buscar([(h) => h === "categoria", (h) => h.includes("categoria") || h.includes("rubro") || h.includes("familia")], -1),
    precioVenta: buscar(
      [(h) => h === "precio de venta", (h) => h.includes("precio") && h.includes("venta"), (h) => h.includes("precio") || h === "pvp" || h === "valor"],
      -1,
    ),
    costo: buscar([(h) => h === "costo", (h) => h.includes("costo") || h.includes("compra")], -1),
    stockInicial: buscar([(h) => h === "stock inicial", (h) => h.includes("stock") || h.includes("cantidad") || h.includes("existencia")], -1),
  };
}

function parsearNumero(v: Celda): { valor: number; invalido: boolean } {
  if (v === null || v === undefined) return { valor: 0, invalido: false };
  if (typeof v === "number") return { valor: Number.isFinite(v) ? v : 0, invalido: !Number.isFinite(v) };
  const txt = String(v).trim();
  if (!txt) return { valor: 0, invalido: false };
  let limpio = txt.replace(/[^0-9,.-]/g, "");
  if (limpio.includes(",") && limpio.includes(".")) {
    limpio = limpio.lastIndexOf(",") > limpio.lastIndexOf(".") ? limpio.replaceAll(".", "").replace(",", ".") : limpio.replaceAll(",", "");
  } else if (limpio.includes(",")) {
    const partes = limpio.split(",");
    limpio = partes.length === 2 && partes[1].length <= 2 ? `${partes[0]}.${partes[1]}` : limpio.replaceAll(",", "");
  }
  const num = Number(limpio);
  if (!Number.isFinite(num)) return { valor: 0, invalido: true };
  return { valor: num, invalido: false };
}

/** CSV simple: detecta ; o , y respeta comillas. */
function leerCsv(texto: string): Celda[][] {
  const limpio = texto.replace(/^\uFEFF/, "");
  const primera = limpio.split(/\r?\n/, 1)[0] ?? "";
  const sep = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const filas: Celda[][] = [];
  let fila: Celda[] = [];
  let celda = "";
  let comillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (comillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) {
      fila.push(celda);
      celda = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && limpio[i + 1] === "\n") i++;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = "";
    } else celda += c;
  }
  if (celda || fila.length) filas.push([...fila, celda]);
  return filas.filter((f) => f.some((x) => String(x ?? "").trim() !== ""));
}

async function leerArchivo(archivo: File): Promise<Celda[][]> {
  if (/\.csv$/i.test(archivo.name)) return leerCsv(await archivo.text());
  const { readSheet } = await import("read-excel-file/browser");
  const hoja = await readSheet(archivo);
  return hoja.map((fila) => fila.map((v) => (v == null ? null : typeof v === "number" ? v : v instanceof Date ? v.toISOString().slice(0, 10) : String(v))));
}

/** Carga masiva de productos desde Excel o CSV con mapeo visual de columnas y vista previa validada. */
export function ImportarProductosVista() {
  const api = useApiFetch();
  const queryClient = useQueryClient();
  const [archivo, setArchivo] = useState<string | null>(null);
  const [filas, setFilas] = useState<Celda[][]>([]);
  const [mapeo, setMapeo] = useState<MapeoColumnas>({ nombre: 0, categoria: -1, precioVenta: -1, costo: -1, stockInicial: -1 });
  const [avance, setAvance] = useState<{ hechas: number; total: number } | null>(null);
  const [resultado, setResultado] = useState<{ importados: number; saltados: string[] } | null>(null);

  async function elegir(f: File | undefined) {
    setResultado(null);
    if (!f) return;
    try {
      const datos = await leerArchivo(f);
      if (datos.length < 2) return toast.error("La planilla no tiene productos (la primera fila son los títulos).");
      setArchivo(f.name);
      setFilas(datos);
      setMapeo(detectarMapeo(datos[0] ?? []));
    } catch {
      toast.error("No pudimos leer el archivo. Guardalo como .xlsx o .csv y probá de nuevo.");
    }
  }

  const titulos = useMemo(() => filas[0] ?? [], [filas]);
  const datosCrudos = useMemo(() => filas.slice(1), [filas]);

  const analisis = useMemo(() => {
    const validas: [string, string, number, number, number][] = [];
    let sinNombre = 0;
    let numerosInvalidos = 0;
    for (const fila of datosCrudos) {
      const nombre = mapeo.nombre >= 0 ? String(fila[mapeo.nombre] ?? "").trim() : "";
      if (!nombre) {
        sinNombre += 1;
        continue;
      }
      const categoria = mapeo.categoria >= 0 ? String(fila[mapeo.categoria] ?? "").trim() : "";
      const pVenta = mapeo.precioVenta >= 0 ? parsearNumero(fila[mapeo.precioVenta]) : { valor: 0, invalido: false };
      const pCosto = mapeo.costo >= 0 ? parsearNumero(fila[mapeo.costo]) : { valor: 0, invalido: false };
      const pStock = mapeo.stockInicial >= 0 ? parsearNumero(fila[mapeo.stockInicial]) : { valor: 0, invalido: false };
      if (pVenta.invalido || pCosto.invalido || pStock.invalido) numerosInvalidos += 1;
      validas.push([nombre, categoria, Math.max(0, pVenta.valor), Math.max(0, pCosto.valor), Math.round(pStock.valor)]);
    }
    return { validas, sinNombre, numerosInvalidos };
  }, [datosCrudos, mapeo]);

  async function importar() {
    if (mapeo.nombre < 0) return toast.error("Elegí qué columna tiene el nombre del producto.");
    const total = analisis.validas.length;
    if (total === 0) return toast.error("No hay filas válidas para importar.");
    let importados = 0;
    const saltados: string[] = [];
    setAvance({ hechas: 0, total });
    try {
      for (let i = 0; i < total; i += TANDA) {
        const r = await api<{ importados: number; saltados: string[] }>("/import-export/productos", {
          method: "POST",
          body: JSON.stringify({ filas: [[...COLUMNAS], ...analisis.validas.slice(i, i + TANDA)] }),
        });
        importados += r.importados;
        saltados.push(...r.saltados);
        setAvance({ hechas: Math.min(i + TANDA, total), total });
      }
      setResultado({ importados, saltados });
      for (const k of ["productos", "categorias", "dashboard"]) void queryClient.invalidateQueries({ queryKey: [k] });
      toast.success(`${importados} productos importados`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo importar");
      if (importados) setResultado({ importados, saltados });
    } finally {
      setAvance(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>1. Subí tu planilla (Excel o CSV)</CardTitle>
          <CardDescription>
            Podés usar cualquier planilla con tus nombres de columnas (ej. de otro sistema o Excel propio): en el paso siguiente elegís qué columna va en cada campo.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <label className={buttonVariants({ className: "cursor-pointer" })}>
            <FileSpreadsheet aria-hidden /> {archivo ? "Elegir otro archivo" : "Elegir archivo (.xlsx o .csv)"}
            <input type="file" accept=".xlsx,.csv" className="sr-only" aria-label="Archivo de productos" onChange={(e) => void elegir(e.target.files?.[0])} />
          </label>
          <Button
            variant="outline"
            onClick={() =>
              descargarCsv("plantilla-productos", [
                { Nombre: "Mate imperial", Categoría: "Mates", "Precio de venta": 15000, Costo: 8000, "Stock inicial": 10 },
                { Nombre: "Bombilla pico de loro", Categoría: "Bombillas", "Precio de venta": 4500, Costo: 2000, "Stock inicial": 25 },
              ])
            }
          >
            <Download aria-hidden /> Descargar plantilla ejemplo
          </Button>
        </CardContent>
      </Card>

      {archivo && (
        <Card>
          <CardHeader>
            <CardTitle>2. Mapeo de columnas y vista previa</CardTitle>
            <CardDescription>
              Archivo <b>{archivo}</b> · {datosCrudos.length} {datosCrudos.length === 1 ? "fila detectada" : "filas detectadas"}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {CAMPOS.map((campo) => (
                <div key={campo.clave} className="flex flex-col gap-1">
                  <label htmlFor={`map-${campo.clave}`} className="text-xs font-medium">
                    {campo.etiqueta} {campo.obligatorio && <span className="text-destructive">*</span>}
                  </label>
                  <Select
                    id={`map-${campo.clave}`}
                    tamano="sm"
                    value={String(mapeo[campo.clave])}
                    onChange={(e) => setMapeo((prev) => ({ ...prev, [campo.clave]: Number(e.target.value) }))}
                  >
                    {!campo.obligatorio && <option value="-1">No importar</option>}
                    {titulos.map((t, idx) => {
                      const ejemplo = String(datosCrudos[0]?.[idx] ?? "").trim();
                      const tituloTxt = String(t ?? "").trim() || `Columna ${idx + 1}`;
                      return (
                        <option key={idx} value={String(idx)}>
                          {tituloTxt}
                          {ejemplo ? ` (ej: ${ejemplo.slice(0, 18)})` : ""}
                        </option>
                      );
                    })}
                  </Select>
                  <span className="text-[11px] text-muted-foreground">{campo.ayuda}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-3.5" aria-hidden />
                {analisis.validas.length} {analisis.validas.length === 1 ? "producto listo" : "productos listos"} para importar
              </span>
              {analisis.sinNombre > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="size-3.5" aria-hidden />
                  {analisis.sinNombre} sin nombre (se omitirán)
                </span>
              )}
              {analisis.numerosInvalidos > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="size-3.5" aria-hidden />
                  {analisis.numerosInvalidos} con texto no numérico en precio/costo/stock (se cargan como 0)
                </span>
              )}
            </div>

            {analisis.validas.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs text-muted-foreground">
                  Vista previa normalizada {analisis.validas.length > 8 ? "(primeros 8)" : ""}:
                </p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      {COLUMNAS.map((c) => (
                        <TableHead key={c}>{c}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {analisis.validas.slice(0, 8).map((f, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{f[0]}</TableCell>
                        <TableCell className="text-muted-foreground">{f[1] || "—"}</TableCell>
                        <TableCell className="tabular-nums">{formatoPesos(f[2])}</TableCell>
                        <TableCell className="tabular-nums">{formatoPesos(f[3])}</TableCell>
                        <TableCell className="tabular-nums">{formatoNumero(f[4])}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <Button
              className="self-start"
              onClick={() => void importar()}
              disabled={Boolean(avance) || analisis.validas.length === 0 || analisis.validas.length > 20_000}
            >
              {avance ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />}
              {avance ? `Importando ${avance.hechas} de ${avance.total}…` : `Importar ${analisis.validas.length} productos`}
            </Button>
            {analisis.validas.length > 20_000 && (
              <p className="text-sm text-destructive">Máximo 20.000 productos por archivo: partilo en varios.</p>
            )}
          </CardContent>
        </Card>
      )}

      {resultado && (
        <Card>
          <CardHeader>
            <CardTitle>
              Listo: {resultado.importados} {resultado.importados === 1 ? "producto importado" : "productos importados"}
            </CardTitle>
            {resultado.saltados.length > 0 && (
              <CardDescription>{resultado.saltados.length} no se importaron (ya existían o tenían un dato inválido):</CardDescription>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {resultado.saltados.length > 0 && (
              <ul className="max-h-48 list-disc overflow-auto pl-5 text-sm text-muted-foreground">
                {resultado.saltados.slice(0, 200).map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            )}
            <Link href="/productos" className={buttonVariants({ className: "self-start" })}>
              Ver mis productos
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
