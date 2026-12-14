import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { checkPortalRateLimit } from "@/lib/reportes/portal";
import { saveUploadedReportFile } from "@/lib/uploads";

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

/**
 * POST /api/portal/[token]/upload
 * Public endpoint for clients to attach screenshots/PDFs to a report.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await props.params;
    const ip = getClientIp(request);

    if (!checkPortalRateLimit(`upload:${token}:${ip}`, 20, 10 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Límite de subida alcanzado. Intenta en unos minutos." },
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

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Archivo requerido" }, { status: 400 });
    }

    const result = await saveUploadedReportFile(file);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ url: result.url, filename: result.filename }, { status: 201 });
  } catch (error) {
    console.error("POST /api/portal/[token]/upload error:", error);
    return NextResponse.json({ error: "Error al subir el archivo" }, { status: 500 });
  }
}
