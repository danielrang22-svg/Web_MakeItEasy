import { NextRequest, NextResponse } from "next/server";
import { verifyAuthRole } from "@/lib/auth";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import mammoth from "mammoth";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuthRole(request);
    if (!auth) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Archivo requerido" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "El archivo supera el límite de 10 MB" }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase();
    if (![".pdf", ".docx", ".txt"].includes(ext)) {
      return NextResponse.json(
        { error: "Formato no permitido. Usa PDF, DOCX o TXT." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (ext === ".txt") {
      return NextResponse.json({
        archivoUrl: null,
        extractedText: buffer.toString("utf-8"),
        fileName: file.name,
      });
    }

    if (ext === ".docx") {
      const result = await mammoth.extractRawText({ buffer });
      return NextResponse.json({
        archivoUrl: null,
        extractedText: result.value?.trim() || "",
        fileName: file.name,
      });
    }

    // PDF: save to uploads/contratos and extract verbatim text
    const uploadsDir = path.join(process.cwd(), "uploads", "contratos");
    await fs.mkdir(uploadsDir, { recursive: true });
    const safeName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.pdf`;
    await fs.writeFile(path.join(uploadsDir, safeName), buffer);

    let extractedText = "";
    try {
      const pdfParseModule = require("pdf-parse");
      if (typeof pdfParseModule === "function") {
        const pdfData = await pdfParseModule(buffer);
        extractedText = (pdfData.text || "").trim();
      } else if (pdfParseModule && typeof pdfParseModule.PDFParse === "function") {
        const parser = new pdfParseModule.PDFParse({ data: buffer });
        const res = await parser.getText();
        extractedText = (res.text || "").trim();
      }
    } catch (pdfErr) {
      console.warn("No se pudo extraer texto del PDF de contrato:", pdfErr);
    }

    return NextResponse.json({
      archivoUrl: `/api/uploads/contratos/${safeName}`,
      extractedText: extractedText || null,
      fileName: file.name,
    });
  } catch (error) {
    console.error("POST /api/uploads/contratos error:", error);
    return NextResponse.json({ error: "Error al procesar el archivo de contrato" }, { status: 500 });
  }
}
