---
tags: [analitica360, para-implementar, offline, arquitectura]
estado: planificado
creado: 2027-01-01
---
# Plan: Modo Offline Completo para Analítica 360

Plan técnico por fases para que la aplicación funcione de forma confiable sin conexión (ferias, stands, depósitos sin señal o cortes de internet) sin romper la autenticación con Clerk ni los despliegues.

> **Base existente:** en `feat/ux-ui-mejoras` ya existe la primera piedra en `apps/web/src/features/ventas/lib/pos-offline.ts` (catálogo y cola de ventas en IndexedDB) y `ObservadorSesion` en `apps/web/src/components/providers.tsx` (que evita redirigir al login cuando `navigator.onLine === false`).

---

## 1. Por qué se desactivó el Service Worker anterior y qué restricciones tenemos

1. **Páginas dinámicas y autenticación (`Clerk` + `proxy.ts`):**
   - `apps/web/src/app/(dashboard)/layout.tsx` lee sesión en servidor (`await auth()`) y `apps/web/src/proxy.ts` protege rutas con `clerkMiddleware` y CSP estricta con `nonce`.
   - Si un Service Worker cachea HTML/RSC de rutas protegidas a ciegas, sirve respuestas viejas sin `nonce` válido o choca contra redirects de Clerk tras un deploy (`ChunkLoadError`), que es la razón por la que `apps/web/public/sw.js` fue desactivado en el commit `9d91f00`.
2. **Aislamiento multi-empresa (`orgId`):**
   - Un mismo usuario (o contador) puede cambiar entre múltiples organizaciones desde `EmpresaSwitcher`. Toda caché local en navegador **debe particionarse por `orgId`** y limpiarse al cerrar sesión.
3. **Operaciones que por naturaleza requieren conexión real:**
   - Emisión de comprobantes ARCA (CAE), links de pago / OAuth Mercado Pago, cotización/etiquetas de Andreani / Correo Argentino / Zipnova, Copilot IA y administración de permisos/equipo.

---

## 2. Arquitectura propuesta en 4 capas

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ UI (React Query + hooks por feature)                                    │
│  - Indicador global de red + pendientes en header                       │
│  - Comprobante local provisional cuando una operación queda en cola     │
└───────────────────────────┬──────────────────────────┬──────────────────┘
                            │ Lecturas                 │ Escrituras
                            ▼                          ▼
┌────────────────────────────────────┐   ┌────────────────────────────────┐
│ Capa de Lectura Persistida         │   │ Outbox Transaccional (IDB)     │
│ - React Query Persist -> IndexedDB │   │ - cola_operaciones por orgId   │
│ - Particionado por orgId           │   │ - Idempotency-Key (UUID v4)    │
│ - Catálogo, clientes, listas, caja │   │ - Resolución de IDs temporales │
└────────────────────────────────────┘   └───────────────┬────────────────┘
                            ▲                            │ Al volver online
                            │ Invalidación               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Capa de Sincronización + API NestJS                                     │
│ - Header Idempotency-Key en POST críticos (ventas, pagos, clientes)     │
│ - Reintento exponencial en errores de red/5xx; pausa en 4xx editables   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Fases de implementación

### Fase 1 — Blindar el POS Offline actual *(prioridad inmediata)*
1. **Idempotencia en backend (`apps/api`):**
   - Agregar tabla o columna única `(empresaId, clientRequestId)` (o tabla `idempotency_keys` con TTL de 7 días) para `POST /ventas`, `POST /ventas/:id/pagos` y `POST /clientes`.
   - Si el cliente reintenta una venta cuyo primer request sí llegó al servidor pero se cortó la respuesta, la API devuelve la venta ya creada sin duplicar stock ni caja.
2. **Completar caché POS en IndexedDB (`pos-offline.ts`):**
   - Además de `ProductoFila[]`, persistir por `orgId`:
     - clientes (`id`, `nombre`, `telefono`, `listaPrecioId`),
     - listas de precios,
     - ubicaciones y medios de pago habilitados (`configuracion-venta`),
     - variantes activas de productos con `usaVariantes: true`.
3. **Ticket provisional offline:**
   - Permitir imprimir/visualizar el comprobante local (80 mm o resumen en pantalla) inmediatamente después de encolar la venta offline, indicando `"Comprobante provisorio · pendiente de sincronización"`.

