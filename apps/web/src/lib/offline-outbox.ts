export type TipoOperacionOffline =
  | "venta.cobrar_saldo"
  | "cliente.crear"
  | "pedido.estado"
  | "turno.estado"
  | "caja.movimiento";

export interface OperacionOffline {
  id: string;
  orgId: string;
  tipo: TipoOperacionOffline;
  etiqueta: string;
  ruta: string;
  method: "POST" | "PATCH";
  body?: Record<string, unknown>;
  creadaEn: string;
  intentos: number;
  ultimoError?: string;
}

const DB_NAME = "analitica360_outbox";
const DB_VERSION = 1;
const STORE_COLA = "cola_operaciones";

const oyentes = new Set<() => void>();

export function suscribirOutboxOffline(fn: () => void): () => void {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
}

function notificar() {
  for (const fn of oyentes) fn();
}

function abrirDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_COLA)) {
          const store = db.createObjectStore(STORE_COLA, { keyPath: "id" });
          store.createIndex("orgId", "orgId", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function encolarOperacionOffline(
  op: Omit<OperacionOffline, "id" | "creadaEn" | "intentos">,
): Promise<OperacionOffline | null> {
  const db = await abrirDb();
  if (!db) return null;
  const registro: OperacionOffline = {
    ...op,
    id: crypto.randomUUID(),
    creadaEn: new Date().toISOString(),
    intentos: 0,
  };
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_COLA, "readwrite");
      tx.objectStore(STORE_COLA).put(registro);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  notificar();
  return registro;
}

export async function listarOutboxOffline(orgId: string): Promise<OperacionOffline[]> {
  const db = await abrirDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_COLA, "readonly");
      const idx = tx.objectStore(STORE_COLA).index("orgId");
      const req = idx.getAll(orgId);
      req.onsuccess = () => {
        const lista = ((req.result as OperacionOffline[] | undefined) ?? []).sort((a, b) =>
          a.creadaEn.localeCompare(b.creadaEn),
        );
        resolve(lista);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function eliminarOperacionOutbox(id: string): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_COLA, "readwrite");
      tx.objectStore(STORE_COLA).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  notificar();
}

export async function marcarErrorOutbox(id: string, ultimoError: string): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_COLA, "readwrite");
      const store = tx.objectStore(STORE_COLA);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const actual = getReq.result as OperacionOffline | undefined;
        if (actual) store.put({ ...actual, intentos: actual.intentos + 1, ultimoError });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  notificar();
}

export async function ejecutarConOutbox<T>({
  orgId,
  tipo,
  etiqueta,
  ruta,
  method,
  body,
  enviar,
  onEncolado,
}: {
  orgId: string | null | undefined;
  tipo: TipoOperacionOffline;
  etiqueta: string;
  ruta: string;
  method: "POST" | "PATCH";
  body?: Record<string, unknown>;
  enviar: (idempotencyKey: string) => Promise<T>;
  onEncolado?: () => void;
}): Promise<T | { offline: true }> {
  const encolar = async (): Promise<{ offline: true } | null> => {
    if (!orgId) return null;
    const guardada = await encolarOperacionOffline({ orgId, tipo, etiqueta, ruta, method, body });
    if (!guardada) return null;
    onEncolado?.();
    return { offline: true };
  };

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const res = await encolar();
    if (res) return res;
  }

  try {
    return await enviar(crypto.randomUUID());
  } catch (err) {
    // Error HTTP de validación/permiso (4xx/5xx explícito del API) no se encola si hay red.
    const esFallaRed =
      !(err instanceof Error && "status" in err && typeof (err as { status: unknown }).status === "number") ||
      (typeof navigator !== "undefined" && !navigator.onLine);
    if (esFallaRed) {
      const res = await encolar();
      if (res) return res;
    }
    throw err;
  }
}
