import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";

const CORE_ADMINS = [
  {
    email: "daniel.makeiteasy@gmail.com",
    nombre: "Daniel Rangel López",
    rol: "admin",
    cargo: "CEO, Automatizador, Desarrollador y Arquitecto de Procesos",
  },
  {
    email: "luis.makeiteasy@gmail.com",
    nombre: "Luis Ramírez",
    rol: "admin",
    cargo: "CEO y Comercial",
  },
  {
    email: "cristian.makeiteasy@gmail.com",
    nombre: "Cristian Cuéllar",
    rol: "desarrollador",
    cargo: "Automatizador y Desarrollador",
  },
] as const;

let ensuredPromise: Promise<void> | null = null;

/**
 * Ensures the 3 core Make It Easy accounts exist in the database
 * with their assigned roles without overwriting passwords of existing accounts.
 */
export function ensureCoreAdmins(): Promise<void> {
  if (!ensuredPromise) {
    ensuredPromise = (async () => {
      const defaultHash = await bcrypt.hash("Makeiteasy2026.", 10);
      for (const admin of CORE_ADMINS) {
        await prisma.usuario.upsert({
          where: { email: admin.email },
          update: {
            rol: admin.rol,
            cargo: admin.cargo,
            activo: true,
          },
          create: {
            email: admin.email,
            nombre: admin.nombre,
            rol: admin.rol,
            cargo: admin.cargo,
            passwordHash: defaultHash,
            activo: true,
          },
        });
      }
    })().catch((err) => {
      ensuredPromise = null;
      console.error("ensureCoreAdmins error:", err);
    });
  }
  return ensuredPromise;
}
