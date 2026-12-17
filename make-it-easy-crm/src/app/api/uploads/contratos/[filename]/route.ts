import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await props.params;
    const safe = path.basename(filename);
    if (!/^[a-zA-Z0-9._-]+\.pdf$/i.test(safe)) {
      return NextResponse.json({ error: "Archivo inválido" }, { status: 400 });
    }

    const filePath = path.join(process.cwd(), "uploads", "contratos", safe);
    const data = await fs.readFile(filePath);

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${safe}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
  }
}
