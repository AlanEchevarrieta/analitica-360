"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import {
  ApiError,
  EVENTO_SESION_EXPIRADA,
  esRutaPublica,
  obtenerTokenFresco,
  registrarRefrescadorSesion,
} from "@/lib/api-client";
import { guardarCacheOffline, hidratarCacheOffline, limpiarCacheOffline } from "@/lib/offline-query-persister";
import { ThemeProvider } from "@/components/theme-provider";
import { ConfirmarProvider } from "@/components/shared/confirm-dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";

/**
 * Observa y mantiene viva la sesión de Clerk:
 * 1) Registra el refrescador global (`getToken({ skipCache: true })`) para `apiFetch` y `apiArchivo`.
 * 2) Al volver a la pestaña (`visibilitychange`) o recuperar conexión (`online`), renueva el JWT en segundo plano.
 * 3) Escucha `EVENTO_SESION_EXPIRADA` y valida si la sesión realmente se cerró antes de redirigir al login.
 */
function ObservadorSesion() {
  const { isLoaded, isSignedIn, orgId, getToken } = useAuth();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const redirigiendoRef = React.useRef(false);

  React.useEffect(() => {
    if (!orgId) return;
    void hidratarCacheOffline(queryClient, orgId);

    let timer: number | undefined;
    const programarGuardado = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void guardarCacheOffline(queryClient, orgId);
      }, 1_500);
    };

    const unsub = queryClient.getQueryCache().subscribe((ev) => {
      if (ev.type === "updated" && ev.query.state.status === "success") {
        programarGuardado();
      }
    });
    const onHidden = () => {
      if (document.visibilityState === "hidden") void guardarCacheOffline(queryClient, orgId);
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      if (timer) window.clearTimeout(timer);
      unsub();
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [orgId, queryClient]);

  React.useEffect(() => {
    if (!isLoaded || isSignedIn) return;
    if (typeof navigator !== "undefined" && navigator.onLine !== false) {
      void limpiarCacheOffline();
    }
  }, [isLoaded, isSignedIn]);

  const redirigirLogin = React.useCallback(() => {
    if (typeof window === "undefined" || redirigiendoRef.current) return;
    if (esRutaPublica(window.location.pathname)) return;
    redirigiendoRef.current = true;
    const destino = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `/sign-in?redirect_url=${destino}`;
  }, []);

  React.useEffect(() => {
    registrarRefrescadorSesion(() => getToken({ skipCache: true }));
    return () => registrarRefrescadorSesion(null);
  }, [getToken]);

  React.useEffect(() => {
    if (!isLoaded || typeof window === "undefined") return;
    if (!isSignedIn && !esRutaPublica(pathname)) {
      redirigirLogin();
    }
  }, [isLoaded, isSignedIn, pathname, redirigirLogin]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const alExpirarSesion = async () => {
      if (navigator.onLine === false || esRutaPublica(window.location.pathname)) return;
      // Última verificación sin caché: si Clerk sigue entregando un token válido, no desconectamos al usuario.
      const token = await obtenerTokenFresco();
      if (!token) {
        redirigirLogin();
      }
    };

    const alRecuperarFocoORed = () => {
      if (document.visibilityState === "visible" && isSignedIn && navigator.onLine !== false) {
        void obtenerTokenFresco();
      }
    };

    window.addEventListener(EVENTO_SESION_EXPIRADA, alExpirarSesion);
    document.addEventListener("visibilitychange", alRecuperarFocoORed);
    window.addEventListener("online", alRecuperarFocoORed);
    // Keep-alive preventivo cada 45s en pestañas abiertas (POS/caja) para mantener fresca la cookie de sesión de Clerk.
    const keepAliveId = window.setInterval(alRecuperarFocoORed, 45_000);

    return () => {
      window.removeEventListener(EVENTO_SESION_EXPIRADA, alExpirarSesion);
      document.removeEventListener("visibilitychange", alRecuperarFocoORed);
      window.removeEventListener("online", alRecuperarFocoORed);
      window.clearInterval(keepAliveId);
    };
  }, [isSignedIn, redirigirLogin]);

  return null;
}

export function Providers({ children, nonce }: { children: React.ReactNode; nonce?: string }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Un 4xx (sin permiso, no existe, datos inválidos) no se arregla reintentando.
            retry: (intentos, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && intentos < 2,
            // Evita ráfagas de re-fetches al cambiar de pestaña/app; las mutaciones invalidan lo necesario.
            refetchOnWindowFocus: false,
            staleTime: 60_000,
            gcTime: 10 * 60_000,
          },
        },
      }),
  );

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    // Recuperación automática ante nuevos despliegues: si un chunk viejo ya no existe en el servidor,
    // se fuerza una recarga limpia para cargar los bundles de la versión actualizada.
    const handleChunkError = (event: ErrorEvent | PromiseRejectionEvent) => {
      const error = "reason" in event ? event.reason : event.error;
      const message = error?.message || "";
      if (
        message.includes("ChunkLoadError") ||
        message.includes("Failed to load chunk") ||
        message.includes("Failed to fetch dynamically imported module")
      ) {
        const clave = "a360_ultimo_chunk_reload";
        const ultimo = sessionStorage.getItem(clave);
        const ahora = Date.now();
        if (!ultimo || ahora - Number(ultimo) > 10_000) {
          sessionStorage.setItem(clave, String(ahora));
          window.location.reload();
        }
      }
    };
    window.addEventListener("error", handleChunkError);
    window.addEventListener("unhandledrejection", handleChunkError);

    // Service Worker seguro en producción (solo estáticos inmutables + fallback offline); en dev se limpia para no interferir con HMR.
    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        navigator.serviceWorker
          .register("/sw.js", { scope: "/" })
          .then((reg) => {
            reg.addEventListener("updatefound", () => {
              const nuevo = reg.installing;
              if (!nuevo) return;
              nuevo.addEventListener("statechange", () => {
                if (nuevo.state === "installed" && navigator.serviceWorker.controller) {
                  toast.info("Hay una versión nueva de Analítica 360", {
                    action: {
                      label: "Actualizar",
                      onClick: () => {
                        nuevo.postMessage({ type: "SKIP_WAITING" });
                        window.location.reload();
                      },
                    },
                  });
                }
              });
            });
          })
          .catch(() => {});
      } else {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          for (const reg of registrations) void reg.unregister();
        });
      }
    }

    return () => {
      window.removeEventListener("error", handleChunkError);
      window.removeEventListener("unhandledrejection", handleChunkError);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange nonce={nonce}>
        <TooltipProvider>
          <ConfirmarProvider>
            <ObservadorSesion />
            {children}
            <Toaster />
          </ConfirmarProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
