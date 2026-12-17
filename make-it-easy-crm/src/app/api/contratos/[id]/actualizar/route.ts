import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";
import { auditLog } from "@/lib/audit";

export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAuthRole(request);
    if (!auth) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { id } = await props.params;
    const body = await request.json();
    const { contenidoPlantilla, archivoUrl, condicionesPago } = body;

    const existing = await prisma.contrato.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Contrato no encontrado" }, { status: 404 });
    }

    if (existing.estado === "FIRMADO") {
      return NextResponse.json(
        { error: "Este contrato ya está firmado. Genera una nueva versión si requiere cambios." },
        { status: 400 }
      );
    }

    const nextText =
      typeof contenidoPlantilla === "string" && contenidoPlantilla.trim().length > 0
        ? contenidoPlantilla.trim()
        : existing.contenidoPlantilla;

    const nextArchivo =
      archivoUrl !== undefined ? (archivoUrl || null) : existing.archivoUrl;

    const updated = await prisma.contrato.update({
      where: { id },
      data: {
        contenidoPlantilla: nextText,
        archivoUrl: nextArchivo,
        condicionesPago:
          condicionesPago !== undefined ? String(condicionesPago) : existing.condicionesPago,
        origen: "AJUSTADO",
        version: { increment: 1 },
      },
    });

    auditLog("ADJUST_CONTRACT", id, auth.email);
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PUT /api/contratos/[id]/actualizar error:", error);
    return NextResponse.json({ error: "Error al actualizar contrato" }, { status: 500 });
  }
}
