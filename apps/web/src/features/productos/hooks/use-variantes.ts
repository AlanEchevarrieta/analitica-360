"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { useApiFetch } from "@/hooks/use-api";
import { guardarContextoPosOffline, leerContextoPosOffline } from "@/features/ventas/lib/pos-offline";
import type { VarianteProducto } from "../types";

/** GET /productos/:id/variantes — se pide al elegir el producto y se respalda en IndexedDB para modo offline. */
export function useVariantes() {
  const api = useApiFetch();
  const queryClient = useQueryClient();
  const { orgId } = useAuth();
  return (productoId: string) =>
    queryClient.fetchQuery({
      queryKey: ["variantes", orgId, productoId],
      queryFn: async () => {
        try {
          const data = await api<VarianteProducto[]>(`/productos/${productoId}/variantes`);
          if (orgId) void guardarContextoPosOffline(orgId, { variantesPorProducto: { [productoId]: data } });
          return data;
        } catch (err) {
          if (orgId) {
            const cache = await leerContextoPosOffline(orgId);
            const guardadas = cache?.variantesPorProducto?.[productoId];
            if (guardadas) return guardadas;
          }
          throw err;
        }
      },
      staleTime: 60_000,
    });
}
