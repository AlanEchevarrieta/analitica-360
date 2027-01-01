import { dehydrate, hydrate, type DehydratedState, type QueryClient } from "@tanstack/react-query";

const DB_NAME = "analitica360_query_cache";
const DB_VERSION = 1;
const STORE_SNAPSHOTS = "snapshots";
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;

/** Solo persistimos lecturas seguras y operativas; nunca datos de consola admin, IA ni tokens. */
const PREFIJOS_PERMITIDOS = new Set([
  "productos",
  "clientes",
  "ventas",
  "venta",
  "pedidos",
  "pedido",
  "agenda",
  "caja",
  "configuracion",
  "suscripcion",
  "mi-acceso",
  "dashboard",
  "ubicaciones",
  "listas-precios",
  "ventas-configuracion",
  "variantes",
  "devoluciones",
  "objetivos",
  "equilibrio",
]);

interface SnapshotGuardado {
  orgId: string;
  guardadoEn: number;
  estado: DehydratedState;
}

function abrirDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: "orgId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function queryPermitida(queryKey: readonly unknown[], orgId: string): boolean {
  const root = queryKey[0];
  if (typeof root !== "string" || !PREFIJOS_PERMITIDOS.has(root)) return false;
  return queryKey.includes(orgId);
}

export async function hidratarCacheOffline(queryClient: QueryClient, orgId: string): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  const snap = await new Promise<SnapshotGuardado | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, "readonly");
      const req = tx.objectStore(STORE_SNAPSHOTS).get(orgId);
      req.onsuccess = () => resolve((req.result as SnapshotGuardado | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  if (!snap) return;
  if (Date.now() - snap.guardadoEn > MAX_AGE_MS) {
    await limpiarCacheOffline(orgId);
    return;
  }
  try {
    hydrate(queryClient, snap.estado);
  } catch {
    /* snapshot incompatible tras cambio de versión: se sobrescribe al guardar */
  }
}

export async function guardarCacheOffline(queryClient: QueryClient, orgId: string): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  const estado = dehydrate(queryClient, {
    shouldDehydrateMutation: () => false,
    shouldDehydrateQuery: (q) => q.state.status === "success" && queryPermitida(q.queryKey, orgId),
  });
  if (estado.queries.length === 0) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, "readwrite");
      tx.objectStore(STORE_SNAPSHOTS).put({
        orgId,
        guardadoEn: Date.now(),
        estado,
      } satisfies SnapshotGuardado);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function limpiarCacheOffline(orgId?: string): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, "readwrite");
      const store = tx.objectStore(STORE_SNAPSHOTS);
      if (orgId) store.delete(orgId);
      else store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
