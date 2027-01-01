"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { useApiFetch } from "@/hooks/use-api";
import { guardarContextoPosOffline, leerContextoPosOffline } from "../lib/pos-offline";

export interface UbicacionVenta {
  id: string;
  nombre: string;
}

export interface ClienteVenta {
  id: string;
  nombre: string;
  telefono: string | null;
  listaPrecioId?: string | null;
}

/** GET /ventas/configuracion (configuracion_empresa). */
export interface ConfiguracionVenta {
  mediosPago: string[];
  cuotas: { cuotas: number; tasa: number; etiqueta: string }[];
  ubicacionDefault: string | null;
  mostrarCliente: "siempre" | "opcional" | "no_mostrar";
  crearClienteDesdeVenta: boolean;
}

export interface ItemVentaInput {
  productoId: string;
  varianteId: string | null;
  cantidad: number;
  precioUnitario: number;
}

export interface ConfirmarVentaInput {
  items: ItemVentaInput[];
  formaPago: string;
  descuento: number;
  clienteNombre: string | null;
  clienteId: string | null;
  listaPrecioId: string | null;
  cuotas: number;
  coeficienteInteres: number;
  ubicacionOrigen: string | null;
  esSenia: boolean;
  montoSenia: number;
  /** Profesional que atendió (comisiones). */
  profesionalId?: string | null;
}

export function useUbicaciones() {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({
    queryKey: ["ubicaciones", orgId],
    queryFn: async () => {
      try {
        const data = await api<UbicacionVenta[]>("/ubicaciones");
        if (orgId) void guardarContextoPosOffline(orgId, { ubicaciones: data });
        return data;
      } catch (err) {
        if (orgId) {
          const cache = await leerContextoPosOffline(orgId);
          if (cache?.ubicaciones) return cache.ubicaciones;
        }
        throw err;
      }
    },
    enabled: Boolean(orgId),
    staleTime: 5 * 60_000,
  });
}

export function useConfiguracionVenta() {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({
    queryKey: ["ventas-configuracion", orgId],
    queryFn: async () => {
      try {
        const data = await api<ConfiguracionVenta>("/ventas/configuracion");
        if (orgId) void guardarContextoPosOffline(orgId, { configuracion: data });
        return data;
      } catch (err) {
        if (orgId) {
          const cache = await leerContextoPosOffline(orgId);
          if (cache?.configuracion) return cache.configuracion;
        }
        throw err;
      }
    },
    enabled: Boolean(orgId),
    staleTime: 5 * 60_000,
  });
}

export function useClientes() {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({
    queryKey: ["clientes", orgId],
    queryFn: async () => {
      try {
        const data = await api<ClienteVenta[]>("/clientes");
        if (orgId) void guardarContextoPosOffline(orgId, { clientes: data });
        return data;
      } catch (err) {
        if (orgId) {
          const cache = await leerContextoPosOffline(orgId);
          if (cache?.clientes) return cache.clientes;
        }
        throw err;
      }
    },
    enabled: Boolean(orgId),
    staleTime: 60_000,
  });
}

/** POST /clientes: alta rápida desde la venta (solo nombre y teléfono). */
export function useCrearCliente() {
  const api = useApiFetch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ idempotencyKey, ...input }: { nombre: string; telefono: string | null; idempotencyKey?: string }) =>
      api<ClienteVenta>("/clientes", {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        body: JSON.stringify(input),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["clientes"] }),
  });
}

/** POST /ventas: registra la venta y descuenta stock (VentasService.confirmar). */
export function useConfirmarVenta() {
  const api = useApiFetch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ idempotencyKey, ...input }: ConfirmarVentaInput & { idempotencyKey?: string }) =>
      api<{ id: string; numeroVenta: string | null; total: number }>("/ventas", {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      // La venta cambia listados, stock y los totales del inicio.
      for (const key of ["ventas", "productos", "dashboard"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}
