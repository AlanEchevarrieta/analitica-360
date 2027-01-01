import type { ProductoFila } from "@/features/productos/types";
import type { ConfirmarVentaInput } from "../hooks/use-nueva-venta";

const DB_NAME = "analitica360_pos_offline";
const DB_VERSION = 1;
const STORE_CATALOGOS = "catalogos";
const STORE_COLA = "cola_ventas";

export interface CatalogoOffline {
  orgId: string;
  actualizadoEn: string;
  productos: ProductoFila[];
}

export interface VentaEnCola {
  id: string;
  orgId: string;
  creadaEn: string;
  clienteLabel: string;
  unidades: number;
  total: number;
  payload: ConfirmarVentaInput;
  nuevoCliente?: { nombre: string; telefono: string | null } | null;
  intentos: number;
  ultimoError?: string;
}

const oyentesCola = new Set<() => void>();

export function suscribirColaOffline(fn: () => void): () => void {
  oyentesCola.add(fn);
  return () => {
    oyentesCola.delete(fn);
  };
}

function notificarCola() {
  for (const fn of oyentesCola) fn();
}

function abrirDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CATALOGOS)) {
          db.createObjectStore(STORE_CATALOGOS, { keyPath: "orgId" });
        }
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

export async function guardarCatalogoOffline(orgId: string, productos: ProductoFila[]): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOGOS, "readwrite");
      tx.objectStore(STORE_CATALOGOS).put({
        orgId,
        actualizadoEn: new Date().toISOString(),
        productos,
      } satisfies CatalogoOffline);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function leerCatalogoOffline(orgId: string): Promise<CatalogoOffline | null> {
  const db = await abrirDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOGOS, "readonly");
      const req = tx.objectStore(STORE_CATALOGOS).get(orgId);
      req.onsuccess = () => resolve((req.result as CatalogoOffline | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function encolarVentaOffline(item: Omit<VentaEnCola, "id" | "creadaEn" | "intentos">): Promise<VentaEnCola | null> {
  const db = await abrirDb();
  if (!db) return null;
  const registro: VentaEnCola = {
    ...item,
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
  notificarCola();
  return registro;
}

export async function listarColaOffline(orgId: string): Promise<VentaEnCola[]> {
  const db = await abrirDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_COLA, "readonly");
      const idx = tx.objectStore(STORE_COLA).index("orgId");
      const req = idx.getAll(orgId);
      req.onsuccess = () => {
        const lista = ((req.result as VentaEnCola[] | undefined) ?? []).sort((a, b) =>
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

export async function eliminarVentaEnCola(id: string): Promise<void> {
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
  notificarCola();
}

export async function actualizarErrorCola(id: string, ultimoError: string): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_COLA, "readwrite");
      const store = tx.objectStore(STORE_COLA);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const actual = getReq.result as VentaEnCola | undefined;
        if (actual) {
          store.put({ ...actual, intentos: actual.intentos + 1, ultimoError });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  notificarCola();
}
