import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import prisma from "@/lib/prisma";
import { commitPlanToGithub, parsePlanMarkdown, syncPlanToDb } from "@/lib/github/syncService";
import { recordProjectEvent } from "@/lib/notify";

function verifyBridgeSignature(payload: string, signatureHeader: string | null): boolean {
  const secret = process.env.DEPLOY_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;

  const expected =
    "sha256=" + crypto.createHmac("sha256", secret).update(payload, "utf-8").digest("hex");
  const expectedBuf = Buffer.from(expected, "utf-8");
  const actualBuf = Buffer.from(signatureHeader.trim(), "utf-8");

  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function GET(request: NextRequest) {
  try {
    const tsHeader = request.headers.get("x-bridge-timestamp");
    const sigHeader = request.headers.get("x-bridge-signature");

    if (!tsHeader || !sigHeader) {
      return NextResponse.json({ error: "Firma del puente local requerida" }, { status: 401 });
    }

    const tsNum = Number(tsHeader);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60 * 1000) {
      return NextResponse.json({ error: "Timestamp expirado o inválido" }, { status: 401 });
    }

    if (!verifyBridgeSignature(`GET:${tsHeader}`, sigHeader)) {
      return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
    }

    const proyectos = await prisma.proyecto.findMany({
      select: {
        id: true,
        titulo: true,
        localPath: true,
        githubRepo: true,
      },
    });

    return NextResponse.json({ ok: true, proyectos });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error listando proyectos para puente local";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const sigHeader = request.headers.get("x-bridge-signature");
    const rawBody = await request.text();

    if (!verifyBridgeSignature(rawBody, sigHeader)) {
      return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
    }

    const body = JSON.parse(rawBody) as {
      proyectoId?: string;
      markdown?: string;
      branch?: string;
      localPath?: string;
    };

    if (!body.proyectoId || typeof body.markdown !== "string" || !body.markdown.trim()) {
      return NextResponse.json({ error: "proyectoId y markdown son obligatorios" }, { status: 400 });
    }

    const project = await prisma.proyecto.findUnique({ where: { id: body.proyectoId } });
    if (!project) {
      return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
    }

    const phases = parsePlanMarkdown(body.markdown);
    if (phases.length === 0) {
      return NextResponse.json(
        { error: "El PLAN_DE_TRABAJO.md local no contiene fases válidas (## FASE ...)" },
        { status: 400 }
      );
    }

    const cleanLocalPath =
      typeof body.localPath === "string" && body.localPath.trim() ? body.localPath.trim() : null;
    if (cleanLocalPath && cleanLocalPath !== project.localPath) {
      await prisma.proyecto.update({
        where: { id: project.id },
        data: { localPath: cleanLocalPath },
      });
    }

    const result = await syncPlanToDb(project.id, phases);
    let githubSynced = false;
    let githubUnchanged = false;
    const requestedBranch =
      typeof body.branch === "string" && body.branch.trim() ? body.branch.trim() : undefined;
    let committedBranch = requestedBranch;

    if (project.githubRepo) {
      try {
        const ghRes = await commitPlanToGithub(
          project.githubRepo,
          body.markdown,
          "chore(sync): actualiza _BLUEPRINT/PLAN_DE_TRABAJO.md desde carpeta local",
          requestedBranch
        );
        githubSynced = ghRes.success;
        githubUnchanged = Boolean(ghRes.unchanged);
        committedBranch = ghRes.branch || requestedBranch;
      } catch (ghErr) {
        console.warn("[local-sync] Error actualizando GitHub desde puente local:", ghErr);
      }
    }

    if (!githubUnchanged) {
      await recordProjectEvent({
        proyectoId: project.id,
        autorNombre: "Puente Local Windows",
        autorEmail: "bridge@makeiteasycol.com",
        entrada: `_BLUEPRINT/PLAN_DE_TRABAJO.md sincronizado automáticamente cada 5m desde carpeta local (${result.phasesSynced} fases, ${result.tasksSynced} tareas${
          githubSynced ? `, GitHub actualizado${committedBranch ? ` [${committedBranch}]` : ""}` : ""
        }).`,
        webhookEvent: "proyecto.plan_local_autosynced",
      });
    }

    return NextResponse.json({
      ...result,
      source: "local-bridge",
      branch: committedBranch,
      githubSynced,
      githubUnchanged,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Error en sincronización automática local";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
