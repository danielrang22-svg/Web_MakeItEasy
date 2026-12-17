import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";
import { auditLog } from "@/lib/audit";
import { recordProjectEvent } from "@/lib/notify";
import { canUserEditProyecto } from "@/lib/proyectoAccess";
import {
  buildDriveFolderUrl,
  createProjectDriveStructure,
  extractDriveFolderId,
  isGoogleDriveConfigured,
} from "@/lib/drive/googleDrive";

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAuthRole(request);
    if (!auth) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { id } = await props.params;
    const canEdit = await canUserEditProyecto(id, auth.email, auth.role);
    if (!canEdit) {
      return NextResponse.json({ error: "Solo tienes permiso de lectura en este proyecto." }, { status: 403 });
    }
    const body = await request.json().catch(() => ({}));
    const mode = body.mode === "link" ? "link" : "create";

    const proyecto = await prisma.proyecto.findUnique({
      where: { id },
      include: {
        cotizacion: {
          select: { codigo: true, empresaNombre: true },
        },
      },
    });

    if (!proyecto) {
      return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
    }

    if (mode === "link") {
      const folderId = extractDriveFolderId(String(body.driveUrl || ""));
      if (!folderId) {
        return NextResponse.json(
          { error: "Ingresa un enlace o ID válido de carpeta de Google Drive." },
          { status: 400 }
        );
      }

      const folderUrl = buildDriveFolderUrl(folderId);
      const updated = await prisma.proyecto.update({
        where: { id },
        data: { driveFolderId: folderId, driveFolderUrl: folderUrl },
      });

      await recordProjectEvent({
        proyectoId: id,
        autorNombre: auth.nombre,
        autorEmail: auth.email,
        entrada: `Carpeta de Google Drive vinculada: ${folderUrl}`,
        webhookEvent: "proyecto.drive_vinculado",
        webhookData: { proyectoTitulo: updated.titulo, driveFolderUrl: folderUrl },
      });

      auditLog("LINK_PROJECT_DRIVE", id, auth.email);
      return NextResponse.json({
        folderId,
        folderUrl,
        proyecto: updated,
      });
    }

    if (!isGoogleDriveConfigured()) {
      return NextResponse.json(
        {
          error:
            "Google Drive Service Account no configurada en el servidor (GOOGLE_DRIVE_CLIENT_EMAIL / GOOGLE_DRIVE_PRIVATE_KEY).",
          needsConfig: true,
        },
        { status: 503 }
      );
    }

    const prefix = proyecto.cotizacion?.codigo ? `${proyecto.cotizacion.codigo} - ` : "";
    const client = proyecto.cotizacion?.empresaNombre || proyecto.clienteNombre;
    const folderName = `${prefix}${client} - ${proyecto.titulo}`.slice(0, 140);

    const created = await createProjectDriveStructure(folderName);

    const updated = await prisma.proyecto.update({
      where: { id },
      data: {
        driveFolderId: created.folderId,
        driveFolderUrl: created.folderUrl,
      },
    });

    await recordProjectEvent({
      proyectoId: id,
      autorNombre: auth.nombre,
      autorEmail: auth.email,
      entrada: `Carpeta en Google Drive creada con ${created.subfolders.length} subcarpetas: ${created.folderUrl}`,
      webhookEvent: "proyecto.drive_creado",
      webhookData: {
        proyectoTitulo: updated.titulo,
        driveFolderUrl: created.folderUrl,
        subfolders: created.subfolders.map((s) => s.name),
      },
    });

    auditLog("CREATE_PROJECT_DRIVE", id, auth.email);

    return NextResponse.json({
      folderId: created.folderId,
      folderUrl: created.folderUrl,
      subfolders: created.subfolders,
      proyecto: updated,
    });
  } catch (error) {
    console.error("POST /api/proyectos/[id]/drive error:", error);
    const message = error instanceof Error ? error.message : "Error al crear carpeta en Google Drive";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
