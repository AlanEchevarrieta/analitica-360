"use client";

import { useState } from "react";
import { CheckCircle2, Copy, PackageCheck, Settings2, ShieldCheck, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputPlata } from "@/components/shared/input-plata";
import { CargandoFilas, ErrorDatos } from "@/components/shared/estado-datos";
import { useRol } from "@/hooks/use-rol";
import { cn } from "@/lib/utils";
import {
  useAccionesEnvios,
  useEnvios,
  type ConfigAndreaniResumen,
  type ConfigCorreoArgentinoResumen,
  type ConfigZipnovaResumen,
  type EstadoEnvios,
} from "./use-envios";

type TabCorreo = "andreani" | "correo_argentino" | "zipnova";

const numero = (v: string) => {
  const n = Number(v.replace(/\D/g, ""));
  return n > 0 ? n : null;
};

/**
 * Configuración → Envíos y correos: conectar Andreani directo, Correo Argentino (MiCorreo) y/o Zipnova.
 * Todos los transportistas conectados cotizan juntos en el checkout y en cada pedido.
 */
export function EnviosConfig() {
  const { data, isPending, isError, error, refetch } = useEnvios();
  if (isPending) return <CargandoFilas filas={5} />;
  if (isError) return <ErrorDatos error={error} onReintentar={() => refetch()} />;
  return <PanelEnvios estado={data} />;
}

function PanelEnvios({ estado }: { estado: EstadoEnvios }) {
  const esDueno = useRol() === "dueno";
  const prov = estado.proveedores;
  const tabInicial: TabCorreo = prov.andreani
    ? "andreani"
    : prov.correoArgentino
      ? "correo_argentino"
      : prov.zipnova
        ? "zipnova"
        : "andreani";
  const [tab, setTab] = useState<TabCorreo>(tabInicial);

  if (!estado.disponible) {
    return (
      <p className="rounded-xl border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
        El módulo de envíos necesita configurar la clave de cifrado del servidor (CLAVE_CIFRADO) para guardar credenciales de correos de forma segura.
      </p>
    );
  }

  const correos: { id: TabCorreo; nombre: string; detalle: string; conectado: boolean }[] = [
    { id: "andreani", nombre: "Andreani", detalle: "Cuenta comercial directa", conectado: Boolean(prov.andreani) },
    { id: "correo_argentino", nombre: "Correo Argentino", detalle: "API MiCorreo / Paq.ar", conectado: Boolean(prov.correoArgentino) },
    { id: "zipnova", nombre: "Zipnova", detalle: "Agregador multi-correo", conectado: Boolean(prov.zipnova) },
  ];

  const hayConectado = Boolean(prov.andreani || prov.correoArgentino || prov.zipnova);

  return (
    <div className="flex flex-col gap-6">
      {/* Tarjetas de estado de transportistas */}
      <div className="grid gap-3 sm:grid-cols-3" role="tablist" aria-label="Transportistas disponibles">
        {correos.map((c) => {
          const activo = tab === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={activo}
              onClick={() => setTab(c.id)}
              className={cn(
                "flex cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                activo ? "border-primary bg-primary/5 ring-1 ring-primary/30" : "bg-background hover:bg-muted/50",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium">
                  <Truck className={cn("size-4", activo ? "text-primary" : "text-muted-foreground")} aria-hidden />
                  {c.nombre}
                </span>
                {c.conectado ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="size-3" aria-hidden />
                    Conectado
                  </span>
                ) : (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">Sin conectar</span>
                )}
              </div>
              <span className="text-xs text-muted-foreground">{c.detalle}</span>
            </button>
          );
        })}
      </div>

      {/* Formulario del transportista elegido */}
      <div className="rounded-xl border bg-background/60 p-4 sm:p-5">
        {tab === "andreani" && (
          <FormularioAndreani
            key={prov.andreani?.verificadoEn ?? "and-nuevo"}
            actual={prov.andreani}
            esDueno={esDueno}
          />
        )}
        {tab === "correo_argentino" && (
          <FormularioCorreoArgentino
            key={prov.correoArgentino?.verificadoEn ?? "ca-nuevo"}
            actual={prov.correoArgentino}
            esDueno={esDueno}
          />
        )}
        {tab === "zipnova" && (
          <FormularioZipnova
            key={prov.zipnova?.verificadoEn ?? "zn-nuevo"}
            actual={prov.zipnova}
            preferencias={estado.preferencias}
            esDueno={esDueno}
          />
        )}
      </div>

      {/* Preferencias generales de tienda y cálculo */}
      {hayConectado && (
        <PreferenciasTiendaCard
          key={`${estado.preferencias.enTienda}-${estado.preferencias.gratisDesde}-${estado.preferencias.pesoDefectoGr}`}
          preferencias={estado.preferencias}
          esDueno={esDueno}
        />
      )}
    </div>
  );
}

