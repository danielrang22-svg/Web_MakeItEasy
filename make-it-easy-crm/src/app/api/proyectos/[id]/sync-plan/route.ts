import { NextRequest, NextResponse } from "next/server";
import { verifyAuthRole } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  commitPlanToGithub,
  exportProjectPlanToGithub,
  fetchPlanWithBranchFromGithub,
  parsePlanMarkdown,
  syncPlanToDb,
} from "@/lib/github/syncService";
import { buildInitialPlanMarkdown } from "@/lib/github/planTemplate";
import { recordProjectEvent } from "@/lib/notify";
import { canUserEditProyecto } from "@/lib/proyectoAccess";

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const auth = await verifyAuthRole(request);
    if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { id } = await props.params;
    const canEdit = await canUserEditProyecto(id, auth.email, auth.role);
    if (!canEdit) {
      return NextResponse.json({ error: "Solo tienes permiso de lectura en este proyecto." }, { status: 403 });
    }
    const body = await request.json().catch(() => ({}));
    const mode = body.mode === "init" ? "init" : body.mode === "push" ? "push" : "sync";

    const project = await prisma.proyecto.findUnique({
      where: { id },
      include: {
        cotizacion: { select: { tituloPropuesta: true, fasesJson: true } },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
    }

    if (typeof body.markdown === "string" && body.markdown.trim()) {
      const phases = parsePlanMarkdown(body.markdown);
      if (phases.length === 0) {
        return NextResponse.json(
          { error: "No se encontraron fases ni tareas válidas en el archivo _BLUEPRINT/PLAN_DE_TRABAJO.md." },
          { status: 400 }
        );
      }

      const incomingLocalPath =
        typeof body.localPath === "string" && body.localPath.trim() ? body.localPath.trim() : null;
      if (incomingLocalPath && incomingLocalPath !== project.localPath) {
        await prisma.proyecto.update({
          where: { id: project.id },
          data: { localPath: incomingLocalPath },
        });
      }

      const requestedBranch =
        typeof body.branch === "string" && body.branch.trim() ? body.branch.trim() : undefined;
      const result = await syncPlanToDb(project.id, phases);
      let githubSynced = false;
      let githubUnchanged = false;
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
          console.warn("[sync-plan] No se pudo subir plan local a GitHub:", ghErr);
        }
      }

      if (!body.silent || (githubSynced && !githubUnchanged)) {
        await recordProjectEvent({
          proyectoId: project.id,
          autorNombre: auth.nombre,
          autorEmail: auth.email,
          entrada: `_BLUEPRINT/PLAN_DE_TRABAJO.md sincronizado desde carpeta local (${result.phasesSynced} fases, ${result.tasksSynced} tareas${
            githubSynced
              ? githubUnchanged
                ? ", GitHub ya al día"
                : `, actualizado en GitHub${committedBranch ? ` [${committedBranch}]` : ""}`
              : ""
          }).`,
          webhookEvent: "proyecto.plan_local_synced",
        });
      }

      return NextResponse.json({
        ...result,
        source: "local",
        branch: committedBranch,
        localPath: incomingLocalPath || project.localPath,
        githubSynced,
        githubUnchanged,
      });
    }

    if (!project.githubRepo) {
      return NextResponse.json({ error: "Este proyecto no tiene un repositorio de GitHub vinculado" }, { status: 400 });
    }

    if (mode === "push") {
      const pushResult = await exportProjectPlanToGithub(project.id);
      if (pushResult.updated) {
        await recordProjectEvent({
          proyectoId: project.id,
          autorNombre: auth.nombre,
          autorEmail: auth.email,
          entrada: "_BLUEPRINT/PLAN_DE_TRABAJO.md actualizado en GitHub desde el CRM.",
          webhookEvent: "proyecto.plan_updated_github",
        });
      }
      return NextResponse.json({ success: true, ...pushResult });
    }

    if (mode === "init") {
      const markdown = buildInitialPlanMarkdown(
        project.cotizacion?.tituloPropuesta || project.titulo,
        project.cotizacion?.fasesJson
      );
      await commitPlanToGithub(
        project.githubRepo,
        markdown,
        "chore: initialize _BLUEPRINT/PLAN_DE_TRABAJO.md from Make It Easy CRM"
      );
      const phases = parsePlanMarkdown(markdown);
      const result = await syncPlanToDb(project.id, phases);
      await recordProjectEvent({
        proyectoId: project.id,
        autorNombre: auth.nombre,
        autorEmail: auth.email,
        entrada: `Plan de trabajo inicializado en _BLUEPRINT/PLAN_DE_TRABAJO.md (${result.tasksSynced} tareas).`,
        webhookEvent: "proyecto.plan_inicializado",
      });
      return NextResponse.json({ ...result, initialized: true });
    }

    let markdown: string;
    let resolvedBranch: string | undefined;
    try {
      const fetched = await fetchPlanWithBranchFromGithub(
        project.githubRepo,
        typeof body.branch === "string" ? body.branch : undefined
      );
      markdown = fetched.markdown;
      resolvedBranch = fetched.branch;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "No se encontró _BLUEPRINT/PLAN_DE_TRABAJO.md";
      if (msg.includes("No se pudo encontrar el plan de trabajo")) {
        return NextResponse.json(
          {
            error: "El repositorio aún no tiene _BLUEPRINT/PLAN_DE_TRABAJO.md. Puedes inicializarlo automáticamente desde la cotización.",
            missingPlan: true,
          },
          { status: 404 }
        );
      }
      throw err;
    }

    const phases = parsePlanMarkdown(markdown);
    if (phases.length === 0) {
      return NextResponse.json(
        { error: "No se encontraron fases (## FASE ...) en _BLUEPRINT/PLAN_DE_TRABAJO.md", missingPlan: true },
        { status: 400 }
      );
    }

    const result = await syncPlanToDb(project.id, phases);
    return NextResponse.json({ ...result, branch: resolvedBranch });
  } catch (error: unknown) {
    console.error("Error en POST /api/proyectos/[id]/sync-plan:", error);
    const msg = error instanceof Error ? error.message : "Error interno del servidor al sincronizar";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
