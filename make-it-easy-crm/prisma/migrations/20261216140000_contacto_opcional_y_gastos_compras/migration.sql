-- AlterTable
ALTER TABLE "gastos" ADD COLUMN "tipo" TEXT NOT NULL DEFAULT 'COSTO_ASOCIADO';
ALTER TABLE "gastos" ADD COLUMN "proveedorNombre" TEXT;
ALTER TABLE "gastos" ADD COLUMN "referencia" TEXT;
ALTER TABLE "gastos" ADD COLUMN "comprobanteUrl" TEXT;

-- RedefineTables (make contactos.empresaId nullable)
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_contactos" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "cargo" TEXT NOT NULL,
    "empresaId" TEXT,
    "empresaNombre" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "telefono2" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email2" TEXT NOT NULL,
    "notas" TEXT NOT NULL,
    "tags" TEXT NOT NULL,
    "fechaCreacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaActualizacion" DATETIME NOT NULL,
    CONSTRAINT "new_contactos_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_contactos" ("cargo", "email", "email2", "empresaId", "empresaNombre", "fechaActualizacion", "fechaCreacion", "id", "nombre", "notas", "tags", "telefono", "telefono2") SELECT "cargo", "email", "email2", "empresaId", "empresaNombre", "fechaActualizacion", "fechaCreacion", "id", "nombre", "notas", "tags", "telefono", "telefono2" FROM "contactos";
DROP TABLE "contactos";
ALTER TABLE "new_contactos" RENAME TO "contactos";
CREATE INDEX "contactos_empresaId_idx" ON "contactos"("empresaId");
PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;
