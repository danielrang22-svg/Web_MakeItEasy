import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { recordProjectEvent } from "@/lib/notify";
import {
  checkPortalRateLimit,
  mapEstadoCliente,
  parseEvidencias,
  validateReportePayload,
} from "@/lib/reportes/portal";

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

/**
 * POST /api/portal/[token]/reportes
 * Public endpoint for clients to submit a bug or adjustment request.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await props.params;
    const ip = getClientIp(request);

    if (!checkPortalRateLimit(`report:${token}:${ip}`, 15, 10 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Demasiados reportes enviados. Intenta nuevamente en unos minutos." },
        { status: 429 }
      );
    }

    const proyecto = await prisma.proyecto.findUnique({
      where: { portalToken: token },
      select: { id: true, portalActivo: true },
    });

    if (!proyecto || !proyecto.portalActivo) {
      return NextResponse.json(
        { error: "Portal no disponible o desactivado." },
        { status: 404 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const validation = validateReportePayload(body, { requireReporterName: true });
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { data } = validation;
    const created = await prisma.tarea.create({
      data: {
        proyectoId: proyecto.id,
        titulo: data.titulo,
        descripcion: data.descripcion,
        tipo: data.tipo,
        estado: "PENDIENTE",
        prioridad: data.prioridad,
        origen: "CLIENTE",
        reportadoPorNombre: data.reportadoPorNombre,
        reportadoPorEmail: data.reportadoPorEmail,
        urlReferencia: data.urlReferencia,
        fechaLimite: data.fechaLimite,
        evidenciasJson: data.evidencias.length > 0 ? JSON.stringify(data.evidencias) : null,
      },
      include: {
        comentarios: {
          orderBy: { createdAt: "asc" },
          select: { id: true, autorNombre: true, cuerpo: true, createdAt: true },
        },
      },
    });

    await recordProjectEvent({
      proyectoId: proyecto.id,
      autorNombre: data.reportadoPorNombre,
      autorEmail: data.reportadoPorEmail || "cliente@portal.local",
      entrada: `Cliente reportó ${data.tipo === "bug" ? "un Bug" : "un Ajuste"}: "${data.titulo}".`,
      webhookEvent: "portal.reporte_creado",
      webhookData: {
        tareaId: created.id,
        tipo: data.tipo,
        prioridad: data.prioridad,
        titulo: data.titulo,
      },
    });

    return NextResponse.json(
      {
        id: created.id,
        titulo: created.titulo,
        descripcion: created.descripcion,
        tipo: created.tipo,
        estado: created.estado,
        estadoCliente: mapEstadoCliente(created.estado),
        prioridad: created.prioridad,
        origen: created.origen,
        reportadoPorNombre: created.reportadoPorNombre,
        urlReferencia: created.urlReferencia,
        evidencias: parseEvidencias(created.evidenciasJson),
        fechaLimite: created.fechaLimite,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
        comentarios: created.comentarios,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/portal/[token]/reportes error:", error);
    return NextResponse.json({ error: "Error al crear el reporte" }, { status: 500 });
  }
}
