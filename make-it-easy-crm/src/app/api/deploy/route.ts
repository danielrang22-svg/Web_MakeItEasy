import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import crypto from "crypto";

const DEPLOY_SECRET = process.env.DEPLOY_WEBHOOK_SECRET || "";
const APP_DIR =
  process.env.APP_DIR ||
  "/var/www/html/makeiteasy/make-it-easy-crm";

function verifySignature(body: string, signature: string): boolean {
  if (!DEPLOY_SECRET) {
    console.error("[Deploy] DEPLOY_WEBHOOK_SECRET no está configurado en .env");
    return false;
  }
  try {
    const expected = `sha256=${crypto
      .createHmac("sha256", DEPLOY_SECRET)
      .update(body)
      .digest("hex")}`;
    if (expected.length !== signature.length) return false;
    return crypto.timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(signature)
    );
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get("x-deploy-signature") || "";

    if (!verifySignature(body, signature)) {
      console.error("[Deploy] Firma inválida — solicitud rechazada");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Ejecutar deploy.sh en una sesión independiente (setsid + detached) para que
    // un reinicio de PM2 sobre mie-crm jamás mate `next build` a mitad de compilación.
    const deployCmd = `cd "${APP_DIR}" && nohup bash "${APP_DIR}/scripts/deploy.sh" >> /var/log/mie-crm-deploy.log 2>&1 < /dev/null &`;
    const child = spawn("setsid", ["bash", "-c", deployCmd], {
      detached: true,
      stdio: "ignore",
    });
    child.on("error", () => {
      const fallback = spawn("bash", ["-c", deployCmd], {
        detached: true,
        stdio: "ignore",
      });
      fallback.unref();
    });
    child.unref();

    return NextResponse.json({
      success: true,
      message: "Deploy iniciado en sesión desacoplada",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[Deploy] Error:", error);
    return NextResponse.json({ error: "Deploy failed" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: "ok",
    endpoint: "deploy webhook activo",
    timestamp: new Date().toISOString(),
    hasSecret: !!process.env.DEPLOY_WEBHOOK_SECRET,
    appDir: APP_DIR,
  });
}
