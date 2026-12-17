import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";
import { auditLog } from "@/lib/audit";
import { isDelegationActiveAt } from "@/lib/proyectoAccess";

export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    const rows = await prisma.delegacionAcceso.findMany({
      where: { activo: true },
      orderBy: { createdAt: "desc" },
    });
    const now = new Date();
    const delegaciones = rows.filter((d) => isDelegationActiveAt(d, now));

    return NextResponse.json({
      currentUser: {
        email: auth.email,
        nombre: auth.nombre,
        role: auth.role,
      },
      delegaciones,
    });
  } catch (error) {
    console.error("GET /api/proyectos/delegacion error:", error);
    return NextResponse.json({ error: "Error consultando delegaciones" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await verifyAuthRole(request, ["admin"]);
  if (!auth) {
    return NextResponse.json({ error: "Solo los administradores/CEO pueden delegar acceso" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const delegadoEmail = String(body.delegadoEmail || "cristian.makeiteasy@gmail.com")
      .trim()
      .toLowerCase();
    const activo = Boolean(body.activo);
    const motivo = String(body.motivo || "Vacaciones").trim() || "Vacaciones";
    const otorgadoPorEmail = auth.email.trim().toLowerCase();
    const rawFechaFin = body.fechaFin ? String(body.fechaFin).trim() : "";
    const parsedFechaFin = rawFechaFin
      ? new Date(rawFechaFin.length === 10 ? `${rawFechaFin}T23:59:59.999Z` : rawFechaFin)
      : null;
    const fechaFin = parsedFechaFin && !Number.isNaN(parsedFechaFin.getTime()) ? parsedFechaFin : null;

    if (activo) {
      await prisma.delegacionAcceso.updateMany({
        where: { otorgadoPorEmail, delegadoEmail, activo: true },
        data: { activo: false, fechaFin: new Date() },
      });

      const created = await prisma.delegacionAcceso.create({
        data: {
          otorgadoPorEmail,
          delegadoEmail,
          activo: true,
          motivo,
          fechaInicio: new Date(),
          fechaFin,
        },
      });
      auditLog("DELEGACION_ACTIVADA", `${otorgadoPorEmail} -> ${delegadoEmail} (${motivo})`, auth.email);
      return NextResponse.json({ success: true, delegacion: created });
    } else {
      await prisma.delegacionAcceso.updateMany({
        where: { delegadoEmail, activo: true },
        data: { activo: false, fechaFin: new Date() },
      });
      auditLog("DELEGACION_REVOCADA", `${otorgadoPorEmail} -> ${delegadoEmail}`, auth.email);
      return NextResponse.json({ success: true, delegacion: null });
    }
  } catch (error) {
    console.error("POST /api/proyectos/delegacion error:", error);
    return NextResponse.json({ error: "Error actualizando delegación" }, { status: 500 });
  }
}
