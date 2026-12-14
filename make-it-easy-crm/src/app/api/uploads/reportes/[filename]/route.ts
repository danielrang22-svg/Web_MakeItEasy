import { NextRequest, NextResponse } from "next/server";
import { readUploadedReportFile } from "@/lib/uploads";

/**
 * GET /api/uploads/reportes/[filename]
 * Serves uploaded report screenshots/PDFs safely in standalone/dev deployments.
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ filename: string }> }
) {
  const { filename } = await props.params;
  const file = await readUploadedReportFile(filename);

  if (!file) {
    return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
