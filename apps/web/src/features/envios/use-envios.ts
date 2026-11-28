"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { useApiFetch } from "@/hooks/use-api";
import { apiArchivo } from "@/lib/api-client";

export type ProveedorEnvio = "andreani" | "correo_argentino" | "zipnova";

export interface ConfigZipnovaResumen {
  conectado: boolean;
  cuentaId: number;
  origenId: number | null;
  verificadoEn: string | null;
  urlAvisos: string | null;
}

export interface ConfigAndreaniResumen {
  conectado: boolean;
  usuario: string;
  cliente: string;
  contratoDomicilio: string;
  contratoSucursal: string | null;
  cpOrigen: string;
  provinciaOrigen: string;
  localidadOrigen: string;
  calleOrigen: string;
  numeroOrigen: string;
  sucursalOrigen: string | null;
  sandbox: boolean;
  verificadoEn: string | null;
}

export interface ConfigCorreoArgentinoResumen {
  conectado: boolean;
  usuario: string;
  customerId: string;
  cpOrigen: string;
  remitenteNombre: string;
  remitenteEmail: string;
  provinciaOrigen: string;
  localidadOrigen: string;
  calleOrigen: string;
  alturaOrigen: string;
  sandbox: boolean;
  verificadoEn: string | null;
}

export interface ConfigEnvios {
  proveedor: string;
  cuentaId: number;
  origenId: number | null;
  enTienda: boolean;
  gratisDesde: number | null;
  pesoDefectoGr: number;
  verificadoEn: string | null;
  urlAvisos: string | null;
}

export interface PreferenciasEnvios {
  enTienda: boolean;
  gratisDesde: number | null;
  pesoDefectoGr: number;
}

export interface EstadoEnvios {
  disponible: boolean;
  config: ConfigEnvios | null;
  preferencias: PreferenciasEnvios;
  proveedores: {
    zipnova: ConfigZipnovaResumen | null;
    andreani: ConfigAndreaniResumen | null;
    correoArgentino: ConfigCorreoArgentinoResumen | null;
  };
}

export interface GuardarEnvios {
  cuentaId: number;
  origenId: number | null;
  token: string | null;
  secreto: string | null;
  enTienda: boolean;
  gratisDesde: number | null;
  pesoDefectoGr: number;
}

export interface GuardarAndreani {
  usuario: string;
  clave: string | null;
  cliente: string;
  contratoDomicilio: string;
  contratoSucursal: string | null;
  cpOrigen: string;
  provinciaOrigen: string;
  localidadOrigen: string;
  calleOrigen: string;
  numeroOrigen: string;
  sucursalOrigen: string | null;
  sandbox: boolean;
  enTienda?: boolean;
  gratisDesde?: number | null;
  pesoDefectoGr?: number;
}

export interface GuardarCorreoArgentino {
  usuario: string;
  clave: string | null;
  customerId: string;
  cpOrigen: string;
  remitenteNombre: string;
  remitenteEmail: string;
  provinciaOrigen: string;
  localidadOrigen: string;
  calleOrigen: string;
  alturaOrigen: string;
  sandbox: boolean;
  enTienda?: boolean;
  gratisDesde?: number | null;
  pesoDefectoGr?: number;
}

export interface OpcionEnvioPedido {
  codigo: string;
  transportista: string;
  servicio: string;
  precio: number;
  llegada: string | null;
  proveedor?: ProveedorEnvio;
}

export interface EnvioCreado {
  id: string;
  estado: string | null;
  estadoNombre: string | null;
}

export function useEnvios() {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({ queryKey: ["envios", orgId], queryFn: () => api<EstadoEnvios>("/envios"), enabled: Boolean(orgId) });
}

export function useAccionesEnvios() {
  const api = useApiFetch();
  const queryClient = useQueryClient();
  const refrescar = () => void queryClient.invalidateQueries({ queryKey: ["envios"] });
  const guardar = useMutation({
    mutationFn: (c: GuardarEnvios) => api<EstadoEnvios>("/envios", { method: "PUT", body: JSON.stringify(c) }),
    onSuccess: refrescar,
  });
  const guardarAndreani = useMutation({
    mutationFn: (c: GuardarAndreani) => api<EstadoEnvios>("/envios/andreani", { method: "PUT", body: JSON.stringify(c) }),
    onSuccess: refrescar,
  });
  const guardarCorreoArgentino = useMutation({
    mutationFn: (c: GuardarCorreoArgentino) => api<EstadoEnvios>("/envios/correo-argentino", { method: "PUT", body: JSON.stringify(c) }),
    onSuccess: refrescar,
  });
  const guardarPreferencias = useMutation({
    mutationFn: (p: PreferenciasEnvios) => api<EstadoEnvios>("/envios/preferencias", { method: "PATCH", body: JSON.stringify(p) }),
    onSuccess: refrescar,
  });
  const desconectar = useMutation({
    mutationFn: (proveedor?: "andreani" | "correo-argentino" | "zipnova") =>
      api<void>(proveedor ? `/envios/${proveedor}` : "/envios", { method: "DELETE" }),
    onSuccess: refrescar,
  });
  return { guardar, guardarAndreani, guardarCorreoArgentino, guardarPreferencias, desconectar };
}

export function useAccionesEnvioPedido(pedidoId: string) {
  const api = useApiFetch();
  const queryClient = useQueryClient();
  const refrescar = () => {
    void queryClient.invalidateQueries({ queryKey: ["pedido"] });
    void queryClient.invalidateQueries({ queryKey: ["pedidos"] });
  };
  const cotizar = useMutation({
    mutationFn: () => api<{ opciones: OpcionEnvioPedido[] }>(`/pedidos/${pedidoId}/envio/cotizar`),
  });
  const crear = useMutation({
    mutationFn: (codigo?: string) =>
      api<EnvioCreado>(`/pedidos/${pedidoId}/envio`, {
        method: "POST",
        body: codigo ? JSON.stringify({ codigo }) : undefined,
      }),
    onSuccess: refrescar,
  });
  const actualizar = useMutation({
    mutationFn: () => api<EnvioCreado>(`/pedidos/${pedidoId}/envio/actualizar`, { method: "POST" }),
    onSuccess: refrescar,
  });
  return { cotizar, crear, actualizar };
}

/** Abre la etiqueta en otra pestaña para imprimirla. */
export async function abrirEtiqueta(pedidoId: string, token: string | null) {
  const pdf = await apiArchivo(`/pedidos/${pedidoId}/envio/etiqueta`, token);
  const url = URL.createObjectURL(pdf);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Nombre en criollo del estado del envío (Zipnova, Andreani y Correo Argentino). */
export const NOMBRE_ESTADO: Record<string, string> = {
  new: "Creado",
  documentation_ready: "Etiqueta lista",
  ready_to_ship: "Listo para retirar",
  cancelled: "Cancelado",
  expired: "Vencido sin despachar",
  shipped: "Despachado",
  in_transit_to_crossdock: "Retirado",
  admitted: "Entregado en sucursal",
  crossdock: "En el centro de distribución",
  received_by_carrier: "Recibido por el correo",
  in_transit: "En camino",
  delivery_attempt: "Intento de entrega",
  out_for_delivery: "En reparto",
  available_for_pickup: "Para retirar en sucursal",
  delivered: "Entregado",
  delivered_with_damage: "Entregado (con daños)",
  not_delivered: "No entregado",
  rejected: "Rechazado por el correo",
  returned_to_seller: "Devuelto",
  lost: "Perdido",
  lost_in_carrier: "Perdido por el correo",
  PREIMPOSED: "Pre-imposición generada",
};
