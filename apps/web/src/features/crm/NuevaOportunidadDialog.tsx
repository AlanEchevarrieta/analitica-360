"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useClientes } from "@/features/ventas/hooks/use-nueva-venta";
import { ETAPAS_LISTA, ORIGENES_LABELS, useAccionesCrm, type EtapaCrm, type OrigenCrm } from "./use-crm";

export function NuevaOportunidadDialog({
  abierto,
  onOpenChange,
  responsables,
}: {
  abierto: boolean;
  onOpenChange: (v: boolean) => void;
  responsables: { id: string; nombre: string }[];
}) {
  const clientes = useClientes();
  const { crear } = useAccionesCrm();

  const [titulo, setTitulo] = useState("");
  const [modoCliente, setModoCliente] = useState<"nuevo" | "existente">("nuevo");
  const [clienteId, setClienteId] = useState("");
  const [contactoNombre, setContactoNombre] = useState("");
  const [contactoTelefono, setContactoTelefono] = useState("");
  const [contactoEmail, setContactoEmail] = useState("");
  const [valorEstimado, setValorEstimado] = useState("");
  const [etapa, setEtapa] = useState<EtapaCrm>("nuevo");
  const [origen, setOrigen] = useState<OrigenCrm | "">("whatsapp");
  const [responsableId, setResponsableId] = useState("");
  const [cierreEstimado, setCierreEstimado] = useState("");
  const [notas, setNotas] = useState("");

  function limpiar() {
    setTitulo("");
    setModoCliente("nuevo");
    setClienteId("");
    setContactoNombre("");
    setContactoTelefono("");
    setContactoEmail("");
    setValorEstimado("");
    setEtapa("nuevo");
    setOrigen("whatsapp");
    setResponsableId("");
    setCierreEstimado("");
    setNotas("");
  }

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      toast.error("Escribí un título para la oportunidad.");
      return;
    }

    crear.mutate(
      {
        titulo: titulo.trim(),
        clienteId: modoCliente === "existente" && clienteId ? clienteId : null,
        contactoNombre: modoCliente === "nuevo" ? contactoNombre.trim() || null : null,
        contactoTelefono: modoCliente === "nuevo" ? contactoTelefono.trim() || null : null,
        contactoEmail: modoCliente === "nuevo" ? contactoEmail.trim() || null : null,
        valorEstimado: Number(valorEstimado) || 0,
        etapa,
        origen: origen || null,
        responsableId: responsableId || undefined,
        cierreEstimado: cierreEstimado || null,
        notas: notas.trim() || null,
      },
      {
        onSuccess: () => {
          toast.success("Oportunidad creada en el embudo");
          limpiar();
          onOpenChange(false);
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : "No se pudo crear la oportunidad"),
      },
    );
  }

  return (
    <Dialog open={abierto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nueva oportunidad</DialogTitle>
          <DialogDescription>Cargá un lead nuevo o vinculá un cliente existente al embudo.</DialogDescription>
        </DialogHeader>

        <form onSubmit={guardar} className="flex flex-col gap-3.5 text-sm">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="crm-titulo">Título de la oportunidad *</Label>
            <Input
              id="crm-titulo"
              placeholder="Ej. Pedido mayorista 50 unidades · Juan"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>Contacto</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant={modoCliente === "nuevo" ? "default" : "outline"}
                onClick={() => setModoCliente("nuevo")}
              >
                Lead nuevo
              </Button>
              <Button
                type="button"
                size="sm"
                variant={modoCliente === "existente" ? "default" : "outline"}
                onClick={() => setModoCliente("existente")}
              >
                Cliente existente
              </Button>
            </div>

            {modoCliente === "existente" ? (
              <Select aria-label="Cliente existente" value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                <option value="">Elegí un cliente…</option>
                {(clientes.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </Select>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  placeholder="Nombre del contacto"
                  aria-label="Nombre del contacto"
                  value={contactoNombre}
                  onChange={(e) => setContactoNombre(e.target.value)}
                  className="sm:col-span-2"
                />
                <Input
                  placeholder="WhatsApp / teléfono"
                  aria-label="Teléfono del contacto"
                  value={contactoTelefono}
                  onChange={(e) => setContactoTelefono(e.target.value)}
                />
                <Input
                  type="email"
                  placeholder="Email (opcional)"
                  aria-label="Email del contacto"
                  value={contactoEmail}
                  onChange={(e) => setContactoEmail(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="crm-valor">Valor estimado ($)</Label>
              <Input
                id="crm-valor"
                type="number"
                min={0}
                step="0.01"
                placeholder="0"
                value={valorEstimado}
                onChange={(e) => setValorEstimado(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="crm-etapa">Etapa inicial</Label>
              <Select id="crm-etapa" value={etapa} onChange={(e) => setEtapa(e.target.value as EtapaCrm)}>
                {ETAPAS_LISTA.filter((x) => x.id !== "perdido").map((et) => (
                  <option key={et.id} value={et.id}>
                    {et.nombre}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="crm-origen">Canal de origen</Label>
              <Select id="crm-origen" value={origen} onChange={(e) => setOrigen(e.target.value as OrigenCrm | "")}>
                <option value="">Sin especificar</option>
                {(Object.entries(ORIGENES_LABELS) as [OrigenCrm, string][]).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="crm-cierre">Cierre estimado</Label>
              <Input
                id="crm-cierre"
                type="date"
                value={cierreEstimado}
                onChange={(e) => setCierreEstimado(e.target.value)}
              />
            </div>
          </div>

          {responsables.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="crm-resp">Responsable</Label>
              <Select id="crm-resp" value={responsableId} onChange={(e) => setResponsableId(e.target.value)}>
                <option value="">Asignarme a mí</option>
                {responsables.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="crm-notas">Notas</Label>
            <textarea
              id="crm-notas"
              rows={2}
              maxLength={2000}
              placeholder="Qué necesita, productos de interés, condiciones…"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              className="rounded-lg border border-input bg-transparent px-2.5 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={crear.isPending}>
              {crear.isPending && <Loader2 className="animate-spin" aria-hidden />}
              Crear oportunidad
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
