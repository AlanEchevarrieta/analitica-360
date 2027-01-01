-- CreateTable: Embudo CRM (oportunidades y tareas de seguimiento)
CREATE TABLE "oportunidades" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "titulo" VARCHAR(180) NOT NULL,
    "cliente_id" UUID,
    "contacto_nombre" VARCHAR(140),
    "contacto_telefono" VARCHAR(40),
    "contacto_email" VARCHAR(160),
    "etapa" VARCHAR(20) NOT NULL DEFAULT 'nuevo',
    "valor_estimado" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "probabilidad" INTEGER NOT NULL DEFAULT 15,
    "origen" VARCHAR(30),
    "responsable_id" UUID,
    "cierre_estimado" DATE,
    "motivo_perdida" VARCHAR(240),
    "notas" VARCHAR(2000),
    "presupuesto_id" UUID,
    "venta_id" UUID,
    "cerrado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "oportunidades_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "oportunidades_tareas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "oportunidad_id" UUID NOT NULL,
    "titulo" VARCHAR(180) NOT NULL,
    "tipo" VARCHAR(20) NOT NULL DEFAULT 'tarea',
    "vence_en" DATE,
    "completada" BOOLEAN NOT NULL DEFAULT false,
    "completada_en" TIMESTAMP(3),
    "asignado_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oportunidades_tareas_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "oportunidades_empresa_id_etapa_deleted_at_idx" ON "oportunidades"("empresa_id", "etapa", "deleted_at");
CREATE INDEX "oportunidades_empresa_id_responsable_id_idx" ON "oportunidades"("empresa_id", "responsable_id");
CREATE INDEX "oportunidades_cliente_id_idx" ON "oportunidades"("cliente_id");
CREATE INDEX "oportunidades_tareas_empresa_id_completada_vence_en_idx" ON "oportunidades_tareas"("empresa_id", "completada", "vence_en");
CREATE INDEX "oportunidades_tareas_oportunidad_id_idx" ON "oportunidades_tareas"("oportunidad_id");

ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "clientes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_responsable_id_fkey" FOREIGN KEY ("responsable_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "oportunidades_tareas" ADD CONSTRAINT "oportunidades_tareas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "oportunidades_tareas" ADD CONSTRAINT "oportunidades_tareas_oportunidad_id_fkey" FOREIGN KEY ("oportunidad_id") REFERENCES "oportunidades"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "oportunidades_tareas" ADD CONSTRAINT "oportunidades_tareas_asignado_id_fkey" FOREIGN KEY ("asignado_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
