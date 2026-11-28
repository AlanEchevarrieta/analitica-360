"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, ChevronDown, Copy, Loader2, QrCode, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputPlata } from "@/components/shared/input-plata";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useCrearCobro, usePasarelasConfig, useVerificarTransaccion } from "@/features/cobros/hooks/use-cobros";
import { formatoPesos } from "@/lib/formato";
import { cn } from "@/lib/utils";
import type { ClienteVenta, ConfiguracionVenta, UbicacionVenta } from "../hooks/use-nueva-venta";
import { FORMAS_PAGO } from "../types/nueva-venta";

export interface DatosCobro {
  formaPago: string;
  descuento: string;
  cuotas: string;
  interes: string;
  esSenia: boolean;
  montoSenia: string;
  cliente: string;
  /** Solo para un cliente nuevo: se guarda en su ficha (CRM, difusiones, cumpleaños). */
  telefono: string;
  ubicacion: string;
  /** Efectivo: con cuánto paga, para calcular el vuelto (no se guarda). */
  pagaCon: string;
}

export const COBRO_INICIAL: DatosCobro = {
  formaPago: "efectivo",
  descuento: "",
  cuotas: "1",
  interes: "0",
  esSenia: false,
  montoSenia: "",
  cliente: "",
  telefono: "",
  ubicacion: "",
  pagaCon: "",
};

/** El cliente escrito no existe todavía: se va a crear al registrar la venta. */
export function esClienteNuevo(nombre: string, clientes: ClienteVenta[]) {
  const n = nombre.trim().toLowerCase();
  return n.length > 0 && !clientes.some((c) => c.nombre.toLowerCase() === n);
}

export { aNumero } from "@/lib/numeros";
import { aNumero } from "@/lib/numeros";

export function calcularTotales(subtotal: number, cobro: DatosCobro) {
  const descuento = Math.min(aNumero(cobro.descuento), subtotal);
  const sinInteres = subtotal - descuento;
  const credito = cobro.formaPago === "credito";
  const interes = credito ? Math.round(sinInteres * aNumero(cobro.interes)) / 100 : 0;
  const total = sinInteres + interes;
  const cuotas = credito ? Math.max(1, Math.round(aNumero(cobro.cuotas)) || 1) : 1;
  return { descuento, sinInteres, interes, total, cuotas, valorCuota: total / cuotas };
}

