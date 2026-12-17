import prisma from "@/lib/prisma";

let ensuredColumn = false;

async function ensureProductionUrlColumn(): Promise<void> {
  if (ensuredColumn) return;
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE "proyectos" ADD COLUMN "productionUrl" TEXT`);
  } catch {
    // Column already exists
  }
  ensuredColumn = true;
}

export async function getProyectoProductionUrlsMap(): Promise<Map<string, string | null>> {
  await ensureProductionUrlColumn();
  const rows = await prisma.$queryRawUnsafe<Array<{ id: string; productionUrl: string | null }>>(
    `SELECT "id", "productionUrl" FROM "proyectos"`
  );
  return new Map(rows.map((r) => [r.id, r.productionUrl ?? null]));
}

export async function getProyectoProductionUrl(proyectoId: string): Promise<string | null> {
  await ensureProductionUrlColumn();
  const rows = await prisma.$queryRawUnsafe<Array<{ productionUrl: string | null }>>(
    `SELECT "productionUrl" FROM "proyectos" WHERE "id" = ? LIMIT 1`,
    proyectoId
  );
  return rows[0]?.productionUrl ?? null;
}

export async function setProyectoProductionUrl(
  proyectoId: string,
  productionUrl: string | null
): Promise<void> {
  await ensureProductionUrlColumn();
  await prisma.$executeRawUnsafe(
    `UPDATE "proyectos" SET "productionUrl" = ? WHERE "id" = ?`,
    productionUrl,
    proyectoId
  );
}
