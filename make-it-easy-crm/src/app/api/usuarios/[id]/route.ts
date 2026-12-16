import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";

export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const auth = await verifyAuthRole(request, ["admin"]);
    if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { id } = await props.params;
    const body = await request.json();
    const { rol, cargo, activo, password } = body;

    // Soft-lock prevention
    const targetUser = await prisma.usuario.findUnique({ where: { id } });
    if (!targetUser) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

    if (activo === false && targetUser.email === auth.email) {
      return NextResponse.json({ error: "No puedes desactivar tu propia cuenta" }, { status: 400 });
    }

    let nextPasswordHash = targetUser.passwordHash;
    if (typeof password === "string" && password.length > 0) {
      if (password.length < 8) {
        return NextResponse.json({ error: "La contraseña debe tener mínimo 8 caracteres" }, { status: 400 });
      }
      nextPasswordHash = await bcrypt.hash(password, 10);
    }

    const updated = await prisma.usuario.update({
      where: { id },
      data: {
        rol: rol !== undefined ? rol : targetUser.rol,
        cargo: cargo !== undefined ? String(cargo).trim().slice(0, 120) : targetUser.cargo,
        activo: activo !== undefined ? activo : targetUser.activo,
        passwordHash: nextPasswordHash,
      },
      select: { id: true, email: true, nombre: true, rol: true, cargo: true, activo: true }
    });

    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json({ error: "Error de servidor" }, { status: 500 });
  }
}
