import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { verifyAuthRole } from "@/lib/auth";
import { compactAiText, resolveActiveAiConnection } from "@/lib/ai/resolveConnection";
import { ENTIDADES_LEGALES, EntidadFirmante } from "@/lib/utils/contratoTemplate";

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAuthRole(request);
    if (!auth) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const mode = body.mode === "otrosi" ? "otrosi" : "update";
    const instrucciones = typeof body.instrucciones === "string" ? body.instrucciones.trim() : "";
    const contenidoActual = typeof body.contenidoActual === "string" ? body.contenidoActual : "";
    const entidadKey: EntidadFirmante =
      body.entidadFirmante === "MAKE_IT_EASY" ? "MAKE_IT_EASY" : "VIBRAND";
    const entidad = ENTIDADES_LEGALES[entidadKey];
    const cot = body.cotizacion || {};

    if (!instrucciones) {
      return NextResponse.json(
        { error: "Escribe qué ajustes o cláusulas deseas generar con la IA." },
        { status: 400 }
      );
    }

    const resolved = await resolveActiveAiConnection();
    if (!resolved) {
      return NextResponse.json(
        { error: "No hay una API Key válida configurada en Ajustes -> Agente IA." },
        { status: 400 }
      );
    }

    const openai = new OpenAI({
      apiKey: resolved.apiKey,
      ...(resolved.baseURL ? { baseURL: resolved.baseURL } : {}),
    });

    const systemPrompt =
      mode === "otrosi"
        ? `Eres un abogado experto en contratos tecnológicos en Colombia. Redacta un OTROSÍ MODIFICATORIO / ADICIONAL formal en español (formato Markdown limpio) entre ${entidad.razonSocial} (NIT ${entidad.nit}, Rep. Legal ${entidad.representante}${entidad.cedula ? `, C.C. ${entidad.cedula}` : ""}) como EL PROVEEDOR y ${cot.empresaNombre || "EL CLIENTE"} (Rep. ${cot.contactoNombre || ""}) como EL CLIENTE, vinculado a la propuesta ${cot.codigo || ""} ("${cot.tituloPropuesta || ""}"). Conserva tal cual todos los datos y cifras que indique el usuario sin inventar montos.`
        : `Eres un abogado experto en contratos tecnológicos en Colombia. Recibirás un contrato existente y unas instrucciones de ajuste. Aplica ÚNICAMENTE los cambios solicitados y conserva TAL CUAL todas las demás cláusulas, cifras, NIT, nombres, fechas y estructura del contrato original. Devuelve el texto completo actualizado en Markdown limpio sin explicaciones adicionales.`;

    const userContent =
      mode === "otrosi"
        ? `INSTRUCCIONES PARA EL OTROSÍ:\n${compactAiText(instrucciones, 4000)}`
        : `CONTRATO ACTUAL:\n${compactAiText(contenidoActual, 12000)}\n\nAJUSTES SOLICITADOS:\n${compactAiText(instrucciones, 3000)}`;

    const completion = await openai.chat.completions.create({
      model: resolved.modelo,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      temperature: 0.2,
      max_tokens: 2000,
    });

    const text = completion.choices[0]?.message?.content?.trim() || "";
    if (!text) {
      return NextResponse.json({ error: "La IA devolvió un texto vacío." }, { status: 500 });
    }

    return NextResponse.json({ text });
  } catch (err: unknown) {
    console.error("POST /api/contratos/asistir-ai error:", err);
    const msg = err instanceof Error ? err.message : "Error procesando el contrato con IA";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
