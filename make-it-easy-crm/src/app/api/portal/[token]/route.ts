import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  CLIENT_VISIBLE_ORIGINS,
  mapEstadoCliente,
  parseEvidencias,
} from "@/lib/reportes/portal";

/**
 * GET /api/portal/[token]
 * Public endpoint returning safe project metadata and client/commercial reports.
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await props.params;
    if (!token || token.length < 16) {
      return NextResponse.json({ error: "Enlace inválido" }, { status: 404 });
    }

    const proyecto = await prisma.proyecto.findUnique({
      where: { portalToken: token },
      select: {
        id: true,
        titulo: true,
        clienteNombre: true,
        estado: true,
        portalActivo: true,
      },
    });

    if (!proyecto || !proyecto.portalActivo) {
      return NextResponse.json(
        { error: "Este portal de reportes no existe o está desactivado." },
        { status: 404 }
      );
    }

    const reportes = await prisma.tarea.findMany({
      where: {
        proyectoId: proyecto.id,
        origen: { in: [...CLIENT_VISIBLE_ORIGINS] },
        parentId: null,
      },
      select: {
        id: true,
        titulo: true,
        descripcion: true,
        tipo: true,
        estado: true,
        prioridad: true,
        origen: true,
        reportadoPorNombre: true,
        urlReferencia: true,
        evidenciasJson: true,
        fechaLimite: true,
        createdAt: true,
        updatedAt: true,
        comentarios: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            autorNombre: true,
            cuerpo: true,
            createdAt: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
    });

    const formatted = reportes.map((r) => ({
      id: r.id,
      titulo: r.titulo,
      descripcion: r.descripcion,
      tipo: r.tipo,
      estado: r.estado,
      estadoCliente: mapEstadoCliente(r.estado),
      prioridad: r.prioridad,
      origen: r.origen,
      reportadoPorNombre: r.reportadoPorNombre,
      urlReferencia: r.urlReferencia,
      evidencias: parseEvidencias(r.evidenciasJson),
      fechaLimite: r.fechaLimite,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      comentarios: r.comentarios,
    }));

    return NextResponse.json({
      proyecto: {
        titulo: proyecto.titulo,
        clienteNombre: proyecto.clienteNombre,
        estado: proyecto.estado,
      },
      reportes: formatted,
    });
  } catch (error) {
    console.error("GET /api/portal/[token] error:", error);
    return NextResponse.json({ error: "Error al cargar el portal" }, { status: 500 });
  }
}
