export type MetodoGw = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface SolicitudGw {
  /** Método HTTP real hacia apps/api. */
  m: MetodoGw;
  /** Ruta relativa en apps/api (siempre comienza con '/'). */
  p: string;
  /** Headers permitidos (por ej. Idempotency-Key). */
  h?: Record<string, string>;
  /** Body JSON serializado cuando no se envía FormData. */
  d?: string;
  /** Tipo de respuesta esperado. */
  r?: "json" | "blob";
}

const METODOS_PERMITIDOS = new Set<MetodoGw>(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const HEADERS_PERMITIDOS = new Set(["idempotency-key", "accept"]);

const CLAVE_BASE = "a360-bff-gw::v1::9c4e2f18a7b305d6";
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function obtenerClaveBytes(): Uint8Array {
  const extra = process.env.NEXT_PUBLIC_GW_KEY || "";
  return encoder.encode(extra ? `${CLAVE_BASE}:${extra}` : CLAVE_BASE);
}

function bytesABase64Url(bytes: Uint8Array): string {
  let binario = "";
  const bloque = 0x8000;
  for (let i = 0; i < bytes.length; i += bloque) {
    binario += String.fromCharCode(...bytes.subarray(i, i + bloque));
  }
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlABytes(texto: string): Uint8Array {
  const base64 = texto.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (base64.length % 4)) % 4;
  const binario = atob(base64 + "=".repeat(padding));
  const salida = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) {
    salida[i] = binario.charCodeAt(i);
  }
  return salida;
}

/**
 * Envuelve y ofusca un payload JSON con un nonce aleatorio por request para que
 * ni la ruta interna ni los parámetros viajen legibles en DevTools.
 * No reemplaza TLS ni la autenticación server-side; es ofuscación de transporte en el BFF.
 */
export function codificarSobre(dato: unknown): string {
  const clave = obtenerClaveBytes();
  const nonce = new Uint8Array(8);
  globalThis.crypto.getRandomValues(nonce);

  const plano = encoder.encode(JSON.stringify(dato));
  const salida = new Uint8Array(8 + plano.length);
  salida.set(nonce, 0);

  for (let i = 0; i < plano.length; i += 1) {
    salida[8 + i] = plano[i] ^ clave[i % clave.length] ^ nonce[i & 7] ^ ((i * 31) & 0xff);
  }
  return bytesABase64Url(salida);
}

/** Decodifica un sobre generado con `codificarSobre`. */
export function decodificarSobre<T>(sobre: string): T {
  if (typeof sobre !== "string" || sobre.length < 12) {
    throw new Error("Sobre inválido");
  }
  const clave = obtenerClaveBytes();
  const bytes = base64UrlABytes(sobre);
  if (bytes.length < 9) {
    throw new Error("Sobre incompleto");
  }
  const nonce = bytes.subarray(0, 8);
  const cifrado = bytes.subarray(8);
  const plano = new Uint8Array(cifrado.length);

  for (let i = 0; i < cifrado.length; i += 1) {
    plano[i] = cifrado[i] ^ clave[i % clave.length] ^ nonce[i & 7] ^ ((i * 31) & 0xff);
  }
  return JSON.parse(decoder.decode(plano)) as T;
}

/** Normaliza y filtra solo headers seguros permitidos hacia apps/api. */
export function filtrarHeadersGw(headers?: HeadersInit): Record<string, string> | undefined {
  if (!headers) return undefined;
  const resultado: Record<string, string> = {};
  const agregar = (clave: string, valor: string) => {
    const k = clave.trim().toLowerCase();
    if (!HEADERS_PERMITIDOS.has(k)) return;
    if (/[\r\n\0]/.test(valor)) return;
    resultado[k] = valor;
  };

  if (headers instanceof Headers) {
    headers.forEach((valor, clave) => agregar(clave, valor));
  } else if (Array.isArray(headers)) {
    for (const [clave, valor] of headers) agregar(clave, valor);
  } else {
    for (const [clave, valor] of Object.entries(headers)) {
      if (typeof valor === "string") agregar(clave, valor);
    }
  }
  return Object.keys(resultado).length > 0 ? resultado : undefined;
}

/** Valida estrictamente método y ruta relativa para impedir SSRF o saltos a rutas internas. */
export function validarDestinoGw(metodo: unknown, ruta: unknown): { metodo: MetodoGw; ruta: string } {
  const metodoNormalizado = typeof metodo === "string" ? (metodo.toUpperCase() as MetodoGw) : null;
  if (!metodoNormalizado || !METODOS_PERMITIDOS.has(metodoNormalizado)) {
    throw new Error("Método HTTP no permitido");
  }
  if (typeof ruta !== "string" || ruta.length === 0 || ruta.length > 2048) {
    throw new Error("Ruta inválida");
  }
  if (!ruta.startsWith("/") || ruta.startsWith("//") || ruta.startsWith("/\\")) {
    throw new Error("La ruta debe ser relativa a la API");
  }
  if (/[\r\n\0\\]/.test(ruta) || ruta.includes("..") || ruta.includes("://") || ruta.includes("@")) {
    throw new Error("Ruta con caracteres no permitidos");
  }
  const soloPath = ruta.split(/[?#]/)[0].toLowerCase();
  if (soloPath === "/internal" || soloPath.startsWith("/internal/")) {
    throw new Error("Ruta interna bloqueada");
  }
  return { metodo: metodoNormalizado, ruta };
}
