import prisma from "@/lib/prisma";

export interface ProjectEventInput {
  proyectoId: string;
  autorNombre: string;
  autorEmail: string;
  entrada: string;
  tipo?: "NOTA" | "ACTUALIZACION" | "DECISION";
  webhookEvent?: string;
  webhookData?: Record<string, unknown>;
}

/**
 * Records an automatic timeline entry in BitacoraProyecto and optionally
 * sends a fire-and-forget notification to NOTIFY_WEBHOOK_URL (e.g. n8n / WhatsApp).
 */
export async function recordProjectEvent(input: ProjectEventInput): Promise<void> {
  try {
    await prisma.bitacoraProyecto.create({
      data: {
        proyectoId: input.proyectoId,
        autorNombre: input.autorNombre,
        autorEmail: input.autorEmail,
        entrada: input.entrada,
        tipo: input.tipo ?? "ACTUALIZACION",
      },
    });
  } catch (err) {
    console.error("recordProjectEvent bitacora error:", err);
  }

  const webhookUrl = process.env.NOTIFY_WEBHOOK_URL;
  if (!webhookUrl) return;

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: input.webhookEvent ?? "proyecto.actualizacion",
        proyectoId: input.proyectoId,
        autorNombre: input.autorNombre,
        autorEmail: input.autorEmail,
        mensaje: input.entrada,
        data: input.webhookData ?? {},
        timestamp: new Date().toISOString(),
      }),
    });
  } catch (err) {
    console.error("recordProjectEvent webhook error:", err);
  }
}
