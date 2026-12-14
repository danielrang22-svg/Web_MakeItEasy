-- AlterTable
ALTER TABLE "proyectos" ADD COLUMN "portalToken" TEXT;
ALTER TABLE "proyectos" ADD COLUMN "portalActivo" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "tareas" ADD COLUMN "origen" TEXT NOT NULL DEFAULT 'INTERNO';
ALTER TABLE "tareas" ADD COLUMN "reportadoPorNombre" TEXT;
ALTER TABLE "tareas" ADD COLUMN "reportadoPorEmail" TEXT;
ALTER TABLE "tareas" ADD COLUMN "urlReferencia" TEXT;
ALTER TABLE "tareas" ADD COLUMN "evidenciasJson" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "proyectos_portalToken_key" ON "proyectos"("portalToken");

-- CreateIndex
CREATE INDEX "tareas_proyectoId_origen_idx" ON "tareas"("proyectoId", "origen");
