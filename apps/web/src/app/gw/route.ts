import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  codificarSobre,
  decodificarSobre,
  filtrarHeadersGw,
  validarDestinoGw,
  type SolicitudGw,
} from "@/lib/gw-codec";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respuestaSobre(dato: unknown, status = 200): NextResponse {
  return NextResponse.json({ _: codificarSobre(dato) }, { status, headers: { "Cache-Control": "no-store" } });
}

function resolverBaseApi(): string {
  const raw = process.env.API_URL_INTERNA || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3001";
  return raw.replace(/\/+$/, "");
}

function origenPermitido(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const hostEsperado = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!hostEsperado) return false;
  try {
    return new URL(origin).host === hostEsperado;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!origenPermitido(request)) {
    return respuestaSobre({ message: "Origen no permitido" }, 403);
  }
  if (request.headers.get("x-a360-gw") !== "1") {
    return respuestaSobre({ message: "Cabecera de gateway requerida" }, 400);
  }

  const sesion = await auth({ treatPendingAsSignedOut: false });
  if (!sesion.userId) {
    return respuestaSobre({ message: "Sesión expirada" }, 401);
  }
  const token = await sesion.getToken();
  if (!token) {
    return respuestaSobre({ message: "No se pudo validar la sesión" }, 401);
  }

  const contentType = request.headers.get("content-type") ?? "";
  let solicitud: SolicitudGw;
  let bodyUpstream: BodyInit | undefined;
  let esJson = false;

  try {
    if (contentType.includes("multipart/form-data")) {
      const formRecibido = await request.formData();
      const sobre = formRecibido.get("__gw");
      if (typeof sobre !== "string") {
        return respuestaSobre({ message: "Sobre de gateway ausente" }, 400);
      }
      solicitud = decodificarSobre<SolicitudGw>(sobre);
      const formReenvio = new FormData();
      for (const [clave, valor] of formRecibido.entries()) {
        if (clave !== "__gw") formReenvio.append(clave, valor);
      }
      bodyUpstream = formReenvio;
    } else {
      const json = (await request.json()) as { _?: unknown };
      if (typeof json?._ !== "string") {
        return respuestaSobre({ message: "Sobre de gateway inválido" }, 400);
      }
      solicitud = decodificarSobre<SolicitudGw>(json._);
      if (typeof solicitud.d === "string") {
        bodyUpstream = solicitud.d;
        esJson = true;
      }
    }
  } catch {
    return respuestaSobre({ message: "Solicitud malformada" }, 400);
  }

  let metodo: SolicitudGw["m"];
  let ruta: string;
  try {
    ({ metodo, ruta } = validarDestinoGw(solicitud.m, solicitud.p));
  } catch (err) {
    return respuestaSobre({ message: err instanceof Error ? err.message : "Destino inválido" }, 400);
  }

  const baseApi = resolverBaseApi();
  let targetUrl: URL;
  try {
    targetUrl = new URL(`${baseApi}${ruta}`);
    if (targetUrl.origin !== new URL(baseApi).origin) {
      return respuestaSobre({ message: "Destino fuera del origen de la API" }, 400);
    }
  } catch {
    return respuestaSobre({ message: "URL de API inválida" }, 500);
  }

  const headersUpstream = new Headers();
  headersUpstream.set("Authorization", `Bearer ${token}`);
  if (esJson) headersUpstream.set("Content-Type", "application/json");

  const headersFiltrados = filtrarHeadersGw(solicitud.h);
  if (headersFiltrados) {
    for (const [clave, valor] of Object.entries(headersFiltrados)) {
      headersUpstream.set(clave, valor);
    }
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip") || request.headers.get("cf-connecting-ip");
  if (forwardedFor) headersUpstream.set("x-forwarded-for", forwardedFor);
  if (realIp) headersUpstream.set("x-real-ip", realIp);

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl.toString(), {
      method: metodo,
      headers: headersUpstream,
      body: metodo === "GET" ? undefined : bodyUpstream,
      cache: "no-store",
    });
  } catch {
    return respuestaSobre({ message: "No se pudo conectar con la API" }, 502);
  }

  if (upstream.status === 204) {
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  if (solicitud.r === "blob" && upstream.ok) {
    const buffer = await upstream.arrayBuffer();
    const headersRespuesta = new Headers();
    headersRespuesta.set("Content-Type", upstream.headers.get("content-type") || "application/octet-stream");
    headersRespuesta.set("Cache-Control", "no-store");
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) headersRespuesta.set("Content-Disposition", disposition);
    return new NextResponse(buffer, { status: upstream.status, headers: headersRespuesta });
  }

  const texto = await upstream.text();
  if (!texto) {
    return respuestaSobre(upstream.ok ? null : { message: `Error ${upstream.status}` }, upstream.status);
  }

  try {
    const parsed = JSON.parse(texto) as unknown;
    return respuestaSobre(parsed, upstream.status);
  } catch {
    return respuestaSobre({ message: texto }, upstream.status);
  }
}
