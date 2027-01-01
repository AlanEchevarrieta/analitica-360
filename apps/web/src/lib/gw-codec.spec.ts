import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { codificarSobre, decodificarSobre, filtrarHeadersGw, validarDestinoGw } from "./gw-codec";

describe("gw-codec", () => {
  it("codifica y decodifica sobres con Unicode y produce salidas distintas por nonce", () => {
    const payload = { m: "POST", p: "/clientes?q=José", d: JSON.stringify({ nombre: "Señor Café ☕" }) };
    const uno = codificarSobre(payload);
    const dos = codificarSobre(payload);

    assert.notEqual(uno, dos);
    assert.deepEqual(decodificarSobre(uno), payload);
    assert.deepEqual(decodificarSobre(dos), payload);
  });

  it("maneja payloads grandes sin desbordar la pila", () => {
    const grande = { items: Array.from({ length: 2000 }, (_, i) => ({ id: i, nombre: `Producto ${i}` })) };
    const codificado = codificarSobre(grande);
    assert.deepEqual(decodificarSobre(codificado), grande);
  });

  it("filtra únicamente headers permitidos", () => {
    const filtrados = filtrarHeadersGw({
      Authorization: "Bearer secreto",
      "Idempotency-Key": "abc-123",
      "X-Evil": "1",
      Accept: "application/pdf",
    });
    assert.deepEqual(filtrados, {
      "idempotency-key": "abc-123",
      accept: "application/pdf",
    });
  });

  it("acepta rutas válidas y bloquea SSRF o rutas internas", () => {
    assert.deepEqual(validarDestinoGw("get", "/crm/embudo?estado=activo"), {
      metodo: "GET",
      ruta: "/crm/embudo?estado=activo",
    });
    assert.throws(() => validarDestinoGw("TRACE", "/ventas"));
    assert.throws(() => validarDestinoGw("GET", "https://evil.com/steal"));
    assert.throws(() => validarDestinoGw("GET", "//evil.com/steal"));
    assert.throws(() => validarDestinoGw("GET", "/ventas/../internal/clerk-webhook"));
    assert.throws(() => validarDestinoGw("POST", "/internal/clerk-webhook"));
    assert.throws(() => validarDestinoGw("GET", "/ventas@evil.com"));
  });
});
