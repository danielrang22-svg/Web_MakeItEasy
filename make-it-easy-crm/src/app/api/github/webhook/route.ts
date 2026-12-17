import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import prisma from "@/lib/prisma";
import { recordProjectEvent } from "@/lib/notify";

function verifyGithubSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return true;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;

  const expected = "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(signatureHeader);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return timingSafeEqual(sigBuf, expBuf);
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-hub-signature-256");
    if (!verifyGithubSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Firma de webhook inválida" }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);

    // Event: Pull Request (opened or closed)
    if (payload.pull_request) {
      const pr = payload.pull_request;
      const branchName = pr.head.ref;
      const repoFullName = payload.repository?.full_name;
      
      const project = repoFullName ? await prisma.proyecto.findFirst({
        where: { githubRepo: repoFullName }
      }) : null;
      
      if (payload.action === "opened" || payload.action === "reopened") {
        if (branchName) {
          let associated = false;
          
          if (project) {
            const match = branchName.match(/(?:^|[^0-9])(?:T|t)?(\d+\.\d+)(?:$|[^0-9])/i);
            if (match) {
              const taskCode = match[1];
              const taskTag = `Plan: ${taskCode}`;
              
              const tasks = await prisma.tarea.findMany({
                where: { proyectoId: project.id }
              });
              
              const matchingTask = tasks.find(t => {
                if (!t.etiquetas) return false;
                try {
                  const tags = JSON.parse(t.etiquetas);
                  return Array.isArray(tags) && tags.includes(taskTag);
                } catch {
                  return false;
                }
              });
              
              if (matchingTask) {
                await prisma.tarea.update({
                  where: { id: matchingTask.id },
                  data: {
                    githubBranch: branchName,
                    githubPrNumber: pr.number,
                    estado: "REVISION"
                  }
                });
                associated = true;
                console.log(`[GitHub Webhook] PR #${pr.number} (rama ${branchName}) enlazado automáticamente a Tarea ${matchingTask.id} (${taskCode}) y movida a REVISION`);
              }
            }
          }
          
          if (!associated) {
            await prisma.tarea.updateMany({
              where: { githubBranch: branchName },
              data: { githubPrNumber: pr.number }
            });
            console.log(`[GitHub Webhook] PR #${pr.number} enlazado a la rama ${branchName} por coincidencia exacta`);
          }
        }
      } else if (payload.action === "closed" && pr.merged) {
        if (branchName) {
          const matchingTasks = await prisma.tarea.findMany({
            where: {
              proyectoId: project?.id,
              OR: [
                { githubBranch: branchName },
                { githubPrNumber: pr.number }
              ]
            }
          });
          
          if (matchingTasks.length > 0) {
            await prisma.tarea.updateMany({
              where: { id: { in: matchingTasks.map(t => t.id) } },
              data: { estado: "COMPLETADO", completadaEn: new Date() }
            });
            if (project) {
              await recordProjectEvent({
                proyectoId: project.id,
                autorNombre: pr.user?.login || "GitHub",
                autorEmail: "github-webhook@makeiteasycol.com",
                entrada: `PR #${pr.number} (${branchName}) fusionado: ${matchingTasks.length} tarea(s) marcadas como COMPLETADO.`,
                webhookEvent: "github.pr_merged",
                webhookData: { prNumber: pr.number, branchName, tasksClosed: matchingTasks.length },
              });
            }
            console.log(`[GitHub Webhook] ${matchingTasks.length} tarea(s) cerradas automáticamente por el PR merged de la rama ${branchName}`);
          }
        }
      }
    }

    // Event: Issue Comment (Comments on PRs trigger this too if it's a general comment)
    if (payload.action === "created" && payload.comment && payload.issue && payload.issue.pull_request) {
      const issueNumber = payload.issue.number;
      const commentBody = payload.comment.body;
      const commentId = payload.comment.id.toString();
      const autor = payload.comment.user.login;

      const tareasEnlazadas = await prisma.tarea.findMany({
        where: { githubPrNumber: issueNumber }
      });

      for (const tarea of tareasEnlazadas) {
        // Prevent duplicate comments if synced from CRM
        const existing = await prisma.comentarioTarea.findFirst({
          where: { githubCommentId: commentId }
        });
        if (!existing) {
          await prisma.comentarioTarea.create({
            data: {
              tareaId: tarea.id,
              cuerpo: commentBody,
              autorNombre: autor,
              autorEmail: `${autor}@github.com`,
              githubCommentId: commentId
            }
          });
          console.log(`[GitHub Webhook] Comentario sincronizado de GitHub a Tarea ${tarea.id}`);
        }
      }
    }

    // Event: Push (Notify team + check for PLAN_DE_TRABAJO.md updates)
    if (payload.commits && payload.repository) {
      const repoFullName = payload.repository.full_name;
      const ref = payload.ref;
      const defaultBranch = payload.repository.default_branch;
      const project = await prisma.proyecto.findFirst({
        where: { githubRepo: repoFullName }
      });

      const isCrmAutoSyncCommit =
        payload.commits.length > 0 &&
        payload.commits.every((c: any) => {
          const msg = String(c.message || "");
          return (
            msg.startsWith("sync(plan): Actualización automática desde Make It Easy CRM") ||
            msg.startsWith("chore(sync): actualiza")
          );
        });

      if (project && payload.commits.length > 0 && !isCrmAutoSyncCommit) {
        const pusherName = payload.pusher?.name || payload.sender?.login || "Desarrollador";
        const pusherEmail = payload.pusher?.email || `${pusherName}@github.com`;
        const branchLabel = (ref || "").replace("refs/heads/", "") || defaultBranch || "main";
        const commitSummary = payload.commits
          .slice(0, 3)
          .map((c: any) => (c.message || "").split("\n")[0])
          .filter(Boolean)
          .join(" | ");
        await recordProjectEvent({
          proyectoId: project.id,
          autorNombre: pusherName,
          autorEmail: pusherEmail,
          entrada: `Push en GitHub (${branchLabel}): ${commitSummary || `${payload.commits.length} commit(s)`}`,
          webhookEvent: "github.push",
          webhookData: {
            repo: repoFullName,
            branch: branchLabel,
            commits: payload.commits.length,
            desarrolladores: project.desarrolladorEmail,
          },
        });
      }
      
      if (ref === `refs/heads/${defaultBranch}` || ref === "refs/heads/main" || ref === "refs/heads/master") {
        const hasPlanUpdate = payload.commits.some((c: any) => 
          c.added?.some((f: string) => f.includes("PLAN_DE_TRABAJO.md")) ||
          c.modified?.some((f: string) => f.includes("PLAN_DE_TRABAJO.md"))
        );
        
        if (hasPlanUpdate && project && project.githubRepo && !isCrmAutoSyncCommit) {
            console.log(`[GitHub Webhook] Push detectado con actualización de plan de trabajo en ${repoFullName}. Sincronizando...`);
            const { fetchPlanFromGithub, parsePlanMarkdown, syncPlanToDb } = await import("@/lib/github/syncService");
            
            try {
              const markdown = await fetchPlanFromGithub(project.githubRepo);
              const phases = parsePlanMarkdown(markdown);
              if (phases.length > 0) {
                const res = await syncPlanToDb(project.id, phases);
                console.log(`[GitHub Webhook] Sync exitoso para ${project.id}:`, res);
                await recordProjectEvent({
                  proyectoId: project.id,
                  autorNombre: "GitHub Sync",
                  autorEmail: "github-webhook@makeiteasycol.com",
                  entrada: `PLAN_DE_TRABAJO.md sincronizado (${res.phasesSynced} fases, ${res.tasksSynced} tareas sincronizadas, ${res.tasksDeleted} eliminadas).`,
                  webhookEvent: "github.plan_synced",
                });
              }
            } catch (err) {
              console.error(`[GitHub Webhook] Error sincronizando plan para ${project.id}:`, err);
            }
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("POST /api/github/webhook error:", error);
    return NextResponse.json({ error: "Webhook fail" }, { status: 500 });
  }
}
