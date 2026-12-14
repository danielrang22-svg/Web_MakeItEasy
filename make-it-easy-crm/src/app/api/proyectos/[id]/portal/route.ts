import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";
import { auditLog } from "@/lib/audit";
import { generatePortalToken } from "@/lib/reportes/token";

/**
 * POST /api/proyectos/[id]/portal
 * Manages the project's public client report portal token and active flag.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAuthRole(request);
  if (!auth) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const { id } = await props.params;
    const body = await request.json().catch(() => ({}));
    const regenerate = Boolean(body.regenerate);
    const hasActivo = typeof body.portalActivo === "boolean";

    const existing = await prisma.proyecto.findUnique({
      where: { id },
      select: { id: true, portalToken: true, portalActivo: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
    }

    const nextToken =
      regenerate || !existing.portalToken ? generatePortalToken() : existing.portalToken;
    const nextActivo = hasActivo ? Boolean(body.portalActivo) : existing.portalActivo;

    const updated = await prisma.proyecto.update({
      where: { id },
      data: {
        portalToken: nextToken,
        portalActivo: nextActivo,
      },
      select: {
        id: true,
        portalToken: true,
        portalActivo: true,
      },
    });

    auditLog(regenerate ? "REGENERATE_PORTAL_TOKEN" : "UPDATE_PORTAL_CONFIG", id, auth.email);
    return NextResponse.json(updated);
  } catch (error) {
    console.error("POST /api/proyectos/[id]/portal error:", error);
    return NextResponse.json({ error: "Error al configurar el portal" }, { status: 500 });
  }
}
