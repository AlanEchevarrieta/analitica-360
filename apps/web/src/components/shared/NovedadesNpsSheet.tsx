"use client";

import { useState, useSyncExternalStore } from "react";
import { CheckCircle2, Loader2, Megaphone, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAccionesTicket } from "@/features/soporte/hooks/use-soporte";
import { cn } from "@/lib/utils";

const VERSION_NOVEDADES = "2027-01";
const CLAVE_NOVEDADES = "a360-novedades-vistas";
const CLAVE_NPS = "a360-nps-enviado";

const oyentes = new Set<() => void>();
function suscribir(fn: () => void) {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
}
function notificar() {
  for (const fn of oyentes) fn();
}

function leerStorage(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardarStorage(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* sin storage */
  }
  notificar();
}

interface Novedad {
  fecha: string;
  titulo: string;
  detalle: string;
}

const NOVEDADES: Novedad[] = [
  {
    fecha: "Nuevo",
    titulo: "POS sin conexión y carritos en espera",
    detalle: "Si se corta internet en el stand o feria, las ventas quedan guardadas en este dispositivo y se sincronizan al volver la señal. Además podés pausar hasta 4 ventas en paralelo.",
  },
  {
    fecha: "Nuevo",
    titulo: "Favoritos fijables y atajos rápidos",
    detalle: "Fijá tus productos más usados con ★ en Nueva venta y usá F2 (buscar), +/- (cantidad) y F9 o Ctrl+Enter (cobrar).",
  },
  {
    fecha: "Nuevo",
    titulo: "Vista rápida lateral en Ventas, Pedidos y Clientes",
    detalle: "Tocá cualquier fila para ver el detalle, cobrar saldos, cambiar estados o escribir por WhatsApp sin perder tu lugar en el listado.",
  },
  {
    fecha: "Nuevo",
    titulo: "Importador flexible de Excel y CSV",
    detalle: "Subí planillas de cualquier sistema y mapeá tus columnas en pantalla con validación previa fila por fila.",
  },
];

/** Botón de novedades en el header + encuesta NPS (0-10) sin ruido intrusivo. */
export function NovedadesNpsSheet() {
  const [abierto, setAbierto] = useState(false);
  const [puntaje, setPuntaje] = useState<number | null>(null);
  const [comentario, setComentario] = useState("");
  const { crear } = useAccionesTicket();

  const vista = useSyncExternalStore(suscribir, () => leerStorage(CLAVE_NOVEDADES), () => VERSION_NOVEDADES);
  const npsEnviado = useSyncExternalStore(suscribir, () => leerStorage(CLAVE_NPS), () => "1");
  const haySinLeer = vista !== VERSION_NOVEDADES;

  function abrir() {
    setAbierto(true);
    if (haySinLeer) guardarStorage(CLAVE_NOVEDADES, VERSION_NOVEDADES);
  }

  function enviarNps() {
    if (puntaje === null) return;
    const extra = comentario.trim();
    const descripcion = extra
      ? `Calificación NPS: ${puntaje}/10.\nComentario del usuario: ${extra}`
      : `Calificación NPS: ${puntaje}/10 enviada desde el panel de novedades de Analítica 360.`;
    crear.mutate(
      {
        asunto: `NPS ${puntaje}/10 · Opinión desde la app`,
        descripcion,
        categoria: "sugerencia",
        prioridad: "baja",
      },
      {
        onSuccess: () => {
          guardarStorage(CLAVE_NPS, String(puntaje));
          toast.success("¡Gracias por tu opinión! La leemos directo en el equipo.");
        },
        onError: () => {
          toast.error("No se pudo enviar tu calificación. Probá de nuevo en unos segundos.");
        },
      },
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={abrir}
        aria-label={haySinLeer ? "Novedades (hay mejoras nuevas)" : "Novedades"}
        className="relative h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <Megaphone className="size-3.5" aria-hidden />
        <span className="hidden xl:inline">Novedades</span>
        {haySinLeer && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" aria-hidden />}
      </Button>

      <Sheet open={abierto} onOpenChange={setAbierto}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="border-b border-border/70 pr-10">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden />
              <SheetTitle>Novedades y opinión</SheetTitle>
            </div>
            <SheetDescription>Últimas mejoras en Analítica 360 y tu calificación para ayudarnos a priorizar.</SheetDescription>
          </SheetHeader>

          <div className="flex flex-1 flex-col gap-5 px-4 py-3">
            <section className="flex flex-col gap-2.5" aria-label="Novedades recientes">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Últimas mejoras</h3>
              <ul className="flex flex-col gap-2.5">
                {NOVEDADES.map((n) => (
                  <li key={n.titulo} className="rounded-lg border border-border/80 bg-card p-3 text-xs">
                    <div className="mb-1 flex items-center gap-2">
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        {n.fecha}
                      </span>
                      <span className="font-semibold text-foreground">{n.titulo}</span>
                    </div>
                    <p className="leading-relaxed text-muted-foreground">{n.detalle}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-border/80 bg-muted/30 p-3.5" aria-label="Encuesta de satisfacción">
              <h3 className="text-sm font-semibold">¿Qué tan probable es que recomiendes Analítica 360?</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">0 = nada probable · 10 = totalmente</p>

              {npsEnviado ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                  <span>¡Gracias! Ya registramos tu calificación ({npsEnviado}/10).</span>
                </div>
              ) : (
                <div className="mt-3 flex flex-col gap-3">
                  <div className="grid grid-cols-11 gap-1" role="radiogroup" aria-label="Puntaje de 0 a 10">
                    {Array.from({ length: 11 }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        role="radio"
                        aria-checked={puntaje === i}
                        onClick={() => setPuntaje(i)}
                        className={cn(
                          "h-8 rounded-md border text-xs font-medium tabular-nums transition-colors cursor-pointer",
                          puntaje === i
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background hover:bg-accent",
                        )}
                      >
                        {i}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={comentario}
                    onChange={(e) => setComentario(e.target.value)}
                    placeholder="Opcional: ¿qué mejorarías primero?"
                    aria-label="Comentario opcional"
                    className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <Button type="button" size="sm" onClick={enviarNps} disabled={puntaje === null || crear.isPending} className="gap-1.5">
                    {crear.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Send className="size-3.5" aria-hidden />}
                    <span>Enviar calificación</span>
                  </Button>
                </div>
              )}
            </section>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
