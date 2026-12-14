import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  CLIENT_VISIBLE_ORIGINS,
  checkPortalRateLimit,
  validateComentarioPayload,
} from "@/lib/reportes/portal";

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

/**
 * POST /api/portal/[token]/reportes/[tareaId]/comentarios
 * Public endpoint for clients to add a follow-up comment on a visible report.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ token: string; tareaId: string }> }
) {
  try {
    const { token, tareaId } = await props.params;
    const ip = getClientIp(request);

    if (!checkPortalRateLimit(`comment:${token}:${ip}`, 25, 10 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Demasiados comentarios seguidos. Intenta en unos minutos." },
        { status: 429 }
      );
    }

    const proyecto = await prisma.proyecto.findUnique({
      where: { portalToken: token },
      select: { id: true, portalActivo: true },
    });

    if (!proyecto || !proyecto.portalActivo) {
      return NextResponse.json({ error: "Portal no disponible." }, { status: 404 });
    }

    const tarea = await prisma.tarea.findFirst({
      where: {
        id: tareaId,
        proyectoId: proyecto.id,
        origen: { in: [...CLIENT_VISIBLE_ORIGINS] },
      },
      select: { id: true },
    });

    if (!tarea) {
      return NextResponse.json({ error: "Reporte no encontrado." }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const validation = validateComentarioPayload(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const created = await prisma.comentarioTarea.create({
      data: {
        tareaId: tarea.id,
        autorNombre: validation.data.autorNombre,
        autorEmail: validation.data.autorEmail,
        cuerpo: validation.data.cuerpo,
      },
      select: {
        id: true,
        autorNombre: true,
        cuerpo: true,
        createdAt: true,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/portal/[token]/reportes/[tareaId]/comentarios error:", error);
    return NextResponse.json({ error: "Error al guardar el comentario" }, { status: 500 });
  }
}
