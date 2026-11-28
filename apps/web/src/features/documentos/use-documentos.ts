"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { useApiFetch } from "@/hooks/use-api";
import { apiArchivo } from "@/lib/api-client";

// Espejo de apps/api modules/documentos.
export type TipoDocumento = "venta" | "recibo" | "presupuesto" | "orden_compra" | "remito" | "orden_trabajo";

export interface ConfigDocumentos {
  logoUrl: string | null;
  /** Logo de la tienda online: se usa si no hay uno propio de los documentos. */
  logoTienda: string | null;
  pie: string | null;
  validezPresupuestoDias: number;
}

export interface LinkDocumento {
  url: string;
  vence: string;
  mensaje: string;
  telefono: string | null;
  whatsapp: string;
}

export interface CobroDeVenta {
  id: string;
  fecha: string;
  monto: number;
  formaPago: string;
  recibo: string | null;
}

export interface DatosTicket {
  id: string;
  tipo: TipoDocumento;
  numero: string;
  fecha: string;
  negocio: {
    nombre: string;
    cuit: string | null;
    direccion: string | null;
    telefono: string | null;
    email: string | null;
    logoUrl: string | null;
  };
  pie: string | null;
  cliente: {
    nombre: string | null;
    telefono: string | null;
    email: string | null;
  } | null;
  items: Array<{
    descripcion: string;
    cantidad: number;
    precio: number;
  }>;
  resumen: Array<{
    etiqueta: string;
    monto: number;
  }>;
  detalles: string[];
  total: number;
  simbolo: string;
  token: string;
  linkPublico: string;
  telefonoCliente: string | null;
  mensajeWhatsApp: string;
  whatsappUrl: string;
}

const HOST_LOCAL = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"]);

/** Si la API devolvió un link a localhost mientras el usuario opera en otro dominio/puerto, usa el origen real del navegador. */
export function ticketConOrigenActual(ticket: DatosTicket, originActual?: string): DatosTicket {
  const origin = originActual || (typeof window !== "undefined" ? window.location.origin : "");
  if (!origin || !ticket.token) return ticket;
  try {
    const parsed = new URL(ticket.linkPublico);
    if (!HOST_LOCAL.has(parsed.hostname) || parsed.origin === origin) return ticket;
  } catch {
    return ticket;
  }
  const nuevoLink = `${origin.replace(/\/$/, "")}/ticket/${ticket.token}`;
  const nuevoMensaje = ticket.mensajeWhatsApp.replaceAll(ticket.linkPublico, nuevoLink);
  return {
    ...ticket,
    linkPublico: nuevoLink,
    mensajeWhatsApp: nuevoMensaje,
    whatsappUrl: `https://wa.me/${ticket.telefonoCliente ?? ""}?text=${encodeURIComponent(nuevoMensaje)}`,
  };
}

export function useTicket(tipo: TipoDocumento, id: string | null) {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({
    queryKey: ["documentos", "ticket", tipo, id, orgId],
    queryFn: () => api<DatosTicket>(`/documentos/ticket/${tipo}/${id}`),
    enabled: Boolean(orgId && id),
  });
}

export function useConfigDocumentos() {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({ queryKey: ["documentos", "config", orgId], queryFn: () => api<ConfigDocumentos>("/documentos/config"), enabled: Boolean(orgId) });
}

export function useCobrosDeVenta(ventaId: string) {
  const api = useApiFetch();
  const { orgId } = useAuth();
  return useQuery({ queryKey: ["documentos", "cobros", ventaId, orgId], queryFn: () => api<CobroDeVenta[]>(`/documentos/venta/${ventaId}/cobros`), enabled: Boolean(orgId && ventaId) });
}

export function useAccionesDocumentos() {
  const api = useApiFetch();
  const queryClient = useQueryClient();
  const refrescar = () => void queryClient.invalidateQueries({ queryKey: ["documentos"] });
  return {
    guardarConfig: useMutation({ mutationFn: (d: { pie?: string | null; validezPresupuestoDias?: number }) => api<ConfigDocumentos>("/documentos/config", { method: "PATCH", body: JSON.stringify(d) }), onSuccess: refrescar }),
    logo: useMutation({
      mutationFn: (archivo: File | null) => {
        if (!archivo) return api<ConfigDocumentos>("/documentos/config/logo", { method: "DELETE" });
        const cuerpo = new FormData();
        cuerpo.append("archivo", archivo);
        return api<ConfigDocumentos>("/documentos/config/logo", { method: "POST", body: cuerpo });
      },
      onSuccess: refrescar,
    }),
    link: useMutation({ mutationFn: ({ tipo, id }: { tipo: TipoDocumento; id: string }) => api<LinkDocumento>(`/documentos/${tipo}/${id}/link`, { method: "POST" }), onSuccess: refrescar }),
    email: useMutation({
      mutationFn: ({ tipo, id, email }: { tipo: TipoDocumento; id: string; email: string | null }) => api<{ para: string }>(`/documentos/${tipo}/${id}/email`, { method: "POST", body: JSON.stringify({ email }) }),
      onSuccess: refrescar,
    }),
  };
}

/** Descarga el PDF con la sesión (el recibo recibe su número la primera vez). */
export async function pdfDocumento(tipo: TipoDocumento, id: string, token: string | null): Promise<Blob> {
  return apiArchivo(`/documentos/${tipo}/${id}/pdf`, token);
}