### Fase 2 — Lectura offline en toda la app (React Query Persist + IndexedDB)
1. **Persistencia del `QueryClient` (`apps/web/src/components/providers.tsx`):**
   - Integrar `@tanstack/react-query-persist-client` con un persister liviano sobre IndexedDB (`analitica360_query_cache:<orgId>:<userId>`).
   - Persistir solo queries de lectura segura con `meta: { persistirOffline: true }`: catálogo, stock, clientes, últimas ventas, pedidos, agenda del día, caja abierta y configuración.
   - Excluir explícitamente endpoints sensibles o efímeros (tokens, credenciales, Copilot IA, admin consola).
2. **Limpieza segura:**
   - Al detectar `!isSignedIn` (logout real con conexión) o cambio de `orgId`, mantener particiones aisladas y purgar caches expirados (`> 7 días`).

### Fase 3 — Motor general de Outbox y resolución de conflictos
1. **Outbox unificado en IndexedDB (`cola_operaciones`):**
   - Reemplazar/generalizar `cola_ventas` para encolar operaciones ordenadas por `orgId` y `creadaEn`:
     - `venta.crear` (`POST /ventas`)
     - `venta.cobrar_saldo` (`POST /ventas/:id/pagos`)
     - `cliente.crear` (`POST /clientes`, asignando `tempId` local)
     - `pedido.cambiar_estado` (`PATCH /pedidos/:id/estado`)
     - `turno.marcar_atendido` (`PATCH /agenda/turnos/:id`)
     - `caja.movimiento` / `gasto.crear`
2. **Dependencias entre operaciones:**
   - Si una venta offline referencia un cliente creado offline (`tempClienteId`), el sincronizador procesa `cliente.crear` primero, mapea `tempClienteId -> clienteIdReal` y recién despacha `venta.crear`.
3. **Política de conflictos y errores:**
   - **Stock:** se mantiene la regla actual del negocio (permitir vender aunque falte stock y alertar después), por lo que las ventas offline nunca fallan por stock insuficiente.
   - **Red / 5xx:** reintento automático con backoff exponencial (`2s`, `5s`, `15s`, `60s`) y trigger en eventos `online` y `visibilitychange`.
   - **4xx de validación:** la operación queda marcada como `"Requiere revisión"` en un panel del header sin bloquear el resto de la cola.
4. **Indicador global en el header (`apps/web/src/app/(dashboard)/layout.tsx`):**
   - Badge persistente cuando `!enLinea` o cuando hay operaciones en cola (`"Sin conexión · 3 pendientes"` / `"Sincronizando…"`), con acceso al detalle para reintentar o descartar.

### Fase 4 — App Shell navegable sin conexión (PWA segura)
1. **Pre-carga segura de assets estáticos (Serwist / Workbox):**
   - Cachear únicamente:
     - `/_next/static/*` (`CacheFirst`, archivos con hash inmutable),
     - íconos, fuentes y `/manifest.json`.
   - **Nunca** cachear `/api/*`, `/sign-in*`, `/sign-up*`, `/admin*` ni `/api/webhooks/*` en el Service Worker.
2. **Navegación offline entre pantallas ya abiertas o precargadas:**
   - Evitar depender de round-trips RSC bloqueantes en las pantallas operativas clave (`/ventas/nueva`, `/ventas`, `/productos`, `/clientes`, `/pedidos`, `/agenda`, `/caja`) convirtiendo su shell en carga client-side sobre el layout cacheado o sirviendo un App Shell `/offline-shell` cuando falla la red en navegación dentro del dashboard.
   - Ante un nuevo deploy (`sw` esperando activación), mostrar toast no intrusivo *"Hay una versión nueva · Actualizar"* en vez de forzar `skipWaiting` silencioso mientras hay formularios abiertos.
3. **Validación de límites en el dispositivo:**
   - Controlar cuota disponible con `navigator.storage.estimate()` y limitar miniaturas/catálogo cacheado (ej. hasta 5.000 productos por empresa sin blobs pesados).

---

## 4. Terminado cuando…
- [x] Fase 1: `POST /ventas` soporta `Idempotency-Key`, y clientes/listas/ubicaciones/variantes están en IndexedDB para vender offline incluso tras recargar `/ventas/nueva` (con comprobante provisorio 80 mm).
- [x] Fase 2: al cortar internet, se pueden consultar `/productos`, `/clientes`, `/ventas`, `/pedidos`, `/agenda` y `/caja` con los datos cacheados del `orgId` activo (persistencia React Query en IndexedDB).
- [x] Fase 3: el Outbox sincroniza ventas, clientes nuevos, cobros de saldo, estados de pedido/turno y movimientos de caja sin duplicados y con indicador global en header.
- [x] Fase 4: el Service Worker solo cachea estáticos inmutables + App Shell seguro sin interferir con Clerk, CSP (`nonce`) ni nuevos deploys.
