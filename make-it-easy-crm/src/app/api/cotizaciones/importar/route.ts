import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { verifyAuthRole } from '@/lib/auth';
import { compactAiText, resolveActiveAiConnection } from '@/lib/ai/resolveConnection';

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuthRole(request);
    if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const empresaNombre = formData.get('empresaNombre') as string;
    const contactoNombre = formData.get('contactoNombre') as string;
    const estado = formData.get('estado') as string;

    if (!file) {
      return NextResponse.json({ error: 'No se envió ningún archivo' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let extractedText = '';

    // Extracción de texto según el formato
    if (file.name.toLowerCase().endsWith('.pdf')) {
      const pdfParseModule = require('pdf-parse');
      let pdfText = "";
      if (typeof pdfParseModule === 'function') {
        const pdfData = await pdfParseModule(buffer);
        pdfText = pdfData.text;
      } else if (pdfParseModule && typeof pdfParseModule.PDFParse === 'function') {
        const parser = new pdfParseModule.PDFParse({ data: buffer });
        const res = await parser.getText();
        pdfText = res.text;
      } else {
        throw new Error("No se pudo cargar un parser de PDF compatible (pdf-parse).");
      }
      extractedText = pdfText;
    } else if (file.name.toLowerCase().endsWith('.docx')) {
      const mammoth = (await import('mammoth')).default;
      const result = await mammoth.extractRawText({ buffer });
      extractedText = result.value;
    } else if (file.name.toLowerCase().endsWith('.txt')) {
      extractedText = buffer.toString('utf-8');
    } else {
      return NextResponse.json({ error: 'Formato no soportado. Usa PDF, DOCX o TXT.' }, { status: 400 });
    }

    extractedText = compactAiText(extractedText, 14000);

    // Prompt para estructurar la cotización con fidelidad literal
    const systemPrompt = `
      Eres un extractor de datos exacto. Extrae la información de la siguiente cotización o propuesta comercial
      y estructúrala en JSON para el CRM MakeItEasy. Devuelve ÚNICAMENTE JSON válido sin markdown.

      REGLAS DE FIDELIDAD ESTRICTA (OBLIGATORIO):
      - Toma los datos TAL CUAL aparecen en el documento: nombres, títulos, fases, entregables, precios exactos, moneda, notas y fechas.
      - PROHIBIDO inventar, redondear, recalcular, estimar o cambiar precios o textos.
      - Si un campo no aparece en el documento, devuelve "", 0 o [] según corresponda.

      Campos a extraer:
      - empresaNombre (String): Nombre de la empresa cliente tal cual aparece en el documento (o "" si no figura).
      - contactoNombre (String): Nombre del contacto cliente tal cual aparece (o "" si no figura).
      - tituloPropuesta (String): Título exacto de la propuesta.
      - desafioNegocio (String): Reto, problema u objetivo del cliente tal cual se describe.
      - prerrequisitos (Array): Objetos { titulo: string, descripcion: string } tal cual aparecen. Si no hay, [].
      - arquitectura (Array): Objetos { componente: string, funcion: string } tal cual aparecen. Si no hay, [].
      - fases (Array): Objetos { nombre: string, objetivo: string, detalles: string, precio: number } con los precios exactos del documento.
      - checklistInicio (Array): Strings de entregables o ítems para iniciar tal cual aparecen.
      - feeMensual (Number): Precio recurrente mensual exacto. Si no hay, 0.
      - moduloOpcionalFee (Number): Precio de opcionales o addons exacto. Si no hay, 0.
      - feeMensualIncluye (String): Qué incluye el fee mensual tal cual dice el documento.
      - moneda (String): "COP" o "USD" según el documento.
      - observaciones (String): Notas adicionales, plazos o condiciones tal cual aparecen.
    `;

    const resolved = await resolveActiveAiConnection('gpt-4o-mini');
    if (!resolved) {
      return NextResponse.json({ error: 'No hay una API Key válida configurada en Ajustes -> Agente IA.' }, { status: 400 });
    }
    const { apiKey, modelo, baseURL } = resolved;

    const openai = new OpenAI({
      apiKey,
      ...(baseURL ? { baseURL } : {}),
    });

    const completion = await openai.chat.completions.create({
      model: modelo,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Extrae la información de esta cotización y conviértela en JSON:\n\n${extractedText}` },
      ],
      temperature: 0.1,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
    });

    const aiResponse = completion.choices[0]?.message?.content ?? '{}';

    let parsedData: Record<string, unknown> = {};
    try {
        let cleanJson = aiResponse.trim();
        cleanJson = cleanJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const firstBrace = cleanJson.indexOf('{');
        const lastBrace = cleanJson.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          cleanJson = cleanJson.slice(firstBrace, lastBrace + 1);
        }
        parsedData = JSON.parse(cleanJson);
    } catch {
        console.error("Failed to parse AI JSON:", aiResponse);
        return NextResponse.json({ error: 'La IA no devolvió un formato válido', raw: aiResponse }, { status: 500 });
    }

    // Prioriza los datos ingresados en el modal; si vienen vacíos, conserva los extraídos tal cual del PDF
    return NextResponse.json({
        ...parsedData,
        empresaNombre: empresaNombre?.trim() || (typeof parsedData.empresaNombre === 'string' ? parsedData.empresaNombre : ""),
        contactoNombre: contactoNombre?.trim() || (typeof parsedData.contactoNombre === 'string' ? parsedData.contactoNombre : ""),
        estado: estado || "BORRADOR",
    });

  } catch (error: any) {
    console.error('POST /api/cotizaciones/importar error:', error);
    let msg = error instanceof Error ? error.message : 'Error desconocido al importar';
    
    // Interceptar el error 401 del proveedor
    if (msg.includes('401') && msg.toLowerCase().includes('api key')) {
      msg = 'La API Key de IA configurada fue rechazada (401). Verifica que sea válida y esté activa en Ajustes -> Agente IA.';
    }
    
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