function FormularioAndreani({ actual, esDueno }: { actual: ConfigAndreaniResumen | null; esDueno: boolean }) {
  const { guardarAndreani, desconectar } = useAccionesEnvios();
  const [usuario, setUsuario] = useState(actual?.usuario ?? "");
  const [clave, setClave] = useState("");
  const [cliente, setCliente] = useState(actual?.cliente ?? "");
  const [contratoDomicilio, setContratoDomicilio] = useState(actual?.contratoDomicilio ?? "");
  const [contratoSucursal, setContratoSucursal] = useState(actual?.contratoSucursal ?? "");
  const [cpOrigen, setCpOrigen] = useState(actual?.cpOrigen ?? "");
  const [provinciaOrigen, setProvinciaOrigen] = useState(actual?.provinciaOrigen ?? "Mendoza");
  const [localidadOrigen, setLocalidadOrigen] = useState(actual?.localidadOrigen ?? "");
  const [calleOrigen, setCalleOrigen] = useState(actual?.calleOrigen ?? "");
  const [numeroOrigen, setNumeroOrigen] = useState(actual?.numeroOrigen ?? "");
  const [sucursalOrigen, setSucursalOrigen] = useState(actual?.sucursalOrigen ?? "");
  const [sandbox, setSandbox] = useState(actual?.sandbox ?? false);

  const guardar = () => {
    if (!usuario.trim() || !cliente.trim() || !contratoDomicilio.trim() || !cpOrigen.trim()) {
      return toast.error("Completá usuario, número de cliente, contrato a domicilio y código postal de origen.");
    }
    if (!calleOrigen.trim() || !numeroOrigen.trim() || !localidadOrigen.trim() || !provinciaOrigen.trim()) {
      return toast.error("Completá la dirección de despacho de origen para generar órdenes en Andreani.");
    }
    guardarAndreani.mutate(
      {
        usuario: usuario.trim(),
        clave: clave.trim() || null,
        cliente: cliente.trim(),
        contratoDomicilio: contratoDomicilio.trim(),
        contratoSucursal: contratoSucursal.trim() || null,
        cpOrigen: cpOrigen.trim(),
        provinciaOrigen: provinciaOrigen.trim(),
        localidadOrigen: localidadOrigen.trim(),
        calleOrigen: calleOrigen.trim(),
        numeroOrigen: numeroOrigen.trim(),
        sucursalOrigen: sucursalOrigen.trim() || null,
        sandbox,
      },
      {
        onSuccess: () => {
          setClave("");
          toast.success(actual ? "Configuración de Andreani actualizada" : "Andreani quedó conectado");
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo conectar con Andreani", { duration: 10_000 }),
      },
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg bg-muted/40 p-3.5 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <PackageCheck className="size-4 text-primary" aria-hidden />
          Integración directa con Andreani (APIs v1 / v2)
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Cotizá en vivo por código postal con tus contratos comerciales, creá órdenes de envío desde cada pedido, imprimí el rótulo y consultá tracking sin intermediarios.
        </p>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-user">Usuario API Andreani</Label>
          <Input id="and-user" autoComplete="off" value={usuario} disabled={!esDueno} onChange={(e) => setUsuario(e.target.value)} placeholder="usuario_api" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-pass">Contraseña API</Label>
          <Input id="and-pass" type="password" autoComplete="new-password" value={clave} disabled={!esDueno} onChange={(e) => setClave(e.target.value)} placeholder={actual ? "Guardada (vacío = mantener)" : "••••••••"} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-cli">Código de cliente</Label>
          <Input id="and-cli" value={cliente} disabled={!esDueno} onChange={(e) => setCliente(e.target.value)} placeholder="CL0000123" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-cont-dom">Contrato a domicilio</Label>
          <Input id="and-cont-dom" value={contratoDomicilio} disabled={!esDueno} onChange={(e) => setContratoDomicilio(e.target.value)} placeholder="400006709" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-cont-suc">Contrato a sucursal (opcional)</Label>
          <Input id="and-cont-suc" value={contratoSucursal} disabled={!esDueno} onChange={(e) => setContratoSucursal(e.target.value)} placeholder="Vacío = solo domicilio" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-suc-org">Sucursal de despacho (opcional)</Label>
          <Input id="and-suc-org" value={sucursalOrigen} disabled={!esDueno} onChange={(e) => setSucursalOrigen(e.target.value)} placeholder="Ej. MDZ" />
        </div>
      </div>

      <div className="grid gap-3.5 border-t pt-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-cp">CP de origen</Label>
          <Input id="and-cp" value={cpOrigen} disabled={!esDueno} onChange={(e) => setCpOrigen(e.target.value)} placeholder="5500" />
        </div>
        <div className="flex flex-col gap-1.5 lg:col-span-2">
          <Label htmlFor="and-calle">Calle de origen</Label>
          <Input id="and-calle" value={calleOrigen} disabled={!esDueno} onChange={(e) => setCalleOrigen(e.target.value)} placeholder="Av. San Martín" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-num">Altura</Label>
          <Input id="and-num" value={numeroOrigen} disabled={!esDueno} onChange={(e) => setNumeroOrigen(e.target.value)} placeholder="1234" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="and-loc">Localidad</Label>
          <Input id="and-loc" value={localidadOrigen} disabled={!esDueno} onChange={(e) => setLocalidadOrigen(e.target.value)} placeholder="Mendoza" />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-2">
          <Label htmlFor="and-prov">Provincia</Label>
          <Input id="and-prov" value={provinciaOrigen} disabled={!esDueno} onChange={(e) => setProvinciaOrigen(e.target.value)} placeholder="Mendoza" />
        </div>
        <label className="flex cursor-pointer items-center gap-2 pt-5 text-sm sm:col-span-2 lg:col-span-3">
          <input type="checkbox" className="size-4 accent-primary" checked={sandbox} disabled={!esDueno} onChange={(e) => setSandbox(e.target.checked)} />
          Usar ambiente de pruebas (QA / Sandbox de Andreani)
        </label>
      </div>

      {esDueno ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={guardar} disabled={guardarAndreani.isPending}>
            {guardarAndreani.isPending ? "Validando con Andreani…" : actual ? "Guardar cambios" : "Conectar Andreani"}
          </Button>
          {actual && (
            <Button
              variant="ghost"
              className="ml-auto text-destructive"
              disabled={desconectar.isPending}
              onClick={() => {
                if (window.confirm("¿Desconectar Andreani?")) {
                  desconectar.mutate("andreani", { onSuccess: () => toast.success("Andreani desconectado") });
                }
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Desconectar
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Solo el dueño puede configurar transportistas.</p>
      )}
    </div>
  );
}

function FormularioCorreoArgentino({ actual, esDueno }: { actual: ConfigCorreoArgentinoResumen | null; esDueno: boolean }) {
  const { guardarCorreoArgentino, desconectar } = useAccionesEnvios();
  const [usuario, setUsuario] = useState(actual?.usuario ?? "");
  const [clave, setClave] = useState("");
  const [customerId, setCustomerId] = useState(actual?.customerId ?? "");
  const [remitenteNombre, setRemitenteNombre] = useState(actual?.remitenteNombre ?? "");
  const [remitenteEmail, setRemitenteEmail] = useState(actual?.remitenteEmail ?? "");
  const [cpOrigen, setCpOrigen] = useState(actual?.cpOrigen ?? "");
  const [provinciaOrigen, setProvinciaOrigen] = useState(actual?.provinciaOrigen ?? "Mendoza");
  const [localidadOrigen, setLocalidadOrigen] = useState(actual?.localidadOrigen ?? "");
  const [calleOrigen, setCalleOrigen] = useState(actual?.calleOrigen ?? "");
  const [alturaOrigen, setAlturaOrigen] = useState(actual?.alturaOrigen ?? "");
  const [sandbox, setSandbox] = useState(actual?.sandbox ?? false);

  const guardar = () => {
    if (!usuario.trim() || !customerId.trim() || !cpOrigen.trim() || !remitenteNombre.trim() || !remitenteEmail.trim()) {
      return toast.error("Completá usuario MiCorreo, Customer ID, remitente, email y CP de origen.");
    }
    if (!calleOrigen.trim() || !alturaOrigen.trim() || !localidadOrigen.trim() || !provinciaOrigen.trim()) {
      return toast.error("Completá el domicilio completo de despacho de origen.");
    }
    guardarCorreoArgentino.mutate(
      {
        usuario: usuario.trim(),
        clave: clave.trim() || null,
        customerId: customerId.trim(),
        cpOrigen: cpOrigen.trim(),
        remitenteNombre: remitenteNombre.trim(),
        remitenteEmail: remitenteEmail.trim(),
        provinciaOrigen: provinciaOrigen.trim(),
        localidadOrigen: localidadOrigen.trim(),
        calleOrigen: calleOrigen.trim(),
        alturaOrigen: alturaOrigen.trim(),
        sandbox,
      },
      {
        onSuccess: () => {
          setClave("");
          toast.success(actual ? "Correo Argentino actualizado" : "Correo Argentino quedó conectado");
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo conectar con Correo Argentino", { duration: 10_000 }),
      },
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg bg-muted/40 p-3.5 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <PackageCheck className="size-4 text-primary" aria-hidden />
          Integración directa con Correo Argentino (MiCorreo API)
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Usá tus credenciales de API MiCorreo para cotizar Clásico y Expreso por código postal, importar envíos desde cada pedido, descargar rótulos PDF y consultar seguimiento.
        </p>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ca-user">Usuario MiCorreo</Label>
          <Input id="ca-user" autoComplete="off" value={usuario} disabled={!esDueno} onChange={(e) => setUsuario(e.target.value)} placeholder="usuario@example.com" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ca-pass">Contraseña MiCorreo</Label>
          <Input id="ca-pass" type="password" autoComplete="new-password" value={clave} disabled={!esDueno} onChange={(e) => setClave(e.target.value)} placeholder={actual ? "Guardada (vacío = mantener)" : "••••••••"} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ca-cust">Customer ID</Label>
          <Input id="ca-cust" value={customerId} disabled={!esDueno} onChange={(e) => setCustomerId(e.target.value)} placeholder="0000123456" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ca-rem">Nombre del remitente</Label>
          <Input id="ca-rem" value={remitenteNombre} disabled={!esDueno} onChange={(e) => setRemitenteNombre(e.target.value)} placeholder="Mi Comercio" />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="ca-mail">Email del remitente</Label>
          <Input id="ca-mail" type="email" value={remitenteEmail} disabled={!esDueno} onChange={(e) => setRemitenteEmail(e.target.value)} placeholder="envios@example.com" />
        </div>
      </div>

      <div className="grid gap-3.5 border-t pt-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ca-cp">CP de origen</Label>
          <Input id="ca-cp" value={cpOrigen} disabled={!esDueno} onChange={(e) => setCpOrigen(e.target.value)} placeholder="5500" />
        </div>
        <div className="flex flex-col gap-1.5 lg:col-span-2">
          <Label htmlFor="ca-calle">Calle de origen</Label>
          <Input id="ca-calle" value={calleOrigen} disabled={!esDueno} onChange={(e) => setCalleOrigen(e.target.value)} placeholder="Av. San Martín" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ca-alt">Altura</Label>
          <Input id="ca-alt" value={alturaOrigen} disabled={!esDueno} onChange={(e) => setAlturaOrigen(e.target.value)} placeholder="1234" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ca-loc">Localidad</Label>
          <Input id="ca-loc" value={localidadOrigen} disabled={!esDueno} onChange={(e) => setLocalidadOrigen(e.target.value)} placeholder="Mendoza" />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-2">
          <Label htmlFor="ca-prov">Provincia</Label>
          <Input id="ca-prov" value={provinciaOrigen} disabled={!esDueno} onChange={(e) => setProvinciaOrigen(e.target.value)} placeholder="Mendoza" />
        </div>
        <label className="flex cursor-pointer items-center gap-2 pt-5 text-sm sm:col-span-2 lg:col-span-3">
          <input type="checkbox" className="size-4 accent-primary" checked={sandbox} disabled={!esDueno} onChange={(e) => setSandbox(e.target.checked)} />
          Usar ambiente de homologación (apitest de Correo Argentino)
        </label>
      </div>

      {esDueno ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={guardar} disabled={guardarCorreoArgentino.isPending}>
            {guardarCorreoArgentino.isPending ? "Validando con Correo Argentino…" : actual ? "Guardar cambios" : "Conectar Correo Argentino"}
          </Button>
          {actual && (
            <Button
              variant="ghost"
              className="ml-auto text-destructive"
              disabled={desconectar.isPending}
              onClick={() => {
                if (window.confirm("¿Desconectar Correo Argentino?")) {
                  desconectar.mutate("correo-argentino", { onSuccess: () => toast.success("Correo Argentino desconectado") });
                }
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Desconectar
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Solo el dueño puede configurar transportistas.</p>
      )}
    </div>
  );
}

function FormularioZipnova({
  actual,
  preferencias,
  esDueno,
}: {
  actual: ConfigZipnovaResumen | null;
  preferencias: EstadoEnvios["preferencias"];
  esDueno: boolean;
}) {
  const { guardar, desconectar } = useAccionesEnvios();
  const [cuentaId, setCuentaId] = useState(actual ? String(actual.cuentaId) : "");
  const [origenId, setOrigenId] = useState(actual?.origenId ? String(actual.origenId) : "");
  const [token, setToken] = useState("");
  const [secreto, setSecreto] = useState("");

  const conectar = () => {
    const cuenta = numero(cuentaId);
    if (!cuenta) return toast.error("Ingresá el número de cuenta de Zipnova");
    guardar.mutate(
      {
        cuentaId: cuenta,
        origenId: numero(origenId),
        token: token.trim() || null,
        secreto: secreto.trim() || null,
        enTienda: preferencias.enTienda,
        gratisDesde: preferencias.gratisDesde,
        pesoDefectoGr: preferencias.pesoDefectoGr,
      },
      {
        onSuccess: () => {
          setToken("");
          setSecreto("");
          toast.success(actual ? "Cambios guardados en Zipnova" : "Tu cuenta de Zipnova quedó conectada");
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo conectar", { duration: 10_000 }),
      },
    );
  };
  const copiar = (texto: string) => void navigator.clipboard.writeText(texto).then(() => toast.success("Copiado"));

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg bg-muted/40 p-3.5 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <ShieldCheck className="size-4 text-primary" aria-hidden />
          Agregador multi-correo Zipnova
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Si no tenés cuenta comercial directa con Andreani o Correo Argentino, Zipnova unifica múltiples transportistas en una sola cuenta sin mínimos mensuales.
        </p>
        <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-xs text-muted-foreground">
          <li>Creá tu cuenta en zipnova.com.ar y cargá tu dirección de despacho.</li>
          <li>En Zipnova → Configuración → API, generá un <strong>token</strong> y un <strong>secreto</strong>, y anotá tu <strong>número de cuenta</strong>.</li>
        </ol>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="env-cuenta">Número de cuenta</Label>
          <Input id="env-cuenta" inputMode="numeric" value={cuentaId} disabled={!esDueno} onChange={(e) => setCuentaId(e.target.value)} placeholder="12345" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="env-origen">Dirección de despacho (opcional)</Label>
          <Input id="env-origen" inputMode="numeric" value={origenId} disabled={!esDueno} onChange={(e) => setOrigenId(e.target.value)} placeholder="Vacío = la principal de tu cuenta" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="env-token">Token de la API</Label>
          <Input id="env-token" autoComplete="off" value={token} disabled={!esDueno} onChange={(e) => setToken(e.target.value)} placeholder={actual ? "Guardado (vacío = mantener)" : ""} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="env-secreto">Secreto de la API</Label>
          <Input id="env-secreto" type="password" autoComplete="new-password" value={secreto} disabled={!esDueno} onChange={(e) => setSecreto(e.target.value)} placeholder={actual ? "Guardado (vacío = mantener)" : ""} />
        </div>
      </div>

      {actual?.urlAvisos && (
        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          <p className="font-medium">Webhook automático de estados</p>
          <p className="text-xs text-muted-foreground">En Zipnova → Configuración → Webhooks, agregá esta URL con el tópico «status»:</p>
          <div className="mt-1.5 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded border bg-background px-2 py-1 text-xs">{actual.urlAvisos}</code>
            <Button size="sm" variant="outline" onClick={() => copiar(actual.urlAvisos!)}>
              <Copy className="size-3.5" aria-hidden /> Copiar
            </Button>
          </div>
        </div>
      )}

      {esDueno ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={conectar} disabled={guardar.isPending}>
            {guardar.isPending ? "Conectando con Zipnova…" : actual ? "Guardar cambios" : "Conectar Zipnova"}
          </Button>
          {actual && (
            <Button
              variant="ghost"
              className="ml-auto text-destructive"
              disabled={desconectar.isPending}
              onClick={() => {
                if (window.confirm("¿Desconectar Zipnova?")) {
                  desconectar.mutate("zipnova", { onSuccess: () => toast.success("Zipnova desconectado") });
                }
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Desconectar
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Solo el dueño puede configurar transportistas.</p>
      )}
    </div>
  );
}

function PreferenciasTiendaCard({ preferencias, esDueno }: { preferencias: EstadoEnvios["preferencias"]; esDueno: boolean }) {
  const { guardarPreferencias } = useAccionesEnvios();
  const [enTienda, setEnTienda] = useState(preferencias.enTienda);
  const [gratis, setGratis] = useState(preferencias.gratisDesde != null);
  const [gratisDesde, setGratisDesde] = useState(preferencias.gratisDesde != null ? String(preferencias.gratisDesde) : "");
  const [peso, setPeso] = useState(String(preferencias.pesoDefectoGr));

  const guardar = () => {
    guardarPreferencias.mutate(
      {
        enTienda,
        gratisDesde: gratis && gratisDesde ? Number(gratisDesde) : null,
        pesoDefectoGr: numero(peso) ?? 1000,
      },
      {
        onSuccess: () => toast.success("Preferencias de envíos guardadas"),
        onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudieron guardar las preferencias"),
      },
    );
  };

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-muted/20 p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Settings2 className="size-4 text-primary" aria-hidden />
        <h3 className="text-sm font-semibold">Preferencias generales para todos tus correos</h3>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="env-peso-defecto">Peso por defecto (gramos)</Label>
          <Input id="env-peso-defecto" inputMode="numeric" value={peso} disabled={!esDueno} onChange={(e) => setPeso(e.target.value)} />
          <span className="text-xs text-muted-foreground">Se usa cuando un producto todavía no tiene peso cargado.</span>
        </div>
        <div className="flex flex-col gap-2.5 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-primary" checked={enTienda} disabled={!esDueno} onChange={(e) => setEnTienda(e.target.checked)} />
            Cotizar envíos automáticamente en mi tienda online
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-primary" checked={gratis} disabled={!esDueno} onChange={(e) => setGratis(e.target.checked)} />
            Envío gratis en la opción más económica desde un monto
          </label>
          {gratis && (
            <InputPlata
              aria-label="Envío gratis desde"
              placeholder="Ej. 80000"
              value={gratisDesde}
              onChange={(e) => setGratisDesde(e.target.value)}
              disabled={!esDueno}
            />
          )}
        </div>
      </div>

      {esDueno && (
        <div>
          <Button variant="outline" size="sm" onClick={guardar} disabled={guardarPreferencias.isPending}>
            {guardarPreferencias.isPending ? "Guardando…" : "Guardar preferencias"}
          </Button>
        </div>
      )}
    </div>
  );
}
