-- CreateTable
CREATE TABLE "delegaciones_acceso" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "otorgadoPorEmail" TEXT NOT NULL,
    "delegadoEmail" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "motivo" TEXT NOT NULL DEFAULT 'Vacaciones',
    "fechaInicio" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaFin" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "delegaciones_acceso_delegadoEmail_activo_idx" ON "delegaciones_acceso"("delegadoEmail", "activo");
