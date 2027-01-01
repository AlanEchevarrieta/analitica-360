import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { apiArchivo, apiFetch, ApiError, enviarSobreSilencioso, tokenPorVencer } from "./api-client";
import { codificarSobre, decodificarSobre, type SolicitudGw } from "./gw-codec";

function crearJwtConExp(expSeg: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: "user_1", exp: expSeg })).toString("base64url");
  return `${header}.${payload}.firma`;
}

describe("api-client (BFF /gw)", () => {
  it("detecta JWT por vencer dentro del margen de 10s", () => {
    const ahora = 1_700_000_000_000;
    const vigente = crearJwtConExp(Math.floor(ahora / 1000) + 45);
    const porVencer = crearJwtConExp(Math.floor(ahora / 1000) + 5);
    assert.equal(tokenPorVencer(vigente, 10, ahora), false);
    assert.equal(tokenPorVencer(porVencer, 10, ahora), true);
  });

  it("envía JSON ofuscado a /gw sin Authorization header y decodifica respuesta", async () => {
    const tokenVigente = crearJwtConExp(Math.floor(Date.now() / 1000) + 60);
    const originalFetch = globalThis.fetch;
    let captura: { url: string; headers: Headers; body: string } | null = null;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      captura = {
        url: String(input),
        headers: new Headers(init?.headers),
        body: String(init?.body ?? ""),
      };
      return new Response(JSON.stringify({ _: codificarSobre({ ok: true, total: 3 }) }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    try {
      const res = await apiFetch<{ ok: boolean; total: number }>("/crm/embudo?etapa=nuevo", tokenVigente, {
        method: "POST",
        headers: { "Idempotency-Key": "idem-1", Authorization: "Bearer no-debe-salir" },
        body: JSON.stringify({ titulo: "Cliente nuevo" }),
      });

      assert.deepEqual(res, { ok: true, total: 3 });
      assert.ok(captura);
      assert.equal(captura.url, "/gw");
      assert.equal(captura.headers.get("authorization"), null);
      assert.equal(captura.headers.get("x-a360-gw"), "1");

      const enviado = JSON.parse(captura.body) as { _: string };
      const sobre = decodificarSobre<SolicitudGw>(enviado._);
      assert.equal(sobre.m, "POST");
      assert.equal(sobre.p, "/crm/embudo?etapa=nuevo");
      assert.deepEqual(sobre.h, { "idempotency-key": "idem-1" });
      assert.equal(sobre.d, JSON.stringify({ titulo: "Cliente nuevo" }));
      assert.equal(sobre.r, "json");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("refresca sesión ante 401 y reintenta 1 vez", async () => {
    const tokenVigente = crearJwtConExp(Math.floor(Date.now() / 1000) + 60);
    const originalFetch = globalThis.fetch;
    let llamadas = 0;
    let refreshes = 0;

    globalThis.fetch = (async () => {
      llamadas += 1;
      if (llamadas === 1) {
        return new Response(JSON.stringify({ _: codificarSobre({ message: "Sesión expirada" }) }), { status: 401 });
      }
      return new Response(JSON.stringify({ _: codificarSobre({ recuperado: true }) }), { status: 200 });
    }) as typeof fetch;

    try {
      const res = await apiFetch<{ recuperado: boolean }>("/ventas", tokenVigente, undefined, async () => {
        refreshes += 1;
        return crearJwtConExp(Math.floor(Date.now() / 1000) + 60);
      });
      assert.deepEqual(res, { recuperado: true });
      assert.equal(llamadas, 2);
      assert.equal(refreshes, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("propaga ApiError con mensaje decodificado", async () => {
    const tokenVigente = crearJwtConExp(Math.floor(Date.now() / 1000) + 60);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ _: codificarSobre({ message: "Sin stock suficiente" }) }), { status: 422 })) as typeof fetch;

    try {
      await assert.rejects(
        () => apiFetch("/ventas", tokenVigente),
        (err: unknown) => err instanceof ApiError && err.status === 422 && err.message === "Sin stock suficiente",
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("envía FormData con __gw y soporta apiArchivo y telemetría silenciosa", async () => {
    const tokenVigente = crearJwtConExp(Math.floor(Date.now() / 1000) + 60);
    const originalFetch = globalThis.fetch;
    let ultimoFd: FormData | null = null;
    let ultimoSobreBlob: SolicitudGw | null = null;
    let ultimoKeepalive = false;

    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body instanceof FormData) {
        ultimoFd = init.body;
        return new Response(JSON.stringify({ _: codificarSobre({ subido: true }) }), { status: 201 });
      }
      const enviado = JSON.parse(String(init?.body)) as { _: string };
      const sobre = decodificarSobre<SolicitudGw>(enviado._);
      if (sobre.r === "blob") {
        ultimoSobreBlob = sobre;
        return new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        });
      }
      ultimoKeepalive = Boolean(init?.keepalive);
      return new Response(null, { status: 204 });
    }) as typeof fetch;

    try {
      const fd = new FormData();
      fd.append("titulo", "Factura");
      const subido = await apiFetch<{ subido: boolean }>("/archivo", tokenVigente, { method: "POST", body: fd });
      assert.deepEqual(subido, { subido: true });
      assert.ok(ultimoFd);
      assert.equal((ultimoFd as FormData).get("titulo"), "Factura");
      assert.equal(decodificarSobre<SolicitudGw>(String((ultimoFd as FormData).get("__gw"))).p, "/archivo");

      const blob = await apiArchivo("/facturacion/comprobantes/1/pdf", tokenVigente);
      assert.equal(blob.size, 3);
      assert.equal(ultimoSobreBlob?.r, "blob");
      assert.equal(ultimoSobreBlob?.p, "/facturacion/comprobantes/1/pdf");

      await enviarSobreSilencioso("/uso/eventos", { eventos: [] }, true);
      assert.equal(ultimoKeepalive, true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
