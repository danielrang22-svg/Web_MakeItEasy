import { NextRequest, NextResponse } from "next/server";
import { verifyAuthRole } from "@/lib/auth";
import { saveUploadedReportFile } from "@/lib/uploads";

/**
 * POST /api/uploads/reportes
 * Authenticated endpoint for CRM commercial/internal users to upload report screenshots.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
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
    console.error("POST /api/uploads/reportes error:", error);
    return NextResponse.json({ error: "Error al subir el archivo" }, { status: 500 });
  }
}
