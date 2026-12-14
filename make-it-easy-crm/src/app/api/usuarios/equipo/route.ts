import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";

/**
 * GET /api/usuarios/equipo
 * Returns active team members (id, nombre, email, rol) for any authenticated CRM user
 * so commercials/admins can assign developers to projects and tasks.
 */
export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const usuarios = await prisma.usuario.findMany({
      where: { activo: true },
      select: {
        id: true,
        nombre: true,
        email: true,
        rol: true,
        cargo: true,
      },
      orderBy: [{ nombre: "asc" }],
    });

    return NextResponse.json(usuarios);
  } catch (error) {
    console.error("GET /api/usuarios/equipo error:", error);
    return NextResponse.json({ error: "Error al cargar el equipo" }, { status: 500 });
  }
}
