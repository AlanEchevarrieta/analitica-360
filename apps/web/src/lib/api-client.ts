import {
  codificarSobre,
  decodificarSobre,
  filtrarHeadersGw,
  type MetodoGw,
  type SolicitudGw,
} from "./gw-codec";

const RUTA_GATEWAY = "/gw";

export const EVENTO_SESION_EXPIRADA = "a360:sesion-expirada";

/** Margen en segundos antes del vencimiento del JWT (60s en Clerk) para renovarlo de forma preventiva. */
const MARGEN_EXPIRACION_SEG = 10;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type RefrescadorToken = () => Promise<string | null>;

let refrescadorGlobal: RefrescadorToken | null = null;
let promesaRefreshEnCurso: Promise<string | null> | null = null;

/** Registra la función de Clerk (`getToken({ skipCache: true })`) para renovar la cookie de sesión ante un 401 o por expiración preventiva. */
export function registrarRefrescadorSesion(fn: RefrescadorToken | null) {
  refrescadorGlobal = fn;
}

/**
 * Decodifica el payload de un JWT (sin verificar firma, eso lo hace el backend)
 * y devuelve `true` si el token ya venció o le quedan menos de `margenSeg` segundos.
 */
export function tokenPorVencer(token: string | null | undefined, margenSeg = MARGEN_EXPIRACION_SEG, ahoraMs = Date.now()): boolean {
  if (!token) return true;
  const partes = token.split(".");
  if (partes.length !== 3) return false;
  try {
    const base64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = typeof atob === "function" ? atob(padded) : Buffer.from(padded, "base64").toString("utf-8");
    const payload = JSON.parse(json) as { exp?: number };
    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= ahoraMs + margenSeg * 1000;
  } catch {
    return false;
  }
}

/** Pide un token nuevo a Clerk (refrescando la cookie __session) evitando múltiples llamadas simultáneas. */
export async function obtenerTokenFresco(refrescador?: RefrescadorToken): Promise<string | null> {
  const fn = refrescador ?? refrescadorGlobal;
  if (!fn) return null;
  if (!promesaRefreshEnCurso) {
    promesaRefreshEnCurso = fn()
      .catch(() => null)
      .finally(() => {
        promesaRefreshEnCurso = null;
      });
  }
  return promesaRefreshEnCurso;
}

export function esRutaPublica(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname.startsWith("/sign-in") ||
    pathname.startsWith("/sign-up") ||
    pathname.startsWith("/terminos") ||
    pathname.startsWith("/privacidad") ||
    pathname.startsWith("/seguridad") ||
    pathname.startsWith("/ticket") ||
    pathname.startsWith("/guias") ||
    pathname.startsWith("/bienvenida") ||
    pathname.startsWith("/elegir-empresa") ||
    pathname.startsWith("/aprobar")
  );
}

/** Avisa a la UI que la sesión realmente expiró luego de fallar el refresh (solo si hay conexión a internet). */
export function notificarSesionExpirada() {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (esRutaPublica(window.location.pathname)) return;
  window.dispatchEvent(new CustomEvent(EVENTO_SESION_EXPIRADA));
}

/** Garantiza que la cookie de sesión de Clerk en el navegador esté vigente antes de invocar al BFF. */
async function asegurarSesionVigente(token: string | null, refrescador?: RefrescadorToken): Promise<void> {
  if (!token || tokenPorVencer(token)) {
    await obtenerTokenFresco(refrescador);
  }
}

async function enviarAlGateway(
  path: string,
  init: RequestInit | undefined,
  tipoRespuesta: "json" | "blob",
): Promise<Response> {
  const metodo = ((init?.method ?? "GET").toUpperCase()) as MetodoGw;
  const headersFiltrados = filtrarHeadersGw(init?.headers);

  if (init?.body instanceof FormData) {
    const fd = new FormData();
    for (const [clave, valor] of init.body.entries()) {
      fd.append(clave, valor);
    }
    const meta: SolicitudGw = { m: metodo, p: path, h: headersFiltrados, r: tipoRespuesta };
    fd.set("__gw", codificarSobre(meta));
    return fetch(RUTA_GATEWAY, {
      method: "POST",
      credentials: "same-origin",
      headers: { "x-a360-gw": "1" },
      body: fd,
      signal: init.signal,
      keepalive: init.keepalive,
    });
  }

  const cuerpoTexto = typeof init?.body === "string" ? init.body : undefined;
  const sobre: SolicitudGw = {
    m: metodo,
    p: path,
    h: headersFiltrados,
    ...(cuerpoTexto !== undefined ? { d: cuerpoTexto } : {}),
    r: tipoRespuesta,
  };

  return fetch(RUTA_GATEWAY, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "x-a360-gw": "1",
    },
    body: JSON.stringify({ _: codificarSobre(sobre) }),
    signal: init?.signal,
    keepalive: init?.keepalive,
  });
}

async function decodificarRespuestaJson<T>(res: Response): Promise<T | null> {
  const crudo = (await res.json().catch(() => null)) as { _?: unknown } | null;
  if (!crudo) return null;
  if (typeof crudo._ === "string") {
    return decodificarSobre<T>(crudo._);
  }
  return crudo as unknown as T;
}

async function ejecutarConReintentoAuth(
  path: string,
  token: string | null,
  init: RequestInit | undefined,
  tipoRespuesta: "json" | "blob",
  refrescador?: RefrescadorToken,
): Promise<Response> {
  await asegurarSesionVigente(token, refrescador);

  let res = await enviarAlGateway(path, init, tipoRespuesta);

  // Si dio 401 (cookie __session expirada al volver a la pestaña), forzamos refresh y reintentamos 1 vez.
  if (res.status === 401) {
    const tokenRenovado = await obtenerTokenFresco(refrescador);
    if (tokenRenovado) {
      res = await enviarAlGateway(path, init, tipoRespuesta);
    } else {
      notificarSesionExpirada();
    }
  }

  return res;
}

/** Fetch autenticado contra apps/api a través del BFF /gw (sin exponer Bearer ni rutas en el navegador). */
export async function apiFetch<T>(
  path: string,
  token: string | null,
  init?: RequestInit,
  refrescador?: RefrescadorToken,
): Promise<T> {
  const res = await ejecutarConReintentoAuth(path, token, init, "json", refrescador);

  if (!res.ok) {
    if (res.status === 401) {
      notificarSesionExpirada();
    }
    const body = await decodificarRespuestaJson<{ message?: string }>(res);
    throw new ApiError(res.status, body?.message ?? `Error ${res.status} al llamar ${path}`);
  }
  if (res.status === 204) return undefined as T;
  return (await decodificarRespuestaJson<T>(res)) as T;
}

/** Envío silencioso (telemetría) a través del BFF /gw sin disparar redirección por sesión expirada. */
export async function enviarSobreSilencioso(path: string, payload: unknown, keepalive = false): Promise<void> {
  await enviarAlGateway(
    path,
    {
      method: "POST",
      keepalive,
      body: JSON.stringify(payload),
    },
    "json",
  );
}

/** Igual que apiFetch, pero para descargar un archivo (PDF) a través del BFF /gw. */
export async function apiArchivo(
  path: string,
  token: string | null,
  refrescador?: RefrescadorToken,
): Promise<Blob> {
  const res = await ejecutarConReintentoAuth(path, token, undefined, "blob", refrescador);

  if (!res.ok) {
    if (res.status === 401) {
      notificarSesionExpirada();
    }
    const body = await decodificarRespuestaJson<{ message?: string }>(res);
    throw new ApiError(res.status, body?.message ?? `Error ${res.status} al descargar`);
  }
  return res.blob();
}