export function CobroVenta({
  cobro,
  onCambiar,
  subtotal,
  clientes,
  ubicaciones,
  config,
}: {
  cobro: DatosCobro;
  onCambiar: (cambios: Partial<DatosCobro>) => void;
  subtotal: number;
  clientes: ClienteVenta[];
  ubicaciones: UbicacionVenta[];
  /** Medios y cuotas de la empresa; sin configuración se muestran todos los medios y cuotas a mano. */
  config: ConfiguracionVenta | undefined;
}) {
  const t = calcularTotales(subtotal, cobro);
  const medios = config ? FORMAS_PAGO.filter((f) => config.mediosPago.includes(f.valor)) : FORMAS_PAGO;
  const planes = config?.cuotas ?? [];
  const [clienteAbierto, setClienteAbierto] = useState(false);
  const [opcionesAbiertas, setOpcionesAbiertas] = useState(false);
  const [cobroQr, setCobroQr] = useState<{
    transaccionId: string;
    urlPago: string;
    qrData: string | null;
    estado: string;
    monto: number;
  } | null>(null);

  const { data: pasarelasData } = usePasarelasConfig();
  const crearCobro = useCrearCobro();
  const verificarTx = useVerificarTransaccion();
  const { mutate: verificarMutate } = verificarTx;

  const mpConectado = Boolean(pasarelasData?.pasarelas.some((p) => p.proveedor === "mercadopago" && p.conectado));
  const cobroQrVisible = cobro.formaPago === "qr" && t.total > 0 && cobroQr?.monto === t.total ? cobroQr : null;

  useEffect(() => {
    if (!cobroQrVisible || cobroQrVisible.estado === "aprobado") return;
    const timer = setInterval(() => {
      verificarMutate(cobroQrVisible.transaccionId, {
        onSuccess: (res) => {
          if (res.estado !== "pendiente") {
            setCobroQr((prev) => (prev?.transaccionId === res.id ? { ...prev, estado: res.estado } : prev));
          }
        },
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [cobroQrVisible, verificarMutate]);

  const terminoCliente = cobro.cliente.trim().toLowerCase();
  const clientesFiltrados = (
    terminoCliente
      ? clientes.filter(
          (c) => c.nombre.toLowerCase().includes(terminoCliente) || (c.telefono?.toLowerCase().includes(terminoCliente) ?? false)
        )
      : clientes
  ).slice(0, 8);

  const mostrarSecundarios =
    opcionesAbiertas ||
    config?.mostrarCliente === "siempre" ||
    cobro.formaPago === "cuenta_corriente" ||
    Boolean(cobro.descuento) ||
    Boolean(cobro.cliente) ||
    cobro.esSenia;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label>Medio de pago</Label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Medio de pago">
          {medios.map((f) => (
            <Button
              key={f.valor}
              size="sm"
              variant={cobro.formaPago === f.valor ? "default" : "outline"}
              aria-pressed={cobro.formaPago === f.valor}
              onClick={() => onCambiar({ formaPago: f.valor })}
            >
              {f.etiqueta}
            </Button>
          ))}
          <Button
            size="sm"
            variant={cobro.formaPago === "cuenta_corriente" ? "default" : "outline"}
            aria-pressed={cobro.formaPago === "cuenta_corriente"}
            onClick={() => onCambiar({ formaPago: "cuenta_corriente", esSenia: false })}
          >
            A cuenta (fiado)
          </Button>
        </div>
        {cobro.formaPago === "cuenta_corriente" && (
          <p className="text-xs text-muted-foreground">No paga ahora: queda en la cuenta corriente del cliente y lo cobrás después desde Clientes → Cuenta corriente. Elegí o cargá el cliente.</p>
        )}
      </div>

      {cobro.formaPago === "efectivo" && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cobro-paga-con">Paga con $</Label>
              <InputPlata
                id="cobro-paga-con"
                placeholder="Opcional"
                value={cobro.pagaCon}
                onChange={(e) => onCambiar({ pagaCon: e.target.value })}
              />
            </div>
            {aNumero(cobro.pagaCon) > t.total && (
              <p className="pb-1.5 text-sm">
                Vuelto: <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{formatoPesos(aNumero(cobro.pagaCon) - t.total)}</span>
              </p>
            )}
          </div>
          {t.total > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {Array.from(
                new Set([
                  t.total,
                  Math.ceil(t.total / 1000) * 1000,
                  Math.ceil(t.total / 5000) * 5000,
                  Math.ceil(t.total / 10000) * 10000,
                  Math.ceil(t.total / 20000) * 20000,
                ]),
              )
                .slice(0, 4)
                .map((monto, idx) => (
                  <Button
                    key={monto}
                    type="button"
                    size="sm"
                    variant={aNumero(cobro.pagaCon) === monto ? "secondary" : "outline"}
                    className="h-7 px-2 text-xs tabular-nums"
                    onClick={() => onCambiar({ pagaCon: String(monto) })}
                  >
                    {idx === 0 ? "Justo" : formatoPesos(monto)}
                  </Button>
                ))}
            </div>
          )}
        </div>
      )}

      {cobro.formaPago === "qr" && t.total > 0 && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
          {!mpConectado ? (
            <p className="text-xs text-muted-foreground">
              Podés usar tu QR físico de mostrador o conectar Mercado Pago en{" "}
              <Link href="/cobros" className="font-medium text-primary underline underline-offset-2">
                Cobros
              </Link>{" "}
              para generar un QR dinámico por el monto exacto.
            </p>
          ) : !cobroQrVisible ? (
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-medium text-foreground">QR dinámico Mercado Pago</p>
                <p className="text-muted-foreground">Generá un QR por {formatoPesos(t.total)} para cobrar ahora.</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={crearCobro.isPending}
                onClick={() =>
                  crearCobro.mutate(
                    {
                      monto: t.total,
                      concepto: cobro.cliente.trim() ? `Venta mostrador - ${cobro.cliente.trim()}` : "Venta mostrador",
                      proveedor: "mercadopago",
                      clienteNombre: cobro.cliente.trim() || undefined,
                      origenTipo: "venta_pos",
                    },
                    {
                      onSuccess: (res) =>
                        setCobroQr({
                          transaccionId: res.transaccionId,
                          urlPago: res.urlPago,
                          qrData: res.qrData ?? null,
                          estado: res.estado,
                          monto: t.total,
                        }),
                      onError: (err) => toast.error(err instanceof Error ? err.message : "No se pudo generar el QR"),
                    }
                  )
                }
              >
                {crearCobro.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <QrCode className="size-3.5" />}
                Generar QR
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                {cobroQrVisible.estado === "aprobado" ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="size-4" /> Pago acreditado ({formatoPesos(cobroQrVisible.monto)})
                  </span>
                ) : (
                  <span className="font-medium text-foreground">
                    Esperando pago ({formatoPesos(cobroQrVisible.monto)})…
                  </span>
                )}
                <div className="flex items-center gap-1">
                  {cobroQrVisible.estado !== "aprobado" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1 px-2 text-xs"
                      disabled={verificarTx.isPending}
                      onClick={() =>
                        verificarTx.mutate(cobroQrVisible.transaccionId, {
                          onSuccess: (res) => {
                            setCobroQr((prev) =>
                              prev?.transaccionId === res.id ? { ...prev, estado: res.estado } : prev
                            );
                            if (res.estado === "aprobado") toast.success("¡Pago acreditado!");
                            else toast.info(`Estado actual: ${res.estado}`);
                          },
                        })
                      }
                    >
                      <RefreshCw className={cn("size-3", verificarTx.isPending && "animate-spin")} /> Verificar
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1 px-2 text-xs"
                    onClick={() => {
                      void navigator.clipboard.writeText(cobroQrVisible.urlPago);
                      toast.success("Link de pago copiado");
                    }}
                  >
                    <Copy className="size-3" /> Link
                  </Button>
                </div>
              </div>
              {cobroQrVisible.qrData && cobroQrVisible.estado !== "aprobado" && (
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cobroQrVisible.qrData}
                    alt="QR dinámico de Mercado Pago"
                    className="size-36 rounded-lg border bg-white p-1.5"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {cobro.formaPago === "credito" && planes.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label>Cuotas</Label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Cuotas">
            {planes.map((p) => {
              const elegido = aNumero(cobro.cuotas) === p.cuotas && aNumero(cobro.interes) === p.tasa;
              return (
                <Button
                  key={p.cuotas}
                  size="sm"
                  variant={elegido ? "default" : "outline"}
                  aria-pressed={elegido}
                  onClick={() => onCambiar({ cuotas: String(p.cuotas), interes: String(p.tasa) })}
                >
                  {p.cuotas} {p.tasa > 0 ? `(+${p.tasa}%)` : "sin interés"}
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {cobro.formaPago === "credito" && planes.length === 0 && (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cobro-cuotas">Cuotas</Label>
            <Input id="cobro-cuotas" inputMode="numeric" value={cobro.cuotas} onChange={(e) => onCambiar({ cuotas: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cobro-interes">Interés %</Label>
            <Input id="cobro-interes" inputMode="decimal" value={cobro.interes} onChange={(e) => onCambiar({ interes: e.target.value })} />
          </div>
        </div>
      )}

      {ubicaciones.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cobro-ubicacion">Sale de</Label>
          <Select
            id="cobro-ubicacion"
            value={cobro.ubicacion || ubicaciones[0].nombre}
            onChange={(e) => onCambiar({ ubicacion: e.target.value })}
          >
            {ubicaciones.map((u) => (
              <option key={u.id} value={u.nombre}>
                {u.nombre}
              </option>
            ))}
          </Select>
        </div>
      )}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpcionesAbiertas((v) => !v)}
        aria-expanded={mostrarSecundarios}
        className="justify-between px-2 text-xs text-muted-foreground lg:hidden"
      >
        <span>Descuento, cliente y seña</span>
        <ChevronDown className={cn("size-4 transition-transform", mostrarSecundarios && "rotate-180")} />
      </Button>

      <div className={cn("flex-col gap-4", mostrarSecundarios ? "flex" : "hidden lg:flex")}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cobro-descuento">Descuento $</Label>
          <InputPlata
            id="cobro-descuento"
            placeholder="0"
            value={cobro.descuento}
            onChange={(e) => onCambiar({ descuento: e.target.value })}
          />
        </div>

        {config?.mostrarCliente !== "no_mostrar" && (
          <div className="relative flex flex-col gap-1.5">
            <Label htmlFor="cobro-cliente">{config?.mostrarCliente === "siempre" ? "Cliente" : "Cliente (opcional)"}</Label>
            <Input
              id="cobro-cliente"
              role="combobox"
              aria-expanded={clienteAbierto}
              aria-controls="lista-clientes-pos"
              aria-autocomplete="list"
              autoComplete="off"
              placeholder="Buscar o escribir cliente nuevo"
              value={cobro.cliente}
              onFocus={() => setClienteAbierto(true)}
              onBlur={() => setTimeout(() => setClienteAbierto(false), 120)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setClienteAbierto(false);
              }}
              onChange={(e) => {
                onCambiar({ cliente: e.target.value });
                setClienteAbierto(true);
              }}
            />
            {clienteAbierto && clientesFiltrados.length > 0 && (
              <ul
                id="lista-clientes-pos"
                role="listbox"
                className="absolute top-full z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border bg-popover p-1 text-sm shadow-md"
              >
                {clientesFiltrados.map((c) => {
                  const activo = c.nombre.trim().toLowerCase() === terminoCliente;
                  return (
                    <li key={c.id} role="option" aria-selected={activo}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onCambiar({ cliente: c.nombre });
                          setClienteAbierto(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted",
                          activo && "bg-muted font-medium"
                        )}
                      >
                        <span className="truncate">{c.nombre}</span>
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          {c.telefono && <span>{c.telefono}</span>}
                          {activo && <Check className="size-3.5 text-primary" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {esClienteNuevo(cobro.cliente, clientes) && config?.crearClienteDesdeVenta !== false && (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs text-muted-foreground">Cliente nuevo: se guarda en Clientes al registrar la venta.</p>
                <Input
                  aria-label="Teléfono del cliente (opcional)"
                  inputMode="tel"
                  placeholder="Teléfono (opcional)"
                  value={cobro.telefono}
                  onChange={(e) => onCambiar({ telefono: e.target.value })}
                />
              </div>
            )}
          </div>
        )}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={cobro.esSenia}
            disabled={cobro.formaPago === "cuenta_corriente"}
            onChange={(e) => onCambiar({ esSenia: e.target.checked })}
          />
          Es una seña (paga una parte ahora)
        </label>
        {cobro.esSenia && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cobro-senia">Monto de la seña $</Label>
            <InputPlata id="cobro-senia" value={cobro.montoSenia} onChange={(e) => onCambiar({ montoSenia: e.target.value })} />
          </div>
        )}
      </div>

      <dl className="flex flex-col gap-1 border-t pt-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd className="tabular-nums">{formatoPesos(subtotal)}</dd>
        </div>
        {t.descuento > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Descuento</dt>
            <dd className="tabular-nums">−{formatoPesos(t.descuento)}</dd>
          </div>
        )}
        {t.interes > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Interés</dt>
            <dd className="tabular-nums">{formatoPesos(t.interes)}</dd>
          </div>
        )}
        <div className="flex justify-between text-lg font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatoPesos(t.total)}</dd>
        </div>
        {t.cuotas > 1 && (
          <p className="text-right text-muted-foreground">
            {t.cuotas} cuotas de {formatoPesos(t.valorCuota)}
          </p>
        )}
        {cobro.esSenia && aNumero(cobro.montoSenia) > 0 && (
          <p className="text-right text-amber-500">
            Queda debiendo {formatoPesos(Math.max(0, t.total - aNumero(cobro.montoSenia)))}
          </p>
        )}
      </dl>
    </div>
  );
}
