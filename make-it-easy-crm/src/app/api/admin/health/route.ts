import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";
import { getDriveParentFolderId, isGoogleDriveConfigured } from "@/lib/drive/googleDrive";
import { isEmailConfigured } from "@/lib/email";

/**
 * GET /api/admin/health
 * Returns boolean configuration flags (never secret values) for admin diagnostics.
 */
export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request, ["admin"]);
  if (!auth) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const aiActive = await prisma.aiConnection.count().catch(() => 0);

  return NextResponse.json({
    githubToken: Boolean(process.env.GITHUB_TOKEN),
    githubWebhookSecret: Boolean(process.env.GITHUB_WEBHOOK_SECRET),
    appUrlConfigured: Boolean(
      process.env.NEXT_PUBLIC_APP_URL &&
        !process.env.NEXT_PUBLIC_APP_URL.includes("localhost")
    ),
    appUrl: process.env.NEXT_PUBLIC_APP_URL || null,
    openaiEnvOrDb: Boolean(process.env.OPENAI_API_KEY || aiActive > 0),
    pagespeedKey: Boolean(process.env.PAGESPEED_API_KEY),
    googlePlacesKey: Boolean(process.env.GOOGLE_PLACES_API_KEY),
    notifyWebhook: Boolean(process.env.NOTIFY_WEBHOOK_URL),
    localProjectsDir: Boolean(process.env.LOCAL_PROJECTS_DIR),
    googleDriveConfigured: isGoogleDriveConfigured(),
    googleDriveParentFolderId: getDriveParentFolderId(),
    emailConfigured: isEmailConfigured(),
    cwd: process.cwd(),
    staticChunksCount: (() => {
      try {
        const dir = path.join(process.cwd(), ".next", "static", "chunks");
        return fs.existsSync(dir) ? fs.readdirSync(dir).length : -1;
      } catch {
        return -2;
      }
    })(),
    deployLogTail: (() => {
      try {
        const logPath = "/var/log/mie-crm-deploy.log";
        if (!fs.existsSync(logPath)) return null;
        const lines = fs.readFileSync(logPath, "utf-8").trim().split("\n");
        return lines.slice(-12);
      } catch {
        return null;
      }
    })(),
  });
}
