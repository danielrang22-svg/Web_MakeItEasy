import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";
import { getProyectoProductionUrl } from "@/lib/proyectoHealth";

function isSafePublicHttpUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { id } = await props.params;
  const proyecto = await prisma.proyecto.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!proyecto) {
    return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
  }

  const productionUrl = await getProyectoProductionUrl(id);
  if (!productionUrl) {
    return NextResponse.json({ configured: false, ok: false });
  }

  const targetUrl = isSafePublicHttpUrl(productionUrl);
  if (!targetUrl) {
    return NextResponse.json(
      { configured: true, ok: false, error: "URL pública inválida (usa https://...)" },
      { status: 400 }
    );
  }

  const start = Date.now();
  try {
    const res = await fetch(targetUrl.toString(), {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - start;
    return NextResponse.json({
      configured: true,
      ok: res.status >= 200 && res.status < 400,
      status: res.status,
      latencyMs,
      url: targetUrl.toString(),
      checkedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({
      configured: true,
      ok: false,
      status: 0,
      latencyMs: Date.now() - start,
      url: targetUrl.toString(),
      checkedAt: new Date().toISOString(),
    });
  }
}
