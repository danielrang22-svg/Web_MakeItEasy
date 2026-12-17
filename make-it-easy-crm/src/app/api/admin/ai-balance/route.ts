import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request, ["admin"]);
  if (!auth) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const activeAgent = await prisma.agent.findFirst({
      where: { activo: true },
      include: { conexion: true },
    });

    const conn =
      activeAgent?.conexion ||
      (await prisma.aiConnection.findFirst());

    if (!conn || !conn.apiKey) {
      return NextResponse.json({
        configured: false,
        supported: false,
        message: "No hay conexión de IA configurada.",
      });
    }

    if (conn.proveedor === "deepseek") {
      const res = await fetch("https://api.deepseek.com/user/balance", {
        headers: { Authorization: `Bearer ${conn.apiKey}` },
      });
      if (!res.ok) {
        return NextResponse.json({
          configured: true,
          proveedor: conn.proveedor,
          modelo: conn.modelo,
          supported: true,
          error: `No se pudo consultar el saldo en DeepSeek (${res.status})`,
        });
      }
      const data = await res.json();
      return NextResponse.json({
        configured: true,
        proveedor: conn.proveedor,
        modelo: conn.modelo,
        supported: true,
        isAvailable: Boolean(data.is_available),
        balanceInfos: Array.isArray(data.balance_infos) ? data.balance_infos : [],
      });
    }

    if (conn.proveedor === "openrouter") {
      const res = await fetch("https://openrouter.ai/api/v1/credits", {
        headers: { Authorization: `Bearer ${conn.apiKey}` },
      });
      if (res.ok) {
        const data = await res.json();
        const total = Number(data?.data?.total_credits || 0);
        const used = Number(data?.data?.total_usage || 0);
        return NextResponse.json({
          configured: true,
          proveedor: conn.proveedor,
          modelo: conn.modelo,
          supported: true,
          isAvailable: total - used > 0,
          balanceInfos: [
            {
              currency: "USD",
              total_balance: (total - used).toFixed(4),
              granted_balance: total.toFixed(4),
              topped_up_balance: used.toFixed(4),
            },
          ],
        });
      }
    }

    return NextResponse.json({
      configured: true,
      proveedor: conn.proveedor,
      modelo: conn.modelo,
      supported: false,
      message: `El proveedor ${conn.proveedor} no expone saldo vía API Key; consúltalo en su panel web.`,
    });
  } catch (error) {
    console.error("GET /api/admin/ai-balance error:", error);
    return NextResponse.json({ error: "Error consultando saldo de IA" }, { status: 500 });
  }
}
